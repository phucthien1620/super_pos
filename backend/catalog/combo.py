"""HH-5a hàng combo ("đồng ý HH-C5a", wireframe combo.html). Product.cb = {pack, items[{pid, vid, unit, q}]}:
- bán kèm (pack False): không tồn riêng; bán / trả / nhập đi thẳng vào thành phần; vốn = tổng vốn thành phần lúc bán.
- đóng sẵn (pack True): tồn riêng (sổ kho của chính combo), vốn bình quân; Đóng bộ (ĐB) trừ thành phần cộng bộ, Rã bộ (RB) ngược lại.
Một cấp: thành phần không là combo. Hoá đơn lưu bản chụp thành phần (snap) → sửa combo chỉ áp lần sau."""
from decimal import Decimal

from django.db import IntegrityError, transaction

from core.errors import ApiError
from core.models import audit

from .models import CostLog, Product, StockDoc, StockMove
from .services import dec, num, stock_map, unit_need, unit_of

Z = Decimal(0)


def _var(p, vid):
    return next((v for v in p.vars.all() if v.key == vid), None) if p.attrs is not None else None


def cost_of(p, var):
    """Vốn hiện tại / đơn vị nhỏ nhất (một chỗ: variant.cost / cost_fix)."""
    return (var.cost if var else p.cost_fix) or Z


def price_of(p, var):
    return var.price if var else p.base


def clean(cb, pid=''):
    """Kiểm combo máy khách gửi → dạng lưu. Lỗi như wireframe: combo trong combo, không khớp, trùng, < 2 món."""
    items, out, seen = (cb or {}).get('items') or [], [], set()
    for i, x in enumerate(items):
        p = Product.objects.filter(pk=x.get('pid')).prefetch_related('vars').first()
        if not p or p.id == pid:
            raise ApiError('invalid', 'Thành phần không có trong danh mục', {'field': 'cb', 'row': i})
        if p.cb:
            raise ApiError('invalid', f'{p.name} là combo: combo không chứa combo khác', {'field': 'cb', 'row': i})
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
    if not out or (len(out) == 1 and Decimal(str(out[0]['q'])) <= 1):
        raise ApiError('invalid', 'Combo cần ít nhất 2 món (hoặc 1 hàng SL > 1)', {'field': 'cb'})
    return {'pack': bool((cb or {}).get('pack')), 'items': out}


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
    n = Decimal(int(n or 0))
    if n <= 0:
        raise ApiError('invalid', 'Số bộ phải > 0', {'field': 'n'})
    sm, ks = stock_map(), kids(p)
    tail = f' (kèm {ref})' if ref else ''
    if mode == 'd':
        lack = [c.name for c, v, b, _ in ks if sm.get((c.id, v.key if v else ''), Z) < b * n]
        if lack:
            raise ApiError('short', f'Không đủ hàng lẻ để đóng {num(n)} bộ {p.name}: thiếu {", ".join(lack)}', status_code=409)
        unit = sum((cost_of(c, v) * b for c, v, b, _ in ks), Z)
        doc = _doc('db', f'Đóng {num(n)} bộ {p.name}{tail}', user)
        for c, v, b, _ in ks:
            StockMove.objects.create(doc=doc, product=c, variant=v, qty=-b * n, note=f'đóng bộ {p.name}'[:120])
        bq(p, None, n, unit, sm, user, f'Đóng bộ {doc.no}')
        StockMove.objects.create(doc=doc, product=p, qty=n)
    else:
        if sm.get((p.id, ''), Z) < n:
            raise ApiError('short', f'{p.name}: chỉ còn {num(sm.get((p.id, ""), Z))} bộ', status_code=409)
        doc = _doc('rb', f'Rã {num(n)} bộ {p.name}{tail}', user)
        StockMove.objects.create(doc=doc, product=p, qty=-n)
        for c, v, b, unit in alloc(p, cost_of(p, None)):
            bq(c, v, b * n, unit, sm, user, f'Rã bộ {doc.no}')
            StockMove.objects.create(doc=doc, product=c, variant=v, qty=b * n, note=f'rã bộ {p.name}'[:120])
    return doc.no


@transaction.atomic
def pack_api(pid, d, user, request):
    """POST catalog/products/<id>/pack {mode: d | r, n}: Chủ + Người nhà (như sửa tồn)."""
    if not user.mgr:
        raise ApiError('forbidden', 'Đóng / Rã bộ: Chủ + Người nhà', status_code=403)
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
