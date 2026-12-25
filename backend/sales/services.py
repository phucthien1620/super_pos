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
from catalog.services import km_live, unit_f, EPS, GO, GO_APPR, GO_PCT, go_item, bot_of, cut_front, cut_save, cut_state, dec, eff_war, eff_xe, num, setting, stock_map, unit_need, unit_of
from core import phones as ph
from core.auth import doc_date, floor_ok, lv_key, use_appr
from core.errors import ApiError
from core.gio import LATE
from core.models import audit, next_no

from cash.services import acc_of
from cash.services import post as cash

from . import work
from .models import Customer, CustMove, DebtAdj, Invoice, InvoiceLine, Receipt, Return, Ship, Voucher, Work
from .ud import ret_cut as ud_ret_cut, used_v as ud_used_v

POINT = {'earnPer': 10000, 'valuePerPoint': 100}  # = data/mock.ts pointRule
METHODS = ('cash', 'ck', 'card', 'salary', 'debt', 'cod')  # cod: thu khi giao (Giao nhận) — không vào quỹ, không thành nợ; nằm trên phiếu giao
PAY_TXT = [('cash', 'Tiền mặt'), ('ck', 'CK'), ('card', 'Thẻ'), ('salary', 'Trừ lương'), ('debt', 'Ghi nợ'), ('cod', 'COD')]
EDIT_MGR = ('type', 'member', 'group', 'limit')  # nhân viên ngoài không đổi loại khách, nhóm giá, hạn mức
CUST_LOG = (*EDIT_MGR, 'name', 'alias', 'nick', 'kind', 'mst', 'org_name', 'org_addr', 'phones', 'memo', 'sup_id', 'arch', 'addrs')  # nhật ký sửa khách: cũ → mới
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
    rows = InvoiceLine.objects.filter(inv__customer__isnull=False, inv__at__gte=since).select_related('inv__khach', 'inv__customer', 'variant').order_by('-inv__at', '-inv_id', 'id')
    from catalog.merge import follower
    fw = follower()  # Gộp hàng: dòng HĐ của hàng đã gộp tính vào hàng / loại đích (chứng từ không sửa)
    for ln in rows:
        pid, vid = fw(ln.product_id, ln.variant.key if ln.variant else '')
        k = f'{pid}|{vid}|{ln.unit}'
        u, by = ln.inv.khach_id or ln.inv.customer_id, ln.inv.buyer_id
        lst = out.setdefault(u, {}).setdefault(k, [])  # KH-1: giá cũ theo khách hàng dùng hàng
        ho = out.setdefault(by, {}).setdefault('h|' + k, []) if by and by != u and ln.qty else None  # GMH-1: giá người mua hộ đã mua cho người khác
        if ho is not None and len(ho) < 5:
            ho.append({**_pm_row(ln, mgr), 'cho': (ln.inv.khach or ln.inv.customer).name, 'ch': u})
        if len(lst) < 5 and ln.qty:
            x = _pm_row(ln, mgr)
            lst.append({**x, 'b': by} if by and by != u else x)  # GMH-1: b = người mua hộ lần đó (ưu tiên cặp A → B)
    return out


def _pm_row(ln, mgr):
    """Một lần bán trong giá cũ: giá · ngày · SL · HĐ · nhóm · khung (k) · bill giảm % (bd) · vốn lúc bán (c, chỉ Chủ / Người nhà)."""
    at, inf = timezone.localtime(ln.inv.at), ln.inv.info or {}
    x = {'p': int(r0((ln.total + Decimal(str((ln.km or {}).get('v') or 0))) / ln.qty)), 'd': at.strftime('%d/%m'), 'at': at.date().isoformat(), 'q': num(ln.qty), 'hd': ln.inv.no, 'g': ln.inv.grp, 'k': ln.kh}
    if inf.get('disc') and inf.get('sub'):
        x['bd'] = round(float(inf['disc']) * 100 / float(inf['sub']), 1)
    if mgr and ln.cost is not None:
        x['c'] = int(r0(ln.cost * ln.base / ln.qty))
    return x


def cust_front(c, bal, pm=None, adjs=None):
    debt, pts = bal.get(c.id, (Z, 0))
    o = {'id': c.id, 'name': c.name, **({'alias': c.alias} if c.alias else {}), 'type': c.type, 'member': c.member, 'group': c.group, 'phone': c.phone, 'phoneLabel': c.phone_label or None,
         'phones': ph.of(c),
         'debt': num(debt), 'limit': num(c.limit), 'points': pts, 'notes': c.notes, 'billOpts': c.bill_opts or {}, 'addrs': c.addrs}
    for k, f in (('nick', 'nick'), ('mst', 'mst'), ('orgName', 'org_name'), ('orgAddr', 'org_addr')):  # KHG-1
        if getattr(c, f):
            o[k] = getattr(c, f)
    if c.kind == 'tc':
        o['kind'] = 'tc'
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


# Chống ghi đè khách ("đồng ý" 2026-12-06): ô máy chủ tự tính luôn bản máy chủ · ghi chú hàng / địa chỉ giao ghép theo mục · cách trả lần trước: bản mới nhất thắng
_COWN = {(k,) for k in ('id', 'debt', 'points', 'pm', 'adjs', 'merged', 'pick', 'debtInv', 'debtAge', 'lost', 'base0')}
_CSETS, _CWIN = {('notes',), ('addrs',)}, {('lastPay',)}


@transaction.atomic
def put_customer(cid, d, user, request=None):
    """PUT hồ sơ khách có chống ghi đè: máy gửi kèm bản gốc (base0) → ghép từng ô với hồ sơ thật. Trả (hồ sơ, ô trùng giữ bản máy khác)."""
    from core.ghep import merge3, stale
    d = {**d, 'id': cid}
    b0 = d.pop('base0', None)
    if b0 is None:
        stale(request)
        return save_customer(d, user, request), []
    c = Customer.objects.select_for_update().filter(pk=cid).first()
    if not c:
        raise ApiError('not_found', 'Không có khách', status_code=404)
    cur = cust_front(c, balances([c.id]))
    m, lost = merge3(b0, d, cur, own=_COWN, sets=_CSETS, mine_wins=_CWIN)
    if m == cur:  # không ô nào thật sự khác → không ghi
        return cur, lost
    return save_customer(m, user, request), lost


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
    if 'alias' in d:  # BDH-1 C4: tên gọi khác (giữ tên cũ để tìm)
        c.alias = str(d.get('alias') or '').strip()[:200]
    for k, f, n in (('nick', 'nick', 40), ('mst', 'mst', 20), ('orgName', 'org_name', 200), ('orgAddr', 'org_addr', 300)):  # KHG-1
        if k in d:
            setattr(c, f, ' '.join(str(d.get(k) or '').split())[:n])
    if 'kind' in d:
        c.kind = 'tc' if d.get('kind') == 'tc' else 'cn'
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


TAM = re.compile(r'T\d{1,6}-\d{4,8}')


def tam_cid(cid):
    """OFF-1 Đợt 4: khách mới tạo lúc mất kết nối mang mã = số tạm (T2-0008) tới khi gửi bù → đổi sang mã khách thật (bill / thu nợ / báo giá gửi sau, giỏ còn mở)."""
    if not isinstance(cid, str) or not TAM.fullmatch(cid):
        return cid
    from .models import OffSale
    r = OffSale.objects.filter(kind='khach', tam=cid).exclude(ref='').values_list('ref', flat=True).first()
    if not r:
        raise ApiError('khach_cho', f'Khách mới {cid} (tạo lúc mất kết nối) chưa có trên máy chủ: chờ máy đó gửi bù, hoặc xử lý ở Bill gửi bù cần xem', {'field': 'cid'})
    return r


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


def _go(i, x, user, appr_used):
    """LV: dòng Hàng gõ tay: tên = ghi chú dòng, đơn vị gõ tự do, không kho; vốn = % giá bán (Thiết lập, chốt lúc bán); dòng > 500.000đ cần Chủ / Người nhà."""
    p, un = go_item(), str(x.get('unit') or '').strip()[:20] or 'cái'
    qty, total = dec(x.get('qty'), 'qty', i), dec(x.get('total'), 'total', i)
    if qty <= 0:
        raise ApiError('invalid', f'Dòng {i + 1}: số lượng phải lớn hơn 0', {'row': i, 'field': 'qty'})
    if total <= 0:
        raise ApiError('invalid', f'Dòng {i + 1}: hàng gõ tay cần giá', {'row': i, 'field': 'total'})
    if total > GO_APPR:
        nm = str(x.get('note') or '').strip() or p.name
        by = use_appr(x.get('appr'), user, f'Hàng gõ tay "{nm}" trên {vnd(GO_APPR)}đ')
        appr_used.append({'row': i, 'by': by.name, 'why': 'go'})
    from .free import go_cost  # LV-2: Chủ / Người nhà gõ vốn / đơn vị; nhân viên gửi → bỏ qua
    c = go_cost(x, user, i)
    if c is not None:
        return p, None, {'n': un, 'f': 1}, qty, qty, total, c, None
    pct = Decimal(str(setting('shop').get('gopct', GO_PCT)))
    return p, None, {'n': un, 'f': 1}, qty, qty, total, total * pct / 100 / qty, None


KMK = ('all', 'n', 'vnd', 'pct')


def _km_in(i, x):
    """KM-1 KM tay trên dòng: {v tiền KM cả dòng, k kiểu, x số (cái / đ / %), w lý do, n ghi chú, ap mã duyệt}. None = không KM."""
    k = x.get('km')
    if not isinstance(k, dict):
        return None
    v = dec(k.get('v') or 0, 'km.v', i)
    if v <= 0:
        return None
    if x.get('pid') == GO or x.get('di') is not None:
        raise ApiError('invalid', f'Dòng {i + 1}: hàng gõ tay / dòng từ phiếu chưa áp KM được', {'row': i, 'field': 'km'})
    w = str(k.get('w') or '').strip()[:40]
    if not w:
        raise ApiError('invalid', f'Dòng {i + 1}: KM cần lý do', {'row': i, 'field': 'km'})
    return {'v': v, 'k': k.get('k') if k.get('k') in KMK else 'vnd', 'x': dec(k.get('x') or 0, 'km.x', i), 'w': w,
            **({'n': str(k['n']).strip()[:120]} if str(k.get('n') or '').strip() else {}), 'ap': k.get('ap'),
            **({'set': str(k['set'])[:20]} if k.get('set') else {}), **({'par': k['par']} if isinstance(k.get('par'), int) else {}),
            **({'gi': k['gi']} if isinstance(k.get('gi'), int) else {})}


def _qm(r):
    """K1 (TKM-1 2026-11-30): SL dòng quy ra đơn vị chính — "Từ N" / "Mỗi N" của bộ KM tính theo đơn vị chính (1 thùng = 24 cái)."""
    p, var, u, qty = r[:4]
    return qty * (unit_f(p, var.key if var else None, u['n']) or 1)


def _km_set_ok(s, i, k, rows, used):
    """KM-1 đợt 2: KM đúng bộ đang chạy → không cần quyền. Giảm: dòng hàng gắn bộ, SL ≥ mua từ, đúng mức. Quà: dòng cha (par) gắn bộ,
    đúng hàng / loại / đơn vị của ưu đãi gi, tặng cả dòng, tổng SL quà ≤ q × (mỗi N: SL cha // N · một lần: 1). SL cha quy đơn vị chính (_qm)"""
    p, var, u, qty = rows[i][:4]
    if k.get('par') is None:
        g = s.get('giam')
        return bool(g) and p.id in s['pids'] and _qm(rows[i]) >= s['min'] and k['k'] == g['k'] and k['x'] == Decimal(str(g['x']))
    j, gi = k['par'], k.get('gi')
    if not (0 <= j < len(rows)) or j == i or k['k'] != 'all' or not isinstance(gi, int) or not 0 <= gi < len(s['gifts']):
        return False
    if rows[j][0].id not in s['pids']:
        return False
    pq = _qm(rows[j])
    if pq < s['min']:
        return False
    o = next((o for o in s['gifts'][gi]['opts'] if o['pid'] == p.id and (o.get('vid') or None) == (var.key if var else None) and o['unit'] == u['n']), None)
    if not o:
        return False
    key = (j, s['id'], gi)
    used[key] = used.get(key, Z) + qty
    return used[key] <= Decimal(str(o['q'])) * ((pq // s['min']) if s['per'] == 'moi' else 1)


def _km_out(k):
    return {**k, 'v': num(k['v']), 'x': num(k['x'])} if k else None


def _line(i, x, user, appr_used, seen, ok_price=None, pk_ok=False):
    if x.get('pid') == GO:
        return _go(i, x, user, appr_used)
    p = Product.objects.filter(pk=x.get('pid')).prefetch_related('vars').first()
    if p and p.st not in ('ban', 'tam') and not p.merged and (z := LATE.get()) is not None:  # OFF-1: đã bán rồi, vẫn lập HĐ
        z.flag('hang', f'{p.name} đang {p.get_st_display().lower()}')
    elif not p or p.st not in ('ban', 'tam'):  # BH-4: mã hàng tạm (mua ngoài) bán qua đơn đặt / báo giá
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
    if (p.cb or {}).get('rl') is not None and qty != qty.to_integral_value():  # RLN-1: cỡ ra lẻ chỉ bán nguyên
        raise ApiError('invalid', f'{p.name}: bán nguyên {u["n"]}, lượng lẻ chọn ở hàng nguồn', {'row': i, 'field': 'qty'})
    if total <= 0 and not pour and Decimal(str(u.get('f') or 1)) != 1 and not u.get('w'):
        raise ApiError('invalid', f'{p.name}: đơn vị {u["n"]} chưa có giá — gõ giá ở giỏ', {'row': i, 'field': 'total'})  # HHM-1 B2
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
        if not r and LATE.get() is not None and str(rid).startswith('#T'):  # OFF-1: đoạn dư do máy bán tự đặt số lúc mất kết nối → đoạn ngắn nhất đủ dài
            r = min((x for x in rem if x['len'] >= t - EPS), key=lambda x: x['len'], default=None)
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
        if x.get('mkk'):  # SX-1 W3: dòng bán kèm thiếu hàng trộn sẵn (thành phần đóng sẵn) → trộn thêm kèm HĐ
            b = Product.objects.select_for_update().filter(pk=(x['mkk'] or {}).get('id')).first()
            if not b or not (b.cb or {}).get('pack') or not p.cb or not any(k['pid'] == b.id for k in p.cb['items']):
                raise ApiError('invalid', f'{p.name}: hàng trộn sẵn không thuộc combo này', {'row': i})
            mk.append((b, 'd', x['mkk'].get('n')))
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
    """POST hoá đơn. d = {uid, cid, walk, group, lines[{pid,vid,unit,qty,total,note,as,pour,appr,cost (LV-2 gõ tay, Chủ / Người nhà)}], discount{type,val}, usePoints,
    delivery{on,fee,feeBy,...}, dep, src, ret{hd, rows[{i,qty,refund}], back, reason}, pay{cash,ck,card,salary,debt}, need, change, given, debtAppr}."""
    uid = str(d.get('uid') or '')[:40]
    if not uid:
        raise ApiError('invalid', 'Thiếu mã chống gửi trùng (uid)')
    old = Invoice.objects.filter(uid=uid).first()
    if old:  # POS gửi lại do mạng chập chờn: trả HĐ đã lưu, không tạo lần hai
        return sale_result(old)
    d['cid'] = tam_cid(d.get('cid'))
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
    kms = [_km_in(i, x) for i, x in enumerate(lines)]  # KM-1: POS gửi tiền sau KM; kiểm giá sàn / báo giá theo giá bán (cộng KM lại)
    lines = [{**x, 'total': str(dec(x.get('total'), 'total', i) + k['v'])} if k else x for i, (x, k) in enumerate(zip(lines, kms, strict=True))]
    seen, src = {}, d.get('src') or {}
    docx, okp = (None, {})
    if src.get('no'):  # bước 7c: bill lập từ báo giá / đơn đặt — phiếu có thật, cọc trừ không quá cọc còn
        from quotes.services import bill_check
        docx, okp = bill_check(src, lines, dec(d.get('dep') or 0, 'dep'))
    from quotes.services import bq_check
    bqd, bqok = bq_check(lines, src.get('no'))  # BGL-1: dòng lấy giá từ báo giá (còn hạn, đã duyệt) không hỏi PIN lần hai
    okp = {**bqok, **okp}
    dls = docx.data['lines'] if docx else []
    pko = {i for i, x in enumerate(lines)  # POS-5b: dòng lấy từ phiếu (cùng hàng + đơn vị) đã kiểm áp gói lúc lưu phiếu
           if isinstance(x.get('di'), int) and 0 <= x['di'] < len(dls) and (dls[x['di']]['pid'], dls[x['di']]['unit']) == (x.get('pid'), x.get('unit'))}
    rows = [_line(i, x, user, appr, seen, okp.get(i), i in pko) for i, x in enumerate(lines)]
    live, used = (km_live() if any(k and k.get('set') for k in kms) else {}), {}
    for i, k in enumerate(kms):
        if not k:
            continue
        p, gross = rows[i][0], rows[i][5]  # tiền sau KM không âm (dec) → KM ≤ tiền dòng
        s = live.get(k.get('set') or '')
        if s and _km_set_ok(s, i, k, rows, used):  # KM-1 đợt 2: đúng bộ KM đang chạy (Chủ đã duyệt khi tạo bộ)
            k.pop('ap', None)
            k['by'], k['w'] = user.name, s['n']
        else:
            k.pop('set', None)
            k['by'] = use_appr(k.pop('ap', None), user, f'KM {p.name} {vnd(k["v"])}đ ({k["w"]})', perm='km').name
            appr.append({'row': i, 'by': k['by'], 'why': 'km'})
        rows[i] = (*rows[i][:5], gross - k['v'], *rows[i][6:])
    kmt = sum((k['v'] for k in kms if k), Z)
    sub = sum((r[5] for r in rows), Z)
    dc = d.get('discount') or {}
    dv = dec(dc.get('val') or 0, 'discount')
    disc = min(sub, r0(sub * min(dv, Decimal(100)) / 100) if dc.get('type') == 'pct' else dv)
    if disc > Decimal(setting('shop').get('bot', 1000) or 0) and not src.get('no'):  # KM-1: giảm giá bill vượt mức bớt lẻ cần quyền KM / PIN (bill từ phiếu: giảm đã chốt ở phiếu)
        by = use_appr(d.get('discAppr'), user, f'Giảm giá bill {vnd(disc)}đ', perm='km')
        appr.append({'by': by.name, 'why': 'disc'})
    bal = balances([c.id]).get(c.id, (Z, 0)) if c else (Z, 0)
    pbal = bal if pc is c else balances([pc.id]).get(pc.id, (Z, 0))
    pts_used = 0
    if d.get('usePoints') and pc:
        pv = min(Decimal(pbal[1] * POINT['valuePerPoint']), sub - disc)
        pts_used = int(pv / POINT['valuePerPoint'])
    pts_v = Decimal(pts_used * POINT['valuePerPoint'])
    dl = d.get('delivery') or {}
    fee = dec(dl.get('fee') or 0, 'delivery.fee') if dl.get('on') and dl.get('feeBy', 'Khách') == 'Khách' else Z
    udi = None  # UD-1: cửa hàng hỗ trợ phí giao (fee = phần khách trả) — vượt mức chương trình (y% lãi, mốc) cần quyền KM / PIN
    from .ud import calc as ud_calc, take as vc_take
    uv = dec(dl['ud'].get('v') or 0, 'delivery.ud') if dl.get('on') and isinstance(dl.get('ud'), dict) else Z
    q = ud_calc([(r[0], r[5], r[5] - r[6] * r[4] if r[6] is not None else None) for r in rows], used=uv) or {} if not d.get('ret') and not d.get('sc') else {}
    if uv:
        if uv > q.get('giao', 0):
            by = use_appr(d.get('udAppr'), user, f'Hỗ trợ giao {vnd(uv)}đ vượt mức chương trình', perm='km')
            appr.append({'by': by.name, 'why': 'ud'})
        udi = {'id': q.get('id') or str(dl['ud'].get('id') or '')[:40], 'n': q.get('n') or str(dl['ud'].get('n') or 'Hỗ trợ giao')[:60], 'giao': num(uv)}
    vc = vc_take(d['pmh'], kh, sub) if d.get('pmh') else None  # UD-1 đợt 2: phiếu mua hàng trừ vào tiền hàng (không đổi tiền mặt)
    pmv = min(vc.v, max(Z, sub - disc - pts_v)) if vc else Z
    dep = min(dec(d.get('dep') or 0, 'dep'), max(Z, sub - disc - pts_v - pmv + fee)) if docx and docx.kind == 'order' else Z
    ret = _ret_check(d['ret'], user) if d.get('ret') else None
    if ret:  # DTR-1: HĐ gốc chưa giao / chưa thu tiền → hàng trả phải trừ vào phiếu đó, không tính như tiền khách đã trả
        from .ship import chua_thu
        s0, left = chua_thu(ret['inv'])
        if left and s0.no != str(d.get('pg') or ''):
            raise ApiError('ship_open', f'HĐ {ret["inv"].no} chưa thu {vnd(left)}đ (phiếu {s0.no}): bỏ đổi, mở lại Đổi / Trả từ Hoá đơn để máy trừ vào phiếu đó')
    grand = max(Z, sub - disc - pts_v - pmv + fee - dep) - (ret['refund'] if ret else Z)
    pay, paid = _pay(d)
    paid += dec((d.get('pay') or {}).get('hh') or 0, 'pay.hh')  # MHH-1 Trừ ngay (kiểm dưới)
    need, want = dec(d.get('need'), 'need', min0=False), bot_of(grand)  # Bớt lẻ: tự bớt số lẻ theo cửa hàng, mọi hình thức trả
    if need != want and not ((z := LATE.get()) is not None and z.tien):  # OFF-1: Chủ / Người nhà chọn lập theo tiền đã thu, phần lệch vào bớt lẻ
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
    from .hhr import calc as hh_calc  # MHH-1 B2 hưởng từng dòng (người mua hộ b · người giới thiệu r), % chốt lúc bán
    hov = d.get('hhp') or None
    if hov and not user.mgr:
        raise ApiError('forbidden', 'Sửa % hưởng: chỉ Chủ / Người nhà', status_code=403)
    hls, htot, hup, _ = hh_calc({'b': buyer, 'r': ref}, kh.id if kh else None, [r[0] for r in rows], [r[5] for r in rows], disc, hov)
    if hup:
        by = use_appr(d.get('hhAppr'), user, 'Tăng % hưởng quá mức đã đặt')
        appr.append({'by': by.name, 'why': 'hh'})
    rp = {x['r'][0] for x in hls if 'r' in x}
    if len(rp) == 1 and all('r' in x for x in hls):
        pct = Decimal(str(rp.pop()))
    else:  # % khác nhau từng dòng: % bình quân để hiện
        pct = r0(htot['r'] * 10000 / (sub - disc)) / 100 if htot['r'] and sub > disc else Z
    hnow = dec((d.get('pay') or {}).get('hh') or 0, 'pay.hh')
    if hnow or d.get('hhNow'):  # Q1 Trừ ngay: chỉ khi người mua hộ trả tiền / chịu nợ; đúng bằng hưởng bill này
        if not buyer or c is not buyer:
            raise ApiError('invalid', 'Trừ ngay tiền hưởng: chỉ khi người mua hộ trả tiền / chịu nợ', {'field': 'hhNow'})
        if hnow != htot['b'] or not hnow:
            raise ApiError('mismatch', f'Tiền hưởng trừ ngay không khớp: máy chủ tính {vnd(htot["b"])}đ', {'hh': num(htot['b'])})
    kmx = [str(x)[:20] for x in (d.get('kmx') or [])[:20] if x]  # KM-1 đợt 2: bộ KM POS đã bỏ (báo cáo hiệu quả)
    info = {'sub': num(sub), **({'km': num(kmt)} if kmt else {}), **({'kmx': kmx} if kmx else {}), 'disc': num(disc), 'discount': dc, 'pts': pts_used, 'earn': earn, 'fee': num(fee), 'dep': num(dep),
            'ret': num(ret['refund']) if ret else 0,
            'pay': {**{k: num(v) for k, v in pay.items() if v}, **({'hh': num(hnow)} if hnow else {})},
            'change': num(max(Z, change)), 'given': d.get('given'), 'delivery': dl if dl.get('on') else None,
            'src': d.get('src'), 'appr': appr, **({'ud': udi} if udi else {}), **({'pmh': {'code': vc.code, 'v': num(pmv)}} if vc else {}), 'grand': num(grand), 'bot': num(grand - need), 'ckWait': bool(d.get('ckWait') and pay['ck']),
            **({'nship': True} if d.get('nship') and d.get('note') else {}), **({'pick': pick} if pick else {}), **({'po': po} if po else {}),
            **({'soan': sn} if (sn := _soan(d.get('soan'))) else {}),
            **({'bq': bqs} if (bqs := [{'no': str(x['bq'])[:20], **({'n': str(x['bqn'])[:120]} if x.get('bqn') else {})} for x in lines if x.get('bq')][:50]) else {})}  # BGL-1 nội bộ · PS-1 người soạn (nội bộ): [{n, c}] + lịch sử đổi
    # GC-1C3 ghi chú HĐ in phiếu giao · NL-1C3 người lấy · C4 số đơn khách
    inv = _make(Invoice, 'HD', uid=uid, customer=c, walk=d.get('walk') or {}, grp=str(d.get('group') or 'Lẻ')[:40], by=user,
                note=str(d.get('note') or '')[:300], total=need, debt=pay['debt'], info=info,
                khach=kh if kh and kh is not c else None, buyer=buyer, ref=ref, hh_pct=pct, hh=htot['r'], hhb=htot['b'], hhow='ngay' if hnow else '')
    if hnow:
        from .models import HhPay
        _make(HhPay, 'HHG', customer=buyer, amt=hnow, how='ng', doc=inv.no, note='Trừ ngay vào HĐ', by=user)
    if vc:
        vc.used, vc.st, vc.used_at = inv, 'dung', timezone.now()
        vc.save(update_fields=['used', 'st', 'used_at'])
    nv = _vc_new(q, inv, kh, pay, d, user) if q.get('phieu') and need > 0 else None
    cuts = {}
    late = LATE.get()  # OFF-1: món đã kiểm kho sau lúc bán / dòng Chủ chọn không trừ kho → không cắt, không trừ
    for i, (x, r) in enumerate(zip(lines, rows, strict=True)):
        if r[0].cut and not (late and late.khoi(i, r[0], None)):
            cuts.setdefault(r[0].id, (r[0], []))[1].append((r[4], x.get('cut') or {}))
    for i, (x, r) in enumerate(zip(lines, rows, strict=True)):  # SX-1 W4: thành phần cắt lẻ của combo bán kèm (đoạn M) — sau dòng cắt thường, như POS lập kế hoạch
        for j, pl in sorted((int(k), v) for k, v in (x.get('kcut') or {}).items()):
            p, kq = r[0], x.get('kq')
            k = (p.cb or {}).get('items', [])[j] if p.cb and not p.cb.get('pack') and 0 <= j < len(p.cb['items']) else None
            c = Product.objects.filter(pk=k['pid']).first() if k else None
            if not c or not c.cut:
                raise ApiError('invalid', f'{p.name}: thành phần {j + 1} không phải hàng cắt lẻ', {'field': 'kcut'})
            per = dec(kq[j], 'kq', j) if kq and kq[j] is not None else Decimal(str(k['q']))
            if late and late.khoi(i, c, None):
                continue
            cuts.setdefault(c.id, (c, []))[1].append((per * unit_need(c, None, k['unit']) * r[4], pl or {}))
    sm0 = stock_map() if cuts else {}
    for p, pls in cuts.values():
        _cut(p, pls, sm0.get((p.id, ''), Z))
    _packs(lines, rows, inv.no, user)  # HH-5a: POS đã hỏi Rã / Đóng thêm bộ → phiếu RB / ĐB kèm HĐ, trước khi trừ kho
    doc = _stock_doc(inv.no, 'bh', 'Bán hàng', user) if rows else None
    cats = {k.id: k for k in Category.objects.all()}
    for i, (x, (p, var, u, qty, base, total, cost, size)) in enumerate(zip(lines, rows, strict=True)):
        kids = combo.snap(p) if p.cb else None
        kmv = None  # SX-1 Q2: thành phần đã sửa SL trên giỏ → bản chụp + vốn + trừ kho theo SL thật
        if p.cb and not p.cb.get('pack') and x.get('kq') is not None:
            kids, cost, kmv = combo.edit(p, x['kq'], qty)
        elif p.cb and not p.cb.get('pack'):  # bán kèm: vốn = tổng vốn thành phần lúc bán (HH-5b: + công theo người làm)
            cost = combo.make_cost(p)
        elif p.cb and cost is None and (mc := combo.make_cost(p)):  # trộn sẵn chưa có vốn riêng (chưa qua phiếu trộn): vốn = tổng thành phần, như màn Hàng hoá
            cost = mc / size if size else mc
        if p.svc or any(k.get('svc') for k in kids or []):  # HH-5b dòng công → sổ công; vốn theo người làm
            wc = work.line_works(inv, i, x, p, qty, total, user, kids or [], sc=bool(d.get('sc')))
            cost = wc if p.svc else cost + (wc or Z)
        InvoiceLine.objects.create(inv=inv, product=p, variant=var, unit=u['n'] if not size else 'lít', qty=qty, base=base, total=total, cost=cost,
                                   note=str(x.get('note') or '')[:200], npr=_npr(x.get('np')), as_txt=str(x.get('as') or '')[:40],
                                   kh=_kh(x, inv.grp, docx), kids=kids, hh=hls[i] or None, km=_km_out(kms[i]),
                                   wty=(wy := _wty(x.get('wty'), i) if x.get('wty') is not None else eff_war(p, cats)[:20]),
                                   bh=_bh(x.get("bh"), i, None if wy == "Không" else eff_xe(p, cats), x.get('bhn')))
        if p.id == GO:  # LV-2: tên gõ vào danh sách món ngoài danh mục (vốn chỉ ghi khi Chủ / Người nhà gõ)
            from .free import go_cost, use
            use(x.get('note'), u['n'], total / qty, go_cost(x, user, i), 'go', inv.at)
        if p.svc or p.id == GO:  # LV hàng gõ tay: không kho
            continue
        if kids and not p.cb.get('pack'):  # bán kèm: trừ thẳng thành phần
            for kc, v, b in kmv if kmv is not None else [(a, v, b) for a, v, b, _ in combo.kids(p)]:  # kc: không đè c (khách của HĐ)
                if late and late.khoi(i, kc, v, b * base):
                    continue
                StockMove.objects.create(doc=doc, product=kc, variant=v, qty=-b * base, note=f'trong combo {p.name}'[:120])
            continue
        if late and not size and late.khoi(i, p, var, base):
            continue
        mv = -_pour(p, var, base, size) if size and var else -base
        if mv:
            StockMove.objects.create(doc=doc, product=p, variant=var, qty=mv)
    if d.get('sc'):  # DV-C1: HĐ trả khách hàng sửa (công + linh kiện) — đóng các món, đối chiếu đã kiểm
        from svc.services import tra_hd
        tra_hd(d['sc'], inv, user)
    rh = str(d.get('refundHow') or '')
    from .ship import amend, dong_rong, make as ship_make  # Giao nhận: bill có giao tận nơi / đơn đặt nhận kiểu giao, gửi xe → phiếu giao (COD nằm trên phiếu)
    if rh == 'Trừ COD' and not d.get('pg'):
        raise ApiError('invalid', 'Trừ COD chỉ dùng khi sửa đơn đang chờ giao')
    # GN2-4 Sửa đơn: HĐ đổi / thêm hàng gắn vào phiếu giao cũ (không lập phiếu mới) · hoan: tiền thật phải hoàn (đã trừ phần chưa thu)
    ship, hoan = amend(str(d['pg']), inv, need, pay['cod'], rh, user) if d.get('pg') else (None, max(Z, -need))
    if ret:  # đổi hàng mà hàng trả nhiều hơn hàng mua: cửa hàng hoàn phần chênh (tiền mặt / CK / trừ nợ)
        _ret_save(ret, user, how=f'Đổi hàng · HĐ {inv.no}' + (f' · hoàn {rh.lower()}' if need < 0 and rh else ''), ex=inv.no)
        if hoan and rh == 'Trừ nợ':
            if not c:
                raise ApiError('invalid', 'Khách mua nhanh không trừ nợ')
            CustMove.objects.create(customer=c, kind='tr', ref=inv.no, amt=-hoan, by=user)
    # 7d sổ quỹ: tiền thực vào két / ngân hàng; CK chưa thấy về (P12) vào quỹ chờ đối soát
    who = c.name if c else ('Khách mua nhanh: ' + d['walk']['name'] if (d.get('walk') or {}).get('name') else 'Khách mua nhanh')
    if need >= 0:
        cash(inv.no, 'hd', 'tm', pay['cash'] - max(Z, change), 'Bán hàng', user, who)
        cash(inv.no, 'hd', 'cho' if d.get('ckWait') else 'nh', pay['ck'], 'Bán hàng · CK', user, who)
        cash(inv.no, 'hd', 'nh', pay['card'], 'Bán hàng · thẻ', user, who)
    elif hoan and rh in ('Tiền mặt', 'CK'):
        cash(inv.no, 'th', acc_of(rh), -hoan, 'Hoàn tiền đổi hàng', user, who)
    if not ship:
        ship = ship_make(inv, dl, docx, src.get('batch'), pay['cod'], d.get('lay') if isinstance(d.get('lay'), dict) else None)
    elif ret:
        dong_rong(ship, user)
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
    if bqd:
        from quotes.services import bq_done
        out['docs'] = bq_done(bqd, lines, inv.no, user)
    if isinstance(d.get('sd'), int):  # P20: người soạn thấy "Đã thanh toán HĐ …"
        from core.models import MmOrder
        MmOrder.objects.filter(pk=d['sd'], kind='soan', st='dang').update(st='xong', hd=inv.no, upd=timezone.now())
    audit(request, 'sell', inv.no, None, {'total': num(need), 'debt': num(pay['debt']), 'appr': appr, 'dep': num(dep), 'src': d.get('src')})
    if ship:
        out['ship'] = ship.no
    if nv:
        from .ud import vc_out
        out['ph'] = vc_out(nv)
    return {**sale_result(inv), **out}


def _vc_new(q, inv, kh, pay, d, user):
    """UD-1 đợt 2: phát phiếu (POS bỏ tick "Tặng phiếu" = không phát) · mỗi khách 1 phiếu / ngày · HĐ ghi nợ / COD: chờ thu đủ"""
    from .models import Voucher
    from .ud import new_code
    ph, today = q['_ph'], timezone.localdate()
    if d.get('udPh') is False or (kh and ph.get('day1') and Voucher.objects.filter(customer=kh, at__date=today).exclude(st='huy').exists()):
        return None
    v = Decimal(q['phieu'])
    return Voucher.objects.create(code=new_code(), v=v, min=(v * Decimal(str(ph['minx'])) / 1000).quantize(Decimal(1)) * 1000, exp=today + timedelta(days=ph['days']),
                                  customer=kh, inv=inv, st='cho' if pay['debt'] or pay['cod'] else 'con', prog=q.get('n', '')[:60])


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
    from .ship import tien_hang
    cap = tien_hang(inv)
    if refund > cap:  # DTR-2: bill có giảm giá / điểm / phiếu mua hàng / bớt lẻ → hoàn tối đa số còn lại khách đã trả; chia lại theo dòng (báo cáo đọc tiền từng dòng)
        left = cap
        for n, x in enumerate(rows, 1):
            f = left if n == len(rows) else min(left, r0(Decimal(str(x['refund'])) * cap / refund))
            x['g0'], x['refund'] = x['refund'], num(f)  # g0: theo giá dòng, để tính phần hưởng trừ lại
            left -= f
        refund = cap
    back = 'loi' if r.get('back') == 'loi' else 'kho'
    now = {}  # UD-1 đợt 3: trả hết đơn (mọi dòng, không tính trả lẻ thành phần) → trừ hỗ trợ giao
    for x in rows:
        if 'k' not in x:
            now[x['i']] = now.get(x['i'], Z) + Decimal(str(x['qty']))
    full = all(done.get((i, None), Z) + now.get(i, Z) >= ln.qty - EPS for i, ln in enumerate(ls))
    info, cut = ud_ret_cut(inv, refund, full)
    return {'inv': inv, 'lines': ls, 'rows': rows, 'refund': refund - cut, 'info': info, 'back': back, 'reason': str(r.get('reason') or '')[:200]}


def _kid_used(ln, i, done):
    """Bộ đã "vỡ" do trả lẻ thành phần (làm tròn lên) → không trả cả bộ được nữa."""
    ks = [(k, Decimal(str(kd['q']))) for k, kd in enumerate(ln.kids or [])]
    return max((-(-done.get((i, k), Z) // q) for k, q in ks if q), default=Z)  # SX-1: SL 0 = bỏ món


def _kid_left(ln, i, k, done):
    if not ln.kids or not 0 <= k < len(ln.kids):
        raise ApiError('invalid', 'Thành phần trả không có trong combo')
    kd = ln.kids[k]
    return Decimal(str(kd['q'])) * (ln.qty - done.get((i, None), Z)) - done.get((i, k), Z), kd


def _rem_back(c, q):
    """hàng cắt lẻ trả về (cả khi là thành phần combo) = một đoạn dở mới trên kệ."""
    if c.cut and q > EPS:
        cut_save(c, [*cut_state(c, stock_map().get((c.id, ''), Z))[0], {'id': '', 'len': q}])


def _ret_save(k, user, how, ex=''):
    ret = _make(Return, 'TH', inv=k['inv'], rows=k['rows'], back=k['back'], reason=k['reason'], refund=k['refund'], how=how[:120], ex=ex, by=user, info=k.get('info') or {})
    for x in (k.get('info') or {}).get('vc', []):  # UD-1 đợt 3: phiếu chưa dùng → huỷ; đã dùng → đã trừ tiền (ghi phiếu trả để không trừ lần nữa)
        Voucher.objects.filter(code=x['code']).update(ret=ret.no, **({'st': 'huy'} if x['st'] == 'huy' else {}))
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
                back_q = q * Decimal(str(kd['base'])) / Decimal(str(kd['q']))
                _rem_back(c, back_q)
                StockMove.objects.create(doc=doc, product=c, variant=c.vars.filter(key=kd['vid']).first() if kd['vid'] else None,
                                         qty=back_q, note=f'trả lẻ từ combo {ln.product.name}'[:120])
                continue
            if ln.product.svc or ln.product_id == GO:  # HH-5b dịch vụ · LV hàng gõ tay: không có kho
                continue
            if ln.kids and not (ln.product.cb or {}).get('pack'):  # bán kèm: thành phần về kho lẻ theo bản chụp lúc bán
                for kd in ln.kids:
                    if kd.get('svc'):  # ponytail: trả cả bộ giữ công (đã làm); trả công riêng ở dòng thành phần
                        continue
                    c = Product.objects.get(pk=kd['pid'])
                    _rem_back(c, Decimal(str(kd['base'])) * ln.base * q / ln.qty)  # SX-1 W4: đoạn M về thành đoạn dở mới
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
    from .ship import _get, chua_thu, dong_rong, tru_cod
    s, left = chua_thu(k['inv'])
    tru, txt = Z, how
    if left:  # DTR-1: khách chưa trả đủ → trừ số chưa thu trước, chỉ hoàn tiền thật phần đã trả
        if s.st == 'dang':
            raise ApiError('ship_open', f'Phiếu {s.no} đang đi giao, chưa thu {vnd(left)}đ: ghi món khách trả lại khi người giao về (Giao nhận)')
        s = _get(s.no, (s.st,))
        tru = tru_cod(s, k['refund'], user, hd=k['inv'].no)
        txt = f'Trừ chưa thu {vnd(tru)}đ · {s.no}' + (f' · hoàn {vnd(k["refund"] - tru)}đ {how}' if k['refund'] > tru else '')
    hoan = k['refund'] - tru
    ret = _ret_save(k, user, txt)
    if s:
        dong_rong(s, user)
    if not hoan:  # UD-1 đợt 3: tiền hoàn trừ hết vào phiếu đã dùng / hỗ trợ giao · DTR-1 trừ hết vào số chưa thu
        pass
    elif how == 'Trừ nợ':
        CustMove.objects.create(customer=c, kind='tr', ref=ret.no, amt=-hoan, by=user)
    else:
        cash(ret.no, 'th', acc_of(how), -hoan, 'Hoàn tiền trả hàng', user, c.name if c else 'Khách mua nhanh')
    audit(request, 'return', ret.no, None, {'hd': k['inv'].no, 'refund': num(k['refund']), 'how': how})
    sr = sale_result(k['inv'])
    out = {'no': ret.no, 'stock': sr['stock'], 'cut': sr['cut'], 'refund': num(k['refund']), 'hoan': num(hoan), 'how': txt, **({'ud': k['info']} if k.get('info') else {})}
    if c:
        out['cust'] = cust_front(c, balances([c.id]))
    return out


# ---------- thu nợ ----------
DEBT_TERM = 30  # ngày: HĐ nợ quá hạn (pos.html DEBT_TERM); chuyển vào Cài đặt khi có màn Cài đặt


GN = {'me': 'Riêng mình', 'other': 'Nợ khác'}


def groups(c):
    """MHH-2: HĐ c chịu nợ thay khách (c là người mua hộ) → {no: ('cho:<khách id | walk>', 'Mua hộ cho …')}; HĐ khác của c = 'me', nợ không gắn HĐ = 'other'.
    {} = c không mua hộ ai còn ghi nợ (không chia nhóm)."""
    return {x['no']: ('cho:' + (x['khach_id'] or 'walk'), 'Mua hộ cho ' + (x['khach__name'] or 'Khách mua nhanh'))
            for x in Invoice.objects.filter(customer=c, buyer=c, debt__gt=0).values('no', 'khach_id', 'khach__name')}


def gof(gm, no):
    """nhóm của một HĐ (no '' = nợ không gắn HĐ)."""
    return gm[no] if no in gm else ('me', GN['me']) if no else ('other', GN['other'])


def _soan(v):
    """PS-1: người soạn theo dòng (nội bộ) {who: [{n, c}], hist: [str]} — làm sạch, giới hạn độ dài."""
    if not isinstance(v, dict):
        return None
    who = [{'n': str(x.get('n') or '')[:60], 'c': int(x.get('c') or 0)} for x in (v.get('who') or [])[:20] if isinstance(x, dict) and str(x.get('n') or '').strip()]
    hist = [str(x)[:80] for x in (v.get('hist') or [])[:20]]
    return {'who': who, **({'hist': hist} if hist else {})} if who or hist else None


def owed(c, debt=None):
    """HĐ còn nợ của khách, cũ nhất trước: [{no, at, age, total, debt, left}]. Nợ không gắn HĐ (đầu kỳ, bước 7b) = dòng no ''.
    MHH-2: người mua hộ chịu nợ thay khách → mỗi dòng thêm g / gn (nhóm)."""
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
    gm = groups(c)
    if gm:
        for o in out:
            o['g'], o['gn'] = gof(gm, o['no'])
    return out


@transaction.atomic
def collect(d, user, request, off=False):
    """Thu nợ (hộp Thu nợ đã duyệt trong pos.html): nhiều hình thức trả + giảm / xoá nợ (cần duyệt); gạch nợ HĐ cũ trước hoặc theo alloc chọn tay;
    tiền thừa: over=credit ghi trả trước (nợ âm, trừ lần mua sau) | refund trả lại khách. Thành viên được cộng điểm trên tiền thực trả.
    off (OFF-1 Đợt 4, chỉ gọi từ gửi bù): tiền đã cầm → máy khác thu trước hết nợ thì cả phần dư ghi trả trước, không báo lỗi."""
    c = Customer.objects.select_for_update().filter(pk=tam_cid(d.get('cid'))).first()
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
    if not alloc and not off:
        raise ApiError('invalid', 'Khách không còn nợ để gạch')
    over = 'refund' if d.get('over') == 'refund' else 'credit'
    real = pay['cash'] + pay['ck'] + pay['card'] - (rest if over == 'refund' else Z)
    pts = int(max(real, Z) // POINT['earnPer']) if c.member else 0
    how = ' · '.join(f'{n} {vnd(pay[k])}' for k, n in (('cash', 'Tiền mặt'), ('ck', 'CK'), ('card', 'Thẻ'), ('salary', 'Cấn lương')) if pay[k]) or 'Giảm nợ'
    info = {'pay': {k: num(v) for k, v in pay.items() if v}, 'disc': num(disc), 'rest': num(rest), 'over': over, 'pts': pts, 'appr': appr}
    gm = groups(c)
    if gm:  # MHH-2 C3: phiếu thu ghi "Thu cho: Riêng mình · Mua hộ cho …" theo các HĐ được gạch (máy chủ tự tính, không tin máy quầy)
        info['cho'] = list(dict.fromkeys(gof(gm, a['no'])[1] for a in sorted(alloc, key=lambda a: gof(gm, a['no'])[0] != 'me')))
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


def sn_of(v, i=0):
    """BH-5 model / serial gõ ở quầy (không bắt buộc): {m ≤ 40, sn [≤ 40 ký tự, tối đa 50]}."""
    v = v if isinstance(v, dict) else {}
    m = str(v.get('m') or '').strip()[:40]
    sn = [str(x).strip()[:40] for x in (v.get('sn') or []) if isinstance(x, str | int) and str(x).strip()][:50]
    return {**({'m': m} if m else {}), **({'sn': sn} if sn else {})}


def _bh(v, i, xe, n=None):
    """BH-5 dòng HĐ: model / serial + phí xe gửi NCC chốt lúc bán (hàng có BH) · BHI-1 n = ghi chú BH dòng (≤ 200, chỉ hàng có BH)."""
    o = sn_of(v, i)
    if xe is not None:  # hàng có BH: luôn chốt (0 = không thu) để phân biệt HĐ trước BH-5
        o.update(xd=xe.get('d') or 0, xs=xe.get('s') or 0)
        n = str(n or '').strip()
        if len(n) > 200:
            raise ApiError('invalid', f'Dòng {i + 1}: ghi chú BH tối đa 200 chữ', {'field': 'bhn', 'line': i})
        if n:
            o['n'] = n
    return o or None


def set_sn(no, d, user, request):
    """BH-5 W5 ghi model / serial sau khi bán: chỉ đổi InvoiceLine.bh (không tiền / tồn / sổ), ghi người + lúc sửa."""
    inv = Invoice.objects.filter(no=str(no).upper()).first()
    if not inv:
        raise ApiError('not_found', 'Không có HĐ', status_code=404)
    ls = list(inv.lines.order_by('id'))
    i = d.get('i')
    if not isinstance(i, int) or not 0 <= i < len(ls):
        raise ApiError('invalid', 'Không có dòng HĐ', {'field': 'i'})
    ln, o = ls[i], sn_of(d)
    old = ln.bh or {}
    t = ' · '.join(filter(None, [o.get('m') and 'model ' + o['m'], o.get('sn') and 'SN ' + ', '.join(o['sn'])])) or 'xoá model / serial'
    bh = {**{k: v for k, v in old.items() if k in ('xd', 'xs', 'n')}, **o, 'log': [*(old.get('log') or []), {'by': user.name, 'at': timezone.now().isoformat(), 't': t[:200]}][-20:]}
    InvoiceLine.objects.filter(pk=ln.pk).update(bh=bh)  # dòng HĐ chỉ ghi thêm (AppendOnly): riêng trường bh cập nhật thẳng
    audit(request, 'inv_sn', inv.no, None, {'i': i, 't': t[:200]})
    return {'i': i, 'bh': bh}


@transaction.atomic
def set_cust(no, d, user, request):
    """HD-DK1 (wireframe hd-dk1.html): đổi khách của HĐ sau bán {cid, why, appr, debtAppr}. HĐ chỉ ghi thêm: riêng customer / walk / info.cx cập nhật thẳng
    (như Giao nhận gắn khách khi thu thiếu). Nợ còn của HĐ + điểm tích chuyển sổ (dòng bh cùng số HĐ: khách cũ −, khách mới +); giá giữ nguyên.
    Chặn: đã đổi / trả, dùng điểm / phiếu mua hàng, phát phiếu mua hàng, từ báo giá / đơn đặt, người mua hộ / giới thiệu / người lấy, nợ đã thu một phần.
    CX-2: cid 'walk' → Khách mua nhanh (tên / SĐT tuỳ chọn): chặn HĐ có ghi nợ; điểm HĐ trừ khỏi khách cũ, không cộng ai."""
    inv = Invoice.objects.select_for_update().filter(no=str(no).upper()).first()
    if not inv:
        raise ApiError('not_found', 'Không có HĐ', status_code=404)
    why = str(d.get('why') or '').strip()[:100]
    if not why:
        raise ApiError('invalid', 'Ghi lý do đổi khách', {'field': 'why'})
    oc, info = inv.customer, inv.info or {}
    to_walk = d.get('cid') == 'walk'  # CX-2: chọn nhầm khách có hồ sơ → về Khách mua nhanh (không ghi nợ, không điểm)
    if to_walk:
        nc = None
        if not oc:
            raise ApiError('invalid', 'HĐ đã là khách mua nhanh', {'field': 'cid'})
        if inv.debt:
            raise ApiError('invalid', f'HĐ {inv.no} có ghi nợ {num(inv.debt):,}đ: khách mua nhanh không ghi nợ được. Cách làm: chọn khách có hồ sơ đúng, '
                           'hoặc trả hàng HĐ này rồi bán lại'.replace(',', '.'), {'field': 'cid'})
    else:
        nc = Customer.objects.select_for_update().filter(pk=d.get('cid'), arch=False).exclude(type='walk').first()
        if not nc:
            raise ApiError('invalid', 'Chọn khách mới', {'field': 'cid'})
        if oc and oc.pk == nc.pk:
            raise ApiError('invalid', 'Khách mới trùng khách hiện tại', {'field': 'cid'})
    paid = Z
    if inv.debt and oc:
        for r in Receipt.objects.filter(customer=oc):
            paid += sum((Decimal(str(a['amt'])) for a in r.alloc if a['no'] == inv.no), Z)
        for a in DebtAdj.objects.filter(customer=oc).exclude(alloc=[]):
            paid += sum((Decimal(str(x['amt'])) for x in a.alloc if x['no'] == inv.no), Z)
    block = [t for c, t in (
        (inv.returns.exists() or Decimal(str(info.get('ret') or 0)) > 0, 'HĐ đã đổi / trả hàng'),
        (info.get('pts'), f'HĐ đã dùng {info.get("pts")} điểm của khách cũ'),
        (info.get('pmh'), 'HĐ đã dùng phiếu mua hàng'),
        (inv.vc_out.exists(), 'HĐ đã phát phiếu mua hàng cho khách'),
        ((info.get('src') or {}).get('no'), 'HĐ lấy từ báo giá / đơn đặt'),
        (inv.buyer_id or inv.ref_id or inv.khach_id, 'HĐ có người mua hộ / người giới thiệu'),
        (info.get('pick'), 'HĐ có người lấy hàng thay khách'),
        (paid > 0, 'Nợ của HĐ đã thu một phần'),
    ) if c]
    if block:
        raise ApiError('invalid', f'HĐ {inv.no} không đổi khách được: {block[0]}. Cách làm: trả hàng HĐ này rồi bán lại cho đúng khách', {'why': block})
    by = use_appr(d.get('appr'), user, f'Đổi khách HĐ {inv.no}')
    debt, earn = inv.debt, int(info.get('earn') or 0)
    pay = info.get('pay') or {}
    real = sum((Decimal(str(pay.get(k) or 0)) for k in ('cash', 'ck', 'card')), Z) - max(Z, Decimal(str(info.get('change') or 0)))
    earn2 = int(min(real, max(inv.total, Z)) // POINT['earnPer']) if nc and nc.member else 0
    if oc and earn and balances([oc.id]).get(oc.id, (Z, 0))[1] < earn:
        raise ApiError('invalid', f'HĐ {inv.no} không đổi khách được: {oc.name} đã dùng điểm tích từ HĐ này. Cách làm: trả hàng HĐ này rồi bán lại cho đúng khách')
    if nc and debt and balances([nc.id]).get(nc.id, (Z, 0))[0] + debt > nc.limit:
        use_appr(d.get('debtAppr'), user, f'Nợ {nc.name} vượt hạn mức', perm='no_vuot')
    if oc and (debt or earn):
        CustMove.objects.create(customer=oc, kind='bh', ref=inv.no, amt=-debt, pts=-earn, by=user)
    if nc and (debt or earn2):
        CustMove.objects.create(customer=nc, kind='bh', ref=inv.no, amt=debt, pts=earn2, by=user)
    old = oc.name if oc else 'Khách mua nhanh' + ''.join(f' · {v}' for v in (inv.walk.get('name'), inv.walk.get('phone')) if v)
    walk = {k: v for k, v in (('name', str(d.get('name') or '').strip()[:60]), ('phone', str(d.get('phone') or '').strip()[:20])) if v} if to_walk else {}
    to = nc.name if nc else 'Khách mua nhanh' + ''.join(f' · {v}' for v in walk.values())
    cx = [*(info.get('cx') or []), {'from': old, 'to': to, 'why': why, 'by': user.name, **({'ok': by.name} if by != user else {}), 'at': timezone.now().isoformat(timespec='minutes')}]
    Invoice.objects.filter(pk=inv.pk).update(customer=nc, walk=walk, info={**info, 'earn': earn2, 'cx': cx[-20:]})
    audit(request, 'inv_cust', inv.no, {'cid': oc.pk if oc else 'walk'}, {'cid': nc.pk if nc else 'walk', 'why': why, 'debt': num(debt), 'pts': [earn, earn2]})
    return invoices(user, no=inv.no)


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
    flt = Q(no=no) | Q(tam=no) if no else (Q(at__gt=t) | Q(sync_at__gt=t) | Q(returns__at__gt=t)) & Q(at__gte=since) if t else Q(at__gte=since)
    qs = (Invoice.objects.filter(flt).distinct().select_related('customer', 'by', 'khach', 'buyer', 'ref')
          .prefetch_related('lines__variant', 'lines__product', 'lines__sup', 'returns', 'vc_out__used').order_by('at'))
    today = timezone.localdate()
    out, rets = [], []
    wpay, xf = {}, {}
    if user.mgr:  # POS-2 C4: vốn lúc bán từng dòng (dịch vụ: tiền trả thợ ở sổ công, như báo cáo R1) + phí trả xe ngoài; nhân viên ngoài không nhận
        for w in Work.objects.filter(inv__in=qs, back=False).values('inv_id', 'i', 'pay', 'von'):  # DV-12: vốn công (nhân viên) hoặc tiền trả (đối tác)
            wpay[(w['inv_id'], w['i'])] = wpay.get((w['inv_id'], w['i']), Z) + (w['pay'] if w['von'] is None else w['von'])
        for x in Ship.objects.filter(inv__in=qs, drv__startswith='x:', xfee__gt=0).values('inv_id', 'xfee'):
            xf[x['inv_id']] = xf.get(x['inv_id'], Z) + x['xfee']
        from svc.services import ext_cost
        xc = ext_cost(qs)  # HĐ trả sửa: tiền hãng / thợ ngoài vào vốn dòng công
    else:
        xc = {}

    def lc(inv, i, ln):
        if ln.product.svc and (inv.id, i) in wpay and ln.cost is not None:
            return num(wpay[(inv.id, i)] + xc.get((inv.id, i), Z))
        from reports.services import _lc  # HM-1C4: thiếu vốn lúc bán → dòng Bổ sung vốn
        c = _lc(ln)
        return num(r0(c * ln.base) + xc.get((inv.id, i), Z)) if c is not None else None
    from printing.models import Job
    pr = set(Job.objects.filter(ref__in=[i.no for i in qs]).values_list('ref', flat=True))  # IN-7C4: HĐ đã gửi in bill lần nào chưa
    pgs = dict(Ship.objects.filter(inv__in=qs).exclude(st='huy').order_by('at').values_list('inv_id', 'no'))  # BHI-1 in lại phiếu giao (phiếu mới nhất)
    for inv in qs:
        loc = timezone.localtime(inv.at)
        name = inv.customer.name if inv.customer else ('Khách mua nhanh: ' + inv.walk['name'] if inv.walk.get('name') else 'Khách mua nhanh')
        o = {'no': inv.no, 'day': (today - loc.date()).days, 'd': loc.date().isoformat(), **({'pg': pgs[inv.id]} if inv.id in pgs else {}), 'time': loc.strftime('%H:%M'), 'cid': inv.customer_id or 'walk', 'name': name, 'group': inv.grp,
             'by': inv.by.name, 'pay': pay_text(inv.info), 'given': inv.info.get('given'), 'pr': inv.no in pr, **({'cx': inv.info['cx']} if inv.info.get('cx') else {}),
             'pays': {k: num(Decimal(str(v))) for k, v in (inv.info.get('pay') or {}).items() if k in dict(PAY_TXT) and v},  # IN-8C2: in lại như bill gốc
             # DT-1: khách lẻ có SĐT → Hoá đơn "Tạo hồ sơ từ SĐT này"
             **({'wnm': inv.walk.get('name') or '', 'wph': inv.walk['phone']} if not inv.customer_id and inv.walk.get('phone') else {}),
             'lines': [{'pid': ln.product_id, 'vid': ln.variant.key if ln.variant else None, 'unit': ln.unit, 'qty': num(ln.qty), 'total': num(ln.total), **({'as': ln.as_txt} if ln.as_txt else {}),  # UOM-09 chữ lượng như quầy gõ (Lịch sử / in lại / trả)
                        **({'kids': ln.kids} if ln.kids and (user.mgr or combo.show_of(ln.product.cb) != 'an') else {}),  # SX-1 W5 Ẩn
                        **({'c': lc(inv, i, ln)} if user.mgr else {}),
                        **({'note': ln.note, 'np': ln.npr} if ln.note else {}), **({'bh': ln.bh} if ln.bh else {}), 'wty': ln.wty,
                        **({'km': {k: v for k, v in ln.km.items() if k != 'by'}} if ln.km else {})}
                       for i, ln in enumerate(inv.lines.all())]}  # HH-5a: thành phần lúc bán (trả lẻ) · c: vốn cả dòng lúc bán (None = chưa có)
        inf, src = inv.info, inv.info.get('src') if isinstance(inv.info.get('src'), dict) else {}  # t: in lại HĐ đủ dòng như bill gốc
        o['t'] = {'sub': inf.get('sub', 0), **({'km': inf['km']} if inf.get('km') else {}), 'disc': inf.get('disc', 0), 'pts': (inf.get('pts') or 0) * POINT['valuePerPoint'], 'fee': inf.get('fee', 0),
                  'dep': inf.get('dep', 0), 'depNo': src.get('no') or '', 'ret': inf.get('ret', 0), 'bot': inf.get('bot', 0), 'total': num(inv.total),
                  **({'feeOff': inf['feeOff']} if inf.get('feeOff') else {}), **({'ud': inf['ud']} if inf.get('ud') else {}), **({'pmh': inf['pmh']} if inf.get('pmh') else {})}  # GY-C4 khách tự lấy: bỏ phí giao · UD-1 in lại dòng hỗ trợ giao
        if inv.buyer_id or inv.ref_id:  # KH-1: in lại / xem HĐ ghi đủ vai trò (khach = khách hàng khi người mua hộ chịu nợ)
            o['roles'] = {k: x.name for k, x in (('khach', inv.khach), ('buyer', inv.buyer), ('ref', inv.ref)) if x}
            o['roles']['payer'] = 'buyer' if inv.buyer_id and inv.buyer_id == inv.customer_id else 'cust'
        if (inv.info or {}).get('pick'):
            o['pick'] = inv.info['pick']  # NL-1C3
        if (inv.info or {}).get('po'):
            o['po'] = inv.info['po']  # NL-1C4
        if (inv.info or {}).get('soan'):
            o['soan'] = inv.info['soan']  # PS-1 nội bộ
        if (inv.info or {}).get('bq'):
            o['bq'] = inv.info['bq']  # BGL-1 nội bộ: giá theo báo giá + ghi chú
        if inv.id in xf:
            o['xf'] = num(xf[inv.id])
        if inv.note:
            o['note'] = inv.note
        if inv.tam:  # OFF-1 bán lúc mất kết nối
            o['tam'], o['gui'] = inv.tam, timezone.localtime(inv.sync_at).strftime('%d/%m %H:%M') if inv.sync_at else ''
        r = Return.objects.filter(ex=inv.no).first() if inv.info.get('ret') else None
        if r:
            o['ret'] = r.inv.no
        phs = [{'code': v.code, 'v': num(ud_used_v(v)), 'st': v.st, **({'ret': v.ret} if v.ret else {})} for v in inv.vc_out.all()]
        if phs:
            o['phs'] = phs  # UD-1 đợt 3: trả hàng huỷ / trừ phiếu đã phát (hộp Trả hàng tính trước như máy chủ)
        out.append(o)
        ls = list(inv.lines.all())
        for r in inv.returns.all():
            x = {'no': r.no, 'hd': inv.no, 'refund': num(r.refund), 'ex': 0, 'how': r.how, 'back': r.back, 'reason': r.reason,
                 'day': (today - timezone.localtime(r.at).date()).days, 'rows': [{'i': int(y['i']), 'qty': y['qty'], **({'k': y['k']} if 'k' in y else {})} for y in r.rows],
                 **({'ud': r.info} if r.info else {})}  # GB-1: trả trong ngày theo dòng · UD-1 đợt 3 phiếu / hỗ trợ giao đã trừ
            if user.mgr:  # POS-2 C4: vốn hàng trả = vốn lúc bán của dòng HĐ gốc (None = dòng chưa có vốn)
                cs = [ls[int(y['i'])].cost * Decimal(str(y['qty'])) * ls[int(y['i'])].base / ls[int(y['i'])].qty
                      if 0 <= int(y['i']) < len(ls) and ls[int(y['i'])].qty and ls[int(y['i'])].cost is not None else None for y in r.rows]
                x['c'] = None if None in cs else num(r0(sum(cs, Z)))
            rets.append(x)
    return {'invoices': out, 'rets': rets}


def names(kind, oid):
    """BDH-1 C4: lịch sử đổi tên khách / NCC (từ nhật ký sửa; nhật ký khách ghi tên từ BDH-1, NCC từ trước), mới trước."""
    from core.models import AuditLog
    out = []
    for x in AuditLog.objects.filter(action='cust_edit' if kind == 'kh' else 'sup_edit', obj=oid).select_related('user').order_by('-id')[:200]:
        o, n = (x.before or {}).get('name'), (x.after or {}).get('name')
        if o and n and o != n:
            out.append({'at': timezone.localtime(x.at).strftime('%d/%m/%Y %H:%M'), 'by': x.user.name if x.user else '', 'o': o, 'n': n})
    return out[:20]
