"""Nghiệp vụ bán hàng (bước 7a). Dữ liệu vào / ra theo dạng frontend (lib/types.ts: Customer, Invoice, Ret).
S1: máy chủ không tin số POS gửi lên — kiểm giá sàn (cần mã duyệt), hạn mức nợ (cần mã duyệt), tổng tiền khớp dòng, tiền trả khớp tổng.
S2: giá từng dòng do POS tính (luật giá nằm ở lib/pricing.ts), máy chủ chưa tự tính lại bậc / nhóm / đơn vị.
Số phiếu: bộ đếm theo tiền tố (core.Seq, 7d G1), thử lại khi trùng."""
import re
from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.db import IntegrityError, transaction
from django.db.models import Max, Q, Sum
from django.utils import timezone

from catalog import combo
from catalog.models import Category, Product, StockDoc, StockMove
from catalog.services import EPS, bot_of, cut_front, cut_save, cut_state, dec, eff_war, num, setting, stock_map, unit_need, unit_of
from core import phones as ph
from core.auth import doc_date, floor_ok, lv_key, use_appr
from core.errors import ApiError
from core.models import audit, next_no

from cash.services import acc_of
from cash.services import post as cash

from . import work
from .models import Customer, CustMove, DebtAdj, Invoice, InvoiceLine, Receipt, Return, Ship, Work

POINT = {'earnPer': 10000, 'valuePerPoint': 100}  # = data/mock.ts pointRule
METHODS = ('cash', 'ck', 'card', 'salary', 'debt', 'cod')  # cod: thu khi giao (Giao nhận) — không vào quỹ, không thành nợ; nằm trên phiếu giao
PAY_TXT = [('cash', 'Tiền mặt'), ('ck', 'CK'), ('card', 'Thẻ'), ('salary', 'Trừ lương'), ('debt', 'Ghi nợ'), ('cod', 'COD')]
EDIT_MGR = ('type', 'member', 'group', 'limit')  # nhân viên ngoài không đổi loại khách, nhóm giá, hạn mức
CUST_LOG = (*EDIT_MGR, 'phones', 'memo', 'sup_id', 'arch', 'addrs')  # nhật ký sửa khách: cũ → mới
Z = Decimal(0)


def r0(d):
    return d.quantize(Decimal(1), ROUND_HALF_UP)


def vnd(d):
    return f'{int(r0(d)):,}'.replace(',', '.')


# ---------- khách ----------
def balances(ids=None):
    """{cid: (nợ, điểm)} từ sổ khách."""
    q = CustMove.objects.all() if ids is None else CustMove.objects.filter(customer_id__in=ids)
    return {r['customer_id']: (r['a'] or Z, r['p'] or 0) for r in q.values('customer_id').annotate(a=Sum('amt'), p=Sum('pts'))}


def last_prices(mgr, days=365):
    """PMM-05 giá cũ theo khách: {cid: {'pid|vid|unit': [{p, d, at, q, hd, g, k, bd?, c?}]}} mới nhất trước, tối đa 5
    (Hỗ trợ giá v2: k = khung lúc bán, bd = % giảm cả bill). ponytail: đọc hết dòng HĐ trong năm, đủ cho tiệm nhỏ."""
    out = {}
    since = timezone.now() - timedelta(days=days)
    rows = InvoiceLine.objects.filter(inv__customer__isnull=False, inv__at__gte=since).select_related('inv', 'variant').order_by('-inv__at', '-inv_id', 'id')
    from catalog.merge import follower
    fw = follower()  # Gộp hàng: dòng HĐ của hàng đã gộp tính vào hàng / loại đích (chứng từ không sửa)
    for ln in rows:
        pid, vid = fw(ln.product_id, ln.variant.key if ln.variant else '')
        k = f'{pid}|{vid}|{ln.unit}'
        lst = out.setdefault(ln.inv.khach_id or ln.inv.customer_id, {}).setdefault(k, [])  # KH-1: giá cũ theo khách hàng dùng hàng
        if len(lst) < 5 and ln.qty:
            at, inf = timezone.localtime(ln.inv.at), ln.inv.info or {}
            x = {'p': int(r0(ln.total / ln.qty)), 'd': at.strftime('%d/%m'), 'at': at.date().isoformat(), 'q': num(ln.qty),
                 'hd': ln.inv.no, 'g': ln.inv.grp, 'k': ln.kh}
            if inf.get('disc') and inf.get('sub'):  # bill giảm cả bill (gồm Bớt nhanh): % trên tạm tính
                x['bd'] = round(float(inf['disc']) * 100 / float(inf['sub']), 1)
            if mgr and ln.cost is not None:
                x['c'] = int(r0(ln.cost * ln.base / ln.qty))
            lst.append(x)
    return out


def cust_front(c, bal, pm=None, adjs=None):
    debt, pts = bal.get(c.id, (Z, 0))
    o = {'id': c.id, 'name': c.name, 'type': c.type, 'member': c.member, 'group': c.group, 'phone': c.phone, 'phoneLabel': c.phone_label or None,
         'phones': ph.of(c),
         'debt': num(debt), 'limit': num(c.limit), 'points': pts, 'notes': c.notes, 'billOpts': c.bill_opts or {}, 'addrs': c.addrs}
    if c.last_pay:
        o['lastPay'] = c.last_pay
    if c.memo:
        o['memo'] = c.memo
    if c.sup_id:
        o['sup'] = c.sup_id
    if c.arch:
        o['arch'] = True
    if c.merged:
        o['merged'] = c.merged  # DT-2C1
    if c.pick:
        o['pick'] = c.pick  # NL-1
    if pm is not None:
        o['pm'] = pm.get(c.id, {})
    ad = (adjs if adjs is not None else _adjs([c.id])).get(c.id)
    if ad:
        o['adjs'] = ad
    return o


def _adjs(ids=None):
    """Lát D: 3 phiếu điều chỉnh nợ gần nhất của từng khách (thẻ khách)."""
    out = {}
    q = DebtAdj.objects.select_related('by').order_by('-at')
    for a in q if ids is None else q.filter(customer_id__in=ids):
        x = out.setdefault(a.customer_id, [])
        if len(x) < 3:
            x.append({'no': a.no, 'd': a.d.isoformat() if a.d else None, 'amt': num(a.amt), 'why': a.why, 'by': a.by.name})
    return out


def customer_one(cid):
    """FX-2: nợ + hạn mức mới nhất của một khách (POS đọc lại khi mở Thanh toán: máy quầy khác có thể vừa đổi)."""
    c = Customer.objects.filter(pk=cid).first()
    if not c:
        raise ApiError('not_found', 'Không có khách này', status_code=404)
    return cust_front(c, balances([c.id]))


def customers(user, arch=False):
    """ponytail: tính HĐ còn nợ cho từng khách đang nợ (vài truy vấn / khách), đủ cho tiệm vài trăm khách nợ.
    DT-1: last = ngày mua gần nhất · arch=True: chỉ khách lưu trữ (chip Lưu trữ ở Đối tác)."""
    bal, pm, ad, out = balances(), last_prices(user.mgr), _adjs(), []
    last = {r['customer_id']: r['m'] for r in Invoice.objects.filter(customer__isnull=False).values('customer_id').annotate(m=Max('at'))}
    for c in Customer.objects.filter(arch=arch).order_by('name'):
        o = cust_front(c, bal, pm, ad)
        if c.id in last:
            o['last'] = timezone.localdate(last[c.id]).isoformat()
        if o['debt'] > 0:
            ow = [x for x in owed(c, bal[c.id][0]) if x['no']]
            o['debtInv'], o['debtAge'] = len(ow), (ow[0]['age'] if ow else 0)
        out.append(o)
    return out


def save_customer(d, user, request, create=False):
    name = str(d.get('name') or '').strip()
    if not name:
        raise ApiError('invalid', 'Cần tên khách', {'field': 'name'})
    typ = d.get('type') or 'than'
    if typ not in dict(Customer.TYPE):
        raise ApiError('invalid', 'Loại khách không hợp lệ', {'field': 'type'})
    c = Customer.objects.filter(pk=d.get('id')).first() if not create else None
    if not create and not c:
        raise ApiError('not_found', 'Không có khách', status_code=404)
    new = {'type': typ, 'member': bool(d.get('member')), 'group': str(d.get('group') or 'Lẻ'), 'limit': dec(d.get('limit') or 0, 'limit')}
    appr = None
    if not user.mgr:  # nhân viên ngoài tạo khách thân thiết với nhóm giá Lẻ, hạn mức 0; không đổi loại / nhóm giá / hạn mức (rules/security.md)
        if create and (typ == 'nv' or new['limit'] or new['group'] != 'Lẻ'):
            raise ApiError('forbidden', 'Nhóm giá, hạn mức nợ, khách nhân viên: Người nhà / Chủ nhập', status_code=403)
        if c and any(getattr(c, k) != v for k, v in new.items()):
            # POS-2 C2: chỉ đổi nhóm giá (lưu vào hồ sơ) thì qua được bằng mã duyệt PIN Chủ; loại khách / hạn mức vẫn chỉ Người nhà / Chủ
            if not d.get('grpAppr') or any(getattr(c, k) != v for k, v in new.items() if k != 'group'):
                raise ApiError('forbidden', 'Đổi loại khách, nhóm giá, hạn mức cần Người nhà / Chủ', status_code=403)
            appr = use_appr(d['grpAppr'], user, f'Đổi nhóm giá khách {c.name}', chu=True)
    old_ph = {ph.digits(p['n'])[-9:] for p in ph.of(c)} if c else set()
    before = None
    if create:
        cid = str(d.get('id') or '').strip()
        if not cid or Customer.objects.filter(pk=cid).exists():
            cid = f'k{Customer.objects.count() + 1}'
            while Customer.objects.filter(pk=cid).exists():
                cid += 'x'
        c = Customer(id=cid, by=user.name)
    else:
        before = {k: str(getattr(c, k)) for k in CUST_LOG}
    c.name = name[:120]
    ph.take(c, d)  # Lát D: tối đa 3 số (nhãn + tên người); mọi vai trò sửa được, nhật ký ghi ai sửa
    if not d.get('dupOk'):  # DT-1: số MỚI trùng khách khác thì chặn (POS "VẪN TẠO" gửi dupOk); số trùng có sẵn từ trước giữ nguyên
        _dup_phone(c, {ph.digits(p['n'])[-9:] for p in ph.of(c)} - old_ph)
    if 'memo' in d:
        c.memo = str(d.get('memo') or '').strip()[:300]
    _link_sup(c, d, user)
    if 'arch' in d and bool(d['arch']) != c.arch:
        if not user.mgr:
            raise ApiError('forbidden', 'Lưu trữ khách: Người nhà / Chủ', status_code=403)
        owe = balances([c.id]).get(c.id, (Z, 0))[0] if c.pk and not create else Z
        if d['arch'] and owe:
            raise ApiError('invalid', f'Còn nợ {num(owe):,}đ: thu hoặc điều chỉnh nợ về 0 rồi mới lưu trữ'.replace(',', '.'), {'field': 'arch'})
        c.arch = bool(d['arch'])
    c.type, c.member, c.group, c.limit = new['type'], new['member'], new['group'], new['limit']
    c.notes, c.bill_opts, c.addrs = d.get('notes') or [], d.get('billOpts') or {}, d.get('addrs') or []
    c.last_pay = str(d.get('lastPay') or '')[:8]
    c.save()
    after = {k: str(getattr(c, k)) for k in CUST_LOG}
    if appr:
        after['duyệt'] = appr.name  # nhân viên đổi nhóm giá bằng PIN Chủ
    audit(request, 'cust_new' if create else 'cust_edit', c.id, before, after)
    d0 = dec(d.get('d0') or 0, 'd0') if create else Z
    if d0:  # Lát D: khách mới kèm nợ đầu kỳ = phiếu điều chỉnh không ngày
        _adj(c, d0, None, 'Nợ đầu kỳ', d.get('d0Appr'), user, request)
    return cust_front(c, balances([c.id]))


def _dup_phone(c, new):
    """DT-1: số (9 số cuối) vừa thêm đã thuộc khách khác chưa lưu trữ → chặn. ponytail: quét mọi khách (một truy vấn), đủ vài nghìn khách."""
    new = {x for x in new if len(x) >= 9}
    if not new:
        return
    for o in Customer.objects.filter(arch=False).exclude(pk=c.pk).only('id', 'name', 'phone', 'phones', 'phone_label'):
        for p in ph.of(o):
            if ph.digits(p['n'])[-9:] in new:
                raise ApiError('invalid', f'SĐT {p["n"]} đã thuộc khách "{o.name}"', {'field': 'phones', 'cid': o.id})


def _link_sup(c, d, user):
    """DT-1: khách ↔ NCC (một NCC một khách). Chỉ Chủ / Người nhà đổi; gửi lại đúng liên kết cũ (POS lưu cả hồ sơ) thì bỏ qua."""
    if 'sup' not in d or (d.get('sup') or None) == c.sup_id:
        return
    if not user.mgr:
        raise ApiError('forbidden', 'Liên kết NCC: Người nhà / Chủ', status_code=403)
    from purchase.models import Supplier
    s = Supplier.objects.filter(pk=d.get('sup'), arch=False).first() if d.get('sup') else None
    if d.get('sup') and not s:
        raise ApiError('invalid', 'Không có NCC này', {'field': 'sup'})
    o = Customer.objects.filter(sup=s).exclude(pk=c.pk).first() if s else None
    if o:
        raise ApiError('invalid', f'NCC "{s.name}" đã liên kết khách "{o.name}"', {'field': 'sup'})
    c.sup = s


# ---------- số phiếu ----------
def _role(cid, what):
    """KH-1C1 người mua hộ / giới thiệu: khách có hồ sơ, chưa lưu trữ (không khách mua nhanh)."""
    if cid in (None, ''):
        return None
    x = Customer.objects.select_for_update().filter(pk=cid, arch=False).first()
    if not x:
        raise ApiError('invalid', f'{what}: chọn khách có hồ sơ (không dùng khách mua nhanh)', {'field': 'buyer' if what == 'Người mua hộ' else 'ref'})
    return x


def _make(model, pre, **kw):
    for _ in range(5):
        try:
            with transaction.atomic():
                return model.objects.create(no=next_no(pre, model), **kw)
        except IntegrityError as e:
            if 'uid' in str(e):
                raise
    raise ApiError('busy', 'Máy chủ bận, thử lại')


def _stock_doc(no, kind, why, user):
    return StockDoc.objects.create(no=no, kind=kind, why=why, by=user)


# ---------- bán ----------
def _kh(x, grp, docx):
    """Hỗ trợ giá v2 (HG-1): khung giá lúc bán. POS gửi dạng có cấu trúc, máy chủ kiểm chặt: nhóm giá lấy từ HĐ, báo giá chỉ khi bill lập từ đúng phiếu,
    không nhận chữ tự do; sai / thiếu = None ("chưa rõ khung"), không chặn bán (khung chỉ để tham khảo, tiền vẫn kiểm giá sàn)."""
    if x.get('di') is not None and docx is not None:  # giá theo báo giá / đơn đặt (dòng lấy từ phiếu)
        return {'t': 'bg', 'g': grp, 'no': docx.no}
    k = x.get('kh') if isinstance(x.get('kh'), dict) else {}
    t = k.get('t')
    try:
        if t == 'nhom':
            return {'t': t, 'g': grp}
        if t == 'bac' and Decimal(str(k.get('min'))) > 0:
            return {'t': t, 'g': grp, 'min': num(Decimal(str(k['min'])))}
        if t == 'tay' and Decimal(str(k.get('lp'))) > 0:
            return {'t': t, 'g': grp, 'lp': int(r0(Decimal(str(k['lp']))))}
    except (ArithmeticError, ValueError, TypeError):
        pass
    return None


def pk_check(i, x, p, un, w, user, appr_used, ok=False):
    """POS-5b: dòng áp giá gói / bán theo đơn vị "Cân" — Chủ / Người nhà / nhân viên có quyền "Được áp giá gói" làm ngay;
    nhân viên chưa có quyền cần mã duyệt PIN Chủ / Người nhà của dòng (pka). ok = dòng lấy từ phiếu đã áp (báo giá / đơn)."""
    if not (x.get('pk') or w) or ok or user.can('goi'):
        return
    by = use_appr(x.get('pka'), user, f'Áp giá {"gói" if x.get("pk") else un} {p.name}')
    appr_used.append({'row': i, 'by': by.name, 'why': 'pk'})


def _floor(p, var):
    return (var.price * Decimal('0.85') / 100).quantize(Decimal(1), ROUND_HALF_UP) * 100 if var else p.floor


def _line(i, x, user, appr_used, seen, ok_price=None, pk_ok=False):
    p = Product.objects.filter(pk=x.get('pid')).prefetch_related('vars').first()
    if not p or p.st not in ('ban', 'tam'):  # BH-4: mã hàng tạm (mua ngoài) bán qua đơn đặt / báo giá
        why = f'{p.name} đang {p.get_st_display().lower()}' if p else 'Hàng không có'  # FX-1: ghi rõ hàng nào (giỏ trả sửa: linh kiện đã lưu trữ)
        raise ApiError('invalid', f'Dòng {i + 1}: {why}, không bán được', {'row': i, 'field': 'pid'})
    vid = x.get('vid') or ''
    var = None
    if p.attrs is not None:
        var = next((v for v in p.vars.all() if v.key == vid), None)
        if not var:
            raise ApiError('invalid', f'{p.name}: không có loại "{vid}"', {'row': i, 'field': 'vid'})
    pour = x.get('pour') or None
    u = unit_of(p, vid if var else None, x.get('unit')) or (p.units[0] if pour else None)  # Hồ sơ v3: đơn vị riêng của loại
    if not u:
        raise ApiError('invalid', f'{p.name}: không có đơn vị "{x.get("unit")}"', {'row': i, 'field': 'unit'})
    qty, total = dec(x.get('qty'), 'qty', i), dec(x.get('total'), 'total', i)
    if qty <= 0:
        raise ApiError('invalid', f'{p.name}: số lượng phải lớn hơn 0', {'row': i, 'field': 'qty'})
    base = qty * (Decimal(1) if pour else unit_need(p, vid if var else None, u['n'], i))  # Lát V: hệ số theo loại
    w = bool(u.get('w')) and u['f'] != 1 and not pour  # POS-5b đơn vị "Cân" (kg): SL là số kg cân thật
    if w and x.get('wm') is not None:  # hàng cắt lẻ bán theo kg: kho / kế hoạch cắt theo số mét đã cắt, tiền theo kg cân
        base = dec(x['wm'], 'wm', i)
        if base <= 0:
            raise ApiError('invalid', f'{p.name}: số mét đã cắt phải lớn hơn 0', {'row': i, 'field': 'wm'})
    pk_check(i, x, p, u['n'], w, user, appr_used, pk_ok)
    size = dec(pour['size'], 'pour.size', i) if pour else Decimal(1)
    floor = _floor(p, var) / size
    # S1 · V2 (7c): dưới sàn cần duyệt, trừ dòng đúng giá phiếu đã duyệt
    if total / base < floor - Decimal('0.5') and not (ok_price is not None and total / qty >= ok_price - Decimal('0.5')):
        # T5 · POS-10: mã duyệt ghi mức cho dòng; một mã dùng cho nhiều dòng cùng bill (hộp Hỗ trợ giá)
        by = floor_ok(x.get('appr') or '', user, f'Bán dưới giá sàn {p.name}', lv_key(p.id, vid if var else None, x.get('unit')), total, qty, seen)
        appr_used.append({'row': i, 'by': by.name, 'why': 'floor'})
    cost = var.cost if var else p.cost_fix
    return p, var, u, qty, base, total, (cost / size if cost is not None else None), pour and size


def _pour(p, var, liters, size):
    """VAR-10: trừ lít ở lon đang khui, hết thì khui lon mới (trừ 1 lon trong sổ kho). Giống lib/small.ts pourTake. Trả số lon khui."""
    o = (p.pour or {}).setdefault('open', {})
    have, opened = Decimal(str(o.get(var.key, 0))), 0
    stock = stock_map().get((p.id, var.key), Z)
    while have < liters and stock - opened > 0:
        opened += 1
        have += size
    o[var.key] = float(round(have - liters, 2))
    p.save(update_fields=['pour'])
    return opened


def _cut(p, plans, stock):
    """CUT · G4: áp ĐÚNG kế hoạch cắt quầy đã thấy (đoạn nào, khui mấy cuộn), không tự chọn lại — người đứng quầy cắt theo màn hình.
    Đoạn đã đổi / hết cuộn (máy khác vừa bán) → từ chối, trả danh sách mới để POS chọn lại. plans = [(mét của dòng, {mode, q, src, use, n, extra})]."""
    roll = Decimal(str(p.cut.get('roll') or 100))
    rem, rolls = cut_state(p, stock)
    rem = [{'id': r['id'], 'len': Decimal(str(r['len']))} for r in rem]

    def changed(msg):
        return ApiError('cut_changed', f'{p.name}: {msg}. Chọn lại cách cắt', {'pid': p.id, **cut_front(p, {(p.id, ''): stock})}, status_code=409)

    def take(rid, t):  # '(dư cuộn mới)' = đoạn dư của cuộn vừa khui ở dòng trước cùng bill
        ids = (rid, '') if rid == '(dư cuộn mới)' else (rid,)
        r = next((x for x in rem if x['id'] in ids and x['len'] >= t - EPS), None)
        if not r:
            raise changed(f'đoạn dở {rid} không còn đủ {num(t)} m')
        r['len'] -= t

    for q, pl in plans:
        m = pl.get('mode')
        if abs(dec(pl.get('q') or 0, 'cut.q') - q) > EPS:
            raise ApiError('mismatch', f'{p.name}: kế hoạch cắt không khớp số mét')
        if m == 'rem':
            take(pl.get('src'), q)
        elif m == 'join':
            use = [(u.get('id'), dec(u.get('t'), 'cut.t')) for u in pl.get('use') or []]
            if abs(sum((t for _, t in use), Z) - q) > EPS:
                raise ApiError('mismatch', f'{p.name}: nối đoạn không đủ số mét')
            if any(t <= 0 for _, t in use):  # CL-3: mỗi đoạn cắt > 0; không quá độ dài đoạn: take()
                raise ApiError('mismatch', f'{p.name}: số mét cắt mỗi đoạn phải lớn hơn 0')
            for rid, t in use:
                take(rid, t)
        elif m in ('roll', 'split'):
            n, extra = int(pl.get('n') or 0), m == 'split' and bool(pl.get('extra'))
            if n < 1 or n + extra > rolls:
                raise changed(f'không đủ cuộn nguyên (còn {rolls})')
            rolls -= n + extra
            rest = q - n * roll
            if m == 'roll' and rest <= EPS:
                rem.append({'id': '', 'len': -rest})
            elif m == 'split' and rest > EPS and pl.get('src'):
                take(pl['src'], rest)
            elif m == 'split' and rest > EPS and extra:
                rem.append({'id': '', 'len': roll - rest})
            elif m == 'roll' or rest > EPS:
                raise ApiError('mismatch', f'{p.name}: kế hoạch cắt không khớp số mét')
        else:
            raise ApiError('invalid', f'{p.name}: chưa chọn cách cắt (không có đoạn dở dài liền)')
    cut_save(p, rem)


def _packs(lines, rows, no, user):
    """HH-5a: dòng hàng lẻ rb {id, n} = rã n bộ đóng sẵn `id` (chứa hàng đó) · dòng bộ đóng sẵn mk = đóng thêm mk bộ từ hàng lẻ. Rã trước, rồi đóng."""
    rb, mk = [], []
    for i, (x, r) in enumerate(zip(lines, rows, strict=True)):
        p = r[0]
        if x.get('rb'):
            b = Product.objects.select_for_update().filter(pk=(x['rb'] or {}).get('id')).first()
            if not b or not (b.cb or {}).get('pack') or not any(k['pid'] == p.id for k in b.cb['items']):
                raise ApiError('invalid', f'{p.name}: bộ để rã không chứa hàng này', {'row': i})
            rb.append((b, 'r', x['rb'].get('n')))
        if x.get('mk'):
            if not (p.cb or {}).get('pack'):
                raise ApiError('invalid', f'{p.name}: không phải bộ đóng sẵn', {'row': i})
            mk.append((p, 'd', x['mk']))
    for b, mode, n in rb + mk:
        combo.pack(b, mode, n, user, ref=no)


def _pay(d):
    p = {k: dec((d.get('pay') or {}).get(k) or 0, 'pay.' + k) for k in METHODS}
    return p, sum(p.values(), Z)


def pay_text(info):
    return ' · '.join(f'{n} {vnd(Decimal(str(info["pay"][k])))}' for k, n in PAY_TXT if info.get('pay', {}).get(k)) or '—'


@transaction.atomic
def sell(d, user, request):
    """POST hoá đơn. d = {uid, cid, walk, group, lines[{pid,vid,unit,qty,total,note,as,pour,appr}], discount{type,val}, usePoints,
    delivery{on,fee,feeBy,...}, dep, src, ret{hd, rows[{i,qty,refund}], back, reason}, pay{cash,ck,card,salary,debt}, need, change, given, debtAppr}."""
    uid = str(d.get('uid') or '')[:40]
    if not uid:
        raise ApiError('invalid', 'Thiếu mã chống gửi trùng (uid)')
    old = Invoice.objects.filter(uid=uid).first()
    if old:  # POS gửi lại do mạng chập chờn: trả HĐ đã lưu, không tạo lần hai
        return sale_result(old)
    c = Customer.objects.select_for_update().filter(pk=d.get('cid')).first() if d.get('cid') not in (None, '', 'walk') else None
    if d.get('cid') not in (None, '', 'walk') and not c:
        raise ApiError('invalid', 'Không có khách', {'field': 'cid'})
    kh, buyer, ref = c, _role(d.get('buyer'), 'Người mua hộ'), _role(d.get('ref'), 'Người giới thiệu')  # KH-1
    ids = [x.id for x in (kh, buyer, ref) if x]
    if len(ids) != len(set(ids)):
        raise ApiError('invalid', 'Mỗi người chỉ giữ một vai trong bill (khách hàng / người mua hộ / người giới thiệu)', {'field': 'buyer'})
    if d.get('payer') == 'buyer':  # KH-1C2 bên chịu nợ = người mua hộ: HĐ ghi vào sổ người mua hộ
        if not buyer:
            raise ApiError('invalid', 'Chưa chọn người mua hộ để chịu nợ', {'field': 'payer'})
        c = buyer
    pc = c  # KH-1C3 bên nhận điểm: mặc định cùng bên chịu nợ; chuyển sang bên kia chỉ khi bên kia là thành viên
    if d.get('ptsTo') == 'other':
        pc = kh if c is buyer else buyer
        if not pc or not pc.member:
            raise ApiError('invalid', 'Bên nhận điểm phải là thành viên', {'field': 'ptsTo'})
    lines, appr = d.get('lines') or [], []
    if not lines and not d.get('ret'):
        raise ApiError('invalid', 'Bill chưa có hàng')
    seen, src = {}, d.get('src') or {}
    docx, okp = (None, {})
    if src.get('no'):  # bước 7c: bill lập từ báo giá / đơn đặt — phiếu có thật, cọc trừ không quá cọc còn
        from quotes.services import bill_check
        docx, okp = bill_check(src, lines, dec(d.get('dep') or 0, 'dep'))
    dls = docx.data['lines'] if docx else []
    pko = {i for i, x in enumerate(lines)  # POS-5b: dòng lấy từ phiếu (cùng hàng + đơn vị) đã kiểm áp gói lúc lưu phiếu
           if isinstance(x.get('di'), int) and 0 <= x['di'] < len(dls) and (dls[x['di']]['pid'], dls[x['di']]['unit']) == (x.get('pid'), x.get('unit'))}
    rows = [_line(i, x, user, appr, seen, okp.get(i), i in pko) for i, x in enumerate(lines)]
    sub = sum((r[5] for r in rows), Z)
    dc = d.get('discount') or {}
    dv = dec(dc.get('val') or 0, 'discount')
    disc = min(sub, r0(sub * min(dv, Decimal(100)) / 100) if dc.get('type') == 'pct' else dv)
    bal = balances([c.id]).get(c.id, (Z, 0)) if c else (Z, 0)
    pbal = bal if pc is c else balances([pc.id]).get(pc.id, (Z, 0))
    pts_used = 0
    if d.get('usePoints') and pc:
        pv = min(Decimal(pbal[1] * POINT['valuePerPoint']), sub - disc)
        pts_used = int(pv / POINT['valuePerPoint'])
    pts_v = Decimal(pts_used * POINT['valuePerPoint'])
    dl = d.get('delivery') or {}
    fee = dec(dl.get('fee') or 0, 'delivery.fee') if dl.get('on') and dl.get('feeBy', 'Khách') == 'Khách' else Z
    dep = min(dec(d.get('dep') or 0, 'dep'), max(Z, sub - disc - pts_v + fee)) if docx and docx.kind == 'order' else Z
    ret = _ret_check(d['ret'], user) if d.get('ret') else None
    grand = max(Z, sub - disc - pts_v + fee - dep) - (ret['refund'] if ret else Z)
    pay, paid = _pay(d)
    need, want = dec(d.get('need'), 'need', min0=False), bot_of(grand)  # Bớt lẻ: tự bớt số lẻ theo cửa hàng, mọi hình thức trả
    if need != want:
        raise ApiError('mismatch', f'Tổng tiền không khớp: máy chủ tính {vnd(want)}đ, POS gửi {vnd(need)}đ. Tải lại trang rồi thử lại', {'grand': num(want)})
    change = paid - need
    if need < 0:  # đổi hàng, cửa hàng hoàn khách: không thu
        if paid:
            raise ApiError('mismatch', 'Bill hoàn tiền khách không thu thêm')
    elif change < 0 or (change > 0 and not pay['cash']) or change > pay['cash']:
        raise ApiError('mismatch', 'Tiền khách trả chưa khớp số cần thu', {'need': num(need), 'paid': num(paid)})
    if pay['salary'] and (not c or c.type != 'nv'):
        raise ApiError('invalid', 'Trừ lương chỉ cho nhân viên')
    if pay['debt']:
        if not c:
            raise ApiError('invalid', 'Khách mua nhanh không ghi nợ (lưu thành khách thân thiết trước)')
        if bal[0] + pay['debt'] > c.limit:  # S1: vượt hạn mức cần duyệt
            by = use_appr(d.get('debtAppr'), user, f'Ghi nợ vượt hạn mức {c.name}', perm='no_vuot')
            appr.append({'by': by.name, 'why': 'limit'})
    from .pick import check as pick_check, po_of
    pick, po = pick_check(c, d, pay['debt'], user), po_of(c, d)  # NL-1C2 người lấy hàng thay khách / công ty · C4 Số đơn khách
    real = pay['cash'] + pay['ck'] + pay['card'] - max(Z, change)
    earn = int(min(real, max(need, Z)) // POINT['earnPer']) if pc and pc.member else 0
    pct = Decimal(str(setting('shop').get('hh') or 0)) if ref else Z  # KH-1C5 % chốt lúc bán, tính trên tiền hàng sau giảm
    info = {'sub': num(sub), 'disc': num(disc), 'discount': dc, 'pts': pts_used, 'earn': earn, 'fee': num(fee), 'dep': num(dep),
            'ret': num(ret['refund']) if ret else 0,
            'pay': {k: num(v) for k, v in pay.items() if v}, 'change': num(max(Z, change)), 'given': d.get('given'), 'delivery': dl if dl.get('on') else None,
            'src': d.get('src'), 'appr': appr, 'grand': num(grand), 'bot': num(grand - need), 'ckWait': bool(d.get('ckWait') and pay['ck']),
            **({'nship': True} if d.get('nship') and d.get('note') else {}), **({'pick': pick} if pick else {}), **({'po': po} if po else {})}
    # GC-1C3 ghi chú HĐ in phiếu giao · NL-1C3 người lấy · C4 số đơn khách
    inv = _make(Invoice, 'HD', uid=uid, customer=c, walk=d.get('walk') or {}, grp=str(d.get('group') or 'Lẻ')[:40], by=user,
                note=str(d.get('note') or '')[:300], total=need, debt=pay['debt'], info=info,
                khach=kh if kh and kh is not c else None, buyer=buyer, ref=ref, hh_pct=pct, hh=r0((sub - disc) * pct / 100) if pct else Z)
    cuts = {}
    for x, r in zip(lines, rows, strict=True):
        if r[0].cut:
            cuts.setdefault(r[0].id, (r[0], []))[1].append((r[4], x.get('cut') or {}))
    sm0 = stock_map() if cuts else {}
    for p, pls in cuts.values():
        _cut(p, pls, sm0.get((p.id, ''), Z))
    _packs(lines, rows, inv.no, user)  # HH-5a: POS đã hỏi Rã / Đóng thêm bộ → phiếu RB / ĐB kèm HĐ, trước khi trừ kho
    doc = _stock_doc(inv.no, 'bh', 'Bán hàng', user) if rows else None
    cats = {k.id: k for k in Category.objects.all()}
    for i, (x, (p, var, u, qty, base, total, cost, size)) in enumerate(zip(lines, rows, strict=True)):
        kids = combo.snap(p) if p.cb else None
        if p.cb and not p.cb.get('pack'):  # bán kèm: vốn = tổng vốn thành phần lúc bán (HH-5b: + công theo người làm)
            cost = combo.make_cost(p)
        if p.svc or any(k.get('svc') for k in kids or []):  # HH-5b dòng công → sổ công; vốn theo người làm
            wc = work.line_works(inv, i, x, p, qty, total, user, kids or [], sc=bool(d.get('sc')))
            cost = wc if p.svc else cost + (wc or Z)
        InvoiceLine.objects.create(inv=inv, product=p, variant=var, unit=u['n'] if not size else 'lít', qty=qty, base=base, total=total, cost=cost,
                                   note=str(x.get('note') or '')[:200], npr=_npr(x.get('np')), as_txt=str(x.get('as') or '')[:40],
                                   kh=_kh(x, inv.grp, docx), kids=kids,
                                   wty=_wty(x.get('wty'), i) if x.get('wty') is not None else eff_war(p, cats)[:20])
        if p.svc:
            continue
        if kids and not p.cb.get('pack'):  # bán kèm: trừ thẳng thành phần
            for kc, v, b, _k in combo.kids(p):  # kc: không đè c (khách của HĐ)
                StockMove.objects.create(doc=doc, product=kc, variant=v, qty=-b * base, note=f'trong combo {p.name}'[:120])
            continue
        mv = -_pour(p, var, base, size) if size and var else -base
        if mv:
            StockMove.objects.create(doc=doc, product=p, variant=var, qty=mv)
    if d.get('sc'):  # DV-C1: HĐ trả khách hàng sửa (công + linh kiện) — đóng các món, đối chiếu đã kiểm
        from svc.services import tra_hd
        tra_hd(d['sc'], inv, user)
    rh = str(d.get('refundHow') or '')
    if ret:  # đổi hàng mà hàng trả nhiều hơn hàng mua: cửa hàng hoàn phần chênh (tiền mặt / CK / trừ nợ)
        _ret_save(ret, user, how=f'Đổi hàng · HĐ {inv.no}' + (f' · hoàn {rh.lower()}' if need < 0 and rh else ''), ex=inv.no)
        if need < 0 and rh == 'Trừ nợ':
            if not c:
                raise ApiError('invalid', 'Khách mua nhanh không trừ nợ')
            CustMove.objects.create(customer=c, kind='tr', ref=inv.no, amt=need, by=user)
    # 7d sổ quỹ: tiền thực vào két / ngân hàng; CK chưa thấy về (P12) vào quỹ chờ đối soát
    who = c.name if c else ('Khách mua nhanh: ' + d['walk']['name'] if (d.get('walk') or {}).get('name') else 'Khách mua nhanh')
    if need >= 0:
        cash(inv.no, 'hd', 'tm', pay['cash'] - max(Z, change), 'Bán hàng', user, who)
        cash(inv.no, 'hd', 'cho' if d.get('ckWait') else 'nh', pay['ck'], 'Bán hàng · CK', user, who)
        cash(inv.no, 'hd', 'nh', pay['card'], 'Bán hàng · thẻ', user, who)
    elif rh in ('Tiền mặt', 'CK'):
        cash(inv.no, 'th', acc_of(rh), need, 'Hoàn tiền đổi hàng', user, who)
    from .ship import amend, make as ship_make  # Giao nhận: bill có giao tận nơi / đơn đặt nhận kiểu giao, gửi xe → phiếu giao (COD nằm trên phiếu)
    if rh == 'Trừ COD' and not d.get('pg'):
        raise ApiError('invalid', 'Trừ COD chỉ dùng khi sửa đơn đang chờ giao')
    # GN2-4 Sửa đơn: HĐ đổi / thêm hàng gắn vào phiếu giao cũ (không lập phiếu mới)
    ship = amend(str(d['pg']), inv, need, pay['cod'], rh, user) if d.get('pg') else ship_make(inv, dl, docx, src.get('batch'), pay['cod'])
    if c and (pay['debt'] or ((earn or pts_used) and pc is c)):
        CustMove.objects.create(customer=c, kind='bh', ref=inv.no, amt=pay['debt'], pts=earn - pts_used if pc is c else 0, by=user)
    if pc and pc is not c and (earn or pts_used):
        CustMove.objects.create(customer=pc, kind='bh', ref=inv.no, pts=earn - pts_used, by=user)
    if c and d.get('lastPay') in METHODS:
        Customer.objects.filter(pk=c.pk).update(last_pay=d['lastPay'])
    out = {}
    if docx:
        from quotes.services import on_bill
        out['doc'] = on_bill(docx, lines, inv.no, dep, src.get('batch'), user)
    if isinstance(d.get('sd'), int):  # P20: người soạn thấy "Đã thanh toán HĐ …"
        from core.models import MmOrder
        MmOrder.objects.filter(pk=d['sd'], kind='soan', st='dang').update(st='xong', hd=inv.no, upd=timezone.now())
    audit(request, 'sell', inv.no, None, {'total': num(need), 'debt': num(pay['debt']), 'appr': appr, 'dep': num(dep), 'src': d.get('src')})
    if ship:
        out['ship'] = ship.no
    return {**sale_result(inv), **out}


def sale_result(inv):
    ex = Return.objects.filter(ex=inv.no).first()  # đổi hàng: phiếu trả gắn HĐ mới
    nos = [inv.no] + [r.no for r in inv.returns.all()] + ([ex.no] if ex else [])
    keys = {(m.product_id, m.variant.key if m.variant else '') for m in StockMove.objects.filter(doc__no__in=nos).select_related('variant')}
    sm = stock_map()
    ps = Product.objects.filter(pk__in={ln.product_id for ln in inv.lines.all()} | {k[0] for k in keys})
    out = {'no': inv.no, 'stock': [{'pid': k[0], 'vid': k[1] or None, 'v': num(sm.get(k, Z))} for k in sorted(keys)],
           'open': {p.id: (p.pour or {}).get('open', {}) for p in ps if p.pour}, 'cut': {p.id: cut_front(p, sm) for p in ps if p.cut}}
    if inv.customer_id:
        out['cust'] = cust_front(inv.customer, balances([inv.customer_id]))
    if ex:
        out['ret'] = ex.no
    return out


# ---------- đổi / trả ----------
def _ret_check(r, user):
    inv = Invoice.objects.filter(no=r.get('hd')).first()
    if not inv:
        raise ApiError('invalid', 'Không có hoá đơn gốc', {'field': 'hd'})
    days, lim = (timezone.localdate() - timezone.localtime(inv.at).date()).days, int(setting('shop').get('retDays', 7))
    if days > lim:  # quá hạn đổi / trả (Chủ đặt): cần Người nhà / Chủ duyệt
        use_appr(r.get('appr'), user, f'HĐ {inv.no} đã {days} ngày, quá hạn đổi / trả {lim} ngày', perm='tra_han')
    ls = list(inv.lines.order_by('id'))
    done = {}  # (dòng, thành phần | None) → SL đã trả
    for old in inv.returns.all():
        for x in old.rows:
            done[(x['i'], x.get('k'))] = done.get((x['i'], x.get('k')), Z) + Decimal(str(x['qty']))
    rows, refund = [], Z
    for x in r.get('rows') or []:
        i = int(x.get('i', -1))
        if not 0 <= i < len(ls):
            raise ApiError('invalid', 'Dòng trả không có trong hoá đơn')
        q, f = dec(x.get('qty'), 'qty'), dec(x.get('refund') or 0, 'refund')
        if x.get('k') is not None:  # HH-5a trả lẻ thành phần combo: hoàn tối đa giá combo × tỉ lệ giá lẻ món đó
            k, kd = _kid_left(ls[i], i, int(x['k']), done)
            if q <= 0 or q > k:
                raise ApiError('invalid', f'{kd["name"]}: trả tối đa {num(k)} {kd["unit"]}')
            le = sum((Decimal(str(y['le'])) for y in ls[i].kids), Z) or Decimal(1)
            if f > r0(ls[i].total * Decimal(str(kd['le'])) / le * q / Decimal(str(kd['q'])) / ls[i].qty) + 1:
                raise ApiError('mismatch', f'{kd["name"]}: tiền hoàn vượt giá đã bán')
            rows.append({'i': i, 'k': int(x['k']), 'qty': num(q), 'refund': num(f)})
            refund += f
            continue
        left = ls[i].qty - done.get((i, None), Z) - _kid_used(ls[i], i, done)
        if q <= 0 or q > left:
            raise ApiError('invalid', f'{ls[i].product.name}: trả tối đa {num(left)}')
        if f > r0(ls[i].total * q / ls[i].qty) + 1:  # hoàn không quá giá đã bán phần trả (S2: bậc giá phần giữ lại do POS tính)
            raise ApiError('mismatch', f'{ls[i].product.name}: tiền hoàn vượt giá đã bán')
        rows.append({'i': i, 'qty': num(q), 'refund': num(f)})
        refund += f
    if not rows:
        raise ApiError('invalid', 'Chưa chọn hàng trả')
    back = 'loi' if r.get('back') == 'loi' else 'kho'
    return {'inv': inv, 'lines': ls, 'rows': rows, 'refund': refund, 'back': back, 'reason': str(r.get('reason') or '')[:200]}


def _kid_used(ln, i, done):
    """Bộ đã "vỡ" do trả lẻ thành phần (làm tròn lên) → không trả cả bộ được nữa."""
    return max((-(-done.get((i, k), Z) // Decimal(str(kd['q']))) for k, kd in enumerate(ln.kids or [])), default=Z)


def _kid_left(ln, i, k, done):
    if not ln.kids or not 0 <= k < len(ln.kids):
        raise ApiError('invalid', 'Thành phần trả không có trong combo')
    kd = ln.kids[k]
    return Decimal(str(kd['q'])) * (ln.qty - done.get((i, None), Z)) - done.get((i, k), Z), kd


def _ret_save(k, user, how, ex=''):
    ret = _make(Return, 'TH', inv=k['inv'], rows=k['rows'], back=k['back'], reason=k['reason'], refund=k['refund'], how=how[:120], ex=ex, by=user)
    for x in k['rows']:  # HH-5b trả dòng công = "chưa làm": bớt tiền thu + phải trả trong sổ công
        ln, q = k['lines'][x['i']], Decimal(str(x['qty']))
        kd = ln.kids[x['k']] if 'k' in x else None
        if kd and kd.get('svc'):
            work.ret_back(k['inv'], x['i'], kd['pid'], q, Decimal(str(kd['q'])) * ln.qty)
        elif not kd and ln.product.svc:
            work.ret_back(k['inv'], x['i'], '', q, ln.qty)
    if k['back'] == 'kho':  # hàng lỗi chờ xử lý: không về kho bán
        doc = _stock_doc(ret.no, 'th', f'Trả hàng HĐ {k["inv"].no}', user)
        for x in k['rows']:
            ln, q = k['lines'][x['i']], Decimal(str(x['qty']))
            if 'k' in x:  # HH-5a trả lẻ thành phần: về kho lẻ
                kd = ln.kids[x['k']]
                if kd.get('svc'):  # HH-5b công: không có kho
                    continue
                c = Product.objects.get(pk=kd['pid'])
                StockMove.objects.create(doc=doc, product=c, variant=c.vars.filter(key=kd['vid']).first() if kd['vid'] else None,
                                         qty=q * Decimal(str(kd['base'])) / Decimal(str(kd['q'])), note=f'trả lẻ từ combo {ln.product.name}'[:120])
                continue
            if ln.product.svc:  # HH-5b dịch vụ: không có kho
                continue
            if ln.kids and not (ln.product.cb or {}).get('pack'):  # bán kèm: thành phần về kho lẻ theo bản chụp lúc bán
                for kd in ln.kids:
                    if kd.get('svc'):  # ponytail: trả cả bộ giữ công (đã làm); trả công riêng ở dòng thành phần
                        continue
                    c = Product.objects.get(pk=kd['pid'])
                    StockMove.objects.create(doc=doc, product=c, variant=c.vars.filter(key=kd['vid']).first() if kd['vid'] else None,
                                             qty=Decimal(str(kd['base'])) * ln.base * q / ln.qty, note=f'trả combo {ln.product.name}'[:120])
                continue
            if ln.product.cut:  # hàng cắt lẻ trả về = một đoạn dở mới trên kệ
                p, q = Product.objects.get(pk=ln.product_id), ln.base * Decimal(str(x['qty'])) / ln.qty
                cut_save(p, [*cut_state(p, stock_map().get((p.id, ''), Z))[0], {'id': '', 'len': q}])
            StockMove.objects.create(doc=doc, product=ln.product, variant=ln.variant, qty=ln.base * Decimal(str(x['qty'])) / ln.qty)
    return ret


@transaction.atomic
def give_back(d, user, request):
    """Trả hàng hoàn tiền (không mua thêm). how: 'Tiền mặt' | 'CK' | 'Trừ nợ'."""
    return give(_ret_check(d, user), str(d.get('how') or 'Tiền mặt'), user, request)


def give(k, how, user, request):
    """Lưu phiếu trả đã kiểm (_ret_check) + hoàn tiền / trừ nợ. Dùng chung cho BH-1 hoàn tiền phần giao thiếu."""
    c = k['inv'].customer
    if how == 'Trừ nợ' and not c:
        raise ApiError('invalid', 'Khách mua nhanh không trừ nợ')
    ret = _ret_save(k, user, how)
    if how == 'Trừ nợ':
        CustMove.objects.create(customer=c, kind='tr', ref=ret.no, amt=-k['refund'], by=user)
    else:
        cash(ret.no, 'th', acc_of(how), -k['refund'], 'Hoàn tiền trả hàng', user, c.name if c else 'Khách mua nhanh')
    audit(request, 'return', ret.no, None, {'hd': k['inv'].no, 'refund': num(k['refund']), 'how': how})
    sr = sale_result(k['inv'])
    out = {'no': ret.no, 'stock': sr['stock'], 'cut': sr['cut']}
    if c:
        out['cust'] = cust_front(c, balances([c.id]))
    return out


# ---------- thu nợ ----------
DEBT_TERM = 30  # ngày: HĐ nợ quá hạn (pos.html DEBT_TERM); chuyển vào Cài đặt khi có màn Cài đặt


def owed(c, debt=None):
    """HĐ còn nợ của khách, cũ nhất trước: [{no, at, age, total, debt, left}]. Nợ không gắn HĐ (đầu kỳ, bước 7b) = dòng no ''."""
    paid = {}
    for r in Receipt.objects.filter(customer=c):
        for a in r.alloc:
            paid[a['no']] = paid.get(a['no'], Z) + Decimal(str(a['amt']))
    for a in DebtAdj.objects.filter(customer=c).exclude(alloc=[]):  # Lát D: điều chỉnh giảm gạch HĐ như thu nợ
        for x in a.alloc:
            if x['no']:
                paid[x['no']] = paid.get(x['no'], Z) + Decimal(str(x['amt']))
    for r in Return.objects.filter(inv__customer=c, how='Trừ nợ'):
        paid[r.inv.no] = paid.get(r.inv.no, Z) + r.refund
    out, today = [], timezone.localdate()
    for inv in Invoice.objects.filter(customer=c, debt__gt=0).order_by('at'):
        left = inv.debt - paid.get(inv.no, Z)
        if left > 0:
            d = timezone.localtime(inv.at).date()
            out.append({'no': inv.no, 'at': d.strftime('%d/%m'), 'age': (today - d).days, 'total': num(inv.total), 'debt': num(inv.debt), 'left': num(left)})
    debt = balances([c.id]).get(c.id, (Z, 0))[0] if debt is None else debt
    other = debt - sum((Decimal(str(o['left'])) for o in out), Z)
    if other > 0:
        out.insert(0, {'no': '', 'at': '', 'age': 0, 'total': num(other), 'debt': num(other), 'left': num(other)})
    return out


@transaction.atomic
def collect(d, user, request):
    """Thu nợ (hộp Thu nợ đã duyệt trong pos.html): nhiều hình thức trả + giảm / xoá nợ (cần duyệt); gạch nợ HĐ cũ trước hoặc theo alloc chọn tay;
    tiền thừa: over=credit ghi trả trước (nợ âm, trừ lần mua sau) | refund trả lại khách. Thành viên được cộng điểm trên tiền thực trả."""
    c = Customer.objects.select_for_update().filter(pk=d.get('cid')).first()
    if not c:
        raise ApiError('invalid', 'Chọn khách', {'field': 'cid'})
    pay = {k: dec((d.get('pay') or {}).get(k) or 0, 'pay.' + k) for k in ('cash', 'ck', 'card', 'salary')}
    disc, got = dec(d.get('disc') or 0, 'disc'), sum(pay.values(), Z)
    if pay['salary'] and c.type != 'nv':
        raise ApiError('invalid', 'Cấn trừ lương chỉ cho nhân viên')
    credit = got + disc
    if credit <= 0:
        raise ApiError('invalid', 'Nhập số tiền khách trả', {'field': 'pay'})
    appr = []
    if disc:
        by = use_appr(d.get('discAppr'), user, f'Giảm / xoá nợ {vnd(disc)}đ cho {c.name}', perm='giam_no')
        appr.append({'by': by.name, 'why': 'disc'})
    want = {a['no']: Decimal(str(a['amt'])) for a in d.get('alloc') or []} if d.get('alloc') is not None else None
    rest, alloc = credit, []
    for o in owed(c):
        a = min(Decimal(str(o['left'])), rest if want is None else want.get(o['no'], Z))
        if a > 0:
            alloc.append({'no': o['no'], 'amt': num(a), 'left': num(Decimal(str(o['left'])) - a)})
            rest -= a
    if rest < 0:
        raise ApiError('invalid', 'Số gạch nợ lớn hơn tiền khách trả')
    if not alloc:
        raise ApiError('invalid', 'Khách không còn nợ để gạch')
    over = 'refund' if d.get('over') == 'refund' else 'credit'
    real = pay['cash'] + pay['ck'] + pay['card'] - (rest if over == 'refund' else Z)
    pts = int(max(real, Z) // POINT['earnPer']) if c.member else 0
    how = ' · '.join(f'{n} {vnd(pay[k])}' for k, n in (('cash', 'Tiền mặt'), ('ck', 'CK'), ('card', 'Thẻ'), ('salary', 'Cấn lương')) if pay[k]) or 'Giảm nợ'
    info = {'pay': {k: num(v) for k, v in pay.items() if v}, 'disc': num(disc), 'rest': num(rest), 'over': over, 'pts': pts, 'appr': appr}
    before = balances([c.id]).get(c.id, (Z, 0))[0]
    rc = _make(Receipt, 'PT', customer=c, amt=got, how=how, alloc=alloc, info=info, note=str(d.get('note') or '')[:200], by=user)
    CustMove.objects.create(customer=c, kind='tn', ref=rc.no, amt=-(credit - (rest if over == 'refund' else Z)), pts=pts, by=user)
    cash(rc.no, 'pt', 'tm', pay['cash'] - (rest if over == 'refund' else Z), 'Thu nợ', user, c.name)
    cash(rc.no, 'pt', 'nh', pay['ck'] + pay['card'], 'Thu nợ · CK / thẻ', user, c.name)
    audit(request, 'collect', rc.no, {'debt': num(before)}, {'cid': c.id, 'got': num(got), 'disc': num(disc), 'alloc': alloc, 'over': over})
    return {'no': rc.no, 'at': timezone.localtime(rc.at).strftime('%d/%m/%Y %H:%M'), 'how': how, 'alloc': alloc, **info, 'before': num(before),
            'cust': cust_front(c, balances([c.id])), 'owed': owed(c)}


# ---------- Lát D · D-2 điều chỉnh nợ khách ----------
def _npr(v):
    """GC-1: cờ in ghi chú dòng (b / p / s). Thiếu = 'p' (chỉ phiếu soạn, như trước); '' = không in."""
    return 'p' if v is None else ''.join(c for c in 'bps' if c in str(v))


def _wty(v, i):
    """GY-C3 bảo hành riêng dòng (chỉ HĐ này, quầy đổi ở hộp Ghi chú · bảo hành): 'Không' | 'N tháng' (≤ 120) | 'N ngày' (≤ 365)."""
    t, m = str(v).strip(), re.fullmatch(r'(\d{1,3}) (tháng|ngày)', str(v).strip())
    if t == 'Không' or (m and 0 < int(m[1]) <= (120 if m[2] == 'tháng' else 365)):
        return t
    raise ApiError('invalid', f'Dòng {i + 1}: bảo hành "{v}" không hợp lệ', {'field': 'wty', 'line': i})


def _adj(c, amt, d, why, appr, user, request, dau=False, ok=None):
    """Phiếu điều chỉnh nợ khách DCK…: Chủ ghi ngay, Người nhà cần mã duyệt PIN Chủ, nhân viên ngoài bị chặn. Lý do bắt buộc; ngày không sau hôm nay
    (d None = nợ đầu kỳ); nợ sau không âm. Giảm: gạch nợ không gắn HĐ rồi HĐ cũ trước (như thu nợ, không thu tiền, không đụng quỹ, không cộng điểm)."""
    if not user.mgr:
        raise ApiError('forbidden', 'Điều chỉnh nợ: chỉ Chủ / Người nhà', status_code=403)
    why = str(why or '').strip()[:200]
    if not why:
        raise ApiError('invalid', 'Điều chỉnh nợ: cần lý do', {'field': 'why'})
    if not amt:
        raise ApiError('invalid', 'Điều chỉnh nợ: số tiền bằng 0', {'field': 'amt'})
    by = ok or use_appr(appr, user, f'Điều chỉnh nợ khách {c.name}', chu=True)  # ok: người duyệt sẵn (DT-1 cấn trừ: một mã duyệt cho hai phiếu)
    dd = None if dau or d is None else doc_date(d, by, None, 'Ngày phiếu điều chỉnh')
    owe = balances([c.id]).get(c.id, (Z, 0))[0]
    if owe + amt < 0:
        raise ApiError('invalid', f'Nợ sau điều chỉnh không được âm (đang nợ {num(owe):,}đ)'.replace(',', '.'), {'field': 'amt', 'owe': num(owe)})
    alloc, rest = [], -amt
    for o in owed(c, owe) if amt < 0 else []:
        y = min(Decimal(str(o['left'])), rest)
        if y > 0:
            alloc.append({'no': o['no'], 'amt': num(y)})
            rest -= y
    a = _make(DebtAdj, 'DCK', customer=c, amt=amt, d=dd, why=why, alloc=alloc, appr={'by': by.name} if by != user else {}, by=user)
    CustMove.objects.create(customer=c, kind='dc', ref=a.no, amt=amt, by=user)
    audit(request, 'cust_adj', a.no, {'debt': num(owe)}, {'cid': c.id, 'amt': num(amt), 'd': dd.isoformat() if dd else None, 'why': why, 'alloc': alloc,
                                                          'appr': a.appr.get('by')})
    return a


@transaction.atomic
def adj_debt(d, user, request):
    """POST sales/adjs {cid, amt (± đ), d (yyyy-mm-dd) | dau: true, why, appr}."""
    c = Customer.objects.select_for_update().filter(pk=d.get('cid')).first()
    if not c:
        raise ApiError('invalid', 'Chọn khách', {'field': 'cid'})
    a = _adj(c, dec(d.get('amt'), 'amt', min0=False), d.get('d') or (None if d.get('dau') else ''), d.get('why'), d.get('appr'), user, request,
             dau=bool(d.get('dau')))
    return {'no': a.no, 'cust': cust_front(c, balances([c.id])), 'owed': owed(c)}


# ---------- sổ hoá đơn ----------
def invoices(user, days=90, no='', after=''):
    """Dạng frontend Invoice (P10) + phiếu trả (P22) cho HistModal · no: DT-3 một HĐ (cả HĐ cũ hơn sổ 90 ngày, popup ở Đối tác)
    · after: CN-1 chỉ HĐ mới / có trả hàng sau thời điểm này (máy khác tự tải lại)."""
    from django.utils.dateparse import parse_datetime
    since = timezone.now() - timedelta(days=int(days))
    t = parse_datetime(str(after).replace(' ', '+')) if after else None
    if after and not t:
        raise ApiError('bad_since', 'Thời điểm không hợp lệ')
    flt = Q(no=no) if no else (Q(at__gt=t) | Q(returns__at__gt=t)) & Q(at__gte=since) if t else Q(at__gte=since)
    qs = (Invoice.objects.filter(flt).distinct().select_related('customer', 'by', 'khach', 'buyer', 'ref')
          .prefetch_related('lines__variant', 'lines__product', 'lines__sup', 'returns').order_by('at'))
    today = timezone.localdate()
    out, rets = [], []
    wpay, xf = {}, {}
    if user.mgr:  # POS-2 C4: vốn lúc bán từng dòng (dịch vụ: tiền trả thợ ở sổ công, như báo cáo R1) + phí trả xe ngoài; nhân viên ngoài không nhận
        for w in Work.objects.filter(inv__in=qs, back=False).values('inv_id', 'i', 'pay', 'von'):  # DV-12: vốn công (nhân viên) hoặc tiền trả (đối tác)
            wpay[(w['inv_id'], w['i'])] = wpay.get((w['inv_id'], w['i']), Z) + (w['pay'] if w['von'] is None else w['von'])
        for x in Ship.objects.filter(inv__in=qs, drv__startswith='x:', xfee__gt=0).values('inv_id', 'xfee'):
            xf[x['inv_id']] = xf.get(x['inv_id'], Z) + x['xfee']

    def lc(inv, i, ln):
        if ln.product.svc and (inv.id, i) in wpay and ln.cost is not None:
            return num(wpay[(inv.id, i)])
        from reports.services import _lc  # HM-1C4: thiếu vốn lúc bán → dòng Bổ sung vốn
        c = _lc(ln)
        return num(r0(c * ln.base)) if c is not None else None
    from printing.models import Job
    pr = set(Job.objects.filter(ref__in=[i.no for i in qs]).values_list('ref', flat=True))  # IN-7C4: HĐ đã gửi in bill lần nào chưa
    for inv in qs:
        loc = timezone.localtime(inv.at)
        name = inv.customer.name if inv.customer else ('Khách mua nhanh: ' + inv.walk['name'] if inv.walk.get('name') else 'Khách mua nhanh')
        o = {'no': inv.no, 'day': (today - loc.date()).days, 'time': loc.strftime('%H:%M'), 'cid': inv.customer_id or 'walk', 'name': name, 'group': inv.grp,
             'by': inv.by.name, 'pay': pay_text(inv.info), 'given': inv.info.get('given'), 'pr': inv.no in pr,
             'pays': {k: num(Decimal(str(v))) for k, v in (inv.info.get('pay') or {}).items() if k in dict(PAY_TXT) and v},  # IN-8C2: in lại như bill gốc
             # DT-1: khách lẻ có SĐT → Hoá đơn "Tạo hồ sơ từ SĐT này"
             **({'wnm': inv.walk.get('name') or '', 'wph': inv.walk['phone']} if not inv.customer_id and inv.walk.get('phone') else {}),
             'lines': [{'pid': ln.product_id, 'vid': ln.variant.key if ln.variant else None, 'unit': ln.unit, 'qty': num(ln.qty), 'total': num(ln.total),
                        **({'kids': ln.kids} if ln.kids else {}), **({'c': lc(inv, i, ln)} if user.mgr else {}),
                        **({'note': ln.note, 'np': ln.npr} if ln.note else {})}
                       for i, ln in enumerate(inv.lines.all())]}  # HH-5a: thành phần lúc bán (trả lẻ) · c: vốn cả dòng lúc bán (None = chưa có)
        inf, src = inv.info, inv.info.get('src') if isinstance(inv.info.get('src'), dict) else {}  # t: in lại HĐ đủ dòng như bill gốc
        o['t'] = {'sub': inf.get('sub', 0), 'disc': inf.get('disc', 0), 'pts': (inf.get('pts') or 0) * POINT['valuePerPoint'], 'fee': inf.get('fee', 0),
                  'dep': inf.get('dep', 0), 'depNo': src.get('no') or '', 'ret': inf.get('ret', 0), 'bot': inf.get('bot', 0), 'total': num(inv.total),
                  **({'feeOff': inf['feeOff']} if inf.get('feeOff') else {})}  # GY-C4 khách tự lấy: bỏ phí giao
        if inv.buyer_id or inv.ref_id:  # KH-1: in lại / xem HĐ ghi đủ vai trò (khach = khách hàng khi người mua hộ chịu nợ)
            o['roles'] = {k: x.name for k, x in (('khach', inv.khach), ('buyer', inv.buyer), ('ref', inv.ref)) if x}
            o['roles']['payer'] = 'buyer' if inv.buyer_id and inv.buyer_id == inv.customer_id else 'cust'
        if (inv.info or {}).get('pick'):
            o['pick'] = inv.info['pick']  # NL-1C3
        if (inv.info or {}).get('po'):
            o['po'] = inv.info['po']  # NL-1C4
        if inv.id in xf:
            o['xf'] = num(xf[inv.id])
        if inv.note:
            o['note'] = inv.note
        r = Return.objects.filter(ex=inv.no).first() if inv.info.get('ret') else None
        if r:
            o['ret'] = r.inv.no
        out.append(o)
        ls = list(inv.lines.all())
        for r in inv.returns.all():
            x = {'no': r.no, 'hd': inv.no, 'refund': num(r.refund), 'ex': 0, 'how': r.how, 'back': r.back, 'reason': r.reason}
            if user.mgr:  # POS-2 C4: vốn hàng trả = vốn lúc bán của dòng HĐ gốc (None = dòng chưa có vốn)
                cs = [ls[int(y['i'])].cost * Decimal(str(y['qty'])) * ls[int(y['i'])].base / ls[int(y['i'])].qty
                      if 0 <= int(y['i']) < len(ls) and ls[int(y['i'])].qty and ls[int(y['i'])].cost is not None else None for y in r.rows]
                x['c'] = None if None in cs else num(r0(sum(cs, Z)))
            rets.append(x)
    return {'invoices': out, 'rets': rets}
