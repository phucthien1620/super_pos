"""B5: trạng thái sao lưu cho POS. Container "backup" ghi /bkreq/status (last=epoch, file, size, err); backend chỉ đọc.
Chủ / Người nhà xem được (rules/security.md: nhân viên ngoài không cần).
Màn Dữ liệu & sao lưu ("đồng ý T-1…T-5" 2026-10-20): danh sách bản trong BACKUP_DIR (chỉ đọc), Sao lưu ngay (Chủ),
Tải về (Chủ + nhập lại PIN: sai PIN đếm khoá như đăng nhập; tên file chỉ nhận đúng dạng bản sao lưu; ghi nhật ký)."""
import os
import re
import time

from django.db import transaction
from django.http import FileResponse
from django.utils.decorators import method_decorator

from django.conf import settings
from rest_framework.response import Response
from rest_framework.views import APIView

from core.errors import ApiError

from .auth import verify
from .models import audit
from .perm import Chu, Mgr

CLOUD_H = 48  # GD-1: đã cài Google Drive mà quá 2 ngày không đẩy được → POS cảnh báo
STALE_H = 25  # quá 24 giờ (+1 giờ chờ bản 02:00 chạy xong) chưa có bản sao lưu mới → POS cảnh báo


def _kv(path):
    try:
        return dict(x.split('=', 1) for x in open(path, encoding='utf-8').read().splitlines() if '=' in x)
    except OSError:
        return {}


def cloud(now=None):
    """GD-1: container cloud ghi <thư mục BACKUP_STATUS>/cloud (on, last, file, n, err). on=False = chưa cài Drive (không cảnh báo)."""
    path = getattr(settings, 'BACKUP_STATUS', '')
    kv = _kv(os.path.join(os.path.dirname(path), 'cloud')) if path else {}
    if kv.get('on') != '1':
        return {'on': False, 'ok': True}
    last = int(kv['last']) if kv.get('last', '').isdigit() else None
    age = round(((now or time.time()) - last) / 3600, 1) if last else None
    return {'on': True, 'ok': bool(last) and age < CLOUD_H, 'last': last, 'ageH': age, 'file': kv.get('file', ''),
            'n': int(kv['n']) if kv.get('n', '').strip().isdigit() else 0, 'err': kv.get('err', ''), 'staleH': CLOUD_H}


def status(now=None):
    path = getattr(settings, 'BACKUP_STATUS', '')
    if not path:
        return {'on': False, 'ok': True, 'last': None, 'ageH': None, 'file': '', 'size': 0, 'err': '',
                'cloud': {'on': False, 'ok': True}}  # chưa cấu hình (chạy thử SQLite): không cảnh báo
    kv = _kv(path)
    last = int(kv['last']) if kv.get('last', '').isdigit() else None
    age = round(((now or time.time()) - last) / 3600, 1) if last else None
    err = kv.get('err', '')
    return {'on': True, 'ok': bool(last) and age < STALE_H, 'last': last, 'ageH': age, 'file': kv.get('file', ''),
            'size': int(kv.get('size') or 0), 'err': err, 'staleH': STALE_H, 'cloud': cloud(now)}


class Backup(APIView):
    permission_classes = [Mgr]

    def get(self, request):
        return Response(status())


NAME = re.compile(r'[a-z]+(-[A-Za-z0-9]+)*-\d{8}-\d{6}\.sql(\.gz)?')  # dem-… · tay-… · truoc-NX-0004-… · truoc-RH-0002-… · truoc-reset-…


def kind(f):
    for pre, k in (('dem-', 'dem'), ('tay-', 'tay'), ('truoc-NX-', 'nx'), ('truoc-RH-', 'ra'), ('truoc-reset-', 'reset')):
        if f.startswith(pre):
            return k
    return 'khac'


def files():
    d = getattr(settings, 'BACKUP_DIR', '')
    if not d or not os.path.isdir(d):
        return []
    out = [{'f': f, 'kind': kind(f), 'at': int(st.st_mtime), 'size': st.st_size}
           for f in os.listdir(d) if NAME.fullmatch(f) and os.path.isfile(p := os.path.join(d, f)) and (st := os.stat(p))]
    return sorted(out, key=lambda x: -x['at'])


class Backups(APIView):
    """GET: trạng thái + danh sách (Chủ / Người nhà). POST: Sao lưu ngay (chỉ Chủ)."""
    def get_permissions(self):
        return [Chu()] if self.request.method == 'POST' else [Mgr()]

    def get(self, request):
        return Response({**status(), 'list': files()})

    def post(self, request):
        from imports.services import _backup
        if not getattr(settings, 'BACKUP_CMD', ''):
            raise ApiError('not_configured', 'Chưa cấu hình sao lưu (bản chạy thử)')
        f = _backup('tay')
        audit(request, 'backup_now', f)
        return Response({**status(), 'list': files(), 'made': f})


@method_decorator(transaction.non_atomic_requests, name='dispatch')  # đếm sai PIN phải lưu dù trả lỗi (ATOMIC_REQUESTS sẽ hoàn tác)
class Download(APIView):
    """Tải một bản sao lưu: chỉ Chủ, nhập lại PIN (file chứa toàn bộ dữ liệu: vốn, nợ, PIN đã mã hoá)."""
    permission_classes = [Chu]

    def post(self, request):
        f = str(request.data.get('f') or '')
        if not NAME.fullmatch(f) or f not in {x['f'] for x in files()}:  # chặn ../, đường dẫn tuyệt đối, file lạ
            raise ApiError('not_found', 'Không có bản sao lưu này', status_code=404)
        try:
            verify(request, request.user, str(request.data.get('pin') or ''))
        except ApiError as e:  # 400 thay 401: máy khách gặp 401 tự làm mới phiên rồi gửi lại → một lần gõ sai bị đếm hai lần
            if e.code_ != 'bad_pin':
                raise
            raise ApiError(e.code_, e.message, e.details, 400) from None
        audit(request, 'backup_download', f)
        return FileResponse(open(os.path.join(settings.BACKUP_DIR, f), 'rb'), as_attachment=True, filename=f)


class Reset(APIView):
    """RST · C4 ("đồng ý RSTC1…C6"): thẻ "Xoá dữ liệu làm lại" — chỉ đọc số lượng hai mức; xoá chỉ bằng lệnh trên máy chủ (không có API xoá). Chỉ Chủ."""
    permission_classes = [Chu]

    def get(self, request):
        from .management.commands.resetdata import counts
        return Response({'prod': os.environ.get('SPOS_PROD') == '1', 'l1': counts(False), 'l2': counts(True)})
