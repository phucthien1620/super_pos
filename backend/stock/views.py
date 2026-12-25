from rest_framework.response import Response
from rest_framework.views import APIView

from core.perm import Mgr

from . import services as sv


class Audits(APIView):
    """K1 đợt kiểm: GET danh sách (nhân viên: chỉ đợt giao cho mình) · POST tạo đợt (Chủ / Người nhà)."""
    def get(self, request):
        return Response(sv.audits(request.user))

    def post(self, request):
        if not request.user.mgr:
            return Response({'code': 'forbidden', 'message': 'Chỉ Chủ / Người nhà mở đợt kiểm', 'details': {}}, status=403)
        return Response(sv.create(request.data, request.user, request), status=201)


class AuditOne(APIView):
    def get(self, request, no):
        return Response(sv.one(no, request.user))


class AuditCount(APIView):
    """ghi lượt đếm (người được giao / Chủ / Người nhà)"""
    def post(self, request, no):
        return Response(sv.count(no, request.data, request.user))


class AuditDone(APIView):
    def post(self, request, no):
        return Response(sv.done(no, request.user, request))


class AuditAct(APIView):
    """lai · huy · duyet (PIN) — chỉ Chủ / Người nhà; lệch lớn chỉ Chủ (máy chủ kiểm)"""
    permission_classes = [Mgr]

    def post(self, request, no):
        return Response(sv.act(no, request.data, request.user, request))


class Ncc(APIView):
    permission_classes = [Mgr]

    def get(self, request):
        return Response(sv.ncc(request.query_params))


class Xh(APIView):
    """xuất huỷ / dùng nội bộ: chỉ Chủ / Người nhà"""
    permission_classes = [Mgr]

    def get(self, request):
        return Response(sv.xh_list(request.user))

    def post(self, request):
        return Response(sv.xh_add(request.data, request.user, request), status=201)


class XhUndo(APIView):
    permission_classes = [Mgr]

    def post(self, request, no):
        return Response(sv.xh_undo(no, request.data, request.user, request))


class Overview(APIView):
    """KHO-2 Tổng quan kho: chỉ Chủ / Người nhà (vốn, tồn máy)"""
    permission_classes = [Mgr]

    def get(self, request):
        from .overview import overview
        return Response(overview(request.query_params))


class Card(APIView):
    """thẻ kho: chỉ Chủ / Người nhà (nhân viên ngoài không vào Kho)"""
    permission_classes = [Mgr]

    def get(self, request):
        return Response(sv.card(request.query_params, request.user))
