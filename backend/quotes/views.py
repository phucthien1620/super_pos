from rest_framework.response import Response
from rest_framework.views import APIView

from . import services as sv


class Docs(APIView):
    """GET báo giá + đơn đặt (đang mở + 400 ngày) · POST lập phiếu (C1 · C2)."""
    def get(self, request):
        return Response(sv.docs())

    def post(self, request):
        return Response(sv.create(request.data, request.user, request), status=201)


class Version(APIView):
    def post(self, request, no):
        return Response(sv.version(no, request.data, request.user, request))


class Edit(APIView):
    def post(self, request, no):
        return Response(sv.order_edit(no, request.data, request.user, request))


class Act(APIView):
    def post(self, request, no):
        return Response(sv.act(no, request.data, request.user, request))


class ToLines(APIView):
    """BH-4: POST đổi hàng tự do của báo giá thành mã hàng tạm (lập bill ngay ở POS)."""
    def post(self, request, no):
        return Response(sv.to_lines(no, request.user, request))


class Tel(APIView):
    """BGL-2: GET ?ph= lịch sử báo giá ĐT của một số gọi đến."""
    def get(self, request):
        return Response(sv.tel_hist(request.query_params.get('ph')))
