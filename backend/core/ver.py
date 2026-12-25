"""CN-1 (DUYỆT WIREFRAME cn-gn7.html, "đồng ý CN-1"): máy khác tự nhận cập nhật không F5.
Middleware: lệnh ghi (không phải GET) trả 2xx → tăng số phiên bản mảng theo đường dẫn API. mm/sync trả {mảng: [số, người sửa]}."""
import re

from django.db.models import F

from .models import Ver

# đường dẫn (sau /api/v1/, khớp đầu chuỗi) → mảng; dòng đầu khớp thắng; () = không theo dõi. Không khớp dòng nào = không theo dõi (đăng nhập, nháp, nhiều máy…)
# RT-1 ("làm RT-1" 2026-11-18): tách kk (đếm kiểm kho: chỉ màn Kiểm kho tải lại, không kéo cả danh mục mỗi lần đếm), in (lệnh in), nv (quyền nhân viên)
AREAS = [(re.compile(x), a) for x, a in [
    (r'off/sales', ('hd',)),  # OFF-1 Đợt 2 gửi bù
    (r'sales/(ships|drivers)', ('gn',)), (r'svc/', ('sc',)), (r'sales/', ('hd',)),
    (r'stock/audits/[^/]+/act', ('kk', 'hang')), (r'stock/audits', ('kk',)),  # duyệt kiểm kho đổi tồn; đếm / giao việc thì không
    (r'(catalog|inventory/|stock/|imports)', ('hang',)), (r'(cash|books)', ('quy',)), (r'purchase', ('mua',)), (r'(quotes|docs)', ('bg',)),
    (r'print/agent/next', ()), (r'print/', ('in',)),  # Print Agent hỏi việc liên tục: không tính là thay đổi
    (r'auth/staff', ('nv',)), (r'pos/tpls/[^/]+/used', ()), (r'pos/tpls', ('tpl',))]]  # GM-1 giỏ mẫu (đếm số lần dùng: không tính)
# lệnh làm đổi cả mảng khác: bán / trả / nhập / kiểm kho đổi tồn; bán / thu nợ đổi sổ quỹ; giao nhận đổi quỹ
ALSO = {'hd': ('hang', 'quy'), 'mua': ('hang', 'quy'), 'gn': ('quy', 'hd'), 'sc': ('hang', 'quy')}


def area(path):
    """→ các mảng của lệnh (kể cả mảng kéo theo); () = không theo dõi"""
    p = path.split('/api/v1/', 1)[-1]
    a = next((a for rx, a in AREAS if rx.match(p)), ())
    return tuple(dict.fromkeys(x for k in a for x in (k, *ALSO.get(k, ()))))


def bump(keys, by=''):
    for k in keys:
        if not Ver.objects.filter(pk=k).update(n=F('n') + 1, by=by):
            Ver.objects.get_or_create(k=k, defaults={'n': 1, 'by': by})


def vers():
    return {v.k: [v.n, v.by] for v in Ver.objects.all()}


class Bump:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        r = self.get_response(request)
        if request.method not in ('GET', 'HEAD', 'OPTIONS') and 200 <= r.status_code < 300:
            a = area(request.path)
            if a:
                u = getattr(request, 'user', None)
                bump(a, getattr(u, 'name', '') or '')
        return r
