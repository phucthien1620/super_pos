"""CN-1 (DUYỆT WIREFRAME cn-gn7.html, "đồng ý CN-1"): máy khác tự nhận cập nhật không F5.
Middleware: lệnh ghi (không phải GET) trả 2xx → tăng số phiên bản mảng theo đường dẫn API. mm/sync trả {mảng: [số, người sửa]}."""
from django.db.models import F

from .models import Ver

# tiền tố đường dẫn (sau /api/v1/) → mảng; đầu tiên khớp thắng. Không có = không theo dõi (đăng nhập, nháp, nhiều máy, in…)
AREAS = [('sales/ships', 'gn'), ('sales/drivers', 'gn'), ('svc/', 'sc'), ('sales/work', 'hd'), ('sales/', 'hd'),
         ('catalog', 'hang'), ('inventory/', 'hang'), ('stock/', 'hang'), ('imports', 'hang'),
         ('cash', 'quy'), ('books', 'quy'), ('purchase', 'mua'), ('quotes', 'bg'), ('docs', 'bg')]
# lệnh làm đổi cả mảng khác: bán / trả / nhập / kiểm kho đổi tồn; bán / thu nợ đổi sổ quỹ; giao nhận đổi quỹ
ALSO = {'hd': ('hang', 'quy'), 'mua': ('hang', 'quy'), 'gn': ('quy', 'hd'), 'sc': ('hang', 'quy')}


def area(path):
    p = path.split('/api/v1/', 1)[-1]
    return next((a for pre, a in AREAS if p.startswith(pre)), None)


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
                bump((a, *ALSO.get(a, ())), getattr(u, 'name', '') or '')
        return r
