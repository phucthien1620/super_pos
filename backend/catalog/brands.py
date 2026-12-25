"""GTH-1 (DUYỆT WIREFRAME gth-1.html, "đồng ý" 2026-11-24): đổi tên / gộp / xoá thương hiệu MỘT LƯỢT trên máy chủ (thay cho máy khách gửi từng hàng).
Thương hiệu chỉ là chữ trên hàng (không có bảng riêng). Chủ + Người nhà (R3 a). Hoàn tác = trả đúng các hàng còn mang tên mới về tên cũ.
Chứng từ cũ giữ nguyên (hoá đơn không lưu thương hiệu)."""
from django.db import transaction
from django.utils import timezone

from core.errors import ApiError
from core.models import audit

from .models import Product

MAXN = 80  # = Product.brand max_length


def _name(v, field, empty=False):
    if not isinstance(v, str) or len(v.strip()) > MAXN or (not empty and not v.strip()):
        raise ApiError('invalid', 'Tên thương hiệu không hợp lệ', {'field': field})
    return v.strip()


@transaction.atomic
def merge(d, request):
    """POST catalog/brands/merge {from: [tên…], to: tên ('' = xoá thương hiệu)} → {n, undo: [[pid, tên cũ]…]}."""
    fs = d.get('from')
    if not isinstance(fs, list) or not 1 <= len(fs) <= 200:
        raise ApiError('invalid', 'Chọn thương hiệu cần gộp', {'field': 'from'})
    to = _name(d.get('to', ''), 'to', empty=True)
    fs = {_name(x, 'from') for x in fs} - {to}
    if not fs:
        raise ApiError('invalid', 'Thương hiệu đích trùng thương hiệu cần gộp', {'field': 'to'})
    ps = list(Product.objects.select_for_update().filter(brand__in=fs).values_list('id', 'brand'))
    if not ps:
        raise ApiError('not_found', 'Không có hàng nào mang các thương hiệu này', status_code=404)
    Product.objects.filter(pk__in=[p for p, _ in ps]).update(brand=to, updated=timezone.now())
    merged = bool(to) and Product.objects.filter(brand=to).exclude(pk__in=[p for p, _ in ps]).exists()
    audit(request, 'brand_del' if not to else 'brand_merge' if merged or len(fs) > 1 else 'brand_rename', '', {'brand': sorted(fs), 'n': len(ps)}, {'brand': to})
    return {'n': len(ps), 'to': to, 'undo': [[p, b] for p, b in ps]}


@transaction.atomic
def undo(d, request):
    """POST catalog/brands/undo {to, items: [[pid, tên cũ]…]}: chỉ trả hàng còn mang tên `to` (hàng đã sửa tay sau đó giữ nguyên)."""
    to, its = _name(d.get('to', ''), 'to', empty=True), d.get('items')
    if not isinstance(its, list) or not its or len(its) > 50000 or any(not (isinstance(x, list) and len(x) == 2 and isinstance(x[0], str)) for x in its):
        raise ApiError('invalid', 'Danh sách hoàn tác không hợp lệ', {'field': 'items'})
    by = {}
    for pid, b in its:
        by.setdefault(_name(b, 'items', empty=True), []).append(pid)
    n, now = 0, timezone.now()
    for b, ids in by.items():
        n += Product.objects.filter(pk__in=ids, brand=to).update(brand=b, updated=now)
    audit(request, 'brand_undo', '', {'brand': to}, {'brand': sorted(by), 'n': n})
    return {'n': n}
