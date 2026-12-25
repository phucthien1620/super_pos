from django.http import HttpResponse
from rest_framework.response import Response
from rest_framework.views import APIView

from core.auth import use_appr
from core.models import audit
from core.perm import Mgr

from . import services as sv
from . import sup
from .svc import svc_rep
from .r3 import bdetail, detail, pins


def _view(fn):
    class V(APIView):
        permission_classes = [Mgr]  # R1: báo cáo có vốn, lãi — chỉ Chủ / Người nhà

        def get(self, request):
            return Response(fn(request.query_params))
    return V


Sales, Items, Slow, Debts, Overview, Buy, Svc, Go, Pins, Detail, Bdetail, Km, Ud, Prio = (_view(f) for f in (sv.sales, sv.items, sv.slow, sv.debts, sv.overview, sv.buy, svc_rep, sv.go, pins, detail, bdetail, sv.km, sv.ud, sv.prio))


class Xlsx(APIView):
    """Như mọi file xuất: Chủ xuất thẳng; Người nhà cần mã duyệt Chủ; ghi nhật ký."""
    permission_classes = [Mgr]

    def post(self, request):
        d = request.data or {}
        data, name = sv.xlsx(d.get('tab'), d)
        by = use_appr(d.get('appr'), request.user, 'Người nhà xuất file Excel', chu=True)
        audit(request, 'export', 'bao-cao-' + str(d.get('tab')), None,
              {'from': d.get('from'), 'to': d.get('to'), 'appr': by.name if by != request.user else ''})
        r = HttpResponse(data, content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        r['Content-Disposition'] = f'attachment; filename="{name}"'
        return r


class Sup(APIView):
    """HM-1C4 Bổ sung vốn: GET dòng thiếu vốn (Chủ / Người nhà xem) · POST lưu (chỉ Chủ, kiểm trong sup.save)."""
    permission_classes = [Mgr]

    def get(self, request):
        return Response(sup.missing())

    def post(self, request):
        return Response(sup.save(request.data, request.user, request))
