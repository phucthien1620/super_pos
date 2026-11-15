"""Nghiệp vụ danh mục + sổ kho. Dữ liệu vào / ra theo đúng dạng frontend (frontend/src/lib/types.ts: Product, Category, AttrDef…)."""
import base64
import binascii
import re
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import IntegrityError, transaction
import json

from django.db.models import Count, Max, Sum

from core.errors import ApiError
from core.models import audit, next_no

from . import bars as bars_
from . import khung, size
from .codes import code_clash
from .models import Barcode, Category, CostLog, PriceLog, Product, Setting, StockDoc, StockMove, Variant

# Thanh toán · QR: ngân hàng nhận chuyển khoản → mã BIN Napas (VietQR). Giao diện giữ cùng bảng (frontend/src/lib/vietqr.ts)
BANKS = {'Vietcombank': '970436', 'VietinBank': '970415', 'BIDV': '970418', 'Agribank': '970405', 'Techcombank': '970407',
         'MB Bank': '970422', 'ACB': '970416', 'Sacombank': '970403', 'VPBank': '970432', 'TPBank': '970423'}
BOT = (0, 500, 1000)  # Bớt lẻ: tự bớt số lẻ dưới mức này cho mọi hình thức trả (mặc định 1.000đ)


def bot_of(x, shop=None):
    """Số cần thu sau khi tự bớt lẻ (x > 0; hoàn tiền / 0 giữ nguyên)."""
    b = (shop if shop is not None else setting('shop')).get('bot', 1000)
    return x - x % b if b and x > 0 else x


MAX_ATTRS = 3
SETTINGS = {'shop': {'cost': 'bq', 'war': 'Không'}, 'groups': [], 'attrDefs': [], 'pinned': [],
            'zones': [{'n': 'Nội ô', 'fee': 20000}, {'n': 'Xã lân cận', 'fee': 35000}, {'n': 'Huyện khác', 'fee': 60000}],  # V6 phí giao theo khu vực
            'printers': {'k80': '', 'a4': '', 'tem': ''},  # L3 tên máy in Windows theo loại (Print Agent)
            'cmpSets': [],  # Lát P · P-3: bộ so giá [{n, lines}] (chỉ Chủ sửa; T-1: chưa có bộ nào)
            'codes': dict(bars_.CODES),  # H7 / H8 tiền tố Mã số + mã vạch tự sinh, seq = số Mã số đã cấp (chỉ máy chủ tăng)
            'reprint': [],  # H2 'pid|loại' đổi giá lẻ → Cần in lại tem kệ (in tem kệ xong thì bỏ)
            # DV-4 Mẫu in › Dịch vụ: quy định BH chung · phí kiểm tra (món Sửa chữa) · how mien = miễn khi khách đồng ý sửa / them = thu thêm ·
            # kh = cửa hàng không sửa được vẫn thu · phí BH (món Bảo hành). 0 = không thu
            # DV-C2: rule = quy định giữ hàng [nhắc lấy, thông báo cuối, được xử lý sau] (ngày, phiếu mới lưu số này) · ask = nhắc hỏi hãng sau (ngày gửi)
            'svcPrint': {'war': 'Không bảo hành khi rơi vỡ, vào nước, tự tháo. Hàng đã sửa được bảo hành sửa chữa 30 ngày kể từ ngày trả.',
                         'ck': 0, 'how': 'mien', 'kh': False, 'bh': 0, 'rule': [30, 90, 15], 'ask': 7,
                         'last': 15, 'bo': 30}}  # DV-10C3 bổ sung: nhắc lấy lần cuối / gợi ý khách bỏ (ngày)


def num(d):
    """Decimal → số JSON (VNĐ không có phần lẻ)."""
    return None if d is None else (int(d) if d == d.to_integral_value() else float(d))


def dec(v, field, row=None, allow_none=False, min0=True):
    if v in (None, '') and allow_none:
        return None
    try:
        d = Decimal(str(v).replace(',', '.'))
    except (InvalidOperation, ValueError):
        raise ApiError('invalid', f'{field}: không phải số', {'field': field, 'row': row}) from None
    if min0 and d < 0:
        raise ApiError('invalid', f'{field}: không được âm', {'field': field, 'row': row})
    return d


def setting(key):
    s = Setting.objects.filter(key=key).first()
    return s.value if s else SETTINGS[key]


def eff_wn(p, cats=None):
    """DV-4 điều kiện BH riêng đang áp: ghi riêng của hàng → nhóm gần nhất đi lên (cfg.warN) → '' (chỉ in quy định chung)."""
    if not p:
        return ''
    if p.war_note_own:
        return p.war_note
    cats = cats if cats is not None else {c.id: c for c in Category.objects.all()}
    c = cats.get(p.cat_id)
    while c:
        if (c.cfg or {}).get('warN'):
            return c.cfg['warN']
        c = cats.get(c.parent_id)
    return ''


def eff_war(p, cats=None):
    """Bảo hành đang áp của hàng (giống frontend lib/items.ts effWar): riêng của hàng → nhóm gần nhất đi lên → mặc định cửa hàng.
    DV-C1 chốt vào dòng HĐ lúc bán."""
    if p.warranty_own:
        return p.warranty or 'Không'
    cats = cats if cats is not None else {c.id: c for c in Category.objects.all()}
    c = cats.get(p.cat_id)
    while c:
        if (c.cfg or {}).get('war'):
            return c.cfg['war']
        c = cats.get(c.parent_id)
    return setting('shop').get('war') or 'Không'


def stock_map():
    """{(pid, key): tồn} từ sổ kho; key '' = hàng một loại."""
    out = {}
    for r in StockMove.objects.values('product_id', 'variant__key').annotate(q=Sum('qty')):
        out[(r['product_id'], r['variant__key'] or '')] = r['q']
    return out


KHAC = 'khac'  # A6: nhóm mặc định cho hàng mới; luôn có (tạo lại sau resetall), không xoá được


def cat_tree():
    if not Category.objects.filter(pk=KHAC).exists():
        Category.objects.create(pk=KHAC, name='Chưa phân loại', ord=9999)
    cs = list(Category.objects.order_by('ord', 'id'))
    kids = {}
    for c in cs:
        kids.setdefault(c.parent_id, []).append(c)

    def node(c):
        n = {'id': c.id, 'name': c.name}
        if c.cfg:
            n['cfg'] = c.cfg
        if c.id in kids:
            n['children'] = [node(k) for k in kids[c.id]]
        return n
    return [node(c) for c in kids.get(None, [])]


def cc_code(n, cc):
    """P23 mã chữ giá vốn: 10 chữ ứng 1…9 0, làm tròn gọn (k1: nghìn 1 số lẻ · k0: nghìn · full: đủ số). Giống lib/cc.ts."""
    m, x = cc['codes'][cc.get('use', 0)], abs(Decimal(n))
    r = cc.get('round', 'k1')
    q = lambda v: int(v.quantize(Decimal(1), 'ROUND_HALF_UP'))  # noqa: E731
    t = str(q(x)) if r == 'full' else str(q(x / 1000)) if r == 'k0' else str(q(x / 100) / 10).removesuffix('.0')
    return ('−' if n < 0 else '') + ''.join(m[(int(d) + 9) % 10] if d.isdigit() else d for d in t)


# ---------- cắt lẻ (CUT · bước 7d G4 / G5) ----------
EPS = Decimal('0.005')


def cut_state(p, stock):
    """Đoạn dở [{id, len}] + số cuộn nguyên. Chưa có danh sách (G5): phần lẻ của tồn (tồn mod dài cuộn) là 1 đoạn '#R-ĐK'.
    Cuộn nguyên = (tồn − tổng đoạn dở) ÷ dài cuộn: nhập / trả NCC cả cuộn tự khớp.
    ponytail: điều chỉnh tồn lẻ mét (kiểm kê) không sửa danh sách đoạn → phần lệch chìm vào cuộn; thêm màn sửa đoạn dở khi cần."""
    roll = Decimal(str(p.cut.get('roll') or 100))
    rem = p.cut.get('rem')
    if rem is None:
        left = max(stock, Decimal(0)) % roll
        rem = [{'id': '#R-ĐK', 'len': float(round(left, 2))}] if left > EPS else []
    have = sum((Decimal(str(r['len'])) for r in rem), Decimal(0))
    return rem, max(0, int((stock - have + EPS) // roll))


def _rem_lens(xs, roll):
    """CL-2: chiều dài đoạn dở 0 < dài < một cuộn (dài bằng / hơn cuộn = ghi là cuộn nguyên)."""
    if not isinstance(xs, list) or len(xs) > 200:
        raise ApiError('invalid', 'Danh sách đoạn dở không hợp lệ', {'field': 'cut'})
    out = []
    for i, x in enumerate(xs):
        v = dec(x, 'cut.rem', i)
        if v <= 0 or v >= roll:
            msg = f'Đoạn {num(v)} m: phải lớn hơn 0 và ngắn hơn một cuộn ({num(roll)} m) — dài bằng / hơn cuộn thì ghi là cuộn nguyên'
            raise ApiError('invalid', msg, {'field': 'cut', 'row': i})
        out.append(round(v, 2))
    return out


@transaction.atomic
def rem_set(d, user, request):
    """CL-2 Sửa đoạn dở (Chủ / Người nhà, kiểm ở view): d = {pid, rem: [{id?, len}], rolls, why}. Tồn mới = cuộn × dài + tổng đoạn;
    chênh tồn hiện tại → phiếu điều chỉnh (bắt buộc lý do); đoạn mới cấp mã; ghi nhật ký cũ → mới."""
    p = Product.objects.select_for_update().filter(pk=d.get('pid')).first()
    if not p or not p.cut:
        raise ApiError('invalid', 'Không phải hàng cắt lẻ', {'field': 'pid'})
    roll, sm = Decimal(str(p.cut.get('roll') or 100)), stock_map()
    cur = sm.get((p.id, ''), Decimal(0))
    rem0, rolls0 = cut_state(p, cur)
    rows = d.get('rem') if isinstance(d.get('rem'), list) else None
    if rows is None:
        raise ApiError('invalid', 'Thiếu danh sách đoạn dở', {'field': 'rem'})
    lens = _rem_lens([r.get('len') if isinstance(r, dict) else None for r in rows], roll)
    have = {r['id'] for r in rem0}
    ids = [str(r.get('id') or '') for r in rows]
    bad = [x for x in ids if x and x not in have]
    if bad or len([x for x in ids if x]) != len({x for x in ids if x}):
        raise ApiError('cut_changed', 'Danh sách đoạn đã đổi (máy khác vừa bán / sửa). Mở lại hồ sơ rồi sửa', {'field': 'rem'}, status_code=409)
    try:
        rolls = int(d.get('rolls'))
    except (TypeError, ValueError):
        raise ApiError('invalid', 'Số cuộn nguyên phải là số nguyên ≥ 0', {'field': 'rolls'}) from None
    if rolls < 0:
        raise ApiError('invalid', 'Số cuộn nguyên phải là số nguyên ≥ 0', {'field': 'rolls'})
    new = rolls * roll + sum(lens, Decimal(0))
    why = str(d.get('why') or '').strip()
    if new != cur and not why:
        raise ApiError('invalid', f'Tồn đổi {num(new - cur)} m: chọn lý do', {'field': 'why'})
    rem = [{'id': i or rem_id(), 'len': float(v)} for i, v in zip(ids, lens, strict=True)]
    p.cut = {**p.cut, 'rem': rem}
    p.save(update_fields=['cut'])
    no = adjust([{'pid': p.id, 'v': new}], why or 'Sửa đoạn dở', user, request=request) if new != cur else ''
    audit(request, 'cut_rem', p.id, {'rem': rem0, 'rolls': rolls0}, {'rem': rem, 'rolls': rolls, 'doc': no})
    sm = stock_map()
    return {'no': no, 'cut': {p.id: cut_front(p, sm)}, 'stock': [{'pid': p.id, 'vid': None, 'v': num(sm.get((p.id, ''), Decimal(0)))}]}


def rem_id():
    return '#R-' + next_no('R')[1:].lstrip('0').zfill(4)


def cut_save(p, rem):
    """Đoạn mới (id '') được cấp mã; đoạn hết bỏ khỏi danh sách."""
    p.cut = {**p.cut, 'rem': [{'id': r['id'] or rem_id(), 'len': float(round(Decimal(str(r['len'])), 2))} for r in rem if Decimal(str(r['len'])) > EPS]}
    p.save(update_fields=['cut'])


def cut_front(p, sm):
    rem, rolls = cut_state(p, sm.get((p.id, ''), Decimal(0)))
    return {'roll': p.cut.get('roll'), 'keep': p.cut.get('keep'), 'rem': rem, 'rolls': rolls}


@transaction.atomic
def add_rem(d, user, request):
    """CutModal "Tạo đoạn dở nhanh": đoạn dư trên kệ chưa có mã → cộng tồn (phiếu điều chỉnh) + đoạn dở mới. Nhân viên ngoài cần mã duyệt (sửa tồn)."""
    from core.auth import use_appr
    p = Product.objects.select_for_update().filter(pk=d.get('pid')).first()
    if not p or not p.cut:
        raise ApiError('invalid', 'Không phải hàng cắt lẻ', {'field': 'pid'})
    ln = dec(d.get('len'), 'len')
    if ln <= 0:
        raise ApiError('invalid', 'Gõ chiều dài đo', {'field': 'len'})
    use_appr(d.get('appr'), user, f'Tạo đoạn dở {p.name} {ln} m (cộng tồn)', perm='doan_do')
    sm = stock_map()
    rem, _ = cut_state(p, sm.get((p.id, ''), Decimal(0)))
    rid = rem_id()
    p.cut = {**p.cut, 'rem': [*rem, {'id': rid, 'len': float(ln)}]}
    p.save(update_fields=['cut'])
    adjust([{'pid': p.id, 'v': sm.get((p.id, ''), Decimal(0)) + ln}], f'Đoạn dở tìm thấy {rid}', user, request=request)
    sm = stock_map()
    return {'id': rid, 'cut': {p.id: cut_front(p, sm)}, 'stock': [{'pid': p.id, 'vid': None, 'v': num(sm.get((p.id, ''), Decimal(0)))}]}


def _no_cv(attrs):
    """O-2: bỏ vốn theo dải (cv) khỏi Khung & giá cho nhân viên ngoài"""
    cut = lambda kh: {**kh, 'rows': [{k: x for k, x in r.items() if k != 'cv'} for r in kh.get('rows') or []]}  # noqa: E731
    return [{**a, 'kh': cut(a['kh'])} if a.get('kh') else a for a in attrs]


def to_front(p: Product, mgr: bool, sm: dict, cc=None, ex=None):
    """Một hàng theo dạng frontend. Nhân viên ngoài (mgr=False) không nhận vốn (rules/security.md: backend lọc trường)."""
    vs = [v for v in (p._vs if hasattr(p, '_vs') else p.vars.all()) if not v.gone]  # loại đã tách ra hàng riêng: giữ trong sổ kho, không hiện
    bs, head = bars_.front(p)
    o = {
        'id': p.id, 'code': p.code, 'no': p.no or '', 'name': p.name, 'alias': p.alias, 'spec': p.spec, 'cat': p.cat_id, 'barcode': head, 'bars': bs,
        'brand': p.brand, 'line': p.line or None, 'base': num(p.base), 'floor': num(p.floor),
        'stock': num(sm.get((p.id, ''), Decimal(0))),
        'units': p.units, 'saleUnit': p.sale_unit, 'buyUnit': p.buy_unit, 'warranty': p.warranty, 'warrantyOwn': p.warranty_own,
        'warNote': p.war_note, 'warNoteOwn': p.war_note_own,
        'tiers': p.tiers, 'st': p.st, 'by': p.by, 'min': num(p.min), 'shelf': p.shelf, 'sz': p.sz, 'costMode': p.cost_mode, 'gp': p.gp,
        **({'merged': p.merged} if p.merged else {}),
        **({'cb': p.cb} if p.cb else {}),
        **({'svc': True, 'sv': {k: v for k, v in sv_of(p).items() if mgr or k != 'vm'}} if p.svc else {}), **({'sug': p.sug} if p.sug else {}),
        **({'nopos': True} if p.nopos else {}),
        **(ex.get(p.id) or {} if ex else {}),  # HH-6: pAt / inAt / made / sold (catalog: hh6_ex)
        'imgs': p.imgs, 'ser': p.ser, 'cut': cut_front(p, sm) if p.cut else None, 'small': p.small, 'pour': p.pour, 'ch': p.ch,
        # trường của dữ liệu mẫu frontend; vốn thật = costFix / variants.cost
        'costR': 0, 'lastR': 0, 'quoteR': 0, 'quoteNcc': '', 'costAt': '', 'lastAt': '', 'lastNcc': '',
    }
    if p.attrs is not None:
        o['variants'] = {'attrs': p.attrs if mgr else _no_cv(p.attrs),
                         'price': {v.key: num(v.price) for v in vs}, 'stock': {v.key: num(sm.get((p.id, v.key), Decimal(0))) for v in vs},
                         'no': {v.key: v.no for v in vs if v.no}}
        mins = {v.key: num(v.min) for v in vs if v.min is not None}
        if mins:
            o['variants']['min'] = mins
        ovs = {v.key: v.ov for v in vs if v.ov}
        if ovs:
            o['variants']['ov'] = ovs
        if mgr:
            o['variants']['cost'] = {v.key: num(v.cost) for v in vs if v.cost is not None}
    if mgr:
        o['costFix'] = num(p.cost_fix)
    elif cc:  # P23: Chủ cho nhân viên ngoài xem vốn dạng mã chữ → chỉ gửi chuỗi chữ, không gửi số
        o['costCode'] = {'': cc_code(p.cost_fix, cc)} if p.cost_fix is not None else {}
        o['costCode'].update({v.key: cc_code(v.cost, cc) for v in vs if v.cost is not None})
    return o


def products_by_ids(ids, user):
    ps = Product.objects.filter(pk__in=[i for i in ids if i][:500]).prefetch_related('vars', 'bars')
    sm, ex = stock_map(), hh6_ex(user.mgr)  # L2: kèm ngày tạo / ngày nhập NCC / mốc giá (xếp Mới tạo, Mới nhập NCC đúng sau khi máy tự cập nhật)
    return [to_front(p, user.mgr, sm, None, ex) for p in ps]


def products_since(since, user):
    """CN-1: hàng đổi (sửa hồ sơ hoặc có dòng sổ kho) sau `since` (ISO); sai định dạng → 400."""
    from django.utils.dateparse import parse_datetime
    t = parse_datetime(str(since).replace(' ', '+'))
    if not t:
        raise ApiError('bad_since', 'Thời điểm không hợp lệ')
    ids = set(Product.objects.filter(updated__gt=t).values_list('pk', flat=True))
    ids |= set(StockMove.objects.filter(doc__at__gt=t).values_list('product_id', flat=True))
    return products_by_ids(list(ids), user) if ids else []


SVC_SYS = ('dv-khac', 'dv-phikt', 'dv-phibh')  # dịch vụ gõ giá của hệ thống (công ngoài danh mục, phí kiểm tra / BH)


def sv_of(p):
    """DV-12C1 dịch vụ: pm fix (định giá sẵn) | go (gõ giá lúc bán, giá lẻ = gợi ý, giá sàn = tối thiểu) · t phút chuẩn ·
    vm tg (phút × lương / giờ người làm) | cd (vốn cố định = costFix) | ng (trả thợ ngoài = costFix mặc định).
    Chưa khai (dịch vụ cũ): giá 0 = gõ giá; đã có vốn công → vốn cố định (lãi không đổi đột ngột) · phí kiểm tra / BH: vốn 0."""
    s = p.sv or {}
    return {'pm': s.get('pm') or ('fix' if p.base else 'go'), 't': int(s.get('t') or 0),
            'vm': s.get('vm') or ('cd' if p.cost_fix is not None or p.id in ('dv-phikt', 'dv-phibh') else 'tg')}


def free_svc():
    """HH-5b b1: dịch vụ gõ giá luôn có (giá lẻ 0 → POS gõ nội dung vào ghi chú + giá trên dòng), như nhóm mặc định; tạo lại sau resetall."""
    if not Product.objects.filter(svc=True, base=0).exists() and not Product.objects.filter(pk='dv-khac').exists():
        cat_tree()  # bảo đảm có nhóm mặc định
        Product.objects.create(id='dv-khac', code='DV-KHAC', name='Công lắp / sửa (khác)', cat_id=KHAC, units=[{'n': 'lần', 'f': 1}],
                               sale_unit='lần', buy_unit='lần', warranty='Không', svc=True)
    for pid, code, name in (('dv-phikt', 'DV-PHIKT', 'Phí kiểm tra'), ('dv-phibh', 'DV-PHIBH', 'Phí bảo hành')):  # DV-4: dòng phí khi trả hàng sửa / BH
        if not Product.objects.filter(pk=pid).exists():
            cat_tree()
            Product.objects.create(id=pid, code=code, name=name, cat_id=KHAC, units=[{'n': 'lần', 'f': 1}], sale_unit='lần', buy_unit='lần',
                                   warranty='Không', svc=True)


def catalog(user):
    from . import pics
    if getattr(settings, 'SEED_SVC', True):
        free_svc()
    sm = stock_map()
    # gửi cả danh mục một lần (POS tìm tức thì ở máy). PERF-1: loại + mã vạch lấy 2 truy vấn rồi gom theo hàng
    # (prefetch_related + .all() từng hàng tốn ~4 s / 20.000 mã); máy quầy vẽ dần nên 20.000 mã vẫn mượt
    ps = list(Product.objects.order_by('code'))
    vm, bm = {}, {}
    for v in Variant.objects.order_by('id'):
        vm.setdefault(v.product_id, []).append(v)
    for b in Barcode.objects.order_by('id'):
        bm.setdefault(b.product_id, []).append(b)
    for p in ps:
        p._vs, p._bs = vm.get(p.id, []), bm.get(p.id, [])
    ex = hh6_ex(user.mgr)
    shop = dict(setting('shop'))
    cc = shop.get('cc') if not user.mgr else None
    if not user.mgr:
        shop.pop('cc', None)  # P23: bảng mã không gửi cho nhân viên ngoài (đọc ra được vốn)
    return {'cats': cat_tree(), 'shop': shop, 'groups': setting('groups'), 'attrDefs': setting('attrDefs'), 'pinned': setting('pinned'),
            'zones': setting('zones'), 'reprint': setting('reprint'), 'cmpSets': setting('cmpSets'), 'codes': bars_.cfg(), 'svcPrint': svc_print(),
            'products': [to_front(p, user.mgr, sm, cc if cc and cc.get('nv') else None, ex) for p in ps], 'hold': hold_front(),
            'links': pics.links()}


def hold_front():
    """MH-2: hàng đã đóng gói chờ trả NCC {"pid|loại": SL gốc} — POS trừ ra khỏi tồn bán được."""
    from purchase.services import tn_hold  # purchase phụ thuộc catalog: nhập trễ
    return {f'{pid}|{k}': num(q) for (pid, k), q in tn_hold().items()}


# ---------------- ghi ----------------
def anchors(v, field='small'):
    """UOM-16: mốc dưới bán lượng nhỏ [{at: 0 < at < 1 (đơn vị gốc), pct ≥ −100, g?: {nhóm: pct}}], tối đa 5; None = theo nhóm hàng."""
    if v is None:
        return None
    if not isinstance(v, list) or len(v) > 5:
        raise ApiError('invalid', 'Bán lượng nhỏ: tối đa 5 mốc', {'field': field})
    out = []
    for a in v:
        try:
            at, pct = float(a['at']), float(a['pct'])
            g = {str(k): float(x) for k, x in (a.get('g') or {}).items()}
        except (KeyError, TypeError, ValueError, AttributeError):
            raise ApiError('invalid', 'Bán lượng nhỏ: mốc phải có lượng và %', {'field': field}) from None
        if not 0 < at < 1 or pct < -100 or any(x < -100 for x in g.values()):
            raise ApiError('invalid', 'Bán lượng nhỏ: lượng mốc từ 0 đến dưới 1 đơn vị gốc, % không nhỏ hơn −100', {'field': field})
        out.append({'at': at, 'pct': pct, **({'g': g} if g else {})})
    return sorted(out, key=lambda a: a['at'])


def svc_print():
    return {**SETTINGS['svcPrint'], **setting('svcPrint')}


def _cfg(c):
    c = dict(c or {})
    if 'warN' in c:  # DV-4 điều kiện BH riêng của nhóm
        c['warN'] = str(c['warN'] or '').strip()[:150]
        if not c['warN']:
            del c['warN']
    if 'small' in c:
        c['small'] = anchors(c['small'], 'cfg.small')
    if 'sz' in c:
        c['sz'] = size.khuon(c['sz'])
        if not c['sz']:
            del c['sz']
    return c


def pour(v):
    """VAR-10: {key: thuộc tính cỡ lon, size: {giá trị: lít}, on: [cỡ đong lẻ]}; lít đang khui không nhận từ máy khách."""
    if not v:
        return None
    try:
        return {'key': str(v['key']), 'size': {str(k): float(x) for k, x in v['size'].items() if float(x) > 0}, 'on': [str(x) for x in v.get('on') or []]}
    except (KeyError, TypeError, ValueError, AttributeError):
        raise ApiError('invalid', 'Đong lẻ: thiếu thuộc tính cỡ lon hoặc dung tích', {'field': 'pour'}) from None


def _leaf(cat_id):
    c = Category.objects.filter(pk=cat_id).first()
    if not c:
        raise ApiError('invalid', 'Nhóm hàng không tồn tại', {'field': 'cat'})
    if c.children.exists():
        raise ApiError('invalid', 'Hàng chỉ gắn vào nhóm lá (nhóm không có nhóm con)', {'field': 'cat'})
    return c


def _base_ok(p, ob):
    """CL-A: cắt lẻ / lượng nhỏ tính theo đơn vị gốc (đơn vị đầu tiên) → đơn vị gốc phải là đơn vị nhỏ nhất (VD mét, kg = N m).
    Đổi đơn vị gốc khi còn tồn thì sổ kho (ghi theo đơn vị gốc cũ) đọc sai → chặn."""
    sm, c = p.small, p.cat
    while sm is None and c is not None:  # None = theo nhóm hàng gần nhất có cfg.small (như smallOf ở POS)
        sm, c = (c.cfg or {}).get('small'), c.parent
    if (p.cut or sm) and any(0 < dec(u.get('f') or 0, 'units.f') < 1 for u in p.units):
        what = 'Hàng cắt lẻ' if p.cut else 'Hàng bán lượng nhỏ'
        raise ApiError('invalid', f'{what} cần đơn vị đầu tiên là đơn vị bán nhỏ nhất (VD mét); đơn vị khác hệ số ≥ 1 (VD 1 kg = 5 m)', {'field': 'units'})
    if ob and ob != p.units[0]['n'] and any(q for (pid, _), q in stock_map().items() if pid == p.id):
        raise ApiError('in_use', f'Còn tồn theo {ob}: chỉnh tồn về 0 rồi mới đổi đơn vị gốc sang {p.units[0]["n"]}, sau đó nhập lại tồn', {'field': 'units'})


def _units(us):
    if not isinstance(us, list) or not us:
        raise ApiError('invalid', 'Cần ít nhất một đơn vị', {'field': 'units'})
    names = [str(u.get('n', '')).strip() for u in us]
    if '' in names or len(set(names)) != len(names):
        raise ApiError('invalid', 'Tên đơn vị trống hoặc trùng', {'field': 'units'})
    for u in us:  # Lát V: hàng nhiều loại được để 0 = mỗi loại tự đặt hệ số (kiểm ở save_product)
        if dec(u.get('f') or 0, 'units.f') < 0:
            raise ApiError('invalid', f'Hệ số quy đổi của {u["n"]} không được âm', {'field': 'units'})
    if dec(us[0]['f'], 'units.f') != 1:
        raise ApiError('invalid', 'Đơn vị đầu tiên là đơn vị nhỏ nhất (hệ số 1)', {'field': 'units'})
    return names


def unit_f(p, key, unit):
    """Lát V-2: hệ số quy đổi của đơn vị `unit` cho loại `key` về đơn vị chính. Loại đặt riêng (ov.u) thì theo loại;
    0 = loại không dùng đơn vị này → None (như đơn vị không có). Mọi chỗ bán / nhập / trả / báo giá đi qua đây."""
    u = next((u for u in p.units if u['n'] == unit), None)
    if key and p.attrs is not None and (p.ch or {}).get('u') is False and unit != p.units[0]['n']:
        # Hồ sơ v3 (U-1…U-4): bỏ tick chung đơn vị → đơn vị phụ riêng của loại (ov.us); đơn vị chính vẫn chung
        var = next((v for v in p.vars.all() if v.key == key), None)
        x = next((y for y in ((var.ov if var else None) or {}).get('us') or [] if y.get('n') == unit), None)
        f = Decimal(str((x or {}).get('f') or 0))
        return f if f > 0 else None
    if u is None:
        return None
    f = u.get('f') or 0
    if key and p.attrs is not None and u is not p.units[0]:
        var = next((v for v in p.vars.all() if v.key == key), None)
        o = ((var.ov if var else None) or {}).get('u') or {}
        if unit in o:
            f = o[unit]
    f = Decimal(str(f))
    return f if f > 0 else None


def unit_of(p, key, name):
    """Đơn vị tên `name` của hàng / loại: danh sách chung, hoặc đơn vị phụ riêng của loại khi bỏ tick chung đơn vị (Hồ sơ v3 U-1). None = không có."""
    u = next((u for u in p.units if u['n'] == name), None)
    if key and p.attrs is not None and (p.ch or {}).get('u') is False and name != p.units[0]['n']:
        var = next((v for v in p.vars.all() if v.key == key), None)
        return next((y for y in ((var.ov if var else None) or {}).get('us') or [] if y.get('n') == name), None)
    return u


def unit_need(p, key, unit, row=None):
    f = unit_f(p, key, unit)
    if f is None:
        nm = p.name + (f' {key}' if key else '')
        var = next((v for v in p.vars.all() if v.key == key), None) if key else None
        has = any(u['n'] == unit for u in p.units) or any(y.get('n') == unit for y in ((var.ov if var else None) or {}).get('us') or [])
        raise ApiError('invalid', f'{nm}: {"loại này không dùng / chưa có hệ số" if has else "không có"} đơn vị "{unit}"', {'row': row, 'field': 'unit'})
    return f


CH = ('alias', 'spec', 'u', 'gp', 'tier', 'cm', 'min', 'shelf', 'img')  # Hồ sơ v3: trường chung / riêng của hàng nhiều loại


def _ch(v):
    """Bộ tick chung / riêng: chỉ lưu trường BỎ tick (False = mỗi loại tự điền); thiếu = dùng chung."""
    if not v:
        return {}
    if not isinstance(v, dict) or set(v) - set(CH) or any(not isinstance(x, bool) for x in v.values()):
        raise ApiError('invalid', 'Bộ chung / riêng không hợp lệ', {'field': 'ch'})
    return {k: False for k, x in v.items() if x is False}


def tiers_old(ts, gs, mu):
    """Bậc kiểu cũ [{min, pct | price {nhóm: giá}}] (min theo ĐV chính) → {nhóm: {ĐV chính: [{min, v, t}]}}.
    Bậc % cũ áp trên giá nhóm khách → thành bậc % của Lẻ và mọi nhóm của hàng."""
    out = {}
    for t in ts or []:
        if t.get('pct') is not None:
            for g in ['Lẻ', *gs]:
                out.setdefault(g, {}).setdefault(mu, []).append({'min': t['min'], 'v': t['pct'], 't': '%'})
        else:
            for g, x in (t.get('price') or {}).items():
                out.setdefault(g, {}).setdefault(mu, []).append({'min': t['min'], 'v': x, 't': 'đ'})
    return out


def _tiers(ts, groups, names, field, gs=()):
    """Hồ sơ v3: bậc thang {nhóm: {đơn vị: [{min > 0 (theo đơn vị đó), v > 0, t: 'đ' giá 1 đơn vị | '%' giảm trên giá nhóm}]}}.
    Danh sách kiểu cũ tự đổi (tiers_old). {} = không bậc."""
    if ts in (None, '', []):
        return {}
    if isinstance(ts, list):
        ts = tiers_old(ts, gs, names[0])
    if not isinstance(ts, dict):
        raise ApiError('invalid', 'Bậc thang không hợp lệ', {'field': field})
    out = {}
    for g, by in ts.items():
        if g not in groups or not isinstance(by, dict):
            raise ApiError('invalid', f'Bậc thang: nhóm giá "{g}" không có', {'field': field})
        for u, steps in by.items():
            if u not in names or not isinstance(steps, list):
                raise ApiError('invalid', f'Bậc thang: đơn vị "{u}" không có', {'field': field})
            ok = []
            for x in steps:
                if not isinstance(x, dict) or dec(x.get('min'), field) <= 0:
                    raise ApiError('invalid', 'Bậc thang: số lượng từ phải > 0', {'field': field})
                t, v = x.get('t') or 'đ', dec(x.get('v'), field)
                if t not in ('đ', '%') or v <= 0 or (t == '%' and v >= 100):
                    raise ApiError('invalid', 'Bậc thang: giá phải > 0, % giảm từ trên 0 tới dưới 100', {'field': field})
                ok.append({'min': num(dec(x['min'], field)), 'v': num(v), 't': t})
            if ok:
                out.setdefault(g, {})[u] = sorted(ok, key=lambda s: s['min'])
    return out


OV = {'u', 'gp', 'tiers', 'img', 'alias', 'spec', 'shelf', 'sz', 'cm', 'gx', 'ugp', 'us', 'su', 'bu', 'po'}


def _us(us, main, bad):
    """Hồ sơ v3 · U-1…U-4: đơn vị phụ riêng của loại [{n, f, disc?}]; tên không trùng, không trùng đơn vị chính; f > 0 (trống = chưa có hệ số)."""
    if not isinstance(us, list):
        raise bad('đơn vị riêng không hợp lệ')
    out, seen = [], {main}
    for x in us:
        n = str((x or {}).get('n') or '').strip()
        if not n or n in seen:
            raise bad(f'tên đơn vị riêng trống hoặc trùng ("{n}")')
        seen.add(n)
        y = {'n': n, 'f': num(dec(x.get('f') or 0, 'variants.ov'))}
        d = dec(x.get('disc') or 0, 'variants.ov')
        if d >= 100:
            raise bad(f'% giảm của {n} phải dưới 100')
        if d:
            y['disc'] = num(d)
        out.append(y)
    return out


def _ov(o, k, names, groups, gs=()):
    """Phần riêng của một loại (Lát V + Hồ sơ v3). u: hệ số (> 0) | 0 = không dùng ĐV; gp: giá nhóm riêng | 0 = không áp nhóm chung;
    gx: nhóm riêng chỉ loại này có; ugp {ĐV: {nhóm | 'Lẻ': giá | 0 = không bán giá này}}; tiers (có khoá = riêng, {} = không bậc);
    alias / spec / shelf (chuỗi, '' = để trống), cm (bq | cd), img."""
    if not o:
        return {}
    bad = lambda m: ApiError('invalid', f'Loại {k}: {m}', {'field': 'variants.ov', 'key': k})  # noqa: E731
    if not isinstance(o, dict) or set(o) - OV:
        raise bad('phần riêng không hợp lệ')
    out = {}
    if o.get('us') is not None:
        out['us'] = _us(o['us'], names[0], bad)
    own = [x['n'] for x in out.get('us') or []]
    names = [*names, *own]  # đơn vị riêng của loại dùng được ở giá ĐV × nhóm, bậc thang
    for f in ('su', 'bu'):
        if o.get(f):
            if o[f] not in [names[0], *own]:
                raise bad(f'đơn vị {"bán" if f == "su" else "mua"} mặc định "{o[f]}" không có ở loại này')
            if o[f] != names[0]:
                out[f] = o[f]
    u = o.get('u') or {}
    if any(n not in names[1:] for n in u):
        raise bad('đơn vị riêng phải là đơn vị quy đổi đã khai')
    if u:
        out['u'] = {n: num(dec(v, 'variants.ov')) for n, v in u.items()}
    gx = o.get('gx') or []
    if not isinstance(gx, list) or len(set(gx)) != len(gx) or any(g not in groups for g in gx):
        raise bad('nhóm riêng phải là nhóm giá đã có')
    if gx:
        out['gx'] = gx
    gp = o.get('gp') or {}
    if any(g not in groups or dec(v, 'variants.ov') < 0 for g, v in gp.items()):
        raise bad('giá nhóm riêng phải ≥ 0 và nhóm giá phải có')
    if gp:
        out['gp'] = {g: num(dec(v, 'variants.ov')) for g, v in gp.items()}
    ugp = o.get('ugp') or {}
    if not isinstance(ugp, dict) or any(n not in names or not isinstance(m, dict) for n, m in ugp.items()):
        raise bad('giá đơn vị × nhóm: đơn vị phải có')
    ug = {n: {g: num(dec(v, 'variants.ov')) for g, v in m.items()} for n, m in ugp.items() if m}
    if any(g not in groups | {'Lẻ'} or (n == names[0] and g == 'Lẻ') for n, m in ug.items() for g in m):
        raise bad('giá đơn vị × nhóm: nhóm giá phải có (giá lẻ đơn vị chính sửa ở ô giá lẻ)')
    if ug:
        out['ugp'] = ug
    if o.get('tiers') is not None:
        out['tiers'] = _tiers(o['tiers'], groups | {'Lẻ'}, names, 'variants.ov', gs)
    for f, n in (('alias', 160), ('spec', 160), ('shelf', 40)):
        if o.get(f) is not None:
            v = str(o[f]).strip()
            out[f] = '' if v in ('-', '—') else v[:n]
    if (z := size.parse(o.get('sz'), 'variants.ov')) is not None:  # Kích thước riêng của loại; trống = theo hàng
        out['sz'] = z
    if o.get('cm') is not None:
        if o['cm'] not in ('bq', 'cd'):
            raise bad('cách tính vốn: bình quân hoặc cố định')
        out['cm'] = o['cm']
    if o.get('img'):
        out['img'] = True
    if o.get('po'):  # Hồ sơ v4 · T-3: giá lẻ sửa tay, Khung & giá không đè
        out['po'] = True
    return out


def _keys_ok(attrs, keys):
    """Mã loại = giá trị từng thuộc tính nối bằng '-' (VAR-08), phải thuộc giá trị đã khai."""
    vals = [set(map(str, a.get('values', []))) for a in attrs]
    for k in keys:
        parts = k.split('-')
        if len(parts) != len(attrs) or any(x not in vals[i] for i, x in enumerate(parts)):
            raise ApiError('invalid', f'Loại "{k}" không khớp giá trị thuộc tính', {'field': 'variants', 'key': k})


@transaction.atomic
def save_product(d: dict, user, request=None, create=False, src='Sửa tay'):
    """Thêm / sửa một hàng theo dạng frontend. Tồn không sửa ở đây (đi qua phiếu: adjust)."""
    pid = str(d.get('id') or '').strip()
    old = Product.objects.filter(pk=pid).first() if pid else None
    if create and old:
        raise ApiError('exists', 'Mã nội bộ đã có', {'field': 'id'})
    if not create and not old:
        raise ApiError('not_found', 'Không có hàng này', status_code=404)
    if not user.mgr and not create:
        raise ApiError('forbidden', 'Nhân viên chỉ tạo hàng mới (chờ duyệt)', status_code=403)
    code, name = str(d.get('code', '')).strip(), str(d.get('name', '')).strip()
    if not code or not name:
        raise ApiError('invalid', 'Thiếu mã SP hoặc tên', {'field': 'code' if not code else 'name'})
    if Product.objects.filter(code=code).exclude(pk=pid).exists():
        raise ApiError('duplicate', f'Mã SP {code} đã có', {'field': 'code'})
    cat = _leaf(d.get('cat'))
    names = _units(d.get('units'))
    su, bu = d.get('saleUnit') or names[0], d.get('buyUnit') or names[0]
    if su not in names or bu not in names:
        raise ApiError('invalid', 'Đơn vị bán / mua phải có trong danh sách đơn vị', {'field': 'saleUnit'})
    p = old or Product(id=pid or _new_id(code))
    before = to_front(old, True, {}) if old else None
    ob = old.units[0]['n'] if old else None  # p là chính old → giữ đơn vị gốc cũ trước khi ghi đè
    p.code, p.name, p.cat = code, name, cat
    for f in ('alias', 'spec', 'brand', 'shelf', 'warranty'):
        setattr(p, f, str(d.get(f) or '').strip())
    p.line = str(d.get('line') or '').strip()
    if 'sz' in d or not old:  # máy khách cũ không gửi trường này → giữ kích thước đã có
        p.sz = size.parse(d.get('sz'))
    p.base, p.floor = dec(d.get('base', 0) or 0, 'base'), dec(d.get('floor', 0) or 0, 'floor')
    p.units, p.sale_unit, p.buy_unit = d['units'], su, bu
    groups = {g if isinstance(g, str) else g.get('n', '') for g in setting('groups')}
    p.gp = d.get('gp') or {}
    gs = [g for g in p.gp if g in groups]
    if 'warNote' in d or not old:  # DV-4: máy khách cũ không gửi → giữ
        p.war_note, p.war_note_own = str(d.get('warNote') or '').strip()[:150], bool(d.get('warNoteOwn'))
    p.warranty_own, p.tiers = bool(d.get('warrantyOwn')), _tiers(d.get('tiers'), groups | {'Lẻ'}, names, 'tiers', gs)
    p.ch = _ch(d.get('ch')) if d.get('variants') else {}
    p.min = dec(d.get('min', 0) or 0, 'min')
    oc = (p.cut or {}).get('rem')  # đoạn dở do bán / trả hàng ghi, sửa hồ sơ không xoá (như lít lon đang khui)
    c = d.get('cut') or None
    p.ser, p.cut = bool(d.get('ser')), c and {'roll': c.get('roll') or 100, 'keep': c.get('keep', 1)}  # HH-7: imgs do catalog/pics.py ghi, lưu hồ sơ không đụng
    if p.cut and oc is not None:
        p.cut['rem'] = oc
    elif p.cut and not old and c.get('init'):  # CL-2: tạo hàng khai đoạn dở có sẵn (tồn = cuộn × dài + tổng đoạn, phiếu "Tồn khi tạo hàng" gửi sau)
        p.cut['rem'] = [{'id': rem_id(), 'len': float(x)} for x in _rem_lens(c['init'], Decimal(str(p.cut['roll'])))]
    op = (p.pour or {}).get('open')  # lít lon đang khui do bán hàng ghi (sales._pour), sửa hồ sơ không xoá
    p.small, p.pour = anchors(d.get('small')), pour(d.get('pour'))
    if p.pour and op:
        p.pour['open'] = op
    _base_ok(p, ob)
    cm = d.get('costMode') or ''
    p.cost_mode = cm if cm in ('bq', 'cd') else ''
    if create and not user.mgr:  # A7: nhân viên tạo hàng → chờ duyệt · QNV hang_moi: bán ngay, vốn trống (Việc cần làm nhắc Chủ điền vốn)
        p.st, p.by = 'ban' if user.can('hang_moi') else 'cho', user.name
    else:
        p.st, p.by = d.get('st') or 'ban', str(d.get('by') or '')
    if user.mgr and ('nopos' in d or not old):  # HH-6 (Chủ + Người nhà); máy khách cũ không gửi → giữ
        p.nopos = bool(d.get('nopos'))
    v = d.get('variants')
    n0 = 0 if create else len(p.attrs or [])
    if v and len(v.get('attrs') or []) > max(MAX_ATTRS, n0):  # Hồ sơ v4 · T-2: tối đa 3; hàng cũ đã có 4 giữ nguyên, không thêm được
        raise ApiError('invalid', f'Tối đa {MAX_ATTRS} thuộc tính mỗi hàng (POS, Excel, tem chỉ có {MAX_ATTRS} cột thuộc tính)', {'field': 'attrs'})
    if v:
        if not user.mgr and old and old.attrs:  # O-2: nhân viên ngoài không thấy vốn theo dải → giữ vốn khung cũ
            for a, b in zip(v['attrs'], old.attrs, strict=False):
                if a.get('kh') and b.get('kh') and len(a['kh'].get('rows') or []) == len(b['kh'].get('rows') or []):
                    for x, y in zip(a['kh']['rows'], b['kh']['rows'], strict=False):
                        if 'cv' in y:
                            x['cv'] = y['cv']
        khung.apply(v['attrs'], v, user.mgr or bool(old))  # Hồ sơ v4 · T-3: máy chủ sinh loại + tính giá theo Khung & giá
    p.attrs = v['attrs'] if v else None
    if not v and any(not u.get('f') for u in d['units']):
        raise ApiError('invalid', 'Hệ số quy đổi phải > 0 (để trống = mỗi loại tự đặt chỉ dùng cho hàng nhiều loại)', {'field': 'units'})
    if 'cb' in d or (old and old.cb):  # HH-5a: máy khách cũ không gửi cb → giữ thành phần đã có
        p.cb = _cb(d['cb'] if 'cb' in d else old.cb, d, old, p, user)
    _svc(d, old, p)
    cf_old = old.cost_fix if old else None
    if user.mgr:
        cf = d.get('costFix')
        if create and cf is None and not v:  # HM-1C3: hàng mới tính BQ → vốn đầu là vốn hiện tại (bán ngay có lãi, kể cả tồn 0)
            cf = d.get('cost0') or None
        p.cost_fix = dec(cf, 'costFix', allow_none=True)
    _sv(d, old, p, user)
    p.save()
    if not v and p.cost_fix != cf_old:
        CostLog.objects.create(product=p, o=cf_old, v=p.cost_fix, by=user, src='Tạo hàng' if create else src)
    if v:
        keys = list(dict.fromkeys([*(v.get('price') or {}), *(v.get('stock') or {})]))  # giữ thứ tự khai (H7 số loại)
        _keys_ok(p.attrs, keys)
        have = {x.key: x for x in p.vars.all() if not x.gone}
        gone = {x.key: x for x in p.vars.all() if x.gone}
        ovs = v.get('ov') or {}
        # H7: đổi tên / mã giá trị → khoá loại đổi, dòng loại tạo lại; giữ số loại máy khách gửi kèm (đã cấp, chưa loại nào đang giữ)
        nos, kept = v.get('no') or {}, {have[k].no for k in keys if k in have}
        for k in keys:
            x = have.pop(k, None) or gone.get(k) or Variant(product=p, key=k)
            n = nos.get(k)
            if not x.pk and isinstance(n, int) and 0 < n <= p.vseq and n not in kept:
                x.no = n
                kept.add(n)
            x.gone = False  # thêm lại giá trị của loại đã tách: dùng lại dòng cũ (tồn đã chuyển hết qua phiếu Rã hàng)
            x.price = dec(v.get('price', {}).get(k, 0) or 0, 'variants.price')
            if x.price <= 0:  # Hồ sơ v3: bắt buộc chỉ còn giá lẻ + hệ số đơn vị mua
                raise ApiError('invalid', f'Loại {k}: thiếu giá lẻ', {'field': 'variants.price', 'key': k})
            x.ov = _ov(ovs.get(k), k, names, groups, gs)
            # đơn vị mua mặc định phải đổi được ra đơn vị chính cho mọi loại (VD 1 kg = ? m), không thì phiếu nhập không tính được
            if p.ch.get('u') is False:  # đơn vị riêng: đơn vị mua mặc định của loại phải có hệ số
                kb = x.ov.get('bu') or names[0]
                if kb != names[0] and not next((y['f'] for y in x.ov.get('us') or [] if y['n'] == kb), 0):
                    raise ApiError('invalid', f'Loại {k}: chưa có hệ số đơn vị mua "{kb}"', {'field': 'variants.ov', 'key': k})
            else:
                bf = next(u.get('f') or 0 for u in d['units'] if u['n'] == bu)
                if not (x.ov.get('u') or {}).get(bu, bf):
                    raise ApiError('invalid', f'Loại {k}: chưa có hệ số đơn vị mua "{bu}"', {'field': 'variants.ov', 'key': k})
            x.min = dec((v.get('min') or {}).get(k), 'variants.min', allow_none=True)
            if user.mgr:
                c = dec((v.get('cost') or {}).get(k), 'variants.cost', allow_none=True)
                if x.pk and x.cost != c:
                    CostLog.objects.create(product=p, key=k, o=x.cost, v=c, by=user, src=src)
                x.cost = c
            x.save()
        if have:  # bỏ loại: chỉ khi chưa có sổ kho, không còn chứng từ đang mở
            from .combo import no_combo
            from .split import open_refs
            no_combo([p.id], set(have), 'Bỏ loại')
            refs = open_refs(p.id, set(have))
            if refs:
                raise ApiError('in_use', 'Loại đang có chứng từ mở, không bỏ được: ' + '; '.join(refs[:6]), {'field': 'variants', 'refs': refs})
        for x in have.values():
            if StockMove.objects.filter(variant=x).exists():
                raise ApiError('in_use', f'Loại {x.key} đã có tồn / phiếu kho, không bỏ được (ngừng bán thay vì xoá)', {'field': 'variants', 'key': x.key})
            x.delete()
    elif old:
        if StockMove.objects.filter(product=p, variant__isnull=False).exists() and p.vars.exists():
            raise ApiError('in_use', 'Hàng đã có tồn theo loại, không chuyển về một loại được', {'field': 'variants'})
        p.vars.all().delete()
    bars_.save(p, d.get('bars'), d.get('barcode'), fresh=create)
    bars_.issue(p, fresh=create)
    after = to_front(p, True, {})
    price_log(p, before, after, user, src)
    if before:  # H2: giá lẻ đổi → tem kệ cũ sai giá
        ch = [f'{p.id}|'] if before['base'] != after['base'] else []
        if before['shelf'] != after['shelf']:  # HH-6: tem kệ in tên kệ
            ch += rp_keys(p)
        old = (before.get('variants') or {}).get('price', {})
        ch += [f'{p.id}|{k}' for k, v in (after.get('variants') or {}).get('price', {}).items() if old.get(k, v) != v]
        if ch:
            Setting.objects.update_or_create(key='reprint', defaults={'value': sorted(set(setting('reprint')) | set(ch))})
    if request:
        audit(request, 'product_create' if create else 'product_update', p.id, before, after)
    if create and str(d.get('ask') or '').isdigit():  # KH: hàng mới tạo từ "Thêm thành hàng mới" → nối món khách hỏi, vào Cần mua
        from purchase.asks import link
        if user.mgr:
            link(int(d['ask']), p.id, user)
    return p


def _psig(o, k):
    """HH-6: phần giá bán của một loại (k = '' hàng một loại): giá lẻ + giá nhóm + đơn vị (giá theo đơn vị) + bậc giá, kể cả phần riêng của loại."""
    v = o.get('variants') or {}
    ov = {f: x for f, x in ((v.get('ov') or {}).get(k) or {}).items() if f in ('gp', 'gx', 'ugp', 'tiers')}
    return (v.get('price') or {}).get(k) if k else o['base'], json.dumps([o.get('gp'), o.get('units'), o.get('tiers'), ov], sort_keys=True, default=str)


def price_log(p, before, after, user, src):
    """HH-6: ghi PriceLog cho từng loại có giá bán đổi (thêm hàng / loại mới = lần đầu, o None)."""
    keys = list((after.get('variants') or {}).get('price') or {}) if after.get('variants') else ['']
    old_keys = set((before.get('variants') or {}).get('price') or {}) if before and before.get('variants') else ({''} if before else set())
    for k in keys:
        a = _psig(after, k)
        b = _psig(before, k) if k in old_keys else None
        if b == a:
            continue
        PriceLog.objects.create(product=p, key=k, o=b[0] if b else None, v=a[0], what='' if not b or b[0] != a[0] else 'giá nhóm / đơn vị',
                                by=user, src=src[:40])


def rp_keys(p):
    """Khoá Cần in lại tem của cả hàng (mỗi loại một tem)."""
    return [f'{p.id}|{v.key}' for v in p.vars.all() if not v.gone] if p.attrs is not None else [f'{p.id}|']


def reprint_add(keys):
    if keys:
        Setting.objects.update_or_create(key='reprint', defaults={'value': sorted(set(setting('reprint')) | set(keys))})


def hh6_ex(mgr):
    """HH-6 thêm vào danh mục: made (ngày tạo, Xếp Mới tạo), inAt (phiếu nhập NCC gần nhất), pAt (mốc đổi giá: mốc gần nhất từng loại, lấy loại cũ nhất;
    chỉ Chủ / Người nhà), sold / lastSold (hàng tạm: số HĐ bán, lần bán gần nhất). 4 truy vấn gộp, không theo từng hàng."""
    ex = {}
    for pid, c in Product.objects.exclude(created=None).values_list('id', 'created'):
        ex.setdefault(pid, {})['made'] = c.isoformat()
    for r in StockMove.objects.filter(doc__kind='nh').values('product_id').annotate(t=Max('doc__at')):
        ex.setdefault(r['product_id'], {})['inAt'] = r['t'].isoformat()
    if mgr:
        live = {(v.product_id, v.key) for v in Variant.objects.filter(gone=False)}
        live |= {(i, '') for i in Product.objects.filter(attrs__isnull=True).values_list('id', flat=True)}
        per = {}
        for r in PriceLog.objects.values('product_id', 'key').annotate(t=Max('at')):
            if (r['product_id'], r['key']) in live:
                per.setdefault(r['product_id'], []).append(r['t'])
        for pid, ts in per.items():
            ex.setdefault(pid, {})['pAt'] = min(ts).isoformat()
    for r in StockMove.objects.filter(product__st='tam', doc__kind='bh').values('product_id').annotate(t=Max('doc__at'), n=Count('doc', distinct=True)):
        ex.setdefault(r['product_id'], {}).update(sold=r['n'], lastSold=r['t'].isoformat())
    return ex


def _svc(d, old, p):
    """HH-5b: kiểu Dịch vụ chọn khi tạo, không đổi qua lại (hàng có sổ kho / dòng HĐ dịch vụ giữ nguyên nghĩa). Dịch vụ: một loại, không combo,
    không cắt / đong / serial. sug = dịch vụ gợi ý của hàng thường."""
    svc = bool(d['svc']) if 'svc' in d else bool(old and old.svc)
    if old and old.svc != svc:
        raise ApiError('invalid', 'Không đổi kiểu hàng ↔ Dịch vụ (tạo hàng mới)', {'field': 'svc'})
    if svc and (p.attrs is not None or p.cb or p.cut or p.pour or p.ser):
        raise ApiError('invalid', 'Dịch vụ là hàng một loại, không combo / cắt / đong / serial', {'field': 'svc'})
    p.svc = svc
    sug = str(d.get('sug') or '') if 'sug' in d else (old.sug if old else '')
    if sug and (svc or not Product.objects.filter(pk=sug, svc=True).exists()):
        raise ApiError('invalid', 'Dịch vụ gợi ý phải là hàng kiểu Dịch vụ', {'field': 'sug'})
    p.sug = sug


def _sv(d, old, p, user):
    """DV-12C1 cách giá + cách tính vốn dịch vụ. Cách tính vốn: chỉ Chủ / Người nhà (nhân viên giữ cũ, tạo mới = theo thời gian)."""
    if not p.svc:
        p.sv = None
        return
    o, v = sv_of(old) if old else {'pm': 'fix', 't': 0, 'vm': 'tg'}, d.get('sv') if isinstance(d.get('sv'), dict) else {}
    pm, vm = v.get('pm', o['pm']), v.get('vm', o['vm']) if user.mgr else o['vm']
    try:
        t = int(v.get('t', o['t']) or 0)
    except (TypeError, ValueError):
        t = -1
    if pm not in ('fix', 'go') or vm not in ('tg', 'cd', 'ng') or not 0 <= t <= 6000:
        raise ApiError('invalid', 'Dịch vụ: giá định sẵn / gõ lúc bán · thời gian chuẩn 0–6000 phút · vốn theo thời gian / cố định / thợ ngoài',
                       {'field': 'sv'})
    if p.id not in SVC_SYS:
        if pm == 'fix' and not p.base:  # LT-1C3 → DV-12: định giá sẵn phải có giá; gõ giá thì giá lẻ = gợi ý
            raise ApiError('invalid', 'Định giá sẵn: gõ giá khách trả', {'field': 'base'})
        if vm == 'cd' and p.cost_fix is None:
            raise ApiError('invalid', 'Vốn cố định: gõ vốn mỗi lần', {'field': 'costFix'})
        if pm == 'go' and p.floor > p.base > 0:
            raise ApiError('invalid', 'Giá tối thiểu không lớn hơn giá gợi ý', {'field': 'floor'})
    p.sv = {'pm': pm, 't': t, 'vm': vm}


def _cb(cb, d, old, p, user):
    """HH-5a: combo chỉ tạo mới (hàng có sổ kho không đổi thành combo), không đổi về hàng thường; Chủ + Người nhà."""
    if not cb:
        if old and old.cb:
            raise ApiError('invalid', 'Combo không đổi về hàng thường (ngừng bán thay vì đổi)', {'field': 'cb'})
        return None
    if not user.mgr:
        raise ApiError('forbidden', 'Tạo / sửa combo: Chủ + Người nhà', status_code=403)
    if old and not old.cb:
        raise ApiError('invalid', 'Hàng đã có không đổi thành combo: tạo combo mới', {'field': 'cb'})
    if d.get('variants'):
        raise ApiError('invalid', 'Combo là hàng một loại (thành phần chọn được loại cụ thể)', {'field': 'cb'})
    from .combo import clean
    out = clean(cb, p.id)
    left = stock_map().get((p.id, ''), Decimal(0)) if old else 0
    if old and old.cb.get('pack') and not out['pack'] and left:
        raise ApiError('invalid', f'Còn {num(left)} bộ đóng sẵn: rã hết mới tắt được "Có tồn riêng"', {'field': 'cb'})
    return out


def _new_id(code):
    base = re.sub(r'[^a-z0-9]+', '-', code.lower()).strip('-')[:30] or 'sp'
    i, pid = 1, base
    while Product.objects.filter(pk=pid).exists():
        i += 1
        pid = f'{base}-{i}'
    return pid


@transaction.atomic
def put_cats(tree: list, user, request=None):
    """Thay cả cây nhóm (frontend sửa cả cây). Tối đa 3 cấp; nhóm có hàng không được thành nhóm cha / bị xoá."""
    seen = {}

    def walk(ns, parent, depth):
        for i, n in enumerate(ns):
            cid = str(n.get('id', '')).strip()
            if not cid or not str(n.get('name', '')).strip():
                raise ApiError('invalid', 'Nhóm thiếu mã hoặc tên', {'field': 'cats'})
            if cid in seen:
                raise ApiError('duplicate', f'Mã nhóm {cid} trùng', {'field': 'cats'})
            if depth > 3:
                raise ApiError('invalid', 'Nhóm hàng tối đa 3 cấp', {'field': 'cats', 'id': cid})
            seen[cid] = (n, parent, i)
            walk(n.get('children') or [], cid, depth + 1)
    walk(tree, None, 1)
    for cid, (n, _, _) in seen.items():
        if n.get('children') and Product.objects.filter(cat_id=cid).exists():
            raise ApiError('invalid', f'Nhóm "{n["name"]}" đang có hàng, không thêm nhóm con được (chuyển hàng trước)', {'field': 'cats', 'id': cid})
    if KHAC not in seen:  # gửi thiếu nhóm mặc định → giữ lại ở gốc, cuối danh sách (không xoá được)
        old = Category.objects.filter(pk=KHAC).first()
        seen[KHAC] = ({'id': KHAC, 'name': old.name if old else 'Chưa phân loại', 'cfg': old.cfg if old else {}}, None, 9999)
    gone = Category.objects.exclude(pk__in=seen)
    if Product.objects.filter(cat__in=gone).exists():
        raise ApiError('in_use', 'Không xoá được nhóm đang có hàng', {'field': 'cats'})
    before = cat_tree()
    Category.objects.update(parent=None)  # gỡ mọi quan hệ cũ trước khi xoá / gắn lại (xoá cả nhánh cha + con không vướng PROTECT)
    gone.delete()
    for cid, (n, _parent, i) in seen.items():
        Category.objects.update_or_create(pk=cid, defaults={'name': n['name'].strip(), 'cfg': _cfg(n.get('cfg')), 'ord': i})
    for cid, (_n, parent, _i) in seen.items():
        Category.objects.filter(pk=cid).update(parent_id=parent)
    if request:
        audit(request, 'cats', '', before, cat_tree())
    return cat_tree()


def _cmp_sets(v):
    """Lát P · P-3: bộ so giá = tên (≤ 60, không trùng) + ≥ 2 dòng hàng khác nhau; các dòng đang có hàng nhiều loại phải có chung ít nhất một thuộc tính
    (khoá thuộc tính) để làm hàng của bảng. Dòng chưa có hàng nào thì vẫn giữ (T-3: hiện "(trống)", Chủ tự xoá)."""
    if not isinstance(v, list) or len(v) > 50:
        raise ApiError('invalid', 'Bộ so giá: danh sách tối đa 50 bộ', {'field': 'cmpSets'})
    names, sets = set(), {}
    for s in v:
        n = str((s or {}).get('n') or '').strip() if isinstance(s, dict) else ''
        lines = s.get('lines') if isinstance(s, dict) else None
        if not n or len(n) > 60 or n in names:
            raise ApiError('invalid', 'Bộ so giá: cần tên (tối đa 60 ký tự), không trùng', {'field': 'cmpSets', 'n': n})
        if not isinstance(lines, list) or len(set(map(str, lines))) < 2 or len(set(map(str, lines))) != len(lines):
            raise ApiError('invalid', f'Bộ so giá {n}: chọn ít nhất 2 dòng hàng khác nhau', {'field': 'cmpSets', 'n': n})
        names.add(n)
        same = sets.setdefault(frozenset(map(str, lines)), n)  # O-5: hai bộ cùng tập dòng hàng = trùng
        if same != n:
            raise ApiError('invalid', f'Bộ so giá {n}: trùng các dòng hàng với bộ {same}', {'field': 'cmpSets', 'n': n})
        keys = None
        for ln in lines:
            ks = None
            for p in Product.objects.filter(line=ln).exclude(st='luu'):
                a = {x.get('key') for x in (p.attrs or []) if isinstance(x, dict) and x.get('key')}
                if a:
                    ks = a if ks is None else ks | a
            if ks is not None:
                keys = ks if keys is None else keys & ks
        if keys is not None and not keys:
            raise ApiError('invalid', f'Bộ so giá {n}: các dòng hàng không có thuộc tính chung, không lập bảng so được', {'field': 'cmpSets', 'n': n})


def _attr_defs(value, before):
    """Lát 0 · 0-2 / 0-5: thuộc tính đang có hàng dùng không xoá được (chỉ lưu trữ); trùng mã trong SKU MỚI thì chặn
    (trùng có sẵn từ dữ liệu cũ vẫn lưu được để người dùng sửa dần)."""
    if not (isinstance(value, list) and all(isinstance(a, dict) and a.get('key') and isinstance(a.get('values', []), list) for a in value)):
        raise ApiError('invalid', 'Thuộc tính dùng chung: sai dạng', {'field': 'attrDefs'})
    for a in value:  # Hồ sơ v4 · T-1: hậu tố, cách một khoảng, tên gọi khác của ký hiệu, kiểu Số
        lb = a.get('label') or a['key']
        if any(not isinstance(a.get(k, ''), str) or len(a.get(k) or '') > 6 for k in ('pre', 'suf')) or not isinstance(a.get('sp', False), bool):
            raise ApiError('invalid', f'{lb}: tiền tố / hậu tố tối đa 6 ký tự', {'field': 'attrDefs', 'key': a['key']})
        syn = a.get('syn', [])
        if not (isinstance(syn, list) and len(syn) <= 6 and all(isinstance(x, str) and 0 < len(x.strip()) <= 8 for x in syn)):
            raise ApiError('invalid', f'{lb}: tên gọi khác của ký hiệu tối đa 6 tên, mỗi tên ≤ 8 ký tự', {'field': 'attrDefs', 'key': a['key']})
        step = a.get('step', 1)
        num = isinstance(step, (int, float)) and not isinstance(step, bool) and step > 0
        if a.get('kind') not in (None, 'so') or len(str(a.get('unit') or '')) > 10 or not num:
            raise ApiError('invalid', f'{lb}: kiểu Chữ hoặc Số; đơn vị ≤ 10 ký tự; bước > 0', {'field': 'attrDefs', 'key': a['key']})
    gone, inuse, names = {a['key'] for a in before} - {a['key'] for a in value}, {}, []
    for p in Product.objects.exclude(attrs=None):
        ks = [x for x in p.attrs or [] if isinstance(x, dict) and x.get('key')]
        for x in ks:
            inuse.setdefault(x['key'], set()).update(map(str, x.get('values') or []))
        if gone & {x['key'] for x in ks}:
            names.append(p.name)
    kind0 = {a['key']: a.get('kind') for a in before}
    for a in value:
        if a['key'] in inuse and a['key'] in kind0 and a.get('kind') != kind0[a['key']]:
            raise ApiError('in_use', f'{a.get("label")} đang có hàng dùng: không đổi kiểu Chữ / Số được (tạo thuộc tính mới)',
                           {'field': 'attrDefs', 'key': a['key']})
    if names:
        raise ApiError('in_use', f'Thuộc tính đang dùng ở {len(names)} hàng ({", ".join(names[:3])}): chỉ lưu trữ được, không xoá', {'field': 'attrDefs'})
    # mốc so: giá trị đã lưu + giá trị hàng đang dùng (dữ liệu có sẵn), chỉ chặn trùng có giá trị thật sự mới
    old = {a['key']: code_clash({**a, 'values': [*(a.get('values') or []), *inuse.get(a['key'], ())]}) for a in before}
    for a in value:
        o = old.get(a['key'], {})
        for c, vs in code_clash(a).items():
            if not set(vs) <= set(o.get(c, [])):
                raise ApiError('invalid', f'{a.get("label")}: {" và ".join(vs)} cùng mã trong SKU {c}, đặt mã khác cho một giá trị',
                               {'field': 'attrDefs', 'key': a['key'], 'code': c})


LOGO_MAX, FZS = 300 * 1024, (0.9, 1, 1.15, 1.3)


FONTS = ('Lexend', 'Be Vietnam Pro', 'Arial', 'Tahoma', '')


def _logo_fz(st):
    """Mẫu in · cỡ chữ + logo ("đồng ý LG-1…LG-4"): logo = ảnh PNG (data URL, ≤ 300 KB, đúng chữ ký PNG); cỡ logo s/m/l; cỡ chữ theo khổ."""
    lg = st.get('logo', '')
    if lg:
        pre = 'data:image/png;base64,'
        try:
            raw = base64.b64decode(lg[len(pre):], validate=True) if isinstance(lg, str) and lg.startswith(pre) else b''
        except (binascii.Error, ValueError):
            raw = b''
        if not raw.startswith(b'\x89PNG\r\n\x1a\n') or len(raw) > LOGO_MAX:
            raise ApiError('invalid', 'Logo: ảnh PNG tối đa 300 KB', {'field': 'store.logo'})
    if st.get('logoW', 'm') not in ('s', 'm', 'l'):
        raise ApiError('invalid', 'Cỡ logo: nhỏ, vừa hoặc lớn', {'field': 'store.logoW'})
    if st.get('font', 'Lexend') not in FONTS:  # IN-C4: chỉ phông có trong danh sách (đi kèm phần mềm / có sẵn trên Windows)
        raise ApiError('invalid', 'Phông chữ: Lexend, Be Vietnam Pro, Arial, Tahoma hoặc như cũ', {'field': 'store.font'})
    fz = st.get('fz', {})
    if not isinstance(fz, dict) or not set(fz) <= {'K80', 'A5', 'A4'} or any(isinstance(v, bool) or v not in FZS for v in fz.values()):
        raise ApiError('invalid', 'Cỡ chữ: 90%, 100%, 115% hoặc 130% cho K80 / A5 / A4', {'field': 'store.fz'})


def _banks(bs):
    """Tài khoản nhận chuyển khoản (mã QR ở POS): tối đa 5; ngân hàng có mã Napas; có tên chủ TK; một tài khoản mặc định.
    STK 6–19 chữ hoa / số (tài khoản ảo của loa thanh toán có chữ: V3SMS…)."""
    if not isinstance(bs, list) or len(bs) > 5:
        raise ApiError('invalid', 'Tài khoản nhận chuyển khoản: tối đa 5', {'field': 'banks'})
    for i, b in enumerate(bs, 1):
        ok = isinstance(b, dict) and set(b) <= {'bank', 'no', 'name', 'def'} and b.get('bank') in BANKS
        if not ok or not re.fullmatch(r'[A-Z0-9]{6,19}', re.sub(r'\s', '', str(b.get('no') or ''))):
            raise ApiError('invalid', f'Tài khoản {i}: chọn ngân hàng, số tài khoản 6–19 chữ hoa / số', {'field': 'banks', 'i': i - 1})
        if not str(b.get('name') or '').strip() or len(b['name']) > 50:
            raise ApiError('invalid', f'Tài khoản {i}: nhập tên chủ tài khoản (≤ 50 ký tự)', {'field': 'banks', 'i': i - 1})
    if bs and sum(bool(b.get('def')) for b in bs) != 1:
        raise ApiError('invalid', 'Chọn đúng một tài khoản mặc định', {'field': 'banks'})


def put_setting(key, value, user, request=None):
    if key not in SETTINGS:
        raise ApiError('not_found', 'Không có cấu hình này', status_code=404)
    before = setting(key)
    if key == 'shop' and user.role != 'chu' and any((value or {}).get(k) != before.get(k) for k in ('cc', 'retDays', 'drfDays', 'store', 'cost', 'brandChips')):
        # P23 P22 L7 B9 · Lát P
        raise ApiError('forbidden', 'Chỉ Chủ đổi bảng mã vốn / hạn đổi trả / hạn nháp / thông tin cửa hàng / vốn mặc định / chip thương hiệu', status_code=403)
    if key == 'shop' and 'brandChips' in (value or {}) and not isinstance(value['brandChips'], bool):
        raise ApiError('invalid', 'Chip thương hiệu: bật hoặc tắt', {'field': 'brandChips'})
    if key == 'zones' and user.role != 'chu' and value != before:
        raise ApiError('forbidden', 'Chỉ Chủ sửa bảng phí giao theo khu vực', status_code=403)  # B1 · V6
    good = lambda z: isinstance(z, dict) and str(z.get('n') or '').strip() and isinstance(z.get('fee'), (int, float)) and z['fee'] >= 0  # noqa: E731
    if key == 'zones' and not (isinstance(value, list) and all(map(good, value))):
        raise ApiError('invalid', 'Bảng phí: mỗi khu vực cần tên và phí ≥ 0', {'field': 'zones'})
    names_ok = lambda v: isinstance(v, dict) and set(v) <= {'k80', 'a4', 'tem'} and all(isinstance(x, str) and len(x) <= 120 for x in v.values())  # noqa: E731
    if key == 'printers' and not names_ok(value):
        raise ApiError('invalid', 'Máy in: chỉ k80 / a4 / tem, tên máy in tối đa 120 ký tự', {'field': 'printers'})
    if key == 'shop' and 'store' in (value or {}):
        st = value['store']
        lim = {'name': 60, 'addr': 120, 'phone': 60, 'foot': 160}  # IN-C3: nhiều SĐT ≤ 60
        txt = isinstance(st, dict) and set(st) <= set(lim) | {'banks', 'logo', 'logoW', 'fz', 'font'}
        txt = txt and all(isinstance(st[k], str) and len(st[k]) <= lim[k] for k in st if k in lim)
        if not txt:
            raise ApiError('invalid', 'Thông tin cửa hàng: tên ≤ 60, địa chỉ ≤ 120, SĐT ≤ 60, dòng cuối ≤ 160 ký tự', {'field': 'store'})
        _banks(st.get('banks', []))
        _logo_fz(st)
    if key == 'shop' and (value or {}).get('hh', 0) != before.get('hh', 0):  # KH-1C5 % hoa hồng giới thiệu: chỉ Chủ, 0–100
        h = value.get('hh', 0)
        if user.role != 'chu':
            raise ApiError('forbidden', 'Chỉ Chủ đổi % hoa hồng giới thiệu', status_code=403)
        if not isinstance(h, (int, float)) or isinstance(h, bool) or not 0 <= h <= 100:
            raise ApiError('invalid', '% hoa hồng giới thiệu: từ 0 tới 100', {'field': 'hh'})
    if key == 'shop' and (value or {}).get('bot', 1000) not in BOT:
        raise ApiError('invalid', 'Tự bớt số lẻ: không bớt, dưới 500đ hoặc dưới 1.000đ', {'field': 'bot'})
    if key == 'shop' and (value or {}).get('cost', 'bq') not in ('bq', 'cd'):  # B9: mặc định cửa hàng (nhóm / hàng để trống thì theo)
        raise ApiError('invalid', 'Cách tính vốn mặc định: bình quân hoặc cố định', {'field': 'cost'})
    if key == 'shop' and 'cc' in (value or {}):
        cc = value['cc']
        good = lambda c: isinstance(c, str) and c.isascii() and c.isalpha() and c.isupper() and len(set(c)) == 10 == len(c)  # noqa: E731
        ok = isinstance(cc, dict) and len(cc.get('codes', [])) == 2 and all(map(good, cc['codes']))
        if not (ok and cc.get('use') in (0, 1) and cc.get('round') in ('k1', 'k0', 'full')):
            raise ApiError('invalid', 'Bảng mã giá vốn: mỗi bảng 10 chữ cái in hoa không dấu, không trùng', {'field': 'cc'})
    if key == 'cmpSets':
        _cmp_sets(value)
    if key == 'codes':  # H7 / H8: chỉ Chủ; số đã cấp (seq) chỉ máy chủ tăng, không nhận từ máy khách
        if user.role != 'chu':
            raise ApiError('forbidden', 'Chỉ Chủ đổi tiền tố Mã số / mã vạch', status_code=403)
        n, b = str((value or {}).get('noPre') or '').strip().upper(), str((value or {}).get('barPre') or '').strip()
        if not re.fullmatch(r'[A-Z]{1,4}', n) or not re.fullmatch(r'\d{2,4}', b):
            raise ApiError('invalid', 'Tiền tố Mã số 1–4 chữ cái không dấu; tiền tố mã vạch 2–4 chữ số', {'field': 'codes'})
        with transaction.atomic():  # khoá dòng: không ghi đè số vừa cấp ở máy khác
            row, _ = Setting.objects.select_for_update().get_or_create(key='codes', defaults={'value': dict(bars_.CODES)})
            row.value = value = {**bars_.CODES, **row.value, 'noPre': n, 'barPre': b}
            row.save(update_fields=['value'])
        if request:
            audit(request, 'setting:codes', key, before, value)
        return value
    if key == 'attrDefs':
        _attr_defs(value, before)
    if key == 'svcPrint':
        value = _svc_print(value)
    Setting.objects.update_or_create(key=key, defaults={'value': value})
    if request:
        audit(request, 'setting:' + key, key, before, value)
    return value


def _svc_print(v):
    """DV-4: quy định chung bắt buộc ≤ 300 chữ · phí ≥ 0 · cách thu mien | them."""
    v = v if isinstance(v, dict) else {}
    war = str(v.get('war') or '').strip()
    if not war or len(war) > 300:
        raise ApiError('invalid', 'Quy định bảo hành chung: không để trống, tối đa 300 chữ', {'field': 'war'})
    if v.get('how') not in ('mien', 'them'):
        raise ApiError('invalid', 'Phí kiểm tra khi khách đồng ý sửa: miễn hoặc thu thêm', {'field': 'how'})
    d0 = SETTINGS['svcPrint']
    try:  # DV-C2: số ngày quy định giữ hàng + nhắc hỏi hãng (máy khách cũ không gửi → mặc định)
        rule, ask = [int(x) for x in v.get('rule', d0['rule'])], int(v.get('ask', d0['ask']))
    except (TypeError, ValueError):
        rule, ask = [], 0
    if len(rule) != 3 or not all(1 <= x <= 365 for x in rule):
        raise ApiError('invalid', 'Quy định giữ hàng: 3 số ngày, mỗi số 1–365', {'field': 'rule'})
    if not 1 <= ask <= 90:
        raise ApiError('invalid', 'Nhắc hỏi hãng sau 1–90 ngày', {'field': 'ask'})
    try:
        last, bo = int(v.get('last', d0['last'])), int(v.get('bo', d0['bo']))
    except (TypeError, ValueError):
        last, bo = 0, 0
    if not (1 <= last <= 365 and last < bo <= 365):
        raise ApiError('invalid', 'Nhắc lấy lần cuối / gợi ý khách bỏ: 1–365 ngày, khách bỏ sau nhắc lần cuối', {'field': 'last'})
    return {'war': war, 'ck': num(dec(v.get('ck') or 0, 'ck')), 'how': v['how'], 'kh': bool(v.get('kh')), 'bh': num(dec(v.get('bh') or 0, 'bh')),
            'rule': rule, 'ask': ask, 'last': last, 'bo': bo}


def _next_no(kind):
    pre = {'dau': 'TĐ', 'dc': 'ĐC'}[kind]
    return f'{pre}-{StockDoc.objects.filter(kind=kind).count() + 1:04d}'


@transaction.atomic
def adjust(lines, why, user, kind='dc', batch='', request=None):
    """Phiếu điều chỉnh / tồn đầu: mỗi dòng {pid, vid, v} = tồn MỚI; máy ghi biến động (v − tồn hiện tại) vào sổ.
    Dòng tồn đầu có thể kèm cost (vốn đầu kỳ)."""
    if kind == 'dc' and not str(why or '').strip():
        raise ApiError('invalid', 'Cần lý do điều chỉnh tồn', {'field': 'why'})
    sm, moves = stock_map(), []
    for i, ln in enumerate(lines):
        p = Product.objects.filter(pk=ln.get('pid')).first()
        if not p:
            raise ApiError('invalid', 'Không có hàng', {'row': i, 'field': 'pid'})
        if p.svc:  # HH-5b dịch vụ không có tồn
            continue
        vid = ln.get('vid') or ''
        var = None
        if p.attrs is not None:
            var = p.vars.filter(key=vid).first()
            if not var:
                raise ApiError('invalid', f'{p.name}: không có loại "{vid}"', {'row': i, 'field': 'vid'})
        elif vid:
            raise ApiError('invalid', f'{p.name} là hàng một loại', {'row': i, 'field': 'vid'})
        new, cur = dec(ln.get('v'), 'v', i, min0=False), sm.get((p.id, vid), Decimal(0))
        if new != cur:
            cost = dec(ln.get('cost'), 'cost', i, allow_none=True) if getattr(user, 'mgr', False) else None  # VD-3: vốn đầu kỳ chỉ nhận từ Chủ / Người nhà
            moves.append(StockMove(product=p, variant=var, qty=new - cur, cost=cost))
    if not moves:
        return ''
    for _ in range(3):  # số phiếu tăng dần; trùng (2 máy cùng lúc) thì lấy số kế
        try:
            with transaction.atomic():
                doc = StockDoc.objects.create(no=_next_no(kind), kind=kind, why=str(why or ''), by=user, batch=batch)
            break
        except IntegrityError:
            continue
    for m in moves:
        m.doc = doc
        m.save()
    if request:
        ls = [{'pid': m.product_id, 'vid': m.variant.key if m.variant else '', 'qty': str(m.qty)} for m in moves]
        audit(request, 'stock_' + kind, doc.no, None, {'lines': ls})
    return doc.no
