"""HH-6 (DUYỆT WIREFRAME HH-6, "đồng ý HH-6C1…C5", 2026-11-07): lịch sử giá, Bỏ qua tem, chuyển / đổi tên / gộp kệ, hàng tạm thành hàng bán.
Kệ chỉ là chữ trên hàng (và phần riêng của loại ov.shelf): không có bảng kệ, kệ hết hàng tự biến mất."""
from django.db import transaction

from core.errors import ApiError
from core.models import audit

from .models import PriceLog, Product, Setting, Variant
from .services import DG, QW, num, products_by_ids, reprint_add, rp_keys, save_product, setting


def prices(pid):
    """Lịch sử giá bán mới nhất trước (tối đa 200 dòng)."""
    return [{'at': x.at.isoformat(), 'key': x.key, 'o': num(x.o) if x.o is not None else None, 'v': num(x.v), 'what': x.what, 'by': x.by.name, 'src': x.src}
            for x in PriceLog.objects.filter(product_id=pid).select_related('by').order_by('-at', '-id')[:200]]


@transaction.atomic
def approve(items, user, request):
    """HHG-1 W1 ("đồng ý" 2026-12-05): "Đã duyệt giá" — không đổi giá, ghi một dòng nhật ký giá (o = v = giá lẻ hiện tại) cho từng loại.
    items: [{pid, key?}] · thiếu key ở hàng nhiều loại = mọi loại còn dùng. Mốc giá (pAt, lọc Giá lâu chưa đổi) tính theo dòng mới nhất."""
    if not isinstance(items, list) or not items or len(items) > 5000:
        raise ApiError('invalid', 'Chọn từ 1 đến 5.000 hàng', {'field': 'items'})
    want = {}
    for x in items:
        pid = str((x or {}).get('pid') or '') if isinstance(x, dict) else ''
        if not pid:
            raise ApiError('invalid', 'Thiếu mã hàng', {'field': 'items'})
        want.setdefault(pid, set()).add(x.get('key'))
    ps = {p.id: p for p in Product.objects.filter(pk__in=want)}
    vs = {}
    for v in Variant.objects.filter(product_id__in=ps, gone=False):
        vs.setdefault(v.product_id, {})[v.key] = v.price
    rows = []
    for pid, ks in want.items():
        p = ps.get(pid)
        if not p:
            continue
        if p.attrs is None:
            rows.append(PriceLog(product=p, key='', o=p.base, v=p.base, what=DG, by=user, src='Duyệt giá'))
            continue
        allv = vs.get(pid, {})
        for k in (allv if None in ks or '' in ks else [k for k in ks if k in allv]):
            rows.append(PriceLog(product=p, key=k, o=allv[k], v=allv[k], what=DG, by=user, src='Duyệt giá'))
    PriceLog.objects.bulk_create(rows, batch_size=1000)
    audit(request, 'price_ok', ','.join(list(want)[:20]), None, {'n': len(rows)})
    ids = list({r.product_id for r in rows})
    return {'n': len(rows), 'products': products_by_ids(ids, user) if len(ids) <= 500 else []}


def _keys(v):
    if not isinstance(v, list) or not v or len(v) > 2000 or any(not isinstance(k, str) or '|' not in k for k in v):
        raise ApiError('invalid', 'Danh sách tem không hợp lệ', {'field': 'keys'})
    return set(v)


@transaction.atomic
def tem_skip(keys, request):
    """Bỏ qua tem: bỏ khỏi Cần in lại tem (không in). Lần đổi giá / kệ sau hàng lại vào danh sách."""
    ks = _keys(keys)
    old = setting('reprint')
    left = [k for k in old if k not in ks]
    Setting.objects.update_or_create(key='reprint', defaults={'value': left})
    why = setting('rpWhy')  # TKM-1: bỏ qua tem → bỏ lý do KM; tem cũ còn KM thì quên luôn (không nhắc lại)
    tk = setting('temKm')
    for k in ks:
        why.pop(k, None)
        tk.pop(k.split('|')[0], None)
    Setting.objects.update_or_create(key='rpWhy', defaults={'value': why})
    Setting.objects.update_or_create(key='temKm', defaults={'value': tk})
    audit(request, 'tem_skip', '', {'keys': sorted(ks & set(old))}, {'n': len(old) - len(left)})
    return {'reprint': left}


def _shelf(v):
    s = str(v or '').strip()
    if len(s) > 40:
        raise ApiError('invalid', 'Tên kệ tối đa 40 ký tự', {'field': 'shelf'})
    return s


@transaction.atomic
def shelf_move(ids, shelf, user, request):
    """Chuyển kệ nhiều hàng (mọi vai trò). Phần kệ riêng của loại bỏ đi (cả hàng về một kệ). Tem kệ in tên kệ → vào Cần in lại tem."""
    if not isinstance(ids, list) or not ids or len(ids) > 2000:
        raise ApiError('invalid', 'Chọn hàng cần chuyển kệ', {'field': 'ids'})
    s = _shelf(shelf)
    ps = list(Product.objects.filter(pk__in=[str(i) for i in ids]).prefetch_related('vars'))
    keys = []
    for p in ps:
        before = p.shelf
        p.shelf = s
        p.save(update_fields=['shelf', 'updated'])
        for x in p.vars.all():
            if (x.ov or {}).get('shelf') is not None:
                x.ov = {k: v for k, v in x.ov.items() if k != 'shelf'}
                x.save(update_fields=['ov'])
        keys += rp_keys(p)
        audit(request, 'shelf_move', p.id, {'shelf': before}, {'shelf': s})
    reprint_add(keys)
    return {'products': products_by_ids([p.id for p in ps], user), 'reprint': setting('reprint')}


@transaction.atomic
def shelf_rename(old, new, user, request):
    """Quản lý kệ (Chủ + Người nhà): đổi tên kệ cho mọi hàng / loại đang ở kệ đó; trùng kệ có sẵn = gộp."""
    o, n = _shelf(old), _shelf(new)
    if not o or not n:
        raise ApiError('invalid', 'Nhập tên kệ', {'field': 'new'})
    ps = {}
    for p in Product.objects.filter(shelf=o):
        p.shelf = n
        p.save(update_fields=['shelf', 'updated'])
        ps[p.id] = p
    for p in Product.objects.prefetch_related('vars').filter(attrs__isnull=False):
        for x in p.vars.all():
            if (x.ov or {}).get('shelf') == o:
                x.ov = {**x.ov, 'shelf': n}
                x.save(update_fields=['ov'])
                ps[p.id] = p
    if not ps:
        raise ApiError('not_found', f'Không có hàng nào ở {o}', status_code=404)
    merged = Product.objects.filter(shelf=n).exclude(pk__in=list(ps)).exists()
    reprint_add([k for p in ps.values() for k in rp_keys(p)])
    audit(request, 'shelf_merge' if merged else 'shelf_rename', '', {'shelf': o, 'n': len(ps)}, {'shelf': n})
    return {'n': len(ps), 'merged': merged, 'products': products_by_ids(list(ps), user), 'reprint': setting('reprint')}


@transaction.atomic
def promote(pid, d, user, request):
    """Hàng tạm → hàng bán: giữ nguyên hàng (sổ kho, HĐ, lịch sử về đúng hàng này), đổi mã SP theo hồ sơ, cấp mã số + mã vạch chuẩn."""
    p = Product.objects.filter(pk=pid).first()
    if not p or p.st != 'tam':
        raise ApiError('invalid', 'Chỉ hàng tạm mới thành hàng bán', {'field': 'st'})
    if not isinstance(d, dict):
        raise ApiError('invalid', 'Thiếu hồ sơ hàng')
    old = p.code
    p = save_product({**d, 'id': pid, 'st': 'ban'}, user, request, src='Thành hàng bán')
    if not PriceLog.objects.filter(product=p).exclude(what__startswith=QW).exists():  # mốc giá đầu tiên của hàng bán
        PriceLog.objects.create(product=p, key='', o=None, v=p.base, by=user, src='Thành hàng bán')
    audit(request, 'tmp_promote', pid, {'code': old}, {'code': p.code, 'no': p.no})
    return products_by_ids([pid], user)[0]
