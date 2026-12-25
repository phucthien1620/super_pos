"""GM-1 giỏ mẫu trên máy chủ. Quyền (kiểm ở đây, không tin máy khách): mẫu dùng chung chỉ Chủ / Người nhà tạo / sửa / xoá;
mẫu riêng khách / riêng tôi: Chủ / Người nhà hoặc người lập. Mẫu riêng tôi chỉ người lập (và Chủ / Người nhà) thấy.
Dòng của hàng đã xoá tự bỏ khi đọc (xoá hàng / Xoá tất cả không để lại dòng hỏng)."""
from rest_framework.response import Response
from rest_framework.views import APIView

from catalog.models import Product

from .errors import ApiError
from .models import Tpl

SCOPES, MAXL = ('chung', 'khach', 'rieng'), 200


def _can(u, scope, by):
    return u.mgr or (scope != 'chung' and by == u.name)


def _front(t, have):
    return {'id': t.id, 'name': t.name, 'note': t.note, 'scope': t.scope, **({'cust': t.cust} if t.cust else {}), 'by': t.by, 'used': t.used,
            'lines': [x for x in t.lines if x.get('pid') in have]}


def _line(x):
    if not isinstance(x, dict) or not isinstance(x.get('pid'), str) or not isinstance(x.get('qty'), (int, float)) or isinstance(x.get('qty'), bool):
        raise ApiError('invalid', 'Dòng giỏ mẫu không hợp lệ')
    out = {'pid': x['pid'][:40], 'vid': str(x['vid'])[:80] if x.get('vid') else None, 'unit': str(x.get('unit') or '')[:30], 'qty': x['qty'],
           'as': str(x['as'])[:30] if x.get('as') else None}
    if isinstance(x.get('pour'), dict):
        out['pour'] = x['pour']
    return out


class Tpls(APIView):
    def get(self, request):
        u, ts = request.user, list(Tpl.objects.order_by('-used', 'name'))
        have = set(Product.objects.filter(pk__in={x.get('pid') for t in ts for x in t.lines}).values_list('pk', flat=True))
        return Response([_front(t, have) for t in ts if t.scope != 'rieng' or _can(u, t.scope, t.by)])


class TplOne(APIView):
    def put(self, request, tid):
        u, b = request.user, request.data
        old = Tpl.objects.filter(pk=tid).first()
        name, scope, lines = str(b.get('name') or '').strip()[:200], b.get('scope'), b.get('lines')
        if not name or scope not in SCOPES or not isinstance(lines, list) or not lines or len(lines) > MAXL:
            raise ApiError('invalid', 'Giỏ mẫu cần tên, phạm vi và 1–200 dòng')
        by = old.by if old else u.name
        if (old and not _can(u, old.scope, old.by)) or not _can(u, scope, by):
            raise ApiError('forbidden', 'Mẫu dùng chung chỉ Chủ / Người nhà sửa; mẫu riêng chỉ người lập sửa', status_code=403)
        cust = str(b.get('cust') or '')[:40] if scope == 'khach' else ''
        t, _ = Tpl.objects.update_or_create(pk=tid[:40], defaults={'name': name, 'note': str(b.get('note') or '').strip()[:200], 'scope': scope,
                                                                    'cust': cust, 'by': by, 'lines': [_line(x) for x in lines]})
        have = set(Product.objects.filter(pk__in={x['pid'] for x in t.lines}).values_list('pk', flat=True))
        return Response(_front(t, have))

    def delete(self, request, tid):
        t = Tpl.objects.filter(pk=tid).first()
        if t and not _can(request.user, t.scope, t.by):
            raise ApiError('forbidden', 'Mẫu dùng chung chỉ Chủ / Người nhà xoá; mẫu riêng chỉ người lập xoá', status_code=403)
        if t:
            t.delete()
        return Response(status=204)


class TplUsed(APIView):
    def post(self, request, tid):
        from django.db.models import F
        Tpl.objects.filter(pk=tid).update(used=F('used') + 1)
        return Response(status=204)
