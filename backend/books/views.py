from urllib.parse import quote

from django.http import Http404, HttpResponse
from rest_framework.response import Response
from rest_framework.views import APIView

from imports.views import _file

from core.auth import use_appr
from core.models import audit

from . import dc1
from . import recon as rc
from . import services as sv


class Book(APIView):
    """GET sổ chứng từ (Lát C · B8) ?from&to&types&q&page — nhân viên ngoài không nhận phiếu nhập / trả NCC / thu-chi."""
    def get(self, request):
        return Response(sv.search(request.query_params, request.user))


class BookFind(APIView):
    """MA-1 GET books/find?no= một chứng từ theo số (ô tìm POS)."""
    def get(self, request):
        return Response(sv.find(request.query_params.get('no'), request.user))


class BookXlsx(APIView):
    def get(self, request):
        return _file(sv.xlsx(request.query_params, request.user), 'so-chung-tu.xlsx')


class Recons(APIView):
    """Lát E · GET books/recons/<kind>/<id> sổ nợ đủ + các lần chốt · POST books/recons chốt đối chiếu (Chủ / Người nhà; Người nhà kèm mã PIN Chủ)."""
    def get(self, request, kind, pid):
        return Response(rc.state(kind, pid, request.user))

    def post(self, request):
        return Response(rc.close(request.data, request.user, request), status=201)


class Dc1(APIView):
    """DC-1: GET books/recons/<kind>/<id>/detail?refs= chi tiết chứng từ · GET …/owed HĐ (phiếu nhập) còn nợ (Chủ / Người nhà)."""
    def get(self, request, kind, pid, what):
        if what == 'detail':
            return Response(dc1.detail(kind, pid, request.query_params.get('refs'), request.user))
        if what == 'owed':
            return Response(dc1.owed(kind, pid, request.user))
        if what == 'items':
            return Response(dc1.bk(kind, pid, request.query_params.get('refs'), request.user))
        if what == 'ho' and kind == 'kh':
            return Response(dc1.ho(pid, request.query_params, request.user))
        raise Http404

    def post(self, request, kind, pid, what):  # DC-2 bảng kê: nhiều HĐ (tới 3000) → refs trong thân
        if what == 'items':
            return Response(dc1.bk(kind, pid, ','.join(str(r) for r in (request.data or {}).get('refs') or []), request.user))
        raise Http404


class Dc1Xlsx(APIView):
    """DC-1: POST books/recons/xlsx — như mọi file xuất: Chủ xuất thẳng, Người nhà cần mã duyệt Chủ; ghi nhật ký."""
    def post(self, request):
        d = request.data or {}
        data, name = (dc1.bk_xlsx if d.get('bk') else dc1.xlsx)(d, request.user)
        by = use_appr(d.get('appr'), request.user, 'Người nhà xuất file Excel', chu=True)
        audit(request, 'export', ('bang-ke-' if d.get('bk') else 'doi-chieu-') + str(d.get('kind')) + '-' + str(d.get('id')), None,
              {'rows': len(d.get('rows') or []), 'tag': d.get('tag') or '', 'appr': by.name if by != request.user else ''})
        r = HttpResponse(data, content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        r['Content-Disposition'] = f"attachment; filename*=UTF-8''{quote(name)}"
        return r


class Dc1Roles(APIView):
    """DC-1 C7: GET books/roles/<cid> HĐ tự mua / mua hộ / giới thiệu trong kỳ · POST books/roles/<cid>/xlsx (Người nhà cần PIN Chủ, ghi nhật ký)."""
    def get(self, request, cid):
        return Response(dc1.roles(cid, request.query_params, request.user))

    def post(self, request, cid):
        d = request.data or {}
        data, name = dc1.roles_xlsx(cid, d, request.user)
        by = use_appr(d.get('appr'), request.user, 'Người nhà xuất file Excel', chu=True)
        audit(request, 'export', 'hd-mua-ho-' + cid, None, {'from': d.get('from'), 'to': d.get('to'), 'appr': by.name if by != request.user else ''})
        r = HttpResponse(data, content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        r['Content-Disposition'] = f"attachment; filename*=UTF-8''{quote(name)}"
        return r
