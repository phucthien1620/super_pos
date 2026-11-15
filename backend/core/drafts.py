"""DRF kho nháp dùng chung (bước 7d · G7). Nhân viên ngoài không nhận nháp do Chủ / Người nhà lập (phiếu nhập có giá nhập — rules/security.md),
chỉ sửa / xoá nháp của mình và bill đang mở. Hạn nháp = cấu hình cửa hàng drfDays (30 mặc định, 0 = không hết hạn; chỉ Chủ đổi)."""
import json
from datetime import timedelta

from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from .errors import ApiError
from .models import Draft

MAX = 300_000  # byte JSON mỗi nháp


def _front(d):
    return {'id': d.id, 'kind': d.kind, 'title': d.title, 'data': d.data, 'by': d.by, 'quay': d.quay, 'at': int(d.at.timestamp() * 1000)}


def _mine(d, u):
    return u.mgr or d.kind == 'pos' or (d.by == u.name and not d.mgr)


class Drafts(APIView):
    def get(self, request):
        from catalog.services import setting
        days = int(setting('shop').get('drfDays', 30) or 0)
        if days:
            Draft.objects.filter(at__lt=timezone.now() - timedelta(days=days)).delete()
        return Response([_front(d) for d in Draft.objects.exclude(kind='sd').order_by('-at') if _mine(d, request.user) or not d.mgr])


class DraftOne(APIView):
    def put(self, request, did):
        u, b = request.user, request.data
        old = Draft.objects.filter(pk=did).first()
        if old and not _mine(old, u):
            raise ApiError('forbidden', 'Nháp của người khác', status_code=403)
        if len(json.dumps(b.get('data'))) > MAX or not str(b.get('kind') or ''):
            raise ApiError('invalid', 'Nháp không hợp lệ hoặc quá lớn')
        data = b.get('data')
        if did.startswith('pos-bills-') and isinstance(data, dict) and isinstance(data.get('bills'), list):  # P18: bill máy khác đã nhận thì không ghi lại
            from .mm import moved_out
            data = {**data, 'bills': moved_out(did[10:], data['bills'])}
        d, _ = Draft.objects.update_or_create(pk=did[:80], defaults={
            'kind': str(b['kind'])[:20], 'title': str(b.get('title') or '')[:200], 'data': data, 'quay': str(b.get('quay') or '')[:60],
            'at': timezone.now(), **({} if old else {'by': u.name, 'mgr': u.mgr})})
        return Response(_front(d))

    def delete(self, request, did):
        d = Draft.objects.filter(pk=did).first()
        if d and not _mine(d, request.user):
            raise ApiError('forbidden', 'Nháp của người khác', status_code=403)
        if d:
            d.delete()
        return Response(status=204)
