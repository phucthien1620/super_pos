"""Nghiệp vụ mua hàng (bước 7b). Vào / ra theo dạng frontend lib/pur.ts (PurState: sup, open, credit, rc, po, need, pc, tn, quotes).
M1: máy chủ tự tính giá sau CK, CK tổng đơn + phí chia dòng, giá nhập thực, giá vốn BQ / CĐ (như lib/pur.ts calc) — không nhận số vốn từ máy khách.
M2: nhân viên ngoài chỉ gửi số lượng (phiếu Chờ nhập giá, chưa cộng kho), không nhận giá nhập, nợ NCC, tài khoản NCC.
ponytail: mỗi lần ghi trả lại cả trạng thái mua hàng (vài trăm phiếu); lọc theo ngày khi sổ lên hàng chục nghìn phiếu."""
from datetime import date, datetime, timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone

from catalog import combo
from catalog.models import Category, CostLog, Product, StockDoc, StockMove
from catalog.services import adjust, dec, num, setting, stock_map, to_front, unit_need, unit_of
from core import phones as ph
from core.auth import doc_date, use_appr
from core.errors import ApiError
from core.models import audit, next_no
from cash.services import acc_of
from cash.services import post as cash
from sales.services import Z, _make, r0

from . import ck
from .models import Adj, Board, Count, Pay, Pn, Po, Supplier, SupMove, Tn

OPEN_PO = ('Đã gửi', 'NCC xác nhận', 'Nhận một phần', 'Hàng ở nhà xe')
ST = {'nhap': 'Đã nhập', 'cho': 'Chờ nhập giá'}
PAY_M = ('Tiền mặt', 'Chuyển khoản')


def _mgr(user):
    if not user.mgr:
        raise ApiError('forbidden', 'Chỉ Chủ / Người nhà', status_code=403)


def _d(v):
    return Decimal(str(v or 0))


def _off(dt):
    d = timezone.localtime(dt).date() if hasattr(dt, 'hour') else dt
    return (d - timezone.localdate()).days


def _dm(dt):
    return timezone.localtime(dt).strftime('%d/%m')


# ---------- đọc ----------
def debts():
    return {r['supplier_id']: r['a'] for r in SupMove.objects.values('supplier_id').annotate(a=Sum('amt'))}


def _paid():
    """Đã trả theo phiếu nhập {no: tiền} và phần trả vào nợ đầu kỳ {sid: tiền} từ phiếu chi."""
    by_no, by_open = {}, {}
    for p in [*Pay.objects.exclude(alloc=[]), *Adj.objects.exclude(alloc=[])]:  # Lát D: phiếu điều chỉnh giảm gạch nợ như trả nợ
        for a in p.alloc:
            if a['no']:
                by_no[a['no']] = by_no.get(a['no'], Z) + _d(a['amt'])
            else:
                by_open[p.supplier_id] = by_open.get(p.supplier_id, Z) + _d(a['amt'])
    return by_no, by_open


def _opening():
    """Nợ chung (không gắn phiếu nhập) theo NCC: nợ đầu kỳ + phiếu điều chỉnh TĂNG (phần giảm đã gạch qua alloc)."""
    return {r['supplier_id']: r['a'] for r in SupMove.objects.filter(Q(kind='dau') | Q(kind='dc', amt__gt=0)).values('supplier_id').annotate(a=Sum('amt'))}


def _sup_front(s, mgr):
    return {'id': s.id, 'name': s.name, 'phone': s.phone, 'phones': ph.of(s), 'term': s.term, 'bank': s.bank if mgr else '',
            'code': s.code, 'alias': s.alias, **({'nodue': True} if s.nodue else {}),  # MH-9C1 · C3: mọi vai trò thấy mã số, tên gợi nhớ, không tính hạn
            **(_sup_more(s) if mgr else {})}


def _adj_front(a):
    return {'no': a.no, 'sid': a.supplier_id, 'off': _off(a.at), 'd': _off(a.d) if a.d else None, 'amt': num(a.amt), 'why': a.why, 'by': a.by.name}


def _rets(skip=None):
    """{pn id: {dòng: SL đã trả NCC}}: phiếu đã giao / hoàn tất (MH-2: chưa giao thì chưa tính); phần NCC không nhận mà mang về kho thì không tính."""
    out = {}
    for t in Tn.objects.filter(st__in=('giao', 'xong')).exclude(pk=skip):
        for x in t.lines:
            m, q = out.setdefault(x.get('pn') or t.pn_id, {}), _d(x['qty'])
            if t.rej == 'kho' and x.get('acc') is not None:
                q = _d(x['acc'])
            m[x['i']] = m.get(x['i'], 0) + q
    return out


def _sup_name(pn):
    return pn.supplier.name if pn.supplier else 'Mua lẻ' + (' · ' + pn.place if pn.place else '')


def _pn_front(pn, paid, rets, mgr):
    d, rt = pn.data, rets.get(pn.id, {})
    ls = []
    for i, x in enumerate(pn.lines):
        o = {k: x.get(k) for k in ('pid', 'vid', 'unit', 'qty', 'price', 'dT', 'dV', 'upd', 'net', 'real', 'ord', 'cd', 'km', 'vr') if x.get(k) is not None}
        o['vid'] = x.get('vid') or None  # nhớ giá NCC (PUR-21): hàng một loại vid null như máy khách (thiếu khoá → không khớp, rơi về giá nhập thực CK 0)
        if rt.get(i):
            o['ret'] = rt[i]
        if not mgr:
            o.update(price=0, dT='%', dV=0)
            o.pop('net', None), o.pop('real', None), o.pop('vr', None)
        ls.append(o)
    o = {'no': pn.no, 'sid': pn.supplier_id, 'place': pn.place, 'off': _off(pn.at), 'inv': pn.inv, 'invD': pn.inv_date or None,
         'st': ST[pn.st], 'by': pn.by.name, 'from': pn.po or None,
         'note': pn.note, 'ph': pn.ph, 'lines': ls,
         'dT': '%', 'dV': 0, 'fee': 0, 'feeTo': 'other', 'feeBy': 'value', 'goods': 0, 'od': 0, 'payable': 0, 'paid': 0}
    if mgr and pn.st == 'nhap':
        o.update({k: d.get(k) for k in ('dT', 'dV', 'fee', 'feeTo', 'feeBy', 'goods', 'od', 'payable')}, paid=num(paid.get(pn.no, Z)))
        if d.get('due'):
            o['dueOff'] = _off(date.fromisoformat(d['due']))
        if d.get('vat'):
            o['vat'] = d['vat']
        if d.get('adj'):  # MH-9C6 phiếu điều chỉnh gắn với phiếu nhập
            o['dcn'] = [{'no': a['no'], 'why': a['why'], 'by': a['by'], 'dn': a['dn'], 'off': _off(datetime.fromisoformat(a['at']))} for a in d['adj']]
    return o


def _q_front(q):
    t = timezone.localdate()
    return {**{k: v for k, v in q.items() if k not in ('at', 'expAt')}, 'off': (date.fromisoformat(q['at']) - t).days,
            'exp': (date.fromisoformat(q['expAt']) - t).days}


def board(key):
    b = Board.objects.filter(pk=key).first()
    return b.value if b else []


def last_buys():
    """M6 giá nhập gần nhất theo hàng / loại (đơn vị nhỏ nhất, đã trừ CK tổng + phí): {pid|vid: {v, d, ncc}}."""
    from catalog.merge import follower
    out, fw = {}, follower()  # Gộp hàng: lần nhập của hàng đã gộp tính cho hàng / loại đích
    for pn in Pn.objects.filter(st='nhap').select_related('supplier').order_by('-at'):
        for x in pn.lines:
            k = '|'.join(fw(x['pid'], x.get('vid') or ''))
            if k not in out and x.get('price') and x.get('rb') is not None:
                out[k] = {'v': x['rb'], 'd': _dm(pn.at), 'ncc': _sup_name(pn)}
    return out


def _sup_more(s):
    kv = (('lim', num(s.lim)), ('ck', num(s.ck)), ('mst', s.mst), ('addr', s.addr), ('contact', s.contact), ('bank2', s.bank2), ('bank3', s.bank3),
          ('note', s.note), ('banks', s.banks), ('mem', s.mem))  # MH-9C2 tài khoản 3 ô · C5 nhớ VAT + CK phiếu
    return {k: v for k, v in kv if v}


def state(user):
    mgr = user.mgr
    paid, popen = _paid() if mgr else ({}, {})
    rets = _rets()
    sups = list(Supplier.objects.filter(arch=False).order_by('name'))
    rc = [_pn_front(p, paid, rets, mgr) for p in Pn.objects.select_related('by').order_by('-at') if mgr or p.st == 'cho']
    po = [{'no': o.no, 'sid': o.supplier_id, 'off': _off(o.at), 'expOff': _off(o.exp), 'st': o.st, 'forDoc': o.for_doc or None, 'recs': o.recs or None,
           'xe': ({k: v for k, v in o.xe.items() if mgr or k not in ('cuoc', 'cuocBy')} or None),  # MH-7: nhân viên không thấy cước
           'lines': [{**x, 'price': x['price'] if mgr else 0} for x in o.lines]} for o in Po.objects.order_by('-at')]
    need = [x if mgr else {k: v for k, v in x.items() if k not in ('price',)} for x in board('need')]
    from sales.models import Customer
    lk = dict(Customer.objects.filter(sup__isnull=False).values_list('sup_id', 'id'))  # DT-1: NCC đồng thời là khách
    sup = [{**_sup_front(s, mgr), **({'cid': lk[s.id]} if s.id in lk else {})} for s in sups]
    out = {'sup': sup, 'rc': rc, 'po': po, 'need': need, 'open': {}, 'credit': {}, 'pc': [], 'tn': [], 'quotes': [], 'lastBuy': {}, **counts(),
           'needLog': board('needlog')[-30:][::-1]}  # MH-10 nhật ký bỏ dòng Cần mua (mới nhất trước)
    if not mgr:  # MH-2: nhân viên gom + đóng gói, không thấy giá
        out['tn'] = [_tn_front(t, False) for t in Tn.objects.filter(st__in=('gom', 'goi')).order_by('-at')]
        return out
    opening = _opening()
    credit = {r['supplier_id']: r['a'] for r in Tn.objects.filter(how='debt').values('supplier_id').annotate(a=Sum('val'))}
    out['open'] = {k: num(v - popen.get(k, Z)) for k, v in opening.items()}
    out['credit'] = {k: num(v) for k, v in credit.items() if k}
    dmap = dict(SupMove.objects.filter(kind__in=('tt', 'tn'), d__isnull=False).values_list('ref', 'd'))  # B7 ngày trên phiếu
    dd = lambda no: {'d': _off(dmap[no])} if no in dmap else {}  # noqa: E731
    # TN-4: al = gạch nợ từng phiếu (in phiếu chi, sổ nợ)
    out['pc'] = [{'no': p.no, 'sid': p.supplier_id, 'off': _off(p.at), **dd(p.no), 'amt': num(p.amt), 'm': p.m, 'why': p.why, 'al': p.alloc}
                 for p in Pay.objects.order_by('-at')]
    out['tn'] = [_tn_front(t, True, dd(t.no)) for t in Tn.objects.select_related('pn').order_by('-at')]
    out['adj'] = [_adj_front(a) for a in Adj.objects.select_related('by').order_by('-at')]
    out['quotes'] = [_q_front(q) for q in board('quotes')]
    out['sug'] = board('sug')  # MH-8C3
    out['lastBuy'] = last_buys()
    out['ck'] = ck.state()  # MH-5
    return out


# ---------- NCC ----------
def save_supplier(d, user, request, create=False):
    name = str(d.get('name') or '').strip()
    if not name:
        raise ApiError('invalid', 'Cần tên NCC', {'field': 'name'})
    s = None if create else Supplier.objects.filter(pk=d.get('id')).first()
    if not create and not s:
        raise ApiError('not_found', 'Không có NCC', status_code=404)
    if not create:
        _mgr(user)  # M2: sửa NCC (tài khoản, hạn trả, hạn mức) chỉ Chủ / Người nhà
    before = None
    if create:
        i = Supplier.objects.count() + 1
        while Supplier.objects.filter(pk=f's{i}').exists():
            i += 1
        s = Supplier(id=f's{i}', by=user.name, code=_next_code())
    else:
        before = {k: str(getattr(s, k)) for k in ('name', 'phone', 'phones', 'bank', 'term', 'lim')}
    s.name = name[:120]
    if 'alias' in d:
        s.alias = str(d.get('alias') or '').strip()[:120]
    if str(d.get('code') or '').strip():
        s.code = _code_ok(d['code'], s)
    ph.take(s, d)  # Lát D: tối đa 3 số (nhãn + tên người); kiểu cũ chỉ phone vẫn nhận
    if user.mgr:  # nhân viên ngoài tạo NCC ở hộp Nhập hàng: chỉ tên + SĐT, Chủ bổ sung sau
        s.bank, s.term = str(d.get('bank') or '').strip()[:160], int(d.get('term') or 30)
        s.lim = dec(d.get('lim'), 'lim', allow_none=True) or None
        # Lát C · hồ sơ NCC 3 nhóm: liên hệ (người liên hệ, địa chỉ, MST) · thanh toán (CK mặc định) · 3 tài khoản
        for k, n in (('contact', 60), ('addr', 200), ('mst', 20), ('bank2', 160), ('bank3', 160), ('note', 300)):
            if k in d:
                setattr(s, k, str(d.get(k) or '').strip()[:n])
        if 'ck' in d:
            s.ck = dec(d.get('ck'), 'ck', allow_none=True)
        if 'banks' in d:
            _banks(s, d.get('banks'))
        if 'nodue' in d:  # MH-9C3: chỉ áp phiếu nhập mới (phiếu cũ giữ hạn đã ghi)
            s.nodue = bool(d.get('nodue'))
    s.save()
    audit(request, 'sup_new' if create else 'sup_edit', s.id, before, {k: str(getattr(s, k)) for k in ('name', 'phone', 'phones', 'bank', 'term', 'lim')})
    d0 = dec(d.get('d0') or 0, 'd0') if create else Z
    if d0:  # Lát D · T-7: NCC tạo ngay trong phiếu nhập kèm nợ đầu kỳ = phiếu điều chỉnh không ngày
        _adj(s, d0, None, 'Nợ đầu kỳ', d.get('d0Appr'), user, request)
    return _sup_front(s, user.mgr)


def _next_code():
    """MH-9C1: mã số NCC kế tiếp NCC001… (lớn nhất đang có + 1)."""
    n = max([int(c[3:]) for c in Supplier.objects.filter(code__istartswith='NCC').values_list('code', flat=True) if c[3:].isdigit()] + [0])
    return f'NCC{n + 1:03d}'


def _code_ok(code, s):
    c = str(code).strip().upper()[:20]
    o = Supplier.objects.filter(code__iexact=c).exclude(pk=s.pk).first()
    if o:
        raise ApiError('invalid', f'Mã số {c} đã có ({o.name})', {'field': 'code'})
    return c


def _banks(s, xs):
    """MH-9C2: tối đa 3 tài khoản {n số, t tên TK, b ngân hàng}; tài khoản mới / sửa số phải đủ 3 ô (tài khoản cũ chỉ có số: không bắt điền lại)."""
    old = {x.get('n') for x in s.banks or [] if not (x.get('t') and x.get('b'))}
    out = []
    for j, x in enumerate((xs if isinstance(xs, list) else [])[:3]):
        n, t, b = (str((x or {}).get(k) or '').strip() for k in ('n', 't', 'b'))
        if not n:
            continue
        if not (t and b) and n not in old:
            raise ApiError('invalid', f'Tài khoản {n}: cần Tên tài khoản và Ngân hàng', {'field': 'banks', 'row': j})
        out.append({'n': n[:40], 't': t[:80].upper(), 'b': b[:60]})
    s.banks = out
    s.bank, s.bank2, s.bank3 = ([' · '.join(y for y in (f"{x['b']} {x['n']}".strip(), x['t']) if y)[:160] for x in out] + ['', '', ''])[:3]


# ---------- phiếu nhập ----------
def _cm(p, cats, var=None):
    """Cách tính vốn: loại (Hồ sơ v3: ov.cm riêng) → hàng → nhóm (lên dần nhóm cha) → cửa hàng (như lib/items.ts cmOf / inherit)."""
    if var is not None and (var.ov or {}).get('cm') in ('bq', 'cd'):
        return var.ov['cm']
    if p.cost_mode in ('bq', 'cd'):
        return p.cost_mode
    return _cat_cm(p.cat_id, cats)


def _cat_cm(cid, cats):
    while cid:
        c = cats.get(cid)
        if not c:
            break
        if (c.cfg or {}).get('cost'):
            return c.cfg['cost']
        cid = c.parent_id
    return setting('shop').get('cost', 'bq')


def _pline(i, x):
    p = Product.objects.filter(pk=x.get('pid')).prefetch_related('vars').first()
    if not p or p.st == 'luu':
        raise ApiError('invalid', 'Hàng không có hoặc đã lưu trữ', {'row': i, 'field': 'pid'})
    if p.svc:
        raise ApiError('invalid', f'{p.name} là dịch vụ: không nhập hàng', {'row': i, 'field': 'pid'})
    vid = x.get('vid') or ''
    var = None
    if p.attrs is not None:
        var = next((v for v in p.vars.all() if v.key == vid), None)
        if not var:
            raise ApiError('invalid', f'{p.name}: không có loại "{vid}"', {'row': i, 'field': 'vid'})
    u = unit_of(p, vid if var else None, x.get('unit'))  # Hồ sơ v3: đơn vị riêng của loại
    if not u:
        raise ApiError('invalid', f'{p.name}: không có đơn vị "{x.get("unit")}"', {'row': i, 'field': 'unit'})
    qty, price, dv = dec(x.get('qty'), 'qty', i), dec(x.get('price') or 0, 'price', i), dec(x.get('dV') or 0, 'dV', i)
    if qty <= 0:
        raise ApiError('invalid', f'{p.name}: số lượng phải lớn hơn 0', {'row': i, 'field': 'qty'})
    dt = '%' if x.get('dT', '%') == '%' else 'đ'
    if dt == '%' and dv > 100:
        raise ApiError('invalid', f'{p.name}: CK dòng quá 100%', {'row': i, 'field': 'dV'})
    ln = {'pid': p.id, 'vid': vid or None, 'unit': u['n'], 'qty': num(qty), 'price': num(price), 'dT': dt, 'dV': num(dv),
          'upd': x.get('upd', True) is not False}
    if x.get('cd'):
        ln['cd'] = True
    if not price and str(x.get('km') or '').strip():  # MH-5: hàng tặng ghi chương trình / ghi chú khuyến mại
        ln['km'] = str(x['km']).strip()[:80]
    if x.get('ord') is not None:
        ln['ord'] = num(dec(x['ord'], 'ord', i))
    if x.get('vr') not in (None, ''):  # MH-9C4 VAT từng dòng (%)
        ln['vr'] = num(_pct(x['vr'], 'vr', i))
    if p.cb and (not p.cb.get('pack') or x.get('ra')):  # HH-5a: rã lẻ khi nhập (bộ bán kèm luôn rã) → kho + vốn vào thành phần
        ln['ra'] = True
    return p, var, unit_need(p, vid if var else None, u['n'], i), ln  # Lát V: 1 kg = ? m theo loại


def _pct(v, f, i=None):
    x = dec(v or 0, f, i)
    if x > 100:
        raise ApiError('invalid', 'VAT quá 100%', {'field': f, **({'row': i} if i is not None else {})})
    return x


def _vat(d):
    """MH-9C4 {m hd | dong, r} | None: VAT cả HĐ (một %) hoặc từng dòng (% ở dòng)."""
    v = d.get('vat')
    if not isinstance(v, dict) or v.get('m') not in ('hd', 'dong'):
        return None
    return {'m': v['m'], 'r': _pct(v.get('r'), 'vat') if v['m'] == 'hd' else Z}


def calc(d, rows):
    """= lib/pur.ts calc. rows [(p, var, f, line)] → (từng dòng, tiền hàng, CK tổng, phải trả).
    MH-9C4: VAT tính trên giá trị dòng sau CK phiếu (chia CK phiếu theo giá trị), cộng vào giá nhập thực và phải trả; r['vat'] từng dòng."""
    sm, cats = stock_map(), {c.id: c for c in Category.objects.all()}
    out = []
    for p, var, f, ln in rows:
        price, dv, qty = _d(ln['price']), _d(ln['dV']), _d(ln['qty'])
        net = r0(price * (1 - dv / 100) if ln['dT'] == '%' else max(Z, price - dv))
        bq = _cm(p, cats, var) == 'bq'
        out.append({'net': net, 'amt': r0(net * qty), 'qb': qty * f, 'bq': bq, 'fixed': ln.get('cd') or not bq,
                    'old': (var.cost if var else p.cost_fix) or Z, 'st': max(Z, sm.get((p.id, var.key if var else ''), Z))})
    goods, tq = sum((r['amt'] for r in out), Z), sum((r['qb'] for r in out), Z)
    dv, fee = _d(d.get('dV')), dec(d.get('fee') or 0, 'fee')
    od = r0(goods * dv / 100 if d.get('dT', '%') == '%' else min(goods, dv))
    by_qty, vt = d.get('feeBy') == 'qty', _vat(d)
    for (_p, _v, _f, ln), r in zip(rows, out, strict=True):
        sh = (r['qb'] / tq if tq else Z) if by_qty else (r['amt'] / goods if goods else Z)
        r['real'] = r['amt'] - od * sh + fee * sh
        r['vat'] = (r['amt'] - od * (r['amt'] / goods if goods else Z)) * (_d(ln.get('vr')) if vt['m'] == 'dong' else vt['r']) / 100 if vt else Z
        r['real'] += r['vat']
        r['rb'] = r['real'] / r['qb'] if r['qb'] else Z
        r['ru'] = r['real'] / _d(ln['qty'])
        if not ln['upd'] or not _d(ln['price']):
            r['neu'] = r['old']
        elif r['fixed']:
            r['neu'] = r['rb']
        else:
            r['neu'] = (r['old'] * r['st'] + r['rb'] * r['qb']) / ((r['st'] + r['qb']) or 1)
    return out, goods, od, fee, goods - od + (fee if d.get('feeTo') == 'ncc' else Z) + r0(sum((r['vat'] for r in out), Z))


@transaction.atomic
def receive(d, user, request):
    """POST phiếu nhập (= Draft lib/pur.ts + uid). Nhân viên ngoài: phiếu Chờ nhập giá (chỉ SL). Chủ / Người nhà: nhập kho;
    d.no = phiếu Chờ nhập giá đang xác nhận."""
    uid = str(d.get('uid') or '')[:40]
    if not uid:
        raise ApiError('invalid', 'Thiếu mã chống gửi trùng (uid)')
    old = Pn.objects.filter(uid=uid).first()
    if old:  # gửi lại do mạng chập chờn: trả phiếu đã lưu
        return _result(old, user, [])
    pend = None
    if d.get('no'):
        _mgr(user)
        pend = Pn.objects.select_for_update().filter(no=d['no']).first()
        if not pend or pend.st != 'cho':
            raise ApiError('invalid', 'Phiếu không còn chờ nhập giá')
    sp = Supplier.objects.filter(pk=d.get('sid')).first() if d.get('sid') else None
    if d.get('sid') and not sp:
        raise ApiError('invalid', 'Không có NCC', {'field': 'sid'})
    if not sp and not d.get('noSup'):
        raise ApiError('invalid', 'Chọn nhà cung cấp hoặc "Không chọn NCC · mua lẻ"', {'field': 'sid'})
    rows = [_pline(i, x) for i, x in enumerate(d.get('lines') or [])]
    if not rows:
        raise ApiError('invalid', 'Phiếu chưa có hàng')
    po = None
    fr = d.get('from') or (pend.po if pend else '')  # MH-7: xác nhận phiếu chờ nhập giá vẫn cộng "đã nhận" vào đơn mua của phiếu
    if fr:
        po = Po.objects.select_for_update().filter(no=fr).first()
        if not po or po.st not in OPEN_PO:
            raise ApiError('invalid', f'Đơn mua {fr} không còn mở')
    head = {'supplier': sp, 'place': '' if sp else str(d.get('place') or '')[:120], 'inv': str(d.get('inv') or '')[:40],
            'inv_date': str(d.get('invD') or '')[:10],
            'po': po.no if po else '', 'note': str(d.get('note') or '')[:300], 'ph': min(3, int(d.get('ph') or 0))}
    if user.mgr:  # B7: ngày HĐ của NCC = ngày chứng từ của phiếu nhập (nợ, hạn trả theo ngày này)
        head['inv_date'] = doc_date(d.get('invD'), user, d.get('dAppr'), 'Ngày HĐ').isoformat()
    if not user.mgr:  # M2 · PUR-10: chỉ số lượng, chưa cộng kho
        ls = [{**ln, 'price': 0, 'dT': '%', 'dV': 0} for _, _, _, ln in rows]
        pn = _make(Pn, 'PN', uid=uid, st='cho', lines=ls, by=user, **head)
        if po and po.xe:  # MH-7: đã lấy ở nhà xe, hết nhắc; cước điền khi Chủ / Người nhà nhập giá
            po.xe = {**po.xe, 'lay': True}
            po.save(update_fields=['xe'])
        audit(request, 'pn_submit', pn.no, None, {'lines': len(ls)})
        return _result(pn, user, [])
    out, goods, od, fee, payable = calc(d, rows)
    pay = payable if not sp else dec(d.get('pay') or 0, 'pay')  # PUR-14 mua lẻ: trả đủ ngay, không ghi nợ
    if pay > payable:
        raise ApiError('invalid', 'Trả ngay lớn hơn số phải trả', {'field': 'pay'})
    m = d.get('payM') if d.get('payM') in PAY_M else 'Tiền mặt'
    lines = [{**ln, 'net': num(r['net']), 'real': num(r0(r['ru'])), 'rb': float(round(r['rb'], 2)),
              **({'kids': [{'pid': c.id, 'vid': v.key if v else '', 'base': num(b)} for c, v, b, _ in combo.kids(p)]} if ln.get('ra') else {})}
             for (p, _, _, ln), r in zip(rows, out, strict=True)]
    data = {'dT': '%' if d.get('dT', '%') == '%' else 'đ', 'dV': num(_d(d.get('dV'))), 'fee': num(fee), 'feeTo': 'ncc' if d.get('feeTo') == 'ncc' else 'other',
            'feeBy': 'qty' if d.get('feeBy') == 'qty' else 'value', 'goods': num(goods), 'od': num(od), 'payable': num(payable)}
    vt = _vat(d)
    if vt:
        data['vat'] = {'m': vt['m'], 'r': num(vt['r']), 'amt': num(r0(sum((r['vat'] for r in out), Z)))}
    if sp and not sp.nodue:  # MH-9C3 NCC không tính hạn: vẫn ghi nợ, phiếu không có hạn
        data['due'] = (date.fromisoformat(head['inv_date']) + timedelta(days=sp.term)).isoformat()  # C-1: hạn từ ngày HĐ NCC
    if sp:  # MH-9C5 nhớ theo NCC: VAT (cách tính + %) và CK cả phiếu của lần nhập này
        sp.mem = {'vat': {'m': vt['m'], 'r': num(vt['r'])} if vt else None, 'dT': data['dT'], 'dV': data['dV']}
        sp.save(update_fields=['mem'])
    if pend:
        for k, v in head.items():
            setattr(pend, k, v)
        pend.uid, pend.st, pend.lines, pend.data, pend.by = uid, 'nhap', lines, data, user
        pend.save()
        pn = pend
    else:
        pn = _make(Pn, 'PN', uid=uid, st='nhap', lines=lines, data=data, by=user, **head)
    name = _sup_name(pn)
    doc = StockDoc.objects.create(no=pn.no, kind='nh', why=f'Nhập hàng · {name}', by=user)
    cats = {c.id: c for c in Category.objects.all()}
    sm = stock_map()
    for (p, var, _f, ln), r in zip(rows, out, strict=True):
        if ln.get('ra'):  # HH-5a: giá thực 1 bộ chia cho thành phần theo tỉ lệ vốn (chưa có vốn: giá lẻ)
            for c, v, b, unit in combo.alloc(p, r['rb']):
                if ln['upd'] and _d(ln['price']):
                    combo.bq(c, v, b * r['qb'], unit, sm, user, f'Phiếu nhập {pn.no} (rã {p.name})')
                StockMove.objects.create(doc=doc, product=c, variant=v, qty=b * r['qb'], note=f'nhập rã lẻ {p.name}'[:120])
            continue
        StockMove.objects.create(doc=doc, product=p, variant=var, qty=r['qb'])
        if ln['upd'] and _d(ln['price']):  # PUR-15: vốn một chỗ (variant.cost / cost_fix), ghi nhật ký vốn như sửa tay
            new, tgt = r0(r['neu']), var or p
            o = tgt.cost if var else tgt.cost_fix
            if o != new:
                if var:
                    var.cost = new
                    var.save(update_fields=['cost'])
                else:
                    p.cost_fix = new
                    p.save(update_fields=['cost_fix'])
                CostLog.objects.create(product=p, key=var.key if var else '', o=o, v=new, by=user, src=f'Phiếu nhập {pn.no}')
            if ln.get('cd') and r['bq']:  # PUR-18 BQ → CĐ khi lưu
                p.cost_mode = '' if _cat_cm(p.cat_id, cats) == 'cd' else 'cd'
                p.save(update_fields=['cost_mode'])
    if pay > 0:
        why = (f'Trả NCC · {pn.no}' if sp else f'{name} · {pn.no}')[:160]
        pc = _make(Pay, 'PC', supplier=sp, amt=pay, m=m, why=why, alloc=[{'no': pn.no, 'amt': num(pay)}], by=user)
        cash(pc.no, 'ncc', acc_of(m), -pay, 'Trả NCC' if sp else 'Mua lẻ', user, sp.name if sp else name)
    if fee > 0 and data['feeTo'] == 'other':
        fc = _make(Pay, 'PC', supplier=None, amt=fee, m='Tiền mặt', why=f'Phí vận chuyển nhập · {pn.no}', by=user)
        cash(fc.no, 'ncc', 'tm', -fee, 'Phí vận chuyển nhập', user, note=pn.no)
    if sp:
        SupMove.objects.create(supplier=sp, kind='pn', ref=pn.no, amt=payable, d=date.fromisoformat(head['inv_date']), by=user)
        if pay > 0:
            SupMove.objects.create(supplier=sp, kind='tt', ref=pc.no, amt=-pay, d=timezone.localdate(), by=user)
    if po:
        for pl in po.lines:
            got = sum((_d(ln['qty']) for _, _, _, ln in rows if (ln['pid'], ln['vid'], ln['unit']) == (pl['pid'], pl.get('vid'), pl['unit'])), Z)
            pl['rec'] = num(_d(pl['rec']) + got)
        done = all(_d(x['rec']) >= _d(x['qty']) for x in po.lines)
        po.st = 'Hoàn tất' if done else 'Nhận một phần' if d.get('short', 'open') == 'open' else 'Hoàn tất (thiếu)'
        po.recs, po.xe = [*po.recs, pn.no], {}
        po.save(update_fields=['lines', 'st', 'recs', 'xe'])
    got = {(ln['pid'], ln['vid']) for _, _, _, ln in rows}
    need = board('need')
    if any((x['pid'], x.get('vid')) in got for x in need):
        Board.objects.update_or_create(pk='need', defaults={'value': [x for x in need if (x['pid'], x.get('vid')) not in got]})
    audit(request, 'pn', pn.no, None, {'sid': sp and sp.id, 'payable': num(payable), 'pay': num(pay), 'lines': len(rows), 'po': head['po']})
    return _result(pn, user, [p for p, _, _, _ in rows])


@transaction.atomic
def pn_adjust(no, d, user, request):
    """MH-9C6 POST purchase/receipts/<no>/dcn {lines [{i, qty?, price?, dT?, dV?, vr?}], why, appr}: phiếu điều chỉnh ĐCN… gắn với phiếu nhập NCC.
    Không sửa đè phiếu gốc: dòng gốc giữ ở data.org, mỗi lần điều chỉnh ghi data.adj; pn.lines = số đang hiệu lực (trả NCC, giá nhập gần nhất theo số này).
    Tồn ± chênh SL (giảm quá tồn hiện có → chặn) · vốn tính lại (CĐ = giá nhập thực mới; BQ = (vốn × tồn + chênh giá trị) / (tồn + chênh SL)) ·
    công nợ NCC ± chênh phải trả (SupMove dn). Lý do bắt buộc; Chủ làm thẳng, Người nhà cần PIN Chủ, nhân viên bị chặn."""
    _mgr(user)
    pn = Pn.objects.select_for_update().filter(no=no).first()
    if not pn or pn.st != 'nhap':
        raise ApiError('invalid', 'Chỉ điều chỉnh phiếu đã nhập kho')
    if not pn.supplier_id:
        raise ApiError('invalid', 'Phiếu mua lẻ không có công nợ NCC: sửa tồn bằng kiểm kho, tiền bằng phiếu chi')
    why = str(d.get('why') or '').strip()[:200]
    if not why:
        raise ApiError('invalid', 'Điều chỉnh phiếu nhập: cần lý do', {'field': 'why'})
    ch = {}
    for x in d.get('lines') or []:
        i = x.get('i') if isinstance(x, dict) else None
        if not isinstance(i, int) or not 0 <= i < len(pn.lines):
            raise ApiError('invalid', 'Dòng điều chỉnh không có trong phiếu')
        ch[i] = x
    new = []
    for i, ln in enumerate(pn.lines):
        x = ch.get(i, {})
        if x and ln.get('ra'):
            raise ApiError('invalid', 'Dòng rã lẻ khi nhập: điều chỉnh bằng Trả NCC / kiểm kho', {'row': i})
        keep = {k: v for k, v in ln.items() if k not in ('net', 'real', 'rb', 'kids')}
        new.append({**keep, **{k: x[k] for k in ('qty', 'price', 'dT', 'dV', 'vr') if k in x}})
    rows = [_pline(i, x) for i, x in enumerate(new)]
    out, goods, od, _fee, payable = calc(pn.data, rows)
    by = use_appr(d.get('appr'), user, f'Điều chỉnh phiếu nhập {pn.no}', chu=True)
    a_no = next_no('ĐCN', StockDoc)  # lỗi phía sau → cả giao dịch (kể cả số) quay lại
    sm, cats, moves, chs = stock_map(), {c.id: c for c in Category.objects.all()}, [], []
    for i, ((p, var, f, ln), r) in enumerate(zip(rows, out, strict=True)):
        o = pn.lines[i]
        qb0 = _d(o['qty']) * f
        dq, dv = r['qb'] - qb0, r['real'] - _d(o.get('rb')) * qb0
        if not dq and abs(dv) < 1:
            continue
        st = max(Z, sm.get((p.id, var.key if var else ''), Z))
        if dq < 0 and st + dq < 0:
            raise ApiError('invalid', f'{p.name}: giảm {num(-dq)} quá tồn hiện có ({num(st)})', {'row': i, 'field': 'qty'})
        chs.append({'i': i, 'q': [o['qty'], ln['qty']], 'p': [o['price'], ln['price']], 'd': [o.get('dV'), ln['dV']]})
        if dq:
            moves.append((p, var, dq))
        if ln['upd'] and _d(ln['price']):
            tgt = var or p
            c0 = (tgt.cost if var else tgt.cost_fix) or Z
            fixed = ln.get('cd') or _cm(p, cats, var) != 'bq'
            c1 = r0(r['rb']) if fixed else (r0((c0 * st + dv) / (st + dq)) if st + dq > 0 else c0)
            if c1 != c0:
                if var:
                    var.cost = c1
                    var.save(update_fields=['cost'])
                else:
                    p.cost_fix = c1
                    p.save(update_fields=['cost_fix'])
                CostLog.objects.create(product=p, key=var.key if var else '', o=c0, v=c1, by=user, src=f'{a_no} điều chỉnh {pn.no}')
    if not chs:
        raise ApiError('invalid', 'Không có dòng nào thay đổi')
    dn = payable - _d(pn.data.get('payable'))
    if moves:
        doc = StockDoc.objects.create(no=a_no, kind='dc', why=f'Điều chỉnh phiếu nhập {pn.no} · {why}'[:200], by=user)
        for p, var, q in moves:
            StockMove.objects.create(doc=doc, product=p, variant=var, qty=q)
    if dn:
        SupMove.objects.create(supplier_id=pn.supplier_id, kind='dn', ref=a_no, amt=dn, d=timezone.localdate(), by=user)
    data = {**pn.data, 'goods': num(goods), 'od': num(od), 'payable': num(payable)}
    data.setdefault('org', pn.lines)
    if data.get('vat'):
        data['vat'] = {**data['vat'], 'amt': num(r0(sum((r['vat'] for r in out), Z)))}
    data['adj'] = [*data.get('adj', []), {'no': a_no, 'why': why, 'by': user.name, 'appr': by.name if by != user else '', 'at': timezone.now().isoformat(),
                                          'dn': num(dn), 'ch': chs}]
    pn.lines = [{**ln, 'net': num(r['net']), 'real': num(r0(r['ru'])), 'rb': float(round(r['rb'], 2)), **({'kids': o['kids']} if o.get('kids') else {})}
                for (_p, _v, _f, ln), r, o in zip(rows, out, pn.lines, strict=True)]
    pn.data = data
    pn.save(update_fields=['lines', 'data'])
    audit(request, 'pn_dcn', a_no, {'payable': num(payable - dn)},
          {'pn': pn.no, 'why': why, 'dn': num(dn), 'lines': chs, 'appr': by.name if by != user else ''})
    return {'no': a_no, 'pn': pn.no, 'dn': num(dn), 'pur': state(user), 'prods': _prods([p for p, _, _ in moves] + [p for p, _, _, _ in rows])}


def _prods(ps):
    from catalog.services import hh6_ex
    sm, ex = stock_map(), hh6_ex(True)  # L2: ngày nhập NCC mới → xếp "Mới nhập NCC" đúng ngay
    return [to_front(Product.objects.prefetch_related('vars').get(pk=p.id), True, sm, None, ex) for p in {p.id: p for p in ps}.values()]


def _result(pn, user, ps):
    return {'no': pn.no, 'pur': state(user), 'prods': _prods(ps) if user.mgr else []}


# ---------- trả nợ, trả hàng, gán NCC ----------
def _alloc(sp, amt):
    """Gạch amt vào nợ chung (đầu kỳ, điều chỉnh tăng) rồi phiếu nhập cũ trước; trả (alloc, phần thừa)."""
    paid, popen = _paid()
    left, alloc = amt, []
    o = min(max(Z, _opening().get(sp.id, Z) - popen.get(sp.id, Z)), left)
    if o > 0:
        alloc.append({'no': '', 'amt': num(o)})
        left -= o
    for pn in Pn.objects.filter(supplier=sp, st='nhap').order_by('at'):
        if left <= 0:
            break
        y = min(_d(pn.data.get('payable')) - paid.get(pn.no, Z), left)
        if y > 0:
            alloc.append({'no': pn.no, 'amt': num(y)})
            left -= y
    return alloc, left


def _adj(sp, amt, d, why, appr, user, request, dau=False, ok=None):
    """Lát D · D-2 ghi phiếu điều chỉnh nợ NCC. Chủ ghi ngay; Người nhà cần mã duyệt PIN Chủ; nhân viên ngoài bị chặn.
    Lý do bắt buộc; ngày không sau hôm nay (dau / d None = nợ đầu kỳ, không ngày); nợ sau điều chỉnh không âm."""
    _mgr(user)
    why = str(why or '').strip()[:200]
    if not why:
        raise ApiError('invalid', 'Điều chỉnh nợ: cần lý do', {'field': 'why'})
    if not amt:
        raise ApiError('invalid', 'Điều chỉnh nợ: số tiền bằng 0', {'field': 'amt'})
    by = ok or use_appr(appr, user, f'Điều chỉnh nợ NCC {sp.name}', chu=True)  # ok: người duyệt sẵn (DT-1 cấn trừ: một mã duyệt cho hai phiếu)
    dd = None if dau or d is None else doc_date(d, by, None, 'Ngày phiếu điều chỉnh')  # đã có duyệt Chủ: không hỏi lại khi lùi ngày
    owe = debts().get(sp.id, Z)
    if owe + amt < 0:
        raise ApiError('invalid', f'Nợ sau điều chỉnh không được âm (đang nợ {num(owe):,}đ)'.replace(',', '.'), {'field': 'amt', 'owe': num(owe)})
    alloc = _alloc(sp, -amt)[0] if amt < 0 else []
    a = _make(Adj, 'DC', supplier=sp, amt=amt, d=dd, why=why, alloc=alloc, appr={'by': by.name} if by != user else {}, by=user)
    SupMove.objects.create(supplier=sp, kind='dc', ref=a.no, amt=amt, d=dd, by=user)
    audit(request, 'sup_adj', a.no, {'debt': num(owe)}, {'sid': sp.id, 'amt': num(amt), 'd': dd.isoformat() if dd else None, 'why': why, 'alloc': alloc,
                                                         'appr': a.appr.get('by')})
    return a


@transaction.atomic
def adj_debt(d, user, request):
    """POST purchase/adjs {sid, amt (± đ), d (yyyy-mm-dd) | dau: true, why, appr}."""
    _mgr(user)
    sp = Supplier.objects.select_for_update().filter(pk=d.get('sid')).first()
    if not sp:
        raise ApiError('invalid', 'Chọn NCC', {'field': 'sid'})
    a = _adj(sp, dec(d.get('amt'), 'amt', min0=False), d.get('d') or (None if d.get('dau') else ''), d.get('why'), d.get('appr'), user, request,
             dau=bool(d.get('dau')))
    return {'dc': _adj_front(a), 'pur': state(user)}


def _alloc_docs(sp, docs):
    """Trả nợ theo phiếu (TN-1): docs = [{no: số phiếu | '' (nợ chung: đầu kỳ, điều chỉnh tăng), amt}].
    Mỗi phiếu: đúng NCC, đã nhập, không trùng, 0 < amt ≤ còn nợ (P-1 trả một phần được · P-2 không trả quá)."""
    if not isinstance(docs, list) or not docs or len(docs) > 200:
        raise ApiError('invalid', 'Chọn ít nhất một phiếu cần trả', {'field': 'docs'})
    paid, popen = _paid()
    seen, alloc = set(), []
    for x in docs:
        no = str((x or {}).get('no') or '') if isinstance(x, dict) else None
        if no is None or no in seen:
            raise ApiError('invalid', 'Danh sách phiếu trả sai dạng hoặc trùng phiếu', {'field': 'docs'})
        seen.add(no)
        amt = dec(x.get('amt'), 'amt')
        if no:
            pn = Pn.objects.filter(no=no).first()
            if not pn or pn.supplier_id != sp.id or pn.st != 'nhap':
                raise ApiError('invalid', f'{no}: không phải phiếu nhập đã nhập kho của {sp.name}', {'field': 'docs', 'no': no})
            left = _d(pn.data.get('payable')) - paid.get(no, Z)
        else:
            left = max(Z, _opening().get(sp.id, Z) - popen.get(sp.id, Z))
        name = no or 'Nợ chung'
        if amt <= 0 or amt > left:
            msg = f'{name}: còn nợ {num(left):,}đ, trả từ 1đ đến số còn nợ'.replace(',', '.')
            raise ApiError('invalid', msg, {'field': 'docs', 'no': no, 'left': num(left)})
        alloc.append({'no': no, 'amt': num(amt)})
    return alloc


@transaction.atomic
def pay_debt(d, user, request):
    """PUR-08 trả nợ NCC: gạch nợ đầu kỳ rồi phiếu nhập cũ trước (như lib/pur.ts payDebt).
    TN-1 (2026-10-25): có docs = trả theo phiếu nhập, gạch đúng các phiếu đã chọn (amt = tổng)."""
    _mgr(user)
    sp = Supplier.objects.select_for_update().filter(pk=d.get('sid')).first()
    if not sp:
        raise ApiError('invalid', 'Chọn NCC', {'field': 'sid'})
    m = d.get('m') if d.get('m') in PAY_M else 'Tiền mặt'
    dd = doc_date(d.get('d'), user, d.get('dAppr'), 'Ngày phiếu chi')
    owe = debts().get(sp.id, Z)
    if d.get('docs') is not None:
        alloc, left = _alloc_docs(sp, d['docs']), Z
        amt = sum((_d(a['amt']) for a in alloc), Z)
        why = 'Trả nợ NCC theo phiếu: ' + ', '.join(a['no'] or 'nợ chung' for a in alloc)
    else:
        amt, why = dec(d.get('amt'), 'amt'), 'Trả nợ NCC'
        if amt <= 0 or amt > owe:
            raise ApiError('invalid', 'Số tiền không hợp lệ (tối đa bằng số nợ)', {'field': 'amt', 'owe': num(owe)})
        alloc, left = _alloc(sp, amt)
    pc = _make(Pay, 'PC', supplier=sp, amt=amt - left, m=m, why=why[:200], alloc=alloc, by=user)
    SupMove.objects.create(supplier=sp, kind='tt', ref=pc.no, amt=-pc.amt, d=dd, by=user)
    cash(pc.no, 'ncc', acc_of(m), -pc.amt, 'Trả nợ NCC', user, sp.name)
    audit(request, 'sup_pay', pc.no, {'debt': num(owe)}, {'sid': sp.id, 'amt': num(pc.amt), 'alloc': alloc, 'byDoc': d.get('docs') is not None})
    return {'pc': {'no': pc.no, 'sid': sp.id, 'off': 0, 'd': _off(dd), 'amt': num(pc.amt), 'm': m, 'why': pc.why, 'al': alloc}, 'pur': state(user)}


@transaction.atomic
def return_to(d, user, request):
    """PUR-09 trả hàng NCC theo giá nhập thực phiếu gốc; how debt = trừ nợ NCC, cash = NCC hoàn tiền (mua lẻ luôn cash). Trừ kho ngay."""
    _mgr(user)
    pn = Pn.objects.select_for_update(of=('self',)).filter(no=d.get('no'), st='nhap').select_related('supplier').first()
    if not pn:
        raise ApiError('invalid', 'Không có phiếu nhập', {'field': 'no'})
    done, lines, val, ps = _rets().get(pn.id, {}), [], Z, []
    for i, q in enumerate(d.get('qtys') or []):
        q = dec(q or 0, 'qty', i)
        if not q:
            continue
        if i >= len(pn.lines):
            raise ApiError('invalid', 'Dòng trả không có trong phiếu nhập')
        ln = pn.lines[i]
        left = _d(ln['qty']) - _d(done.get(i, 0))
        if q > left:
            raise ApiError('invalid', f'Dòng {i + 1}: trả tối đa {num(left)} {ln["unit"]}', {'row': i})
        pr = r0(_d(ln.get('real') or ln.get('net') or ln.get('price')))
        val += q * pr
        lines.append({'i': i, 'pid': ln['pid'], 'vid': ln.get('vid'), 'unit': ln['unit'], 'qty': num(q), 'price': num(pr)})
    if not lines:
        raise ApiError('invalid', 'Chưa nhập số lượng trả')
    how = 'debt' if d.get('how') == 'debt' and pn.supplier else 'cash'
    dd = doc_date(d.get('d'), user, d.get('dAppr'), 'Ngày phiếu trả')
    tn = _make(Tn, 'TN', pn=pn, supplier=pn.supplier, how=how, why=str(d.get('why') or 'Hàng lỗi')[:120], lines=lines, val=val, by=user,
               st='xong', src=pn.no, st_at=timezone.now(), log=[_tlog('xong', user, now=1)])
    doc = StockDoc.objects.create(no=tn.no, kind='tn', why=f'Trả NCC · {pn.no}', by=user)
    for x in lines:
        p = Product.objects.prefetch_related('vars').get(pk=x['pid'])
        kids = pn.lines[x['i']].get('kids')
        if kids:  # HH-5a dòng đã rã lẻ khi nhập: trả thành phần (theo bản chụp lúc nhập)
            for k in kids:
                c = Product.objects.prefetch_related('vars').get(pk=k['pid'])
                StockMove.objects.create(doc=doc, product=c, variant=next((v for v in c.vars.all() if v.key == k['vid']), None) if k['vid'] else None,
                                         qty=-_d(x['qty']) * _d(k['base']), note=f'trả NCC rã từ {p.name}'[:120])
                ps.append(c)
            continue
        var = next((v for v in p.vars.all() if v.key == x['vid']), None) if x['vid'] else None
        f = unit_need(p, x['vid'], x['unit'])
        StockMove.objects.create(doc=doc, product=p, variant=var, qty=-_d(x['qty']) * f)
        ps.append(p)
    if how == 'debt':
        SupMove.objects.create(supplier=pn.supplier, kind='tn', ref=tn.no, amt=-val, d=dd, by=user)
    else:  # NCC hoàn tiền mặt
        cash(tn.no, 'ncc', 'tm', val, 'NCC hoàn tiền trả hàng', user, _sup_name(pn))
    audit(request, 'sup_return', tn.no, None, {'pn': pn.no, 'val': num(val), 'how': how})
    return {'tn': _tn_front(tn, True), 'pur': state(user), 'prods': _prods(ps)}


@transaction.atomic
def assign(no, d, user, request):
    """PUR-14 gán NCC cho phiếu mua lẻ: chỉ đổi NCC (vào lịch sử hàng từng mua), không đổi số liệu, không ghi nợ."""
    _mgr(user)
    pn = Pn.objects.select_for_update().filter(no=no, st='nhap', supplier__isnull=True).first()
    sp = Supplier.objects.filter(pk=d.get('sid')).first()
    if not pn or not sp:
        raise ApiError('invalid', 'Chỉ gán NCC cho phiếu mua lẻ đã nhập')
    pn.supplier, pn.place = sp, ''
    pn.save(update_fields=['supplier', 'place'])
    audit(request, 'pn_assign', no, None, {'sid': sp.id})
    return {'pur': state(user)}


# ---------- đơn mua, Cần mua, báo giá ----------
@transaction.atomic
def orders(d, user, request):
    """SRC-09 lập đơn mua từ Cần mua: orders [{sid, expOff, forDoc?, lines [{pid, vid, unit, qty, price}]}], need = danh sách Cần mua còn lại."""
    _mgr(user)
    nos = []
    for o in d.get('orders') or []:
        sp = Supplier.objects.filter(pk=o.get('sid')).first()
        if not sp:
            raise ApiError('invalid', 'Không có NCC', {'field': 'sid'})
        ls = []
        for i, x in enumerate(o.get('lines') or []):
            ln = _pline(i, x)[3]
            ls.append({**ln, 'rec': 0, 'price': num(dec(x.get('price') or 0, 'price', i))})
        if not ls:
            raise ApiError('invalid', 'Đơn mua chưa có hàng')
        po = _make(Po, 'DM', supplier=sp, exp=timezone.localdate() + timedelta(days=int(o.get('expOff') or 3)), for_doc=str(o.get('forDoc') or '')[:20],
                   lines=[{k: ln[k] for k in ('pid', 'vid', 'unit', 'qty', 'rec', 'price')} for ln in ls], by=user)
        nos.append(po.no)
        audit(request, 'po', po.no, None, {'sid': sp.id, 'lines': len(ls)})
    if 'need' in d:
        put_board('need', d['need'], user, request)
    return {'nos': nos, 'pur': state(user)}


def po_status(no, d, user, request):
    _mgr(user)
    po = Po.objects.filter(no=no).first()
    st = d.get('st')
    if not po or po.st not in OPEN_PO or st not in ('NCC xác nhận', 'Đã huỷ') or (st == 'Đã huỷ' and po.st == 'Nhận một phần') or po.xe:
        raise ApiError('invalid', 'Không đổi được trạng thái đơn mua')
    before, po.st = po.st, st
    po.save(update_fields=['st'])
    audit(request, 'po_st', no, {'st': before}, {'st': st})
    return {'pur': state(user)}


@transaction.atomic
def po_xe(no, d, user, request):
    """MH-7 NCC đã gửi nhà xe: {xe, d, k, bn, cuoc, cuocBy} · {off: 1} bỏ gửi xe (về trạng thái trước) ·
    no = 'moi' + {sid}: hàng gửi không theo đơn → đơn mua rỗng để theo dõi. Chỉ Chủ / Người nhà. Cước trả khi nhận hàng (phí xe/người khác → phiếu chi)."""
    from sales.models import Driver
    _mgr(user)
    if no == 'moi':
        sp = Supplier.objects.filter(pk=d.get('sid'), arch=False).first()
        if not sp:
            raise ApiError('invalid', 'Chọn NCC', {'field': 'sid'})
        po = _make(Po, 'DM', supplier=sp, exp=timezone.localdate(), lines=[], by=user)
    else:
        po = Po.objects.select_for_update().filter(no=no).first()
        if not po or po.st not in OPEN_PO:
            raise ApiError('invalid', 'Đơn mua không còn mở')
    before = po.xe
    if d.get('off'):
        if not po.xe:
            raise ApiError('invalid', 'Đơn chưa ghi gửi xe')
        po.st, po.xe = po.xe.get('prev') or 'Đã gửi', {}
    else:
        x = Driver.objects.filter(pk=str(d.get('xe') or '').removeprefix('x:') or 0, arch=False).exclude(kind__in=('nv', 'th')).first()
        if not x:
            raise ApiError('invalid', 'Chọn nhà xe', {'field': 'xe'})
        k, cuoc = int(dec(d.get('k') or 1, 'k')), dec(d.get('cuoc') or 0, 'cuoc')
        if k < 1:
            raise ApiError('invalid', 'Số kiện ≥ 1', {'field': 'k'})
        if cuoc < 0:
            raise ApiError('invalid', 'Cước không âm', {'field': 'cuoc'})
        try:
            dd = date.fromisoformat(str(d.get('d') or timezone.localdate()))
        except ValueError:
            raise ApiError('invalid', 'Ngày gửi không đúng', {'field': 'd'}) from None
        if dd > timezone.localdate():
            raise ApiError('invalid', 'Ngày gửi sau hôm nay', {'field': 'd'})
        po.xe = {'xe': x.id, 'xeName': x.name, 'xePhone': x.phone, 'ben': x.ben, 'd': dd.isoformat(), 'k': k, 'bn': str(d.get('bn') or '').strip()[:60],
                 'cuoc': num(cuoc), 'cuocBy': 'ncc' if d.get('cuocBy') == 'ncc' else 'ch', 'prev': po.xe.get('prev') or po.st}
        po.st = 'Hàng ở nhà xe'
    po.save(update_fields=['xe', 'st'])
    audit(request, 'po_xe', po.no, before or None, po.xe or None)
    return {'no': po.no, 'pur': state(user)}


NEED_KEYS = ('pid', 'vid', 'qty', 'src', 'asks', 'by', 'note', 'sid', 'price', 'buy', 'sig', 'typed')  # sig: dấu tồn lúc Báo hết ở POS (POS đợt 24/10)


def _typed(t):
    """MH-4 (\"đồng ý MH-C4\"): mốc tồn đã gõ ở Cần mua {v, at} — máy khác cũng thấy tồn đổi sau lúc gõ. Sai dạng → bỏ."""
    try:
        return {'v': num(dec(t['v'], 'typed')), 'at': str(t['at'])[:25]} if isinstance(t, dict) and t.get('at') else None
    except (ApiError, KeyError):
        return None


SUG_KEYS = ('k', 'pid', 'vid', 'nm', 'oc', 'nc', 'ob', 'nb', 'nbm', 'gs', 'st', 'below', 'no')  # MH-8: dòng gợi ý (+ giá đang sửa dở)


def put_board(key, value, user, request):
    if key not in ('need', 'quotes', 'sug') or not isinstance(value, list):
        raise ApiError('invalid', 'Danh sách không hợp lệ')
    if key == 'sug':  # MH-8C3: gợi ý giá bán để sau (có vốn) — chỉ Chủ / Người nhà
        _mgr(user)
        ok = [x for x in value if isinstance(x, dict) and x.get('pid') and isinstance(x.get('k'), str)]
        value = [{k: v for k, v in x.items() if k in SUG_KEYS} for x in ok[:500]]
        Board.objects.update_or_create(pk=key, defaults={'value': value})
        return value
    if key == 'quotes':
        _mgr(user)
        t, old = timezone.localdate(), {(q['sid'], q['pid'], q.get('vid'), q['unit'], q['price']): q for q in board('quotes')}
        out = []
        for q in value:
            k = (q.get('sid'), q.get('pid'), q.get('vid'), q.get('unit'), q.get('price'))
            if k in old:  # giữ ngày gốc (máy khách chỉ có số ngày lệch)
                out.append(old[k])
                continue
            out.append({'sid': q['sid'], 'pid': q['pid'], 'vid': q.get('vid'), 'unit': q['unit'], 'price': num(dec(q['price'], 'price')),
                        'by': str(q.get('by') or user.name)[:40],
                        'at': (t + timedelta(days=int(q.get('off') or 0))).isoformat(), 'expAt': (t + timedelta(days=int(q.get('exp') or 7))).isoformat()})
        value = out
    else:
        value = [{k: x[k] for k in NEED_KEYS if x.get(k) is not None} for x in value if x.get('pid')]
        value = [{**x, 'typed': _typed(x['typed'])} if 'typed' in x else x for x in value]
        value = [{k: v for k, v in x.items() if v is not None} for x in value]
        if not user.mgr:  # nhân viên ngoài không nhận giá dự kiến: giữ phần Chủ đã chọn
            old = {(x['pid'], x.get('vid')): x for x in board('need')}
            value = [{**x, **{k: old[(x['pid'], x.get('vid'))][k] for k in ('price',) if k in old.get((x['pid'], x.get('vid')), {})}} for x in value]
    Board.objects.update_or_create(pk=key, defaults={'value': value})
    return value


# ---------- SRC-11 phiếu báo kho · INV-15 duyệt lệch tồn (bước 7d · G6) ----------
@transaction.atomic
def need_drop(d, user, request):
    """MH-10 ("đồng ý MH-10" 2026-11-14, wireframe mh-10.html) POST purchase/need/drop:
    {rows [{pid, vid}], why} bỏ dòng Cần mua (lý do bắt buộc; nhân viên ngoài chỉ bỏ dòng do mình thêm) · {undo [dòng đã bỏ]} hoàn tác.
    Nhật ký board needlog (ai, lúc, lý do, hàng) giữ 200 lần gần nhất. Hàng vẫn dưới tối thiểu không tự thêm lại."""
    b = Board.objects.select_for_update().filter(pk='need').first()
    need = b.value if b else []
    key = lambda x: (x.get('pid'), x.get('vid') or None)  # noqa: E731
    pn = lambda x: Product.objects.filter(pk=x['pid']).values_list('name', flat=True).first() or x['pid']  # noqa: E731
    nm = lambda xs: ', '.join(pn(x) + (' ' + x['vid'] if x.get('vid') else '') for x in xs)[:300]  # noqa: E731
    if d.get('undo'):
        back = [{k: x[k] for k in NEED_KEYS if x.get(k) is not None} for x in d['undo'] if isinstance(x, dict) and x.get('pid')]
        have = {key(x) for x in need}
        back = [x for x in back if key(x) not in have]
        need, ent = need + back, {'act': 'undo', 'n': len(back), 'names': nm(back), 'why': ''}
        hit = back
    else:
        why = str(d.get('why') or '').strip()[:120]
        if not why:
            raise ApiError('invalid', 'Chọn / gõ lý do bỏ', {'field': 'why'})
        ks = {key(x) for x in d.get('rows') or [] if isinstance(x, dict)}
        hit = [x for x in need if key(x) in ks]
        if not hit:
            raise ApiError('invalid', 'Không còn dòng nào để bỏ (đã có người bỏ / nhập? tải lại)')
        if not user.mgr and any(x.get('by') != user.name for x in hit):
            raise ApiError('forbidden', 'Nhân viên chỉ bỏ dòng do mình thêm: nhờ Chủ / Người nhà', status_code=403)
        need, ent = [x for x in need if key(x) not in ks], {'act': 'bo', 'n': len(hit), 'names': nm(hit), 'why': why}
    Board.objects.update_or_create(pk='need', defaults={'value': need})
    log = [*board('needlog'), {**ent, 'by': user.name, 'at': timezone.localtime().strftime('%d/%m %H:%M')}][-200:]
    Board.objects.update_or_create(pk='needlog', defaults={'value': log})
    audit(request, 'need_drop', '', None, ent)
    return {'pur': state(user), 'rows': hit}


BK_SRC = {'het': 'Hết hàng', 'sap': 'Sắp hết', 'hoi': 'Khách hỏi không có', 'hu': 'Hàng hư hỏng'}  # = lib/pur.ts BK_SRC
BIG = Decimal(200000)  # lệch lớn (theo vốn) chỉ Chủ duyệt; ponytail: cố định như lib/pur.ts BIG, đưa vào Cài đặt khi có trang Cài đặt


def _c_front(c):
    o = {'id': c.id, 'no': c.no, 'by': c.by.name, 'at': timezone.localtime(c.at).strftime('%d/%m %H:%M'), 'shelf': c.shelf,
         'pid': c.product_id, 'vid': c.vid or None,
         'sys': num(c.sys), 'cnt': num(c.cnt), 'need': num(c.need), 'src': c.src, 'note': c.note, 'st': c.st}
    o.update({k: getattr(c, k) for k in ('why', 'adj') if getattr(c, k)})
    return o


def counts():
    """Phiếu báo kho 60 ngày + món Chủ yêu cầu đếm lại (lần đếm mới nhất của món là "lai")."""
    cs = list(Count.objects.filter(at__gte=timezone.now() - timedelta(days=60)).select_related('by').order_by('at', 'id'))
    last = {(c.product_id, c.vid): c for c in cs}
    return {'counts': [_c_front(c) for c in cs],
            'recount': [{'pid': c.product_id, 'vid': c.vid or None, 'note': c.why, 'by': c.done_by, 'from': c.no} for c in last.values() if c.st == 'lai']}


@transaction.atomic
def send_count(d, user, request):
    """Gửi phiếu báo kho (mọi vai trò): món khớp tự ghi kiểm, món lệch chờ duyệt; SL cần mua vào Cần mua ngay (gộp nếu có, khách hỏi +1)."""
    items = d.get('items') or []
    if not items:
        raise ApiError('invalid', 'Phiếu báo kho chưa có món')
    sm, need, no, kh, ch, nd = stock_map(), board('need'), next_no('BK', Count), 0, 0, 0
    for i, it in enumerate(items):
        p = Product.objects.filter(pk=it.get('pid')).first()
        if not p:
            raise ApiError('invalid', 'Không có hàng', {'row': i})
        vid = it.get('vid') or ''
        if (p.attrs is not None) != bool(vid) or (vid and not p.vars.filter(key=vid).exists()):
            raise ApiError('invalid', f'{p.name}: loại không hợp lệ', {'row': i})
        cnt, q = dec(it.get('cnt'), 'cnt', i), dec(it.get('need') or 0, 'need', i)
        src = it.get('src') if it.get('src') in BK_SRC else 'het'
        sys = sm.get((p.id, vid), Z)
        Count.objects.create(no=no, shelf=str(d.get('shelf') or '')[:60], product=p, vid=vid, sys=sys, cnt=cnt, need=q, src=src,
                             note=str(it.get('note') or '')[:300], st='khop' if cnt == sys else 'cho', by=user)
        kh, ch = kh + (cnt == sys), ch + (cnt != sys)
        if q > 0:
            nd += 1
            n = next((y for y in need if y['pid'] == p.id and (y.get('vid') or '') == vid), None)
            if n:
                n['qty'] = max(n['qty'], num(q))
                n['asks'] = n.get('asks', 0) + (src == 'hoi')
            else:
                need.append({'pid': p.id, 'vid': vid or None, 'qty': num(q), 'src': f'{BK_SRC[src]} · {no}', 'asks': int(src == 'hoi'), 'by': user.name,
                             **({'note': str(it['note'])[:200]} if it.get('note') else {})})
    Board.objects.update_or_create(pk='need', defaults={'value': need})
    audit(request, 'stock_count', no, None, {'kh': kh, 'ch': ch, 'nd': nd})
    return {'no': no, 'kh': kh, 'ch': ch, 'nd': nd, 'pur': state(user)}


@transaction.atomic
def count_act(d, user, request):
    """Chủ / Người nhà xử lý món lệch: duyet = phiếu điều chỉnh (tồn mới = số đếm + biến động từ lúc đếm; lệch ≥ 200.000đ theo vốn chỉ Chủ),
    bo = giữ tồn máy, lai = yêu cầu đếm lại, sua = sửa số đếm (ghi chú ai sửa). Lần báo cũ hơn cùng món: duyet → thay, bo / lai → cùng trạng thái."""
    _mgr(user)
    a, ids = d.get('a'), [int(x) for x in d.get('ids') or []]
    cs = list(Count.objects.select_for_update(of=('self',)).filter(pk__in=ids, st='cho').select_related('product'))
    if not cs or len(cs) != len(set(ids)):
        raise ApiError('invalid', 'Có món đã được xử lý (máy khác?): tải lại trang')
    if a == 'sua':
        c, v = cs[0], dec(d.get('cnt'), 'cnt')
        c.note = (c.note + ' · ' if c.note else '') + f'{user.name} sửa {num(c.cnt)} → {num(v)}'
        c.cnt = v
        c.save(update_fields=['cnt', 'note'])
        return {'pur': state(user)}
    if a not in ('duyet', 'bo', 'lai'):
        raise ApiError('invalid', 'Thao tác không hợp lệ')
    adj = ''
    if a == 'duyet':
        sm, lines = stock_map(), []
        for c in cs:
            var = c.product.vars.filter(key=c.vid).first() if c.vid else None
            cost = (var.cost if var else c.product.cost_fix) or Z
            if abs((c.cnt - c.sys) * cost) >= BIG and user.role != 'chu':
                raise ApiError('forbidden', f'{c.product.name}: lệch lớn (≥ 200.000đ theo vốn) chỉ Chủ duyệt', status_code=403)
            lines.append({'pid': c.product_id, 'vid': c.vid, 'v': c.cnt + sm.get((c.product_id, c.vid), Z) - c.sys})
        who = ', '.join(sorted({c.by.name for c in cs}))
        adj = adjust(lines, f'Kiểm kho · {", ".join(sorted({c.no for c in cs}))} · {who} (duyệt: {user.name})', user, request=request)
    why = str(d.get('why') or '').strip()[:200]
    for c in cs:
        old = Count.objects.filter(product_id=c.product_id, vid=c.vid, st='cho').exclude(pk__in=ids)
        old.update(st='thay' if a == 'duyet' else a, why=why, done_by=user.name)
        c.st, c.why, c.adj, c.done_by = a, why, adj, user.name
        c.save(update_fields=['st', 'why', 'adj', 'done_by'])
    audit(request, 'count_' + a, ','.join(str(i) for i in ids), None, {'adj': adj, 'why': why})
    sm = stock_map()
    return {'adj': adj, 'pur': state(user), 'stock': [{'pid': c.product_id, 'vid': c.vid or None, 'v': num(sm.get((c.product_id, c.vid), Z))} for c in cs]}


# ---------- Lát C · B7: sổ nợ một NCC theo ngày chứng từ ----------
KRANK = {'dau': 0, 'pn': 1, 'dn': 2, 'tn': 2, 'tt': 3, 'dc': 4}


def ledger(sid, frm, to, user):
    """Sổ nợ NCC theo kỳ: nợ đầu kỳ (trước frm) · từng chứng từ trong kỳ (tăng / giảm / còn nợ cộng dồn) · nợ cuối kỳ.
    frm trống = từ đầu; to trống = hôm nay. Phiếu nhập kèm số HĐ NCC và ngày nhập máy (khi khác ngày HĐ)."""
    _mgr(user)
    sp = Supplier.objects.filter(pk=sid).first()
    if not sp:
        raise ApiError('not_found', 'Không có NCC', status_code=404)
    try:
        f = date.fromisoformat(frm) if frm else None
        t = date.fromisoformat(to) if to else timezone.localdate()
    except ValueError:
        raise ApiError('invalid', 'Ngày lọc không đúng dạng (yyyy-mm-dd)') from None
    lo = date.min  # nợ đầu kỳ không ngày: trước mọi chứng từ
    ms = sorted(SupMove.objects.filter(Q(d__lte=t) | Q(d__isnull=True), supplier=sp), key=lambda m: (m.d or lo, KRANK.get(m.kind, 9), m.pk))
    pns = {p.no: p for p in Pn.objects.filter(no__in=[m.ref for m in ms if m.kind == 'pn'])}
    whys = dict(Pay.objects.filter(no__in=[m.ref for m in ms if m.kind == 'tt']).values_list('no', 'why'))
    whys.update(Tn.objects.filter(no__in=[m.ref for m in ms if m.kind == 'tn']).values_list('no', 'why'))
    whys.update(Adj.objects.filter(no__in=[m.ref for m in ms if m.kind == 'dc']).values_list('no', 'why'))
    for p in Pn.objects.filter(supplier=sp, data__has_key='adj'):  # MH-9C6
        whys.update({a['no']: f"{p.no} · {a['why']}" for a in p.data['adj']})
    head = sum((m.amt for m in ms if f and (m.d or lo) < f), Z)
    bal, rows = head, []
    for m in ms:
        if f and (m.d or lo) < f:
            continue
        bal += m.amt
        r = {'d': m.d.isoformat() if m.d else None, 'k': m.kind, 'ref': m.ref, 'inc': num(max(m.amt, Z)), 'dec': num(max(-m.amt, Z)), 'bal': num(bal),
             'why': whys.get(m.ref, '')}
        p = pns.get(m.ref)
        if p:
            r['inv'] = p.inv
            inD = timezone.localtime(p.at).date()
            if inD != m.d:
                r['inD'] = inD.isoformat()
        rows.append(r)
    return {'sid': sp.id, 'from': f.isoformat() if f else None, 'to': t.isoformat(), 'head': num(head), 'rows': rows, 'end': num(bal)}


# ---------- MH-2 Trả NCC theo bước (DUYỆT WIREFRAME 2026-11-01, "đồng ý MH-C2") ----------
TN_NEXT = {'goi': ('gom',), 'gom': ('goi',), 'giao': ('goi',), 'lay': ('giao',), 'xong': ('giao',), 'huy': ('gom', 'goi')}
TN_MGR = ('giao', 'lay', 'xong')  # đụng kho, nợ, tiền: chỉ Chủ / Người nhà
STALE, STALE_XE = 7, 2  # ngày dừng ở một bước → Việc cần làm · MH-6: đóng gói / gửi xe mà NCC chưa lấy: 2 ngày


def _xe_wait(t):
    return t.st == 'giao' and t.ship.get('how') == 'xe' and not t.ship.get('lay')


def _due(t):
    return STALE_XE if t.st == 'goi' or _xe_wait(t) else STALE


def _tlog(st, user, **kw):
    return {'st': st, 'at': timezone.now().isoformat(timespec='minutes'), 'by': user.name, **kw}


def _tn_front(t, mgr, extra=None):
    o = {'no': t.no, 'sid': t.supplier_id, 'off': _off(t.at), 'from': t.src or (t.pn.no if t.pn_id else ''), 'why': t.why, 'st': t.st, 'ship': t.ship,
         'stOff': _off(t.st_at) if t.st_at else _off(t.at), 'gBy': t.g_by, 'rej': t.rej, 'log': t.log,
         'items': [{k: x.get(k) for k in ('pid', 'vid', 'unit', 'qty')} for x in t.items],
         'lines': [{**{k: x.get(k) for k in ('pid', 'vid', 'unit', 'qty')}, 'src': x.get('pno') or (t.pn.no if t.pn_id else ''),
                    **({'acc': x['acc']} if x.get('acc') is not None else {}), **({'price': x.get('price')} if mgr else {})} for x in t.lines]}
    if mgr:
        o.update(val=num(t.val), how=t.how, **(extra or {}))
    return o


def _pieces(sid, it, rets):
    """Chia SL trả vào các phiếu nhập của NCC, mới trước (mỗi phần giá nhập thực của phiếu đó). Trả (phần, SL còn thiếu)."""
    need, out = _d(it['qty']), []
    for pn in Pn.objects.filter(supplier_id=sid, st='nhap').order_by('-at', '-id'):
        rt = rets.get(pn.id, {})
        for i, ln in enumerate(pn.lines):
            if need <= 0:
                return out, need
            if ln.get('rx') or ln['pid'] != it['pid'] or (ln.get('vid') or None) != (it.get('vid') or None) or ln['unit'] != it['unit']:
                continue
            left = _d(ln['qty']) - _d(rt.get(i, 0))
            if left > 0:
                q = min(need, left)
                need -= q
                out.append({'pn': pn.id, 'pno': pn.no, 'i': i, 'pid': it['pid'], 'vid': it.get('vid'), 'unit': it['unit'], 'qty': num(q),
                            'price': num(r0(_d(ln.get('real') or ln.get('net') or ln.get('price'))))})
    return out, need


def _items(d, sid, skip=None):
    rets, out, val = _rets(skip), [], Z
    for n, x in enumerate(d.get('items') or []):
        q = dec(x.get('qty') or 0, 'qty', n)
        if q <= 0:
            continue
        p = Product.objects.prefetch_related('vars').filter(pk=x.get('pid')).first()
        if not p:
            raise ApiError('invalid', f'Dòng {n + 1}: không có hàng', {'row': n})
        it = {'pid': p.id, 'vid': x.get('vid') or None, 'unit': str(x.get('unit') or ''), 'qty': num(q)}
        unit_need(p, it['vid'], it['unit'], n)
        ps, miss = _pieces(sid, it, rets)
        if miss > 0:
            raise ApiError('invalid', f'{p.name}: NCC này chỉ còn trả được {num(q - miss)} {it["unit"]}', {'row': n})
        val += sum((_d(y['qty']) * _d(y['price']) for y in ps), Z)
        out.append(it)
    if not out:
        raise ApiError('invalid', 'Chưa có hàng trả')
    return out, val


def _tn_get(no):
    t = Tn.objects.select_for_update().filter(no=no).first()
    if not t:
        raise ApiError('not_found', 'Không có phiếu trả ' + str(no), status_code=404)
    return t


@transaction.atomic
def tn_plan(d, user, request):
    """Lưu phiếu trả Đang gom (mới hoặc sửa phiếu đang gom). now = {how} (Chủ / Người nhà): Trả ngay — đi hết các bước trong một lần."""
    if d.get('no'):
        t = _tn_get(d['no'])
        if t.st != 'gom':
            raise ApiError('invalid', f'{t.no} không còn ở bước Đang gom')
        sid = t.supplier_id
    else:
        t, sid = None, str(d.get('sid') or '')
        if not Supplier.objects.filter(pk=sid).exists():
            raise ApiError('invalid', 'Chọn nhà cung cấp', {'field': 'sid'})
    items, val = _items(d, sid)
    why = str(d.get('why') or 'Hàng lỗi')[:120]
    if t:
        t.items, t.why, t.val = items, why, val
        t.log = [*t.log, _tlog('gom', user, do='sua')]
        t.save(update_fields=['items', 'why', 'val', 'log'])
    else:
        t = _make(Tn, 'TN', supplier_id=sid, how='', why=why, lines=[], items=items, val=val, by=user, st='gom', st_at=timezone.now(), log=[_tlog('gom', user)])
    audit(request, 'tn_gom', t.no, None, {'items': len(items)})
    now = d.get('now')
    if now:
        _mgr(user)
        _go(t, 'goi', {}, user)
        _go(t, 'giao', {'by': user.name}, user)
        _go(t, 'xong', {'how': now.get('how') if isinstance(now, dict) else 'debt'}, user)
        audit(request, 'sup_return', t.no, None, {'val': num(t.val), 'how': t.how})
    return {'tn': _tn_front(t, user.mgr), 'pur': state(user), 'hold': _hold(), 'prods': _tn_prods(t, user)}


def _go(t, to, d, user):
    if t.st not in TN_NEXT.get(to, ()):
        raise ApiError('invalid', f'{t.no} đang ở bước khác, tải lại để xem')
    if to in TN_MGR:
        _mgr(user)
    kw = {}
    if to == 'lay':  # MH-6: NCC đã lấy hàng ở nhà xe (bước phụ trong Đã giao NCC)
        if not _xe_wait(t):
            raise ApiError('invalid', f'{t.no} không ở bước chờ NCC lấy hàng ở nhà xe')
        t.ship = {**t.ship, 'lay': True}
        t.st_at, t.log = timezone.now(), [*t.log, _tlog('lay', user)]
        t.save()
        return
    if to == 'xong' and _xe_wait(t):
        raise ApiError('invalid', f'{t.no}: hàng còn ở nhà xe — bấm "NCC đã lấy ở nhà xe" trước')
    if to == 'giao':  # trừ kho lúc này; giá chốt theo phiếu nhập (mới trước); tồn không đủ thì chặn
        rets, sm, lines, val, src = _rets(t.pk), stock_map(), [], Z, []
        doc = StockDoc.objects.create(no=t.no, kind='tn', why=f'Trả NCC · {t.supplier.name if t.supplier_id else ""}', by=user)
        for n, it in enumerate(t.items):
            p = Product.objects.prefetch_related('vars').get(pk=it['pid'])
            var = next((v for v in p.vars.all() if v.key == it['vid']), None) if it['vid'] else None
            f, q = unit_need(p, it['vid'], it['unit'], n), _d(it['qty'])
            have = sm.get((p.id, it['vid'] or ''), Z)
            if q * f > have:
                nm = p.name + (' ' + it['vid'] if it['vid'] else '')
                raise ApiError('invalid', f'{nm}: tồn {num(have)}, không đủ trả {num(q * f)} — kiểm kho trước', {'row': n})
            ps, miss = _pieces(t.supplier_id, it, rets)
            if miss > 0:
                raise ApiError('invalid', f'{p.name}: NCC này chỉ còn trả được {num(q - miss)} {it["unit"]}', {'row': n})
            StockMove.objects.create(doc=doc, product=p, variant=var, qty=-q * f)
            for y in ps:
                val += _d(y['qty']) * _d(y['price'])
                if y['pno'] not in src:
                    src.append(y['pno'])
            lines += ps
        t.lines, t.val, t.src, t.g_by = lines, val, ', '.join(src), str(d.get('by') or user.name)[:80]
        t.pn = Pn.objects.filter(pk=lines[0]['pn']).first() if lines else None
        t.ship = _ship(t, d.get('ship') or {}, user)
        kw = {'by': t.g_by, 'how': t.ship['how']}
    if to == 'xong':  # NCC xác nhận: SL nhận từng dòng; phần không nhận về kho / xuất huỷ; tiền trừ nợ / hoàn tiền / đổi hàng
        accs, acc, back = d.get('acc') or [], Z, []
        t.rej = 'huy' if d.get('rej') == 'huy' else 'kho'
        for n, x in enumerate(t.lines):
            a = _d(accs[n]) if n < len(accs) and accs[n] is not None and str(accs[n]) != '' else _d(x['qty'])
            if a < 0 or a > _d(x['qty']):
                raise ApiError('invalid', f'Dòng {n + 1}: NCC nhận từ 0 tới {x["qty"]}', {'row': n})
            x['acc'] = num(a)
            acc += a * _d(x['price'])
            if a < _d(x['qty']):
                back.append((x, _d(x['qty']) - a))
        if back and t.rej == 'kho':
            doc = StockDoc.objects.create(no=t.no + 'V', kind='tn', why=f'NCC không nhận · {t.no}', by=user)
            for x, q in back:
                p = Product.objects.prefetch_related('vars').get(pk=x['pid'])
                var = next((v for v in p.vars.all() if v.key == x['vid']), None) if x['vid'] else None
                StockMove.objects.create(doc=doc, product=p, variant=var, qty=q * unit_need(p, x['vid'], x['unit']))
        how = d.get('how') if d.get('how') in ('debt', 'cash', 'doi') else 'debt'
        t.how = 'none' if how == 'doi' or not acc else ('debt' if how == 'debt' and t.supplier_id else 'cash')
        t.val = acc
        if t.how == 'debt':
            SupMove.objects.create(supplier=t.supplier, kind='tn', ref=t.no, amt=-acc, d=timezone.localdate(), by=user)
        elif t.how == 'cash':
            cash(t.no, 'ncc', 'tm', acc, 'NCC hoàn tiền trả hàng', user, t.supplier.name)
        kw = {'acc': num(acc), 'how': t.how, **({'rej': t.rej} if back else {})}
    t.st, t.st_at = to, timezone.now()
    t.log = [*t.log, _tlog(to, user, **kw)]
    t.save()


def _ship(t, s, user):
    """MH-6 cách giao: lay (NCC tới lấy) · mang (nhân viên mang tới) · xe (gửi nhà xe: biên nhận, cước, ai trả; cửa hàng trả → phiếu chi)."""
    from sales.models import Driver
    how = s.get('how') if s.get('how') in ('lay', 'mang', 'xe') else 'lay'
    if how != 'xe':
        return {'how': how}
    x = Driver.objects.filter(pk=str(s.get('xe') or '').removeprefix('x:') or 0, arch=False).first()
    if not x:
        raise ApiError('invalid', 'Chọn nhà xe', {'field': 'xe'})
    cuoc, by = dec(s.get('cuoc') or 0, 'cuoc'), 'ncc' if s.get('cuocBy') == 'ncc' else 'ch'
    if cuoc < 0:
        raise ApiError('invalid', 'Cước không âm', {'field': 'cuoc'})
    if cuoc and by == 'ch':
        cash(t.no, 'ncc', 'tm', -cuoc, 'Cước gửi xe trả NCC', user, x.name)
    return {'how': 'xe', 'xe': x.id, 'xeName': x.name, 'xePhone': x.phone, 'ben': x.ben, 'bn': str(s.get('bn') or '').strip()[:40],
            'cuoc': num(cuoc), 'cuocBy': by, 'lay': False}


@transaction.atomic
def tn_step(no, d, user, request):
    """Chuyển bước phiếu trả: do = goi | gom (mở lại) | giao {by, ship} | lay (NCC đã lấy ở nhà xe) | xong {acc[], rej, how} | huy."""
    t = _tn_get(no)
    to = str(d.get('do') or '')
    if to not in TN_NEXT:
        raise ApiError('invalid', 'Bước không hợp lệ')
    _go(t, to, d, user)
    audit(request, 'tn_' + to, t.no, None, {'val': num(t.val)} if to == 'xong' else None)
    return {'tn': _tn_front(t, user.mgr), 'pur': state(user), 'hold': _hold(), 'prods': _tn_prods(t, user)}


def _tn_prods(t, user):
    """Hàng của phiếu trả (tồn mới sau giao / NCC không nhận) — POS cập nhật ngay; nhân viên không nhận (có vốn)."""
    return _prods(Product.objects.filter(pk__in={x['pid'] for x in [*t.items, *t.lines]})) if user.mgr else []


def _hold():
    from catalog.services import hold_front
    return hold_front()


def tn_hold():
    """{(pid, loại): SL gốc} hàng đã đóng gói chờ trả NCC (POS: tồn bán được = tồn − giữ)."""
    out = {}
    for t in Tn.objects.filter(st='goi'):
        for it in t.items:
            p = Product.objects.prefetch_related('vars').filter(pk=it['pid']).first()
            if p:
                k = (p.id, it['vid'] or '')
                out[k] = out.get(k, Z) + _d(it['qty']) * unit_need(p, it['vid'], it['unit'])
    return out


def tn_stale(user):
    """Phiếu trả dừng ở một bước quá STALE ngày (Việc cần làm ở POS). Nhân viên: chỉ gom / đóng gói, không có giá."""
    now, sts = timezone.now(), ('gom', 'goi', 'giao') if user.mgr else ('gom', 'goi')
    qs = Tn.objects.filter(st__in=sts, st_at__lt=now - timedelta(days=STALE_XE)).select_related('supplier').order_by('st_at')
    return [{'no': t.no, 'sup': t.supplier.name if t.supplier_id else '', 'supPhone': t.supplier.phone if t.supplier_id else '', 'st': t.st,
             'days': (now - t.st_at).days, 'xe': t.ship.get('xeName', '') if _xe_wait(t) else '', 'xePhone': t.ship.get('xePhone', '') if _xe_wait(t) else '',
             **({'val': num(t.val)} if user.mgr else {})}
            for t in qs if (now - t.st_at).days > _due(t)]
