from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.perm import Mgr

from . import services as sv


class Jobs(APIView):
    """POST lệnh in (mọi vai trò) · GET trạng thái máy in + lệnh gần nhất (Chủ / Người nhà)."""
    kt_ok = True  # NV-5: nhân viên kỹ thuật in tem phiếu sửa

    def get_permissions(self):
        return [Mgr()] if self.request.method == 'GET' else super().get_permissions()

    def get(self, request):
        return Response(sv.state())

    def post(self, request):
        return Response(sv.add(request.data, request.user, request), status=201)


class JobOne(APIView):
    """GET trạng thái một lệnh (máy quầy theo dõi) · POST In lại lệnh lỗi (Chủ / Người nhà, Mẫu in › Máy in)."""
    kt_ok = True  # NV-5: nhân viên kỹ thuật in tem phiếu sửa

    def get_permissions(self):
        return [Mgr()] if self.request.method == 'POST' else super().get_permissions()

    def get(self, request, jid):
        return Response(sv.one(jid))

    def post(self, request, jid):
        return Response(sv.again(jid, request.user), status=201)


class AgentNext(APIView):
    """Print Agent: Authorization: Agent <khoá> (không dùng PIN / JWT, L2)."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        j = sv.next_job(sv.agent_of(request), request.data)
        return Response(j) if j else Response(status=204)


class AgentDone(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, jid):
        sv.agent_of(request)
        return Response(sv.done(jid, request.data))
