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


def _paid(pre=None):
    """Đã trả theo phiếu nhập {no: tiền} và phần trả vào nợ đầu kỳ {sid: tiền} từ phiếu chi.
    PTT-1: phiếu chi trả trước (alloc pre, no = số đơn mua) chia vào các phiếu nhập của đơn đó theo thứ tự; đơn đã đóng còn dư →
    "NCC đang giữ tiền", tự trừ các phiếu nhập còn nợ của NCC (cũ trước). pre (dict) nhận {po: {no: [đã trả trước, đã dùng]}, w: {sid}, h: {sid}}."""
    by_no, by_open, pp = {}, {}, {}
    for p in [*Pay.objects.exclude(alloc=[]), *Adj.objects.exclude(alloc=[])]:  # Lát D: phiếu điều chỉnh giảm gạch nợ như trả nợ
        for a in p.alloc:
            if a.get('pre'):
                pp[a['no']] = pp.get(a['no'], Z) + _d(a['amt'])
            elif a['no']:
                by_no[a['no']] = by_no.get(a['no'], Z) + _d(a['amt'])
            else:
                by_open[p.supplier_id] = by_open.get(p.supplier_id, Z) + _d(a['amt'])
    if pp:
        _pre_split(pp, by_no, pre if pre is not None else {})
    return by_no, by_open


def _pre_split(pp, by_no, out):
    """PTT-1: chia tiền trả trước vào phiếu nhập (xem _paid)."""
    pos = {o.no: o for o in Po.objects.filter(no__in=list(pp))}
    rec = {n for o in pos.values() for n in o.recs}
    pns = {p.no: p for p in Pn.objects.filter(no__in=rec)}
    rem = lambda pn: max(Z, _d(pn.data.get('payable') or 0) - by_no.get(pn.no, Z))  # noqa: E731
    out.update(po={}, w={}, h={})
    held = {}
    for no, t in pp.items():
        o, left = pos.get(no), t
        if not o:
            continue
        for r in o.recs:
            pn = pns.get(r)
            if pn and pn.st == 'nhap' and left > 0:
                x = min(rem(pn), left)
                by_no[r], left = by_no.get(r, Z) + x, left - x
        out['po'][no] = [num(t), num(t - left)]
        if left > 0:
            k = 'w' if o.st in OPEN_PO else 'h'
            (held if k == 'h' else out['w'])[o.supplier_id] = (held if k == 'h' else out['w']).get(o.supplier_id, Z) + left
    for sid, left in held.items():  # R2 (a): dư → tự trừ phiếu nhập còn nợ của NCC, cũ trước
        for pn in Pn.objects.filter(supplier_id=sid, st='nhap').order_by('at'):
            if left <= 0:
                break
            x = min(rem(pn), left)
            if x > 0:
                by_no[pn.no], left = by_no.get(pn.no, Z) + x, left - x
        if left > 0:
            out['h'][sid] = left
    out['w'] = {k: num(v) for k, v in out['w'].items() if v > 0}
    out['h'] = {k: num(v) for k, v in out['h'].items()}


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
            if x.get('np'):  # MH-15: phần trả không gắn phiếu nhập
                continue
            m, q = out.setdefault(x.get('pn') or t.pn_id, {}), _d(x['qty'])
            if t.rej == 'kho' and x.get('acc') is not None:
                q = _d(x['acc'])
            q -= _d(x.get('back') or 0)  # MH-15 đợt 2: NCC đổi / sửa đã nhận về
            m[x['i']] = m.get(x['i'], 0) + q
    return out


def _sup_name(pn):
    return pn.supplier.name if pn.supplier else 'Mua lẻ' + (' · ' + pn.place if pn.place else '')


def _pn_front(pn, paid, rets, mgr):
    d, rt = pn.data, rets.get(pn.id, {})
    ls = []
    for i, x in enumerate(pn.lines):
        o = {k: x.get(k) for k in ('pid', 'vid', 'unit', 'qty', 'tg', 'price', 'dT', 'dV', 'upd', 'net', 'real', 'ord', 'cd', 'km', 'vr', 'ra', 'tt', 'kg', 'pk') if x.get(k) is not None}
        o['vid'] = x.get('vid') or None  # nhớ giá NCC (PUR-21): hàng một loại vid null như máy khách (thiếu khoá → không khớp, rơi về giá nhập thực CK 0)
        if rt.get(i):
            o['ret'] = rt[i]
        if not mgr:
            o.update(price=0, dT='%', dV=0)
            o.pop('net', None), o.pop('real', None), o.pop('vr', None), o.pop('tt', None), o.pop('pk', None)  # NKG-1: thành tiền / giá kg cũng là giá nhập
        ls.append(o)
    o = {'no': pn.no, 'sid': pn.supplier_id, 'place': pn.place, 'off': _off(pn.at), 'at': pn.at.isoformat(timespec='milliseconds'), 'inv': pn.inv, 'invD': pn.inv_date or None,
         'st': ST[pn.st], 'by': pn.by.name, 'from': pn.po or None,
         'note': pn.note, 'ph': pn.ph, 'lines': ls, **({'late': pn.data['late']} if pn.data.get('late') else {}),
         'dT': '%', 'dV': 0, 'fee': 0, 'feeTo': 'other', 'feeBy': 'value', 'goods': 0, 'od': 0, 'payable': 0, 'paid': 0}
    if mgr and pn.st == 'nhap':
        o.update({k: d.get(k) for k in ('dT', 'dV', 'fee', 'feeTo', 'feeBy', 'goods', 'od', 'payable')}, paid=num(paid.get(pn.no, Z)))
        if d.get('due'):
            o['dueOff'] = _off(date.fromisoformat(d['due']))
        if d.get('vat'):
            o['vat'] = d['vat']
        if d.get('gh'):  # NCT-1 phiếu NCC giảm giá HĐ
            o['gh'] = [{k: g[k] for k in ('no', 'amt', 'why', 'by')} | {'off': _off(datetime.fromisoformat(g['at']))} for g in d['gh']]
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


def prices2(ln, data):
    """GN-1 hai giá nhập của một dòng phiếu, theo đơn vị nhỏ nhất: v có chi phí (− CK phiếu + phí + VAT, chia cả hàng tặng) · n giá NCC (sau CK dòng; chỉ gửi khi khác v)
    · p đơn giá trước CK + ck '5%' (khi có CK dòng) · w vì sao lệch. Dòng cũ chưa lưu nb: suy hệ số đơn vị từ real / rb."""
    q, tg, v = _d(ln.get('qty')), _d(ln.get('tg')), _d(ln.get('rb'))
    amt = _d(ln.get('tt')) or _d(ln.get('net')) * q
    if not (q > 0 and v > 0 and amt > 0):
        return {'v': ln.get('rb')}
    n = _d(ln.get('nb'))
    if not n:
        f = _d(ln.get('real')) * q / (v * (q + tg))
        if f > 1 and abs(f - round(f)) < f / 200:  # real đã làm tròn tới đồng
            f = Decimal(round(f))
        if not f:
            return {'v': ln['rb']}
        n = amt / (q * f)
    vt = data.get('vat') or {}
    w = [t for c, t in ((data.get('od'), 'CK phiếu'), (data.get('fee'), 'phí vận chuyển'), (_d(ln.get('vr') if vt.get('m') == 'dong' else vt.get('r')), 'VAT'), (tg, 'hàng tặng')) if c]
    out = {'v': ln['rb']}
    if w and abs(n - v) >= Decimal('0.01'):
        out.update(n=float(round(n, 2)), w=', '.join(w))
    if _d(ln.get('dV')) > 0 and _d(ln.get('price')) > 0:
        out['p'] = float(round(_d(ln['price']) * n * q / amt, 2))
        if ln.get('dT') == '%':
            out['ck'] = num(_d(ln['dV']))
    return out


def last_buys():
    """M6 giá nhập gần nhất theo hàng / loại (đơn vị nhỏ nhất, đã trừ CK tổng + phí): {pid|vid: {v, d, ncc}} + GN-1 giá NCC (prices2)."""
    from catalog.merge import follower
    out, fw = {}, follower()  # Gộp hàng: lần nhập của hàng đã gộp tính cho hàng / loại đích
    for pn in Pn.objects.filter(st='nhap').select_related('supplier').order_by('-at'):
        for x in pn.lines:
            k = '|'.join(fw(x['pid'], x.get('vid') or ''))
            if k not in out and x.get('price') and x.get('rb') is not None:
                out[k] = {**prices2(x, pn.data), 'd': _dm(pn.at), 'ncc': _sup_name(pn), **({'pk': x['pk'], 'kpu': num(_d(x['kg']) / _d(x['qty']))} if x.get('pk') and _d(x.get('qty')) else {})}  # NKG-1 giá/kg · kg / đơn vị dòng
    return out


def _sup_more(s):
    kv = (('lim', num(s.lim)), ('ck', num(s.ck)), ('mst', s.mst), ('addr', s.addr), ('contact', s.contact), ('bank2', s.bank2), ('bank3', s.bank3),
          ('note', s.note), ('banks', s.banks), ('mem', s.mem))  # MH-9C2 tài khoản 3 ô · C5 nhớ VAT + CK phiếu
    return {k: v for k, v in kv if v}


def state(user):
    mgr = user.mgr
    pre = {}
    paid, popen = _paid(pre) if mgr else ({}, {})
    rets = _rets()
    sups = list(Supplier.objects.filter(arch=False).order_by('name'))
    rc = [_pn_front(p, paid, rets, mgr) for p in Pn.objects.select_related('by').order_by('-at') if mgr or p.st == 'cho']
    po = [{'no': o.no, 'sid': o.supplier_id, 'off': _off(o.at), 'expOff': _off(o.exp), 'st': o.st, **({'log': o.log[-3:]} if o.log else {}), 'forDoc': o.for_doc or None, 'recs': o.recs or None,
           'xe': ({k: v for k, v in o.xe.items() if mgr or k not in ('cuoc', 'cuocBy')} or None),  # MH-7: nhân viên không thấy cước
           'lines': [{**x, 'price': x['price'] if mgr else 0} for x in o.lines],
           **({'pre': pre['po'][o.no]} if o.no in pre.get('po', {}) else {})} for o in Po.objects.order_by('-at')]  # PTT-1 [đã trả trước, đã trừ vào phiếu nhập]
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
    out['debt'] = {k: num(v) for k, v in debts().items() if k}  # NCT-1: nợ NCC = sổ nợ (âm = NCC nợ cửa hàng)
    out['pre'] = {'w': pre.get('w', {}), 'h': pre.get('h', {})}  # PTT-1 trả trước chờ hàng · NCC đang giữ tiền (theo NCC)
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


def _pline(i, x, z=False):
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
    if qty < 0 or (qty == 0 and not z):  # z: điều chỉnh phiếu cho SL 0 = bỏ dòng nhập thừa (NH-2b)
        raise ApiError('invalid', f'{p.name}: số lượng phải lớn hơn 0', {'row': i, 'field': 'qty'})
    dt = '%' if x.get('dT', '%') == '%' else 'đ'
    if dt == '%' and dv > 100:
        raise ApiError('invalid', f'{p.name}: CK dòng quá 100%', {'row': i, 'field': 'dV'})
    ln = {'pid': p.id, 'vid': vid or None, 'unit': u['n'], 'qty': num(qty), 'price': num(price), 'dT': dt, 'dV': num(dv),
          'upd': x.get('upd', True) is not False}
    tt = dec(x.get('tt') or 0, 'tt', i)  # TTN-1: thành tiền chốt của dòng (gõ thành tiền theo HĐ NCC) → nợ NCC đúng số đó
    kg, pk = dec(x.get('kg') or 0, 'kg', i), dec(x.get('pk') or 0, 'pk', i)  # NKG-1: NCC tính tiền theo kg — số kg × giá/kg = thành tiền, giá / đơn vị = thành tiền ÷ SL
    if kg or pk:
        if kg <= 0 or pk <= 0:
            raise ApiError('invalid', f'{p.name}: nhập theo cân cần số kg và giá/kg lớn hơn 0', {'row': i, 'field': 'kg'})
        tk = r0(kg * pk)
        if tt > 0 and abs(tt - tk) > 1:
            raise ApiError('invalid', f'{p.name}: thành tiền phải bằng số kg × giá/kg ({num(tk)})', {'row': i, 'field': 'tt'})
        ln.update(kg=num(kg), pk=num(pk), dT='đ', dV=0)
        tt = tk
        if qty > 0:
            ln['price'] = num(r0(tk / qty))
    if tt > 0 and qty > 0:
        ln['tt'] = num(r0(tt))
    tg = dec(x.get('tg') or 0, 'tg', i)  # NCT-1 9a: SL tặng kèm (tồn + SL + tặng, tiền HĐ chỉ SL mua, vốn chia cho cả phần tặng)
    if tg < 0:
        raise ApiError('invalid', f'{p.name}: SL tặng không âm', {'row': i, 'field': 'tg'})
    if tg:
        ln['tg'] = num(tg)
    if x.get('cd'):
        ln['cd'] = True
    if (not price or tg) and str(x.get('km') or '').strip():  # MH-5: hàng tặng ghi chương trình / ghi chú khuyến mại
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
        ex, tt = (price * (1 - dv / 100) if ln['dT'] == '%' else max(Z, price - dv)) * qty, _d(ln.get('tt'))
        amt = tt if tt > 0 and abs(ex - tt) <= qty / 2 + 1 else r0(net * qty)  # TTN-1: thành tiền chốt chỉ nhận khi khớp đơn giá × SL (lệch do làm tròn)
        out.append({'net': net, 'amt': amt, 'qb': (qty + _d(ln.get('tg'))) * f, 'bq': bq, 'fixed': ln.get('cd') or not bq,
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
        r['ru'] = r['real'] / _d(ln['qty']) if _d(ln['qty']) else Z
        r['nb'] = r['amt'] / (_d(ln['qty']) * f) if _d(ln['qty']) and f else Z  # GN-1 giá NCC (sau CK dòng) / đơn vị nhỏ nhất
        if not ln['upd'] or not _d(ln['price']):
            r['neu'] = r['old']
        elif r['fixed']:
            r['neu'] = r['rb']
        else:
            r['neu'] = (r['old'] * r['st'] + r['rb'] * r['qb']) / ((r['st'] + r['qb']) or 1)
    for xs in _grp(rows, out).values():  # NH-1: dòng cùng món tính vốn CHUNG (trước: dòng sau ghi đè), hàng tặng cùng món chia vào vốn
        use = _use(xs)
        if not use:
            if d.get('late') and not any(r['fixed'] for _ln, r in xs):  # NCT-1 9a tặng đến sau (phiếu 0đ): vốn tồn hiện có chia lại cho cả phần tặng
                r1, q = xs[0][1], sum((r['qb'] for _ln, r in xs), Z)
                for _ln, r in xs:
                    r['neu'], r['lt'] = (r1['old'] * r1['st']) / ((r1['st'] + q) or 1), True
            continue
        q, v, r1 = sum((r['qb'] for _ln, r in use), Z), sum((r['real'] for _ln, r in use), Z), use[0][1]
        neu = (v / q if q else r1['old']) if any(r['fixed'] for _ln, r in use) else (r1['old'] * r1['st'] + v) / ((r1['st'] + q) or 1)
        for _ln, r in use:
            r['neu'] = neu
    return out, goods, od, fee, goods - od + (fee if d.get('feeTo') == 'ncc' else Z) + r0(sum((r['vat'] for r in out), Z))


def _grp(rows, out):
    """NH-1 ("đồng ý NH-1" 2026-11-19): gom dòng phiếu theo (hàng, loại); dòng rã lẻ combo tính riêng (vốn vào thành phần)."""
    g = {}
    for (p, var, _f, ln), r in zip(rows, out, strict=True):
        if not ln.get('ra'):
            g.setdefault((p.id, var.key if var else ''), []).append((ln, r))
    return g


def _use(xs):
    """Dòng góp vào vốn: dòng mua có cập nhật vốn + hàng tặng (0đ) cùng món nếu phiếu có dòng mua đó (mua 10 tặng 1 = 11 cái chia tiền 10 cái).
    Chỉ có hàng tặng / không cập nhật vốn → [] (vốn giữ nguyên)."""
    paid = [x for x in xs if x[0]['upd'] and _d(x[0]['price'])]
    return [x for x in xs if x in paid or not _d(x[0]['price'])] if paid else []


@transaction.atomic
def receive(d, user, request):
    """POST phiếu nhập (= Draft lib/pur.ts + uid). Nhân viên ngoài: phiếu Chờ nhập giá (chỉ SL). Chủ / Người nhà: nhập kho;
    d.no = phiếu Chờ nhập giá đang xác nhận."""
    uid = str(d.get('uid') or '')[:40]
    if not uid:
        raise ApiError('invalid', 'Thiếu mã chống gửi trùng (uid)')
    drf = str(d.get('drf') or '')[:80]
    if drf:  # người dùng 2026-11-24: nhập / gửi từ phiếu lưu tạm → xoá nháp cùng giao dịch (máy khác tải lại không còn; lỗi thì nháp giữ nguyên)
        from core.models import Draft
        Draft.objects.filter(pk=drf, kind='pn').filter(**({} if user.mgr else {'by': user.name, 'mgr': False})).delete()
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
    if po and sp and pay > 0:  # PTT-1: đơn đã trả trước → phiếu này tự trừ, trả ngay tối đa phần còn lại
        pre = {}
        _paid(pre)
        t, used = pre.get('po', {}).get(po.no, [0, 0])
        if pay > payable - min(payable, _d(t) - _d(used)):
            raise ApiError('invalid', f'Đơn {po.no} đã trả trước {num(_d(t) - _d(used)):,}đ: trả ngay tối đa phần còn lại'.replace(',', '.'), {'field': 'pay'})
    m = d.get('payM') if d.get('payM') in PAY_M else 'Tiền mặt'
    lines = [{**ln, 'net': num(r['net']), 'real': num(r0(r['ru'])), 'rb': float(round(r['rb'], 2)), 'nb': float(round(r['nb'], 2)),
              **({'kids': [{'pid': c.id, 'vid': v.key if v else '', 'base': num(b)} for c, v, b, _ in combo.kids(p)]} if ln.get('ra') else {})}
             for (p, _, _, ln), r in zip(rows, out, strict=True)]
    data = {'dT': '%' if d.get('dT', '%') == '%' else 'đ', 'dV': num(_d(d.get('dV'))), 'fee': num(fee), 'feeTo': 'ncc' if d.get('feeTo') == 'ncc' else 'other',
            'feeBy': 'qty' if d.get('feeBy') == 'qty' else 'value', 'goods': num(goods), 'od': num(od), 'payable': num(payable)}
    if d.get('late'):  # NCT-1: phiếu nhận hàng tặng đến sau (0đ, ghi chương trình)
        if payable or not sp:
            raise ApiError('invalid', 'Nhận hàng tặng: phiếu 0đ của một NCC')
        data['late'] = str(d.get('km') or d.get('note') or 'Hàng tặng')[:120]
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
    cs = {}  # MHG-1 A1: vốn cũ → mới (đơn vị chính) theo máy chủ, máy dựng gợi ý giá bán bằng số này
    for (p, var, _f, ln), r in zip(rows, out, strict=True):
        if not ln.get('ra') and ((ln['upd'] and _d(ln['price'])) or r.get('lt')):
            cs[(p.id, var.key if var else None)] = {'pid': p.id, 'vid': var.key if var else None, 'oc': num(r0(r['old'])), 'nc': num(r0(r['neu']))}
        if ln.get('ra'):  # HH-5a: giá thực 1 bộ chia cho thành phần theo tỉ lệ vốn (chưa có vốn: giá lẻ)
            for c, v, b, unit in combo.alloc(p, r['rb']):
                if ln['upd'] and _d(ln['price']):
                    combo.bq(c, v, b * r['qb'], unit, sm, user, f'Phiếu nhập {pn.no} (rã {p.name})')
                StockMove.objects.create(doc=doc, product=c, variant=v, qty=b * r['qb'], note=f'nhập rã lẻ {p.name}'[:120])
            continue
        StockMove.objects.create(doc=doc, product=p, variant=var, qty=r['qb'])
        if (ln['upd'] and _d(ln['price'])) or r.get('lt'):  # PUR-15: vốn một chỗ (variant.cost / cost_fix), ghi nhật ký vốn như sửa tay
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
            mine = [ln for _, _, _, ln in rows if (ln['pid'], ln['vid'], ln['unit']) == (pl['pid'], pl.get('vid'), pl['unit'])]
            pl['rec'] = num(_d(pl['rec']) + sum((_d(ln['qty']) for ln in mine), Z))
            if any(ln.get('tg') for ln in mine) or pl.get('tg'):  # NCT-1: đã nhận phần tặng
                pl['rtg'] = num(_d(pl.get('rtg')) + sum((_d(ln.get('tg')) for ln in mine), Z))
        done = all(_pleft(x) <= 0 for x in po.lines)
        po.st = 'Hoàn tất' if done else 'Nhận một phần' if d.get('short', 'open') == 'open' else 'Hoàn tất (thiếu)'
        miss = [] if done or d.get('short') != 'need' else [(pl, _pleft(pl)) for pl in po.lines if _pleft(pl) > 0]
        po.recs, po.xe = [*po.recs, pn.no], {}
        po.save(update_fields=['lines', 'st', 'recs', 'xe'])
    got = {(ln['pid'], ln['vid'] or None) for _, _, _, ln in rows}
    got |= {(k['pid'], k.get('vid') or None) for p, _, _, ln in rows if ln.get('ra') and p.cb for k in p.cb.get('items', [])}  # rã lẻ: món thành phần cũng đã nhập
    need = board('need')
    if any((x['pid'], x.get('vid') or None) in got for x in need):
        Board.objects.update_or_create(pk='need', defaults={'value': [x for x in need if (x['pid'], x.get('vid') or None) not in got]})
    if po and miss:  # người dùng 2026-11-28: NCC giao thiếu / không có → đóng đơn mua, phần thiếu vào Cần mua (đặt nơi khác)
        _to_need(po, miss, user)
    audit(request, 'pn', pn.no, None, {'sid': sp and sp.id, 'payable': num(payable), 'pay': num(pay), 'lines': len(rows), 'po': head['po']})
    return {**_result(pn, user, [p for p, _, _, _ in rows]), 'cost': list(cs.values())}


@transaction.atomic
def pn_adjust(no, d, user, request):
    """MH-9C6 POST purchase/receipts/<no>/dcn {lines [{i, qty?, price?, dT?, dV?, vr?, to?}], why, appr}: phiếu điều chỉnh ĐCN… gắn với phiếu nhập NCC.
    NH-2 ("đồng ý" 2026-11-28): to {pid, vid, unit?} = đổi sang hàng khác (nhập nhầm mã): trừ kho món sai (đủ tồn mới cho), cộng kho món đúng,
    vốn món sai bỏ phần đã nhập, vốn món đúng nhận giá nhập thực của dòng; giá giữ → nợ NCC không đổi (đổi cả SL / giá thì tính như MH-9).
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
    new, sw = [], {}
    for i, ln in enumerate(pn.lines):
        x = ch.get(i, {})
        if x and ln.get('ra'):
            raise ApiError('invalid', 'Dòng rã lẻ khi nhập: điều chỉnh bằng Trả NCC / kiểm kho', {'row': i})
        keep = {k: v for k, v in ln.items() if k not in ('net', 'real', 'rb', 'nb', 'kids')}
        to = x.get('to') if isinstance(x.get('to'), dict) else None
        if to and (to.get('pid'), to.get('vid') or '') != (ln.get('pid'), ln.get('vid') or ''):
            if ln.get('kids'):
                raise ApiError('invalid', 'Dòng combo đóng sẵn: đổi hàng bằng Trả NCC rồi nhập lại', {'row': i})
            try:
                sw[i] = _pline(i, ln)  # món sai (hàng, loại, hệ số) theo dòng đang hiệu lực
            except ApiError:
                raise ApiError('invalid', 'Món trên phiếu đã lưu trữ / gộp: đổi hàng bằng kiểm kho', {'row': i}) from None
            np = Product.objects.filter(pk=to.get('pid')).first()
            unit = to.get('unit') or (ln['unit'] if np and any(u.get('n') == ln['unit'] for u in np.units) else (np.buy_unit if np else ''))
            keep = {**{k: v for k, v in keep.items() if k not in ('cd', 'km')}, 'pid': to.get('pid'), 'vid': to.get('vid') or None, 'unit': unit}
        nl = {**keep, **{k: x[k] for k in ('qty', 'tg', 'price', 'dT', 'dV', 'vr', 'tt', 'kg', 'pk') if k in x}}  # NKG-1: dòng theo cân giữ kg / giá kg (thành tiền tính lại)
        if 'tt' not in x and any(k in x for k in ('qty', 'price', 'dT', 'dV')):  # TTN-1 đợt 2: sửa SL / giá / CK → bỏ thành tiền chốt cũ
            nl.pop('tt', None)
        new.append(nl)
    rows = [_pline(i, x, True) for i, x in enumerate(new)]
    if not any(_d(ln['qty']) for _p, _v, _f, ln in rows):
        raise ApiError('invalid', 'Bỏ hết các dòng: dùng Trả NCC thay vì điều chỉnh')
    if any(not _d(ln['qty']) and i in sw for i, (_p, _v, _f, ln) in enumerate(rows)):
        raise ApiError('invalid', 'Dòng bỏ (SL 0) không đổi sang hàng khác')
    out, goods, od, _fee, payable = calc(pn.data, rows)
    by = use_appr(d.get('appr'), user, f'Điều chỉnh phiếu nhập {pn.no}', chu=True)
    a_no = next_no('ĐCN', StockDoc)  # lỗi phía sau → cả giao dịch (kể cả số) quay lại
    sm, cats, moves, chs = stock_map(), {c.id: c for c in Category.objects.all()}, [], []
    gr, cur = _grp(rows, out), {}  # NH-1: vốn / tồn chạy theo từng món (dòng sau đọc kết quả dòng trước, không đọc lại bản cũ)
    for i, ((p, var, f, ln), r) in enumerate(zip(rows, out, strict=True)):
        o = pn.lines[i]
        qb0 = (_d(o['qty']) + _d(o.get('tg'))) * f
        dq, dv = r['qb'] - qb0, r['real'] - _d(o.get('rb')) * qb0
        if i in sw:  # NH-2: món sai trả lại phần đã nhập (kho + vốn), món đúng nhập như dòng mới
            op, ov, of_, _ol = sw[i]
            oq, okey = (_d(o['qty']) + _d(o.get('tg'))) * of_, (op.id, ov.key if ov else '')
            ost = cur[okey]['st'] if okey in cur else max(Z, sm.get(okey, Z))
            if ost < oq:
                raise ApiError('invalid', f'{op.name}: còn {num(ost)}, cần trả {num(oq)} để đổi sang {p.name} (đã bán / xuất bớt): sửa SL hoặc kiểm kho trước', {'row': i, 'field': 'to'})
            ot = ov or op
            oc0 = cur[okey]['c'] if okey in cur else (ot.cost if ov else ot.cost_fix) or Z
            if _cm(op, cats, ov) == 'bq':
                oc1 = r0((oc0 * ost - _d(o.get('rb')) * oq) / (ost - oq)) if ost - oq > 0 else oc0
            else:  # vốn cố định: phiếu nhập đã ghi đè → lấy lại vốn trước phiếu (nhật ký vốn của chính phiếu), nếu sau đó chưa ai đổi
                lg = CostLog.objects.filter(product=op, key=ov.key if ov else '', src__startswith=f'Phiếu nhập {pn.no}').order_by('-id').first()
                oc1 = lg.o if lg and lg.v == oc0 and lg.o else oc0
            cur[okey] = {'c': oc1, 'st': ost - oq}
            moves.append((op, ov, -oq))
            if oc1 != oc0 and oc1 > 0:
                if ov:
                    ov.cost = oc1
                    ov.save(update_fields=['cost'])
                else:
                    op.cost_fix = oc1
                    op.save(update_fields=['cost_fix'])
                CostLog.objects.create(product=op, key=ov.key if ov else '', o=oc0, v=oc1, by=user, src=f'{a_no} đổi hàng {pn.no}')
            chs.append({'i': i, 'to': [f"{o['pid']}|{o.get('vid') or ''}", f"{p.id}|{var.key if var else ''}"], 'q': [o['qty'], ln['qty']], 'p': [o['price'], ln['price']]})
            qb0, dq, dv = Z, r['qb'], r['real']
        elif not dq and abs(dv) < 1:
            continue
        key = (p.id, var.key if var else '')
        st = cur[key]['st'] if key in cur else max(Z, sm.get(key, Z))
        if dq < 0 and st + dq < 0:
            raise ApiError('invalid', f'{p.name}: giảm {num(-dq)} quá tồn hiện có ({num(st)})', {'row': i, 'field': 'qty'})
        if i not in sw:
            chs.append({'i': i, 'q': [o['qty'], ln['qty']], 'p': [o['price'], ln['price']], 'd': [o.get('dV'), ln['dV']]})
        if dq:
            moves.append((p, var, dq))
        use = _use(gr.get(key, []))
        if any(r is y for _l, y in use):
            tgt = var or p
            c0 = cur[key]['c'] if key in cur else (tgt.cost if var else tgt.cost_fix) or Z
            fixed = ln.get('cd') or _cm(p, cats, var) != 'bq'
            q = sum((y['qb'] for _l, y in use), Z)
            c1 = r0(sum((y['real'] for _l, y in use), Z) / q) if fixed and q else (r0((c0 * st + dv) / (st + dq)) if st + dq > 0 else c0)
            cur[key] = {'c': c1, 'st': st + dq}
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
    pn.lines = [{**ln, 'net': num(r['net']), 'real': num(r0(r['ru'])), 'rb': float(round(r['rb'], 2)), 'nb': float(round(r['nb'], 2)), **({'kids': o['kids']} if o.get('kids') else {})}
                for (_p, _v, _f, ln), r, o in zip(rows, out, pn.lines, strict=True) if _d(ln['qty'])]  # NH-2b: dòng SL 0 rời phiếu (gốc giữ ở data.org)
    pn.data = data
    pn.save(update_fields=['lines', 'data'])
    audit(request, 'pn_dcn', a_no, {'payable': num(payable - dn)},
          {'pn': pn.no, 'why': why, 'dn': num(dn), 'lines': chs, 'appr': by.name if by != user else ''})
    return {'no': a_no, 'pn': pn.no, 'dn': num(dn), 'pur': state(user), 'prods': _prods([p for p, _, _ in moves] + [p for p, _, _, _ in rows] + [x[0] for x in sw.values()])}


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
def collect(d, user, request):
    """NCT-1 7a POST purchase/collect {sid, amt, m, d, note}: NCC nợ cửa hàng (sổ nợ âm: trả hàng trừ nợ, giảm giá HĐ…) trả tiền →
    phiếu thu PT… vào sổ quỹ ("Thu NCC trả tiền") + sổ nợ NCC dòng thu (amt +). Tối đa bằng số NCC đang nợ. Chỉ Chủ / Người nhà."""
    _mgr(user)
    sp = Supplier.objects.select_for_update().filter(pk=d.get('sid')).first()
    if not sp:
        raise ApiError('invalid', 'Chọn NCC', {'field': 'sid'})
    owe = -debts().get(sp.id, Z)
    amt = dec(d.get('amt'), 'amt')
    if owe <= 0:
        raise ApiError('invalid', f'{sp.name} không nợ cửa hàng', {'field': 'amt'})
    if amt <= 0 or amt > owe:
        raise ApiError('invalid', f'Thu từ 1đ đến số NCC đang nợ ({num(owe):,}đ)'.replace(',', '.'), {'field': 'amt', 'owe': num(owe)})
    m = d.get('m') if d.get('m') in PAY_M else 'Tiền mặt'
    dd = doc_date(d.get('d'), user, d.get('dAppr'), 'Ngày phiếu thu')
    note = str(d.get('note') or '').strip()[:200]
    from sales.models import Receipt
    no = next_no('PT', Receipt)
    cash(no, 'ncc', acc_of(m), amt, 'Thu NCC trả tiền', user, sp.name, note)
    SupMove.objects.create(supplier=sp, kind='thu', ref=no, amt=amt, d=dd, by=user)
    audit(request, 'sup_collect', no, {'owe': num(owe)}, {'sid': sp.id, 'amt': num(amt), 'm': m, 'note': note})
    return {'pt': {'no': no, 'sid': sp.id, 'amt': num(amt), 'm': m, 'd': _off(dd), 'note': note, 'left': num(owe - amt), 'by': user.name}, 'pur': state(user)}


@transaction.atomic
def pn_disc(no, d, user, request):
    """NCT-1 8a POST purchase/receipts/<no>/gh {t % | đ, v, why}: NCC giảm giá HĐ sau khi đã nhập kho (phiếu GH…, ghi thêm như phiếu điều chỉnh).
    Phần giảm chia theo tiền từng dòng → vốn: BQ = vốn tồn hiện tại giảm theo phần giảm của số còn tồn (đã bán hết: không đổi, ghi "đã bán hết");
    vốn cố định: trừ thẳng phần giảm / đơn vị. Nợ: gạch phần HĐ còn nợ trước, dư gạch nợ khác của NCC (cũ trước), còn dư = NCC nợ cửa hàng.
    Không thu / chi tiền. Một HĐ giảm nhiều lần, tổng không quá phải trả. Chỉ Chủ / Người nhà."""
    _mgr(user)
    pn = Pn.objects.select_for_update().filter(no=no).first()
    if not pn or pn.st != 'nhap' or not pn.supplier_id:
        raise ApiError('invalid', 'Chỉ giảm giá phiếu nhập NCC đã nhập kho')
    why = str(d.get('why') or '').strip()[:160]
    if not why:
        raise ApiError('invalid', 'Giảm giá HĐ: cần lý do', {'field': 'why'})
    pay0, done = _d(pn.data.get('payable')), sum((_d(g['amt']) for g in pn.data.get('gh', [])), Z)
    v = dec(d.get('v'), 'v')
    amt = r0(pay0 * v / 100) if d.get('t', '%') == '%' else r0(v)
    if amt <= 0 or amt > pay0 - done:
        raise ApiError('invalid', f'Giảm từ 1đ đến {num(pay0 - done):,}đ (phải trả HĐ trừ phần đã giảm)'.replace(',', '.'), {'field': 'v'})
    rows = []
    for i, ln in enumerate(pn.lines):
        try:
            p, var, f, _ln = _pline(i, {**ln, 'price': ln.get('price') or 0})
        except ApiError:
            p = None
        rows.append((i, ln, p, var, f, _d(ln.get('real') or 0) * _d(ln['qty'])))
    tot = sum((x[5] for x in rows), Z)
    if tot <= 0:
        raise ApiError('invalid', 'Phiếu không có dòng có tiền để chia phần giảm')
    g_no = next_no('GH')
    sm, cats, ls, ps, left = stock_map(), {c.id: c for c in Category.objects.all()}, [], [], amt
    pays = [x for x in rows if x[5] > 0]
    for k, (i, ln, p, var, f, val) in enumerate(pays):
        sh = left if k == len(pays) - 1 else r0(amt * val / tot)
        left -= sh
        o = {'i': i, 's': num(sh)}
        if not p or ln.get('ra'):
            ls.append({**o, 'x': 'không đổi vốn (hàng lưu trữ / rã lẻ)'})
            continue
        tgt, qb = var or p, (_d(ln['qty']) + _d(ln.get('tg'))) * f
        c0, st = (tgt.cost if var else tgt.cost_fix) or Z, max(Z, sm.get((p.id, var.key if var else ''), Z))
        if ln.get('cd') or _cm(p, cats, var) != 'bq':
            c1 = max(Z, r0(c0 - sh / qb)) if qb else c0
        elif st <= 0:
            ls.append({**o, 'o': num(c0), 'n': num(c0), 'x': 'đã bán hết'})
            continue
        else:
            c1 = max(Z, r0((c0 * st - sh * min(st, qb) / qb) / st))
        ls.append({**o, 'o': num(c0), 'n': num(c1), **({'x': f'còn {num(st)}/{num(qb)}'} if st < qb else {})})
        if c1 != c0:
            if var:
                var.cost = c1
                var.save(update_fields=['cost'])
            else:
                p.cost_fix = c1
                p.save(update_fields=['cost_fix'])
            CostLog.objects.create(product=p, key=var.key if var else '', o=c0, v=c1, by=user, src=f'{g_no} giảm giá HĐ {pn.no}')
            ps.append(p)
    sp = Supplier.objects.select_for_update().get(pk=pn.supplier_id)
    paid = _paid()[0]
    al = min(amt, max(Z, pay0 - paid.get(pn.no, Z)))
    alloc = [{'no': pn.no, 'amt': num(al)}] if al > 0 else []
    if amt > al:
        alloc += _alloc(sp, amt - al)[0]
    txt = f'NCC giảm giá HĐ {pn.no}' + (f' (HĐ {pn.inv})' if pn.inv else '') + f' · {why}'
    Adj.objects.create(no=g_no, supplier=sp, amt=-amt, d=timezone.localdate(), why=txt[:200], alloc=alloc, by=user)
    SupMove.objects.create(supplier=sp, kind='gh', ref=g_no, amt=-amt, d=timezone.localdate(), by=user)
    pn.data = {**pn.data, 'gh': [*pn.data.get('gh', []), {'no': g_no, 'amt': num(amt), 'why': why, 'by': user.name, 'at': timezone.now().isoformat(),
                                                          't': '%' if d.get('t', '%') == '%' else 'đ', 'v': num(v), 'ls': ls, 'al': alloc}]}
    pn.save(update_fields=['data'])
    owe = debts().get(sp.id, Z)
    audit(request, 'pn_gh', g_no, None, {'pn': pn.no, 'amt': num(amt), 'why': why, 'alloc': alloc, 'ls': ls})
    return {'no': g_no, 'pn': pn.no, 'amt': num(amt), 'hd': num(al), 'debt': num(owe), 'ls': ls, 'pur': state(user), 'prods': _prods(ps)}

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
                   lines=[{k: ln[k] for k in ('pid', 'vid', 'unit', 'qty', 'tg', 'rec', 'price') if k in ln} for ln in ls], by=user)
        nos.append(po.no)
        audit(request, 'po', po.no, None, {'sid': sp.id, 'lines': len(ls)})
    if 'need' in d:
        put_board('need', d['need'], user, request)
    return {'nos': nos, 'pur': state(user)}


def po_status(no, d, user, request):
    _mgr(user)
    po = Po.objects.filter(no=no).first()
    if 'hen' in d:  # VC-2: Việc cần làm › Trả trước NCC: đã gọi NCC → ghi chú + ngày cần hàng mới (nhắc lại khi qua ngày này)
        if not po or po.st not in OPEN_PO:
            raise ApiError('invalid', 'Đơn mua đã đóng')
        t = timezone.localdate()
        try:
            hen = date.fromisoformat(str(d['hen']))
        except ValueError:
            raise ApiError('invalid', 'Ngày hẹn không đúng', {'field': 'hen'}) from None
        if not t <= hen <= t + timedelta(days=60):
            raise ApiError('invalid', 'Ngày hẹn từ hôm nay tới 60 ngày', {'field': 'hen'})
        note = str(d.get('note') or '').strip()[:120]
        before, po.exp = po.exp, hen
        po.log = [*(po.log or []), {'at': timezone.now().isoformat(timespec='minutes'), 'by': user.name, 't': f'Gọi NCC{": " + note if note else ""} · nhắc lại sau {hen:%d/%m}'}][-20:]
        po.save(update_fields=['exp', 'log'])
        audit(request, 'po_hen', no, {'exp': before.isoformat()}, {'exp': hen.isoformat(), 'note': note})
        return {'pur': state(user)}
    st = d.get('st')
    if not po or po.st not in OPEN_PO or st not in ('NCC xác nhận', 'Đã huỷ') or (st == 'Đã huỷ' and po.st == 'Nhận một phần') or po.xe:
        raise ApiError('invalid', 'Không đổi được trạng thái đơn mua')
    before, po.st = po.st, st
    po.save(update_fields=['st'])
    audit(request, 'po_st', no, {'st': before}, {'st': st})
    return {'pur': state(user)}


def _pleft(pl):
    """SL còn chờ của dòng đơn mua = đặt − đã nhận − đã xử lý (MH-11: chuyển Cần mua / bỏ mua)."""
    return max(Z, _d(pl['qty']) - _d(pl['rec']) - _d(pl.get('x')))


def _to_need(po, miss, user, sign=1):
    """Phần thiếu [(dòng đơn, SL theo đơn vị dòng)] vào Cần mua (đơn vị nhỏ nhất), nguồn 'ncc', ghi số đơn + NCC cũ. sign=-1: hoàn tác (trừ lại)."""
    need, ps = board('need'), {p.id: p for p in Product.objects.filter(pk__in=[pl['pid'] for pl, _ in miss])}
    for pl, q in miss:
        p = ps.get(pl['pid'])
        if not p:
            continue
        qb, key = q * unit_need(p, pl.get('vid'), pl['unit']), (pl['pid'], pl.get('vid'))
        x = next((x for x in need if (x['pid'], x.get('vid')) == key), None)
        note = f'{po.no}: NCC giao thiếu {num(q)} {pl["unit"]} · NCC cũ {po.supplier.name}'
        if sign < 0:
            if x:
                left = _d(x.get('qty')) - qb
                if left > 0:
                    x['qty'] = num(left)
                else:
                    need.remove(x)
        elif x:
            x['qty'], x['note'] = num(_d(x.get('qty')) + qb), ((x.get('note') or '') + ' · ' + note).strip(' ·')[:200]
        else:
            need.append({'at': _now(), 'pid': pl['pid'], 'vid': pl.get('vid'), 'qty': num(qb), 'src': 'ncc', 'asks': 0, 'by': user.name, 'note': note[:200], 'osid': po.supplier_id})
    Board.objects.update_or_create(pk='need', defaults={'value': need})


@transaction.atomic
def po_short(no, d, user, request):
    """MH-11 ("đồng ý" 2026-11-28, wireframe mh-11.html W1 · W2): phần thiếu / không giao của đơn mua đang mở.
    lines [{i, a: need (chuyển Cần mua) | bo (bỏ mua)}], why (bỏ mua: mặc định "NCC không có hàng") → dòng ghi x (SL đã xử lý) + xs nhật ký;
    hết phần chờ → "Hoàn tất (thiếu)" (trả trước dư: NCC giữ, như huỷ đơn). {undo: k}: hoàn tác lần xử lý k (trạng thái + Cần mua). Chủ / Người nhà."""
    _mgr(user)
    po = Po.objects.select_for_update().filter(no=no).first()
    if not po:
        raise ApiError('not_found', 'Không có đơn mua này', status_code=404)
    if d.get('undo'):
        k = str(d['undo'])
        back, st0 = [], None
        for pl in po.lines:
            xs = [x for x in pl.get('xs') or [] if x.get('k') == k]
            for x in xs:
                st0 = st0 or x.get('st0')
                pl['x'] = num(max(Z, _d(pl.get('x')) - _d(x['q'])))
                if x['a'] == 'need':
                    back.append((pl, _d(x['q'])))
            if xs:
                pl['xs'] = [x for x in pl['xs'] if x.get('k') != k]
        if not st0:
            raise ApiError('invalid', 'Không có lần xử lý này để hoàn tác')
        if back:
            _to_need(po, back, user, -1)
        po.st = st0
        po.save(update_fields=['lines', 'st'])
        audit(request, 'po_short_undo', po.no, None, {'k': k})
        return {'pur': state(user)}
    if po.st not in OPEN_PO:
        raise ApiError('invalid', 'Đơn mua không còn mở')
    why = str(d.get('why') or '').strip()[:120] or 'NCC không có hàng'
    k, at, chs, miss = timezone.now().strftime('%y%m%d%H%M%S%f'), timezone.localtime().isoformat(timespec='minutes'), [], []
    for x in d.get('lines') or []:
        i, a = (x.get('i'), x.get('a')) if isinstance(x, dict) else (None, None)
        if not isinstance(i, int) or not 0 <= i < len(po.lines) or a not in ('need', 'bo'):
            raise ApiError('invalid', 'Dòng xử lý không đúng')
        pl = po.lines[i]
        q = _pleft(pl)
        if q <= 0:
            continue
        pl['x'] = num(_d(pl.get('x')) + q)
        pl.setdefault('xs', []).append({'k': k, 'a': a, 'q': num(q), 'by': user.name, 'at': at, 'st0': po.st, **({'why': why} if a == 'bo' else {})})
        chs.append({'i': i, 'a': a, 'q': num(q)})
        if a == 'need':
            miss.append((pl, q))
    if not chs:
        raise ApiError('invalid', 'Không có dòng nào còn chờ để xử lý')
    if miss:
        _to_need(po, miss, user)
    if all(_pleft(pl) <= 0 for pl in po.lines):
        po.st = 'Hoàn tất (thiếu)'
    po.save(update_fields=['lines', 'st'])
    audit(request, 'po_short', po.no, None, {'k': k, 'lines': chs, 'why': why})
    return {'k': k, 'st': po.st, 'pur': state(user)}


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
    if d.get('lay'):  # PTT-1 C2: đã nhận ở nhà xe {lay: {by, k}} (hàng chưa nhập kho)
        if not po.xe or po.xe.get('lay'):
            raise ApiError('invalid', 'Đơn chưa ghi gửi xe hoặc đã nhận')
        lk = int(dec(d['lay'].get('k') or 0, 'k'))
        if lk < 0:
            raise ApiError('invalid', 'Số kiện nhận không âm', {'field': 'k'})
        po.xe = {**po.xe, 'lay': True, 'layBy': str(d['lay'].get('by') or user.name).strip()[:60], 'layK': lk, 'layAt': timezone.localdate().isoformat()}
        po.save(update_fields=['xe'])
        audit(request, 'po_xe_lay', po.no, before, po.xe)
        return {'no': po.no, 'pur': state(user)}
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
        try:  # PTT-1 C2: ngày hẹn hàng tới bến (trống = không hẹn)
            hen = date.fromisoformat(str(d['hen'])) if d.get('hen') else None
        except ValueError:
            raise ApiError('invalid', 'Ngày hẹn tới không đúng', {'field': 'hen'}) from None
        if hen and hen < dd:
            raise ApiError('invalid', 'Ngày hẹn tới trước ngày gửi', {'field': 'hen'})
        po.xe = {**({'hen': hen.isoformat()} if hen else {}), 'xe': x.id, 'xeName': x.name, 'xePhone': x.phone, 'ben': x.ben, 'd': dd.isoformat(), 'k': k, 'bn': str(d.get('bn') or '').strip()[:60],
                 'cuoc': num(cuoc), 'cuocBy': 'ncc' if d.get('cuocBy') == 'ncc' else 'ch', 'prev': po.xe.get('prev') or po.st}
        po.st = 'Hàng ở nhà xe'
    po.save(update_fields=['xe', 'st'])
    audit(request, 'po_xe', po.no, before or None, po.xe or None)
    return {'no': po.no, 'pur': state(user)}


@transaction.atomic
def prepay(d, user, request):
    """PTT-1 C1 trả trước cho NCC, gắn đơn mua (R1 a): {po, amt, m, note} · chưa có đơn: {sid, amt, m, note, exp} tạo đơn nhanh (chưa có dòng hàng).
    Phiếu chi PC (sổ quỹ trừ tiền, sổ nợ NCC −) · alloc [{no: đơn, amt, pre: 1}] → _paid chia vào phiếu nhập của đơn khi hàng về."""
    _mgr(user)
    amt, m = dec(d.get('amt'), 'amt'), d.get('m') if d.get('m') in PAY_M else 'Tiền mặt'
    if amt <= 0:
        raise ApiError('invalid', 'Số tiền trả trước phải lớn hơn 0', {'field': 'amt'})
    note = str(d.get('note') or '').strip()[:100]
    if d.get('po'):
        po = Po.objects.select_for_update(of=('self',)).filter(no=d['po']).select_related('supplier').first()
        if not po or po.st not in OPEN_PO:
            raise ApiError('invalid', 'Đơn mua không còn mở', {'field': 'po'})
    else:
        sp = Supplier.objects.filter(pk=d.get('sid'), arch=False).first()
        if not sp:
            raise ApiError('invalid', 'Chọn NCC', {'field': 'sid'})
        try:
            exp = date.fromisoformat(str(d.get('exp') or (timezone.localdate() + timedelta(days=7))))
        except ValueError:
            raise ApiError('invalid', 'Ngày cần hàng không đúng', {'field': 'exp'}) from None
        po = _make(Po, 'DM', supplier=sp, exp=exp, lines=[], by=user)
    sp = po.supplier
    pc = _make(Pay, 'PC', supplier=sp, amt=amt, m=m, why=(f'Trả trước {po.no}' + (f' · {note}' if note else ''))[:160],
               alloc=[{'no': po.no, 'amt': num(amt), 'pre': 1}], by=user)
    SupMove.objects.create(supplier=sp, kind='tt', ref=pc.no, amt=-amt, d=timezone.localdate(), by=user)
    cash(pc.no, 'ncc', acc_of(m), -amt, 'Trả trước NCC', user, sp.name, note=po.no)
    audit(request, 'sup_prepay', pc.no, None, {'po': po.no, 'sid': sp.id, 'amt': num(amt), 'm': m})
    return {'pc': pc.no, 'po': po.no, 'pur': state(user)}


NEED_KEYS = ('at', 'tg', 'pid', 'vid', 'qty', 'src', 'asks', 'by', 'note', 'sid', 'price', 'buy', 'sig', 'typed', 'osid')  # osid: MH-12 NCC cũ đã giao thiếu (gợi ý NCC khác)  # sig: dấu tồn lúc Báo hết ở POS (POS đợt 24/10)


def _now():
    return timezone.now().isoformat(timespec='milliseconds')


def _got_after(keys):
    """{(pid, vid): mốc ISO} → các khoá đã có phiếu nhập (đã nhập kho) sau mốc của nó."""
    if not keys:
        return set()
    at = {k: datetime.fromisoformat(v) for k, v in keys.items() if _iso(v)}
    if not at:
        return set()
    out = set()
    for pn in Pn.objects.filter(st='nhap', at__gt=min(at.values())).only('at', 'lines'):
        ks = {(ln.get('pid'), ln.get('vid') or None) for ln in pn.lines} | {(c.get('pid'), c.get('vid') or None) for ln in pn.lines for c in ln.get('kids') or []}
        out |= {k for k in ks if k in at and pn.at > at[k]}
    return out


def _iso(v):
    try:
        return datetime.fromisoformat(str(v)).tzinfo is not None
    except ValueError:
        return False


def _typed(t):
    """MH-4 (\"đồng ý MH-C4\"): mốc tồn đã gõ ở Cần mua {v, at, by?} — máy khác cũng thấy tồn đổi sau lúc gõ; CM-3: by = người đếm (ô Tồn khoá). Sai dạng → bỏ."""
    try:
        if not (isinstance(t, dict) and t.get('at')):
            return None
        return {'v': num(dec(t['v'], 'typed')), 'at': str(t['at'])[:25], **({'by': str(t['by'])[:40]} if t.get('by') else {})}
    except (ApiError, KeyError):
        return None


SUG_KEYS = ('k', 'pid', 'vid', 'nm', 'oc', 'nc', 'ob', 'nb', 'nbm', 'gs', 'st', 'below', 'no', 'at', 'rep')  # MH-8: dòng gợi ý (+ giá đang sửa dở)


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
        old = {(x['pid'], x.get('vid') or None): x for x in board('need')}
        k_ = lambda x: (x['pid'], x.get('vid') or None)  # noqa: E731
        if not user.mgr:  # nhân viên ngoài không nhận giá dự kiến: giữ phần Chủ đã chọn
            value = [{**x, **{k: old[k_(x)][k] for k in ('price',) if k in old.get(k_(x), {})}} for x in value]
        # mốc thêm dòng (at) do máy chủ giữ · dòng không còn trên máy chủ mà mang mốc cũ + đã có phiếu nhập sau mốc
        # = máy mở trang cũ gửi lại dòng phiếu nhập đã xoá → bỏ (người dùng 2026-12-08: dễ mua thêm nhầm)
        back = {k_(x): x['at'] for x in value if k_(x) not in old and x.get('at')}
        gone = _got_after(back)
        value = [{**x, 'at': old[k_(x)].get('at')} if k_(x) in old else {**x, 'at': x.get('at') or _now()} for x in value if k_(x) not in gone]
        value = [{k: v for k, v in x.items() if v is not None} for x in value]
    Board.objects.update_or_create(pk=key, defaults={'value': value})
    return value


@transaction.atomic
def quote_one(d, user):
    """GP-1 (DUYỆT WIREFRAME GP-1, "đồng ý" 2026-11-19): ghi MỘT báo giá NCC (POS / Cần mua), không gửi cả bảng → hai máy ghi cùng lúc không đè nhau.
    Cùng NCC + hàng / loại + đơn vị: báo giá mới thay cũ. Ngày báo = hôm nay, người ghi = người đăng nhập; hạn mặc định 30 ngày.
    Ghi thêm một dòng Lịch sử giá (what "báo giá NCC …", không tính là đổi giá bán)."""
    _mgr(user)
    sid, pid, vid, unit = str(d.get('sid') or ''), str(d.get('pid') or ''), d.get('vid') or None, str(d.get('unit') or '').strip()
    s = Supplier.objects.filter(pk=sid).first()
    p = Product.objects.filter(pk=pid).first()
    if not s or not p:
        raise ApiError('invalid', 'Thiếu NCC hoặc hàng', {'field': 'sid' if not s else 'pid'})
    if vid and not p.vars.filter(key=vid, gone=False).exists():
        raise ApiError('invalid', 'Loại không có', {'field': 'vid'})
    if not unit or len(unit) > 20:
        raise ApiError('invalid', 'Đơn vị không hợp lệ', {'field': 'unit'})
    price = dec(d.get('price'), 'price')
    if price <= 0:
        raise ApiError('invalid', 'Giá báo phải lớn hơn 0', {'field': 'price'})
    try:
        exp = int(d.get('exp') or 30)
    except (TypeError, ValueError):
        exp = 0
    if not 1 <= exp <= 365:
        raise ApiError('invalid', 'Hạn báo giá 1–365 ngày', {'field': 'exp'})
    b, _ = Board.objects.select_for_update().get_or_create(pk='quotes', defaults={'value': []})
    same = lambda q: (q['sid'], q['pid'], q.get('vid'), q['unit']) == (sid, pid, vid, unit)  # noqa: E731
    old = next((q for q in b.value if same(q)), None)
    t = timezone.localdate()
    b.value = [{'sid': sid, 'pid': pid, 'vid': vid, 'unit': unit, 'price': num(price), 'by': user.name[:40],
                'at': t.isoformat(), 'expAt': (t + timedelta(days=exp)).isoformat()}, *[q for q in b.value if not same(q)]]
    b.save(update_fields=['value'])
    from catalog.models import PriceLog
    from catalog.services import QW
    PriceLog.objects.create(product=p, key=vid or '', o=old['price'] if old else None, v=price, by=user, src='POS / Mua hàng',
                            what=(f'{QW} {s.name}'[:37 - len(unit)] + ' /' + unit)[:40])
    return [_q_front(q) for q in b.value]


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
    lai = [c for c in last.values() if c.st == 'lai' and not c.adj]  # HHG-1: đếm lại theo đợt kiểm (adj = số đợt) không vào Báo kho
    if lai:  # người dùng 2026-12-08: món đã đếm trong đợt kiểm kho sau lần báo → hết yêu cầu (không cần phiếu báo kho nữa)
        from stock.models import Turn
        tk = {}
        for pid, vid, at in Turn.objects.filter(at__gt=min(c.at for c in lai), product_id__in={c.product_id for c in lai}).values_list('product_id', 'vid', 'at'):
            tk[(pid, vid)] = max(at, tk.get((pid, vid), at))
        lai = [c for c in lai if not ((t := tk.get((c.product_id, c.vid))) and t > c.at)]
    return {'counts': [_c_front(c) for c in cs],
            'recount': [{'pid': c.product_id, 'vid': c.vid or None, 'note': c.why, 'by': c.done_by, 'from': c.no} for c in lai]}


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
                need.append({'at': _now(), 'pid': p.id, 'vid': vid or None, 'qty': num(q), 'src': f'{BK_SRC[src]} · {no}', 'asks': int(src == 'hoi'), 'by': user.name,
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
    if a == 'rc_bo':  # người dùng 2026-12-08: Chủ / Người nhà bỏ yêu cầu đếm lại (đã đếm cách khác / không cần nữa) → giữ tồn máy
        ks = {(str(x.get('pid')), x.get('vid') or '') for x in d.get('keys') or [] if isinstance(x, dict)}
        cs = [c for c in Count.objects.select_for_update(of=('self',)).filter(st='lai', adj='', product_id__in={k[0] for k in ks}) if (c.product_id, c.vid) in ks]
        if not cs:
            raise ApiError('invalid', 'Không còn yêu cầu đếm lại nào để bỏ (đã có người đếm / bỏ? tải lại)')
        why = ('bỏ yêu cầu đếm lại · ' + str(d.get('why') or '').strip())[:200].rstrip(' ·')
        for c in cs:
            c.st, c.why, c.done_by = 'bo', why, user.name
            c.save(update_fields=['st', 'why', 'done_by'])
        audit(request, 'count_rc_bo', ','.join(str(c.id) for c in cs), None, {'n': len(cs)})
        return {'pur': state(user)}
    cs = list(Count.objects.select_for_update(of=('self',)).filter(pk__in=ids, st='cho').select_related('product'))
    if not cs or len(cs) != len(set(ids)):
        raise ApiError('invalid', 'Có món đã được xử lý (máy khác?): tải lại trang')
    if a == 'sua':
        c, v = cs[0], dec(d.get('cnt'), 'cnt')
        c.note = (c.note + ' · ' if c.note else '') + f'{user.name} sửa {num(c.cnt)} → {num(v)}'
        c.cnt = v
        c.save(update_fields=['cnt', 'note'])
        return {'pur': state(user)}
    if a not in ('duyet', 'bo', 'lai', 'kk'):
        raise ApiError('invalid', 'Thao tác không hợp lệ')
    adj = ''
    if a == 'kk':  # HHG-1 W4 ("đồng ý" 2026-12-05): Yêu cầu đếm lại → đợt kiểm kho gồm các món (không còn vào Báo kho)
        from stock.services import create as kk_new
        r = kk_new({'sc': {'picks': [[c.product_id, c.vid or ''] for c in cs]}, 'who': d.get('who'), 'note': str(d.get('note') or 'Đếm lại từ Duyệt tồn')[:300]}, user, request)
        adj, a = r['no'], 'lai'  # lai + adj = số đợt: không hiện ở "Chủ yêu cầu đếm lại" của Báo kho
        d = {**d, 'why': f'đếm lại · đợt {adj}'}
    if a == 'duyet':
        sm, lines = stock_map(), []
        for c in cs:
            var = c.product.vars.filter(key=c.vid).first() if c.vid else None
            cost = (var.cost if var else c.product.cost_fix) or Z
            if abs((c.cnt - c.sys) * cost) >= BIG and user.role != 'chu':
                raise ApiError('forbidden', f'{c.product.name}: lệch lớn (≥ 200.000đ theo vốn) chỉ Chủ duyệt', status_code=403)
            # bán / xuất sau lúc đếm nhiều hơn số đếm (hàng đã rời kệ trước lúc đếm, bill ghi sau) → không để tồn âm: tối thiểu 0
            lines.append({'pid': c.product_id, 'vid': c.vid, 'v': max(Z, c.cnt + sm.get((c.product_id, c.vid), Z) - c.sys)})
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
    if a == 'duyet':  # người dùng 2026-12-01: đã duyệt tồn → dòng Cần mua cùng món có mốc "đã đếm" (ô Tồn khoá, như đếm ở Cần mua · CM-3)
        got = {(c.product_id, c.vid or ''): c for c in cs}
        nd = board('need')
        if any((x.get('pid'), x.get('vid') or '') in got for x in nd):
            at = timezone.now().isoformat()[:25]
            Board.objects.update_or_create(pk='need', defaults={'value': [{**x, 'typed': {'v': num(sm.get((x['pid'], x.get('vid') or ''), Z)), 'at': at, 'by': got[k].by.name[:40]}}
                                                                          if (k := (x.get('pid'), x.get('vid') or '')) in got else x for x in nd]})
    return {'adj': adj, 'pur': state(user), 'stock': [{'pid': c.product_id, 'vid': c.vid or None, 'v': num(sm.get((c.product_id, c.vid), Z))} for c in cs]}


# ---------- Lát C · B7: sổ nợ một NCC theo ngày chứng từ ----------
KRANK = {'dau': 0, 'pn': 1, 'dn': 2, 'tn': 2, 'gh': 2, 'tt': 3, 'thu': 3, 'dc': 4}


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
    whys.update(Adj.objects.filter(no__in=[m.ref for m in ms if m.kind in ('dc', 'gh')]).values_list('no', 'why'))
    from cash.models import Cash  # NCT-1 phiếu thu NCC trả tiền
    whys.update({c.no: c.cat + (' · ' + c.note if c.note else '') for c in Cash.objects.filter(no__in=[m.ref for m in ms if m.kind == 'thu'])})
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
TN_NEXT = {'goi': ('gom',), 'gom': ('goi',), 'giao': ('goi',), 'lay': ('giao',), 'xong': ('giao',), 've': ('giao',), 'huy': ('gom', 'goi')}
TN_MGR = ('giao', 'lay', 'xong', 've')
TN_KIND = ('tra', 'doi', 'sua')  # đụng kho, nợ, tiền: chỉ Chủ / Người nhà
STALE, STALE_XE = 7, 2  # ngày dừng ở một bước → Việc cần làm · MH-6: đóng gói / gửi xe mà NCC chưa lấy: 2 ngày


def _xe_wait(t):
    return t.st == 'giao' and t.ship.get('how') == 'xe' and not t.ship.get('lay')


def _due(t):
    return STALE_XE if t.st == 'goi' or _xe_wait(t) else STALE


def _tlog(st, user, **kw):
    return {'st': st, 'at': timezone.now().isoformat(timespec='minutes'), 'by': user.name, **kw}


def _tn_front(t, mgr, extra=None):
    o = {'no': t.no, 'kind': t.kind or 'tra', 'sid': t.supplier_id, 'off': _off(t.at), 'from': t.src or (t.pn.no if t.pn_id else ''), 'why': t.why, 'st': t.st, 'ship': t.ship,
         'stOff': _off(t.st_at) if t.st_at else _off(t.at), 'gBy': t.g_by, 'rej': t.rej, 'log': t.log,
         'items': [{k: x.get(k) for k in ('pid', 'vid', 'unit', 'qty', *(('np',) if mgr else ())) if x.get(k) is not None or k != 'np'} for x in t.items],
         'lines': [{**{k: x.get(k) for k in ('pid', 'vid', 'unit', 'qty')}, 'src': 'chưa có phiếu nhập' if x.get('np') else x.get('pno') or (t.pn.no if t.pn_id else ''),
                    **({'acc': x['acc']} if x.get('acc') is not None else {}), **({'back': x['back']} if x.get('back') else {}),
                    **({'price': x.get('price')} if mgr else {})} for x in t.lines]}
    if mgr:
        o.update(val=num(t.val), how=t.how, **({'fee': num(t.fee), 'feeHow': t.fee_how} if t.fee else {}), **(extra or {}))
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


def _np0(p, vid, unit):
    """MH-15: giá mặc định phần trả không có phiếu nhập = giá vốn hiện tại (loại / hàng) × hệ số đơn vị"""
    v = next((x for x in p.vars.all() if x.key == vid), None) if vid else None
    c = v.cost if v and v.cost is not None else p.cost_fix
    return r0(_d(c or 0) * unit_need(p, vid, unit))


def _np(p, it, x, mgr, n):
    """giá phần không phiếu: Chủ / Người nhà gửi np (> 0, ≤ 3 lần giá vốn nếu có vốn) · nhân viên / trống = giá vốn hiện tại"""
    d0 = _np0(p, it['vid'], it['unit'])
    if not mgr or x.get('np') in (None, ''):
        return d0
    v = r0(dec(x['np'], 'np', n))
    if v <= 0:
        raise ApiError('invalid', f'{p.name}: giá trả phần chưa có phiếu nhập phải > 0', {'row': n, 'field': 'np'})
    if d0 > 0 and v > d0 * 3:
        raise ApiError('invalid', f'{p.name}: giá trả {num(v)} gấp hơn 3 lần giá vốn {num(d0)} — kiểm tra lại số', {'row': n, 'field': 'np'})
    return v


def _items(d, sid, skip=None, mgr=False, rows=None):
    """MH-15: SL chia vào phiếu nhập cũ của NCC (mới trước); phần thiếu = trả không gắn phiếu, giá np (lưu ở item).
    rows (list) = nhận chi tiết từng dòng cho xem trước (kể cả dòng SL 0)."""
    rets, out, val = _rets(skip), [], Z
    for n, x in enumerate(d.get('items') or []):
        q = dec(x.get('qty') or 0, 'qty', n)
        p = Product.objects.prefetch_related('vars').filter(pk=x.get('pid')).first()
        if not p:
            raise ApiError('invalid', f'Dòng {n + 1}: không có hàng', {'row': n})
        it = {'pid': p.id, 'vid': x.get('vid') or None, 'unit': str(x.get('unit') or ''), 'qty': num(q)}
        unit_need(p, it['vid'], it['unit'], n)
        ps, miss = _pieces(sid, it, rets) if q > 0 else ([], Z)
        np = _np(p, it, x, mgr, n)
        if rows is not None:
            rows.append({'pcs': [{'pno': y['pno'], 'qty': y['qty'], 'price': y['price']} for y in ps], 'miss': num(max(miss, Z)), 'np': num(np)})
        if q <= 0:
            continue
        if miss > 0:
            it['np'] = num(np)
        val += sum((_d(y['qty']) * _d(y['price']) for y in ps), Z) + max(miss, Z) * np
        out.append(it)
    if not out and rows is None:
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
    if d.get('preview'):  # MH-15: xem trước giá từng dòng (Chủ / Người nhà), không lưu
        _mgr(user)
        rows = []
        _, val = _items(d, sid, t.pk if t else None, True, rows)
        return {'rows': rows, 'val': num(val)}
    items, val = _items(d, sid, mgr=user.mgr)
    why = str(d.get('why') or 'Hàng lỗi')[:120]
    kind = d.get('kind') if d.get('kind') in TN_KIND else (t.kind if t else 'tra')
    if t:
        t.items, t.why, t.val, t.kind = items, why, val, kind
        t.log = [*t.log, _tlog('gom', user, do='sua')]
        t.save(update_fields=['items', 'why', 'val', 'kind', 'log'])
    else:
        t = _make(Tn, 'TN', supplier_id=sid, how='', why=why, lines=[], items=items, val=val, kind=kind, by=user, st='gom', st_at=timezone.now(), log=[_tlog('gom', user)])
    audit(request, 'tn_gom', t.no, None, {'items': len(items)})
    now = d.get('now')
    if now is not None and now is not False:  # MH-15 đợt 2: đổi / sửa gửi now = {} (không hỏi tiền)
        _mgr(user)
        _go(t, 'goi', {}, user)
        _go(t, 'giao', {'by': user.name}, user)
        if t.kind == 'tra':  # MH-15 đợt 2: NCC đổi / sửa giao ngay → dừng ở "Đang ở NCC"
            _go(t, 'xong', {'how': now.get('how') if isinstance(now, dict) else 'debt'}, user)
        audit(request, 'sup_return', t.no, None, {'val': num(t.val), 'how': t.how, 'kind': t.kind})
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
    if to in ('xong', 've') and _xe_wait(t):
        raise ApiError('invalid', f'{t.no}: hàng còn ở nhà xe — bấm "NCC đã lấy ở nhà xe" trước')
    if (to == 've') != (t.kind in ('doi', 'sua')) and to in ('xong', 've'):
        raise ApiError('invalid', f'{t.no}: ' + ('phiếu NCC đổi / sửa — dùng "Nhận hàng về"' if to == 'xong' else 'phiếu trả hàng không có bước nhận về'))
    if to == 've':
        return _ve(t, d, user)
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
            if miss > 0:  # MH-15: phần không có phiếu nhập — giá đã chốt lúc gom (np), thiếu thì giá vốn hiện tại
                ps.append({'pn': None, 'pno': '', 'i': None, 'np': True, 'pid': it['pid'], 'vid': it.get('vid'), 'unit': it['unit'], 'qty': num(miss),
                           'price': num(_d(it['np']) if it.get('np') is not None else _np0(p, it['vid'], it['unit']))})
            StockMove.objects.create(doc=doc, product=p, variant=var, qty=-q * f)
            for y in ps:
                val += _d(y['qty']) * _d(y['price'])
                if y['pno'] and y['pno'] not in src:
                    src.append(y['pno'])
            lines += ps
        t.lines, t.val, t.src, t.g_by = lines, val, ', '.join(src), str(d.get('by') or user.name)[:80]
        t.pn = Pn.objects.filter(pk=next((x['pn'] for x in lines if x.get('pn')), None)).first()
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
    """Chuyển bước phiếu trả: do = goi | gom (mở lại) | giao {by, ship} | lay (NCC đã lấy ở nhà xe) | xong {acc[], rej, how} | ve {back[], rest, fee, feeHow} (NCC đổi / sửa) | huy."""
    t = _tn_get(no)
    to = str(d.get('do') or '')
    if to not in TN_NEXT:
        raise ApiError('invalid', 'Bước không hợp lệ')
    _go(t, to, d, user)
    audit(request, 'tn_' + to, t.no, None, {'val': num(t.val)} if to in ('xong', 've') else None)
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


def _ve(t, d, user):
    """MH-15 đợt 2: nhận hàng NCC đổi / sửa về (nhiều lần) · back[] SL từng dòng (0…còn ở NCC) → cộng kho ·
    rest: phần còn ở NCC = cho (chờ tiếp) | debt (trừ nợ) | cash (NCC hoàn tiền) | bo (không tính) → Hoàn tất · fee + feeHow (NCC sửa)."""
    bs, got, doc, kw = d.get('back') or [], Z, None, {}
    for n, x in enumerate(t.lines):
        left = _d(x['qty']) - _d(x.get('back') or 0)
        b = dec(bs[n], 'back', n) if n < len(bs) and bs[n] not in (None, '') else Z
        if b < 0 or b > left:
            raise ApiError('invalid', f'Dòng {n + 1}: nhận về từ 0 tới {num(left)}', {'row': n})
        if b > 0:
            if doc is None:
                k = sum(1 for g in t.log if g.get('st') == 've') + 1
                doc = StockDoc.objects.create(no=f'{t.no}R{k}', kind='tn', why=f'Nhận {"đổi" if t.kind == "doi" else "sửa"} về · {t.no}', by=user)
            p = Product.objects.prefetch_related('vars').get(pk=x['pid'])
            var = next((v for v in p.vars.all() if v.key == x['vid']), None) if x['vid'] else None
            StockMove.objects.create(doc=doc, product=p, variant=var, qty=b * unit_need(p, x['vid'], x['unit']))
            x['back'] = num(_d(x.get('back') or 0) + b)
            got += b
    fee = dec(d.get('fee') or 0, 'fee')
    if fee < 0 or (fee and t.kind != 'sua'):
        raise ApiError('invalid', 'Phí sửa không hợp lệ', {'field': 'fee'})
    if fee:
        fh = 'cash' if d.get('feeHow') == 'cash' or not t.supplier_id else 'debt'
        if fh == 'debt':
            SupMove.objects.create(supplier=t.supplier, kind='tn', ref=t.no, amt=fee, d=timezone.localdate(), by=user)
        else:
            fc = _make(Pay, 'PC', supplier=None, amt=fee, m='Tiền mặt', why=f'Phí sửa hàng NCC · {t.no}', by=user)
            cash(fc.no, 'ncc', 'tm', -fee, 'Phí sửa hàng NCC', user, t.supplier.name if t.supplier_id else '', t.no)
        t.fee, t.fee_how, kw['fee'], kw['feeHow'] = t.fee + fee, fh, num(fee), fh
    left = [(x, _d(x['qty']) - _d(x.get('back') or 0)) for x in t.lines]
    rest = d.get('rest') if d.get('rest') in ('cho', 'debt', 'cash', 'bo') else 'cho'
    if not got and not fee and rest == 'cho':
        raise ApiError('invalid', 'Chưa nhận món nào')
    if all(q <= 0 for _, q in left):
        t.st, t.how, t.val = 'xong', 'none', Z
    elif rest != 'cho':
        amt = sum((q * _d(x['price']) for x, q in left), Z)
        how = 'none' if rest == 'bo' or not amt else ('debt' if rest == 'debt' and t.supplier_id else 'cash')
        if how == 'debt':
            SupMove.objects.create(supplier=t.supplier, kind='tn', ref=t.no, amt=-amt, d=timezone.localdate(), by=user)
        elif how == 'cash':
            cash(t.no, 'ncc', 'tm', amt, 'NCC hoàn tiền (không đổi / sửa được)', user, t.supplier.name if t.supplier_id else '')
        t.st, t.how, t.val, kw['rest'] = 'xong', how, amt if how != 'none' else Z, rest
    if t.st == 'xong':
        t.st_at = timezone.now()
    t.lines = [*t.lines]
    t.log = [*t.log, _tlog('ve', user, got=num(got), **kw)]
    t.save()


def tn_away(user):
    """MH-15 đợt 2: Việc cần làm › Đang ở NCC — phiếu NCC đổi / sửa đã giao còn hàng chưa về (nhân viên: không giá)."""
    now, out = timezone.now(), []
    for t in Tn.objects.filter(st='giao', kind__in=('doi', 'sua')).select_related('supplier').order_by('st_at'):
        left = sum((_d(x['qty']) - _d(x.get('back') or 0) for x in t.lines), Z)
        days = (now - t.st_at).days if t.st_at else 0
        out.append({'no': t.no, 'kind': t.kind, 'sup': t.supplier.name if t.supplier_id else '', 'supPhone': t.supplier.phone if t.supplier_id else '',
                    'left': num(left), 'days': days, 'late': days > STALE, **({'val': num(sum((( _d(x['qty']) - _d(x.get('back') or 0)) * _d(x['price']) for x in t.lines), Z))} if user.mgr else {})})
    return out


def tn_stale(user):
    """Phiếu trả dừng ở một bước quá STALE ngày (Việc cần làm ở POS). Nhân viên: chỉ gom / đóng gói, không có giá."""
    now, sts = timezone.now(), ('gom', 'goi', 'giao') if user.mgr else ('gom', 'goi')
    qs = Tn.objects.filter(st__in=sts, st_at__lt=now - timedelta(days=STALE_XE)).select_related('supplier').order_by('st_at')
    return [{'no': t.no, 'sup': t.supplier.name if t.supplier_id else '', 'supPhone': t.supplier.phone if t.supplier_id else '', 'st': t.st,
             'days': (now - t.st_at).days, 'xe': t.ship.get('xeName', '') if _xe_wait(t) else '', 'xePhone': t.ship.get('xePhone', '') if _xe_wait(t) else '',
             **({'val': num(t.val)} if user.mgr else {})}
            for t in qs if (now - t.st_at).days > _due(t) and not (t.st == 'giao' and t.kind in ('doi', 'sua') and not _xe_wait(t))]
