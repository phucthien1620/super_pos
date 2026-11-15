from rest_framework.response import Response
from rest_framework.views import APIView

from imports.views import _file

from . import recon as rc
from . import services as sv


class Book(APIView):
    """GET sổ chứng từ (Lát C · B8) ?from&to&types&q&page — nhân viên ngoài không nhận phiếu nhập / trả NCC / thu-chi."""
    def get(self, request):
        return Response(sv.search(request.query_params, request.user))


class BookXlsx(APIView):
    def get(self, request):
        return _file(sv.xlsx(request.query_params, request.user), 'so-chung-tu.xlsx')


class Recons(APIView):
    """Lát E · GET books/recons/<kind>/<id> sổ nợ đủ + các lần chốt · POST books/recons chốt đối chiếu (Chủ / Người nhà; Người nhà kèm mã PIN Chủ)."""
    def get(self, request, kind, pid):
        return Response(rc.state(kind, pid, request.user))

    def post(self, request):
        return Response(rc.close(request.data, request.user, request), status=201)
