from django.http import HttpResponse
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from core.auth import use_appr
from core.models import audit
from core.perm import Mgr

from . import services as sv


class State(APIView):
    """GET phiếu thu / chi ngoài bill hôm nay (+ số dư, CK chờ cho Chủ / Người nhà) · POST lập phiếu (P11)."""
    def get(self, request):
        return Response(sv.state(request.user))

    def post(self, request):
        return Response(sv.add(request.data, request.user, request), status=201)


class Ck(APIView):
    """P12 đối soát chuyển khoản chờ: chỉ Chủ / Người nhà (G3)."""
    permission_classes = [Mgr]

    def post(self, request, no):
        return Response(sv.ck_done(no, request.data, request.user, request))


class Book(APIView):
    """F1 Sổ quỹ (SQ-1): GET sổ theo bộ lọc (from, to, acc, dir, src, q, off). Chỉ Chủ / Người nhà."""
    permission_classes = [Mgr]

    def get(self, request):
        return Response(sv.book(request.query_params))


class Move(APIView):
    """F1 chuyển quỹ tiền mặt ↔ ngân hàng (SQ-1). Chỉ Chủ / Người nhà."""
    permission_classes = [Mgr]

    def post(self, request):
        return Response(sv.move(request.data, request.user, request), status=201)


class BookXlsx(APIView):
    """SQ-3 xuất Excel sổ quỹ theo bộ lọc. Như mọi file xuất: Chủ xuất thẳng; Người nhà cần mã duyệt Chủ; ghi nhật ký."""
    permission_classes = [Mgr]

    def post(self, request):
        d = request.data or {}
        data, n = sv.book_xlsx(d)
        by = use_appr(d.get('appr'), request.user, 'Người nhà xuất file Excel', chu=True)
        audit(request, 'export', 'so-quy', None, {'n': n, 'from': d.get('from'), 'to': d.get('to'), 'acc': d.get('acc') or '',
                                                   'appr': by.name if by != request.user else ''})
        r = HttpResponse(data, content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        r['Content-Disposition'] = f'attachment; filename="so-quy-{timezone.localdate():%Y-%m-%d}.xlsx"'
        return r
