"""HH-5a hàng combo ("đồng ý HH-C5a", wireframe combo.html). Product.cb = {pack, items[{pid, vid, unit, q}]}:
- bán kèm (pack False): không tồn riêng; bán / trả / nhập đi thẳng vào thành phần; vốn = tổng vốn thành phần lúc bán.
- đóng sẵn (pack True): tồn riêng (sổ kho của chính combo), vốn bình quân; Đóng bộ (ĐB) trừ thành phần cộng bộ, Rã bộ (RB) ngược lại.
Một cấp: thành phần không là combo. Hoá đơn lưu bản chụp thành phần (snap) → sửa combo chỉ áp lần sau.
SX-1 (wireframe sx-1.html): bán kèm chứa được combo đóng sẵn (hàng trộn sẵn, một tầng) · đóng sẵn 1 thành phần SL < 1 (chia gói) · số mẻ lẻ ·
job tên việc (db Đóng bộ | tron Trộn | chia Chia gói | lap Lắp) · back Hồi về được (False: không Rã) · show hiện thành phần (hien | noi | an)."""
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Q

from core.errors import ApiError
from core.models import audit

from .models import CostLog, Product, StockDoc, StockMove
from .services import dec, num, stock_map, unit_need, unit_of

Z = Decimal(0)


def _var(p, vid):
    return next((v for v in p.vars.all() if v.key == vid), None) if p.attrs is not None else None


def cost_of(p, var):
    """Vốn hiện tại / đơn vị nhỏ nhất (một chỗ: variant.cost / cost_fix). Góp ý 2026-11-21: hàng trộn sẵn (trung gian B+C) chưa có vốn
    (chưa trộn lần nào) = tổng vốn thành phần — trước = 0 nên combo A = (B+C) + D chỉ có vốn của D, lãi sai."""
    c = (var.cost if var else p.cost_fix) or Z
    return make_cost(p) if not c and not var and p.cb else c  # CB-2: công thức làm khi bán là nguồn của chai sẵn → vốn theo thành phần


def price_of(p, var):
    """Giá lẻ / đơn vị nhỏ nhất. Hàng trộn sẵn không giá (trung gian, không bán riêng) = tổng giá lẻ thành phần."""
    x = var.price if var else p.base
    return sum((price_of(c, v) * b for c, v, b, _ in kids(p)), Z) if not x and not var and (p.cb or {}).get('pack') else x


JOB = {'db': ('Đóng bộ', 'Đóng', 'Rã bộ'), 'tron': ('Trộn', 'Trộn', 'Hồi về'), 'chia': ('Chia gói', 'Chia', 'Hồi về'), 'lap': ('Lắp', 'Lắp', 'Tháo')}
SHOW = ('hien', 'noi', 'an')
RL_UNITS = ('kg', 'lít', 'lit', 'l')


def show_of(cb):
    """combo cũ chưa có show = Hiện (cập nhật không đổi gì)."""
    return (cb or {}).get('show') or 'hien'


def clean(cb, pid=''):
    """Kiểm combo máy khách gửi → dạng lưu. Lỗi như wireframe: combo trong combo, không khớp, trùng, < 2 món.
    SX-1: bán kèm chứa được combo đóng sẵn (một tầng); combo đóng sẵn chứa trong combo bán kèm khác thì không thành bán kèm."""
    items, out, seen, pack = (cb or {}).get('items') or [], [], set(), bool((cb or {}).get('pack'))
    rl = (cb or {}).get('rl')  # RL-1 ra lẻ: vị trí thành phần NGUỒN (còn lại là vỏ / bao bì)
    if rl is not None and (not pack or not isinstance(rl, int) or isinstance(rl, bool) or not 0 <= rl < len(items)):
        raise ApiError('invalid', 'Ra lẻ: chọn thành phần nguồn của hàng có tồn riêng', {'field': 'cb.rl'})
    if pid and not pack and [b for b in Product.objects.filter(cb__isnull=False)
                             if any(k['pid'] == pid for j, k in enumerate(b.cb['items']) if j != b.cb.get('rl'))]:  # CB-2: là nguồn ra lẻ thì được
        raise ApiError('invalid', 'Hàng này đang nằm trong combo khác: giữ "Có tồn riêng" (combo bán kèm không nằm trong combo)', {'field': 'cb'})
    for i, x in enumerate(items):
        p = Product.objects.filter(pk=x.get('pid')).prefetch_related('vars').first()
        if not p or p.id == pid:
            raise ApiError('invalid', 'Thành phần không có trong danh mục', {'field': 'cb', 'row': i})
        if rl == i and virt_src(p):  # CB-2: nguồn là công thức làm khi bán có "1 bộ = … lít / kg" (PU = xăng + bóng → chai PU sẵn)
            pass
        elif rl == i:  # RL-1: nguồn đo được (kg / lít), không đong lẻ sơn / cắt lẻ; chia được từ hàng trộn sẵn (2 tầng), không từ cỡ ra lẻ khác
            if (p.units or [{}])[0].get('n', '').strip().lower() not in RL_UNITS:
                raise ApiError('invalid', f'{p.name}: nguồn ra lẻ cần đơn vị gốc kg / lít (thêm đơn vị trước)', {'field': 'cb', 'row': i})
            if p.pour or p.cut or (p.cb and (not p.cb.get('pack') or p.cb.get('rl') is not None)):
                raise ApiError('invalid', f'{p.name}: chưa ra lẻ được từ hàng đong lẻ sơn / cắt lẻ / combo bán kèm / cỡ ra lẻ khác', {'field': 'cb', 'row': i})
        elif p.cb and (pack or not p.cb.get('pack')):
            raise ApiError('invalid', f'{p.name} là combo: combo không chứa combo khác (riêng combo bán kèm chứa được hàng đóng sẵn / trộn sẵn)',
                          {'field': 'cb', 'row': i})
        if p.svc and (cb or {}).get('pack'):  # HH-5b mặc định b: công chưa làm thì không đóng sẵn được
            raise ApiError('invalid', f'{p.name} là dịch vụ: chỉ combo bán kèm chứa dịch vụ (tắt "Có tồn riêng")', {'field': 'cb', 'row': i})
        vid = str(x.get('vid') or '') if p.attrs is not None else ''
        if p.attrs is not None and not _var(p, vid):
            raise ApiError('invalid', f'{p.name}: chọn loại cụ thể', {'field': 'cb', 'row': i})
        u = unit_of(p, vid or None, x.get('unit'))
        if not u:
            raise ApiError('invalid', f'{p.name}: không có đơn vị "{x.get("unit")}"', {'field': 'cb', 'row': i})
        unit_need(p, vid or None, u['n'], i)
        q = dec(x.get('q'), 'cb.q', i)
        if q <= 0:
            raise ApiError('invalid', f'{p.name}: SL thành phần phải > 0', {'field': 'cb', 'row': i})
        if (p.id, vid, u['n']) in seen:
            raise ApiError('invalid', f'{p.name}: thành phần trùng, gộp vào một dòng', {'field': 'cb', 'row': i})
        seen.add((p.id, vid, u['n']))
        out.append({'pid': p.id, 'vid': vid, 'unit': u['n'], 'q': num(q)})
    one = len(out) == 1 and Decimal(str(out[0]['q']))
    if not out or (one and (one == 1 and rl is None if pack else one <= 1)):  # RL-1: chai 1kg = đúng 1 kg nguồn
        msg = 'Combo có tồn riêng 1 thành phần: SL khác 1' if pack and out else 'Combo cần ít nhất 2 món (hoặc 1 hàng SL > 1)'
        raise ApiError('invalid', msg, {'field': 'cb'})
    job, show = (cb or {}).get('job') or 'db', (cb or {}).get('show') or 'noi'
    if job not in JOB or show not in SHOW:
        raise ApiError('invalid', 'Tên việc / cách hiện thành phần không hợp lệ', {'field': 'cb'})
    o = {'pack': pack, 'items': out, 'job': job, 'back': (cb or {}).get('back') is not False, 'show': show}
    lit = (cb or {}).get('lit')  # CB-2: công thức làm khi bán · 1 bộ = lit lít / kg (định mức chai / can sẵn)
    if not pack and lit not in (None, '', 0):
        try:
            lv = dec(lit, 'cb.lit')
        except ApiError:
            lv = Z
        if lv <= 0:
            raise ApiError('invalid', '"1 bộ = … lít" phải > 0 (để trống nếu không đóng sẵn chai / can)', {'field': 'cb.lit'})
        o.update(lit=num(lv), lu='kg' if (cb or {}).get('lu') == 'kg' else 'lít')
    if rl is not None:  # RL-1: cỡ ra lẻ — việc Chia, không đổ ngược về nguồn, nhãn cỡ ("chai 600g") ≤ 30 ký tự
        o.update(job='chia', back=False, rl=rl, rln=str((cb or {}).get('rln') or '').strip()[:30], rls=out[rl]['pid'], rlv=out[rl]['vid'])  # rls / rlv: nguồn (cả khi Ẩn thành phần)
    mb = (cb or {}).get('mb')  # SX-2: mỗi mẻ (đơn vị của combo) — gợi ý trộn ở Cần trộn; trống = tới tối thiểu × 2
    if pack and mb not in (None, '', 0):
        try:
            m = dec(mb, 'cb.mb')
        except ApiError:
            m = Z
        if m <= 0:
            raise ApiError('invalid', 'Mỗi mẻ phải > 0 (để trống nếu không dùng)', {'field': 'cb.mb'})
        o['mb'] = num(m)
    return o


def tron_tai_cho(pids=None):
    """SX-2 W3: số lần trộn / đóng thêm KÈM HĐ (POS trộn tại chỗ vì hàng trộn sẵn không đủ) trong 7 / 30 ngày → {pid: [n7, n30]}.
    Phiếu ĐB ghi "(kèm HĐ…)" (pack ref). Chỉ quét hàng có tồn riêng (vài chục)."""
    from datetime import timedelta

    from django.utils import timezone
    now = timezone.now()
    qs = StockMove.objects.filter(qty__gt=0, doc__kind='db', doc__why__contains='(kèm ', doc__at__gte=now - timedelta(days=30))
    if pids is not None:
        qs = qs.filter(product_id__in=list(pids))
    out = {}
    for pid, at in qs.values_list('product_id', 'doc__at'):
        x = out.setdefault(pid, [0, 0])
        x[1] += 1
        if at >= now - timedelta(days=7):
            x[0] += 1
    return out


def virt_src(p):
    """CB-2: công thức làm khi bán dùng làm nguồn chai / can sẵn (có "1 bộ = … lít / kg", không chứa dịch vụ / hàng làm sẵn)."""
    cb = p.cb or {}
    return bool(cb and not cb.get('pack') and cb.get('lit')
                and not Product.objects.filter(pk__in=[k['pid'] for k in cb.get('items') or []]).filter(Q(svc=True) | Q(cb__pack=True)).exists())


def flat(p):
    """kids nhưng thành phần là công thức làm khi bán (CB-2 nguồn chai sẵn) → thay bằng thành phần của nó (b nhân lên). Dùng khi trừ kho thật."""
    out = []
    for c, v, b, k in kids(p):
        if c.cb and not c.cb.get('pack'):
            out += [(c2, v2, b * b2, k2) for c2, v2, b2, k2 in kids(c)]
        else:
            out.append((c, v, b, k))
    return out


def kids(p, svc=False):
    """[(hàng, loại, số đơn vị nhỏ nhất / 1 bộ, dòng cb)]. HH-5b: thành phần dịch vụ (không tồn, vốn theo người làm) chỉ có khi svc=True."""
    out = []
    ps = {x.id: x for x in Product.objects.filter(pk__in=[k['pid'] for k in p.cb['items']]).prefetch_related('vars')}
    for k in p.cb['items']:
        c = ps[k['pid']]
        if c.svc and not svc:
            continue
        v = _var(c, k['vid'])
        out.append((c, v, Decimal(str(k['q'])) * unit_need(c, k['vid'] or None, k['unit']), k))
    return out


def make_cost(p):
    return sum((cost_of(c, v) * b for c, v, b, _ in kids(p)), Z)


def snap(p):
    """Bản chụp thành phần lúc bán (dòng hoá đơn): base = đơn vị nhỏ nhất / bộ, le = giá lẻ phần đó (gợi ý hoàn khi trả lẻ)."""
    return [{'pid': c.id, 'vid': k['vid'], 'unit': k['unit'], 'q': k['q'], 'base': num(b), 'le': num(price_of(c, v) * b),
             'name': c.name + (f' {k["vid"]}' if k['vid'] else ''), **({'svc': 1} if c.svc else {})} for c, v, b, k in kids(p, True)]


def alloc(p, total):
    """Vốn 1 bộ chia cho thành phần theo tỉ lệ vốn hiện tại (chưa có vốn: theo giá lẻ) → [(hàng, loại, base, vốn / đơn vị nhỏ nhất)]."""
    ks = kids(p)
    w = [cost_of(c, v) * b for c, v, b, _ in ks]
    if not sum(w, Z):
        w = [price_of(c, v) * b for c, v, b, _ in ks]
    s = sum(w, Z) or Decimal(1)
    return [(c, v, b, total * w[i] / s / b) for i, (c, v, b, _) in enumerate(ks)]


def bq(p, var, add, unit, sm, user, src):
    """Vốn bình quân khi cộng `add` đơn vị nhỏ nhất giá `unit` (đóng / rã bộ, nhập rã lẻ) + nhật ký vốn."""
    old = cost_of(p, var)
    st = max(Z, sm.get((p.id, var.key if var else ''), Z))
    new = ((old * st + unit * add) / ((st + add) or 1)).quantize(Decimal('0.01'))
    o = var.cost if var else p.cost_fix
    if o == new:
        return
    if var:
        var.cost = new
        var.save(update_fields=['cost'])
    else:
        p.cost_fix = new
        p.save(update_fields=['cost_fix'])
    CostLog.objects.create(product=p, key=var.key if var else '', o=o, v=new, by=user, src=src)


def _doc(kind, why, user):
    pre = {'db': 'ĐB', 'rb': 'RB'}[kind]
    for _ in range(3):  # số phiếu tăng dần; 2 máy cùng lúc thì lấy số kế
        try:
            with transaction.atomic():
                return StockDoc.objects.create(no=f'{pre}-{StockDoc.objects.filter(kind=kind).count() + 1:04d}', kind=kind, why=why, by=user)
        except IntegrityError:
            continue
    raise ApiError('busy', 'Máy đang bận, thử lại')


def pack(p, mode, n, user, ref=''):
    """Đóng (mode 'd') / Rã ('r') n bộ đóng sẵn. ref = số HĐ khi POS hỏi đóng thêm / rã kèm bill. Thiếu → 409 (máy khác vừa bán)."""
    if not (p.cb or {}).get('pack'):
        raise ApiError('invalid', f'{p.name} không phải bộ đóng sẵn')
    n = dec(n or 0, 'n')  # SX-1: số mẻ lẻ được (10,5 kg)
    if n <= 0:
        raise ApiError('invalid', 'Số lượng phải > 0', {'field': 'n'})
    if mode == 'r' and p.cb.get('back') is False:
        raise ApiError('invalid', f'{p.name}: không hồi về được thành phần', {'field': 'mode'})
    sm, ks = stock_map(), (flat(p) if mode == 'd' else kids(p))  # CB-2: chai sẵn từ công thức làm khi bán → trừ thẳng xăng + bóng
    tail, job, u = f' (kèm {ref})' if ref else '', JOB.get(p.cb.get('job') or 'db'), (p.units or [{}])[0].get('n') or 'bộ'
    if mode == 'd':
        lack = [c.name for c, v, b, _ in ks if sm.get((c.id, v.key if v else ''), Z) < b * n]
        if lack:
            raise ApiError('short', f'Không đủ thành phần để {job[1].lower()} {num(n)} {u} {p.name}: thiếu {", ".join(lack)}', status_code=409)
        unit = sum((cost_of(c, v) * b for c, v, b, _ in ks), Z)
        doc = _doc('db', f'{job[1]} {num(n)} {u} {p.name}{tail}', user)
        for c, v, b, _ in ks:
            StockMove.objects.create(doc=doc, product=c, variant=v, qty=-b * n, note=f'{job[0].lower()} {p.name}'[:120])
        bq(p, None, n, unit, sm, user, f'{job[0]} {doc.no}')
        StockMove.objects.create(doc=doc, product=p, qty=n)
    else:
        if sm.get((p.id, ''), Z) < n:
            raise ApiError('short', f'{p.name}: chỉ còn {num(sm.get((p.id, ""), Z))} {u}', status_code=409)
        doc = _doc('rb', f'{job[2]} {num(n)} {u} {p.name}{tail}', user)
        StockMove.objects.create(doc=doc, product=p, qty=-n)
        for c, v, b, unit in alloc(p, cost_of(p, None)):
            bq(c, v, b * n, unit, sm, user, f'Rã bộ {doc.no}')
            StockMove.objects.create(doc=doc, product=c, variant=v, qty=b * n, note=f'rã bộ {p.name}'[:120])
    return doc.no


@transaction.atomic
def pack_api(pid, d, user, request):
    """POST catalog/products/<id>/pack {mode: d | r, n}: Chủ + Người nhà (như sửa tồn); SX-1 Q5: nhân viên được tick "Trộn / chia gói" làm chiều đóng."""
    if not (user.mgr or (d.get('mode') == 'd' and user.can('sx'))):
        raise ApiError('forbidden', 'Đóng bộ / trộn / chia gói: Chủ + Người nhà, nhân viên được tick quyền; hồi về: Chủ + Người nhà', status_code=403)
    p = Product.objects.select_for_update().filter(pk=pid).first()
    if not p:
        raise ApiError('not_found', 'Không có hàng này', status_code=404)
    no = pack(p, 'd' if d.get('mode') == 'd' else 'r', d.get('n'), user)
    audit(request, 'pack', no, None, {'pid': p.id, 'mode': d.get('mode'), 'n': d.get('n')})
    return no


def in_combos(pids, keys=None):
    """Combo đang chứa một trong các hàng `pids` (keys: chỉ các loại này) → [tên combo] (chặn Gộp / Rã hàng / bỏ loại)."""
    pids = set(pids)
    return [p.name for p in Product.objects.filter(cb__isnull=False)
            if any(k['pid'] in pids and (keys is None or k['vid'] in keys) for k in p.cb['items'])]


def no_combo(pids, keys=None, what='Gộp / rã'):
    names = in_combos(pids, keys)
    if names:
        raise ApiError('in_combo', f'{what}: hàng đang nằm trong combo {", ".join(names[:5])} (sửa combo trước)', {'combos': names})


def hide(p, sm):
    """W5 Ẩn: nhân viên không nhận thành phần (cả khi in lại) — chỉ số bộ ghép được để POS biết còn bán được bao nhiêu.
    SX-1 W4: thành phần cắt lẻ (đoạn M) vẫn gửi vì nhân viên phải cắt — kèm j = vị trí trong công thức, nk = số thành phần."""
    cb = {k: v for k, v in p.cb.items() if k != 'items'}
    ks = kids(p, True)

    def have(c, v):  # SX-1 góp ý 2026-11-21: hàng trung gian (trộn sẵn) hết bất ngờ → tính cả phần còn trộn được từ thành phần của nó
        s = max(Z, sm.get((c.id, v.key if v else ''), Z))
        if (c.cb or {}).get('pack'):
            s += min((max(Z, sm.get((y.id, w.key if w else ''), Z)) / b2 for y, w, b2, _ in flat(c) if b2), default=Z)
        return s
    if not p.cb.get('pack'):
        cb['n'] = num(min((have(c, v) // b for c, v, b, _ in ks if b and not c.svc), default=Z))
        # SX-2 W1: số bộ "sẵn" (chỉ hàng trộn sẵn đã có trên kệ, không tính phần trộn thêm)
        cb['nr'] = num(min((max(Z, sm.get((c.id, v.key if v else ''), Z)) // b for c, v, b, _ in ks if b and not c.svc), default=Z))
    # nhân viên phải cắt (thành phần cắt lẻ) / trộn thêm kèm HĐ (hàng trung gian) → gửi các thành phần đó, kèm j
    return {**cb, 'nk': len(ks), 'items': [{**k, 'j': j} for j, (c, _v, _b, k) in enumerate(ks) if c.cut or (c.cb or {}).get('pack')]}


def edit(p, kq, qty=None):
    """SX-1 Q2: dòng bán kèm sửa SL thành phần trên giỏ — kq[j] = SL thành phần j cho 1 đơn vị combo (đơn vị của dòng cb).
    → (bản chụp đã sửa, vốn / 1 bộ, [(hàng, loại, đơn vị nhỏ nhất / 1 bộ)]). Dòng công (dịch vụ) giữ nguyên."""
    sn, ks = snap(p), kids(p, True)
    if not isinstance(kq, list) or len(kq) != len(sn):
        raise ApiError('invalid', 'SL thành phần không khớp combo (combo vừa đổi? mở lại dòng)', {'field': 'kq'})
    moves, cost = [], Z
    for j, ((c, v, b, k), x) in enumerate(zip(ks, sn, strict=True)):
        q = Decimal(str(k['q'])) if c.svc or kq[j] is None else dec(kq[j], 'kq', j)
        if q < 0:
            raise ApiError('invalid', f'{c.name}: SL thành phần không âm', {'field': 'kq', 'row': j})
        if q != Decimal(str(k['q'])):
            r = q / Decimal(str(k['q']))
            b = b * r
            x.update(q=num(q), base=num(b), le=num(Decimal(str(x['le'])) * r), ed=1)
        if not c.svc:
            moves.append((c, v, b))
            cost += cost_of(c, v) * b
    return sn, cost, moves
