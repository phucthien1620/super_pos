"""DV-3 ảnh sửa / bảo hành ("đồng ý DV-3C1…C4", wireframe sua-chua-3.html).
Ảnh lưu MEDIA_ROOT/sc/<số phiếu>/<ngẫu nhiên>.jpg: máy chủ mở bằng Pillow (không phải ảnh → chặn), xoay theo EXIF, thu ≤ 1600px, lưu JPEG mới
(bỏ hết EXIF / GPS). Xem qua API (phải đăng nhập; ảnh ẩn chỉ Chủ / Người nhà). Không xoá dòng, chỉ ẩn / tự xoá file khi hết hạn:
tình trạng = N ngày kể từ mốc đến trước (trả khách · hết hạn giữ hàng theo quy định trên phiếu), người nhận = N ngày kể từ lúc chụp; "Giữ ảnh" không xoá."""
import io
import os
import secrets
import shutil
from datetime import time, timedelta

from django.conf import settings
from django.http import FileResponse
from django.utils import timezone

from catalog.models import Setting
from core.errors import ApiError
from core.models import audit

from .models import Sc, ScPhoto

MAX_N, MAX_MB, SIDE = 6, 10, 1600
KEEP = {'tt': 90, 'nn': 30, 'xn': 180}  # mặc định ngày giữ ảnh (Hệ thống › Dữ liệu & sao lưu đổi được)
DONE = ('xong', 'tu', 'kh', 'lv')


def cfg():
    s = Setting.objects.filter(key='photoKeep').first()
    return {**KEEP, **(s.value if s else {})}


def set_cfg(d, user, request):
    if not user.mgr:
        raise ApiError('forbidden', 'Thời hạn giữ ảnh: Chủ / Người nhà', status_code=403)
    before = cfg()
    v = {'tt': int(d.get('tt') or 0), 'nn': int(d.get('nn') or 0), 'xn': int(d.get('xn') or before['xn'])}
    if not (30 <= v['tt'] <= 365 and 7 <= v['nn'] <= 90 and 30 <= v['xn'] <= 365):
        raise ApiError('invalid', 'Ảnh tình trạng 30–365 ngày, ảnh người nhận 7–90 ngày, giấy xác nhận 30–365 ngày')
    Setting.objects.update_or_create(key='photoKeep', defaults={'value': v})
    audit(request, 'setting:photoKeep', '', before, v)
    return stats()


def _path(f):
    return os.path.join(settings.MEDIA_ROOT, f)


def add(no, d, files, user):
    """POST svc/sc/<no>/photo (multipart): i (món; trống = người nhận), kind tt | nn, files[]. Trả ảnh đã lưu."""
    from PIL import Image, ImageOps
    s = Sc.objects.filter(no=no).first()
    if not s:
        raise ApiError('invalid', 'Không có phiếu')
    kind = d.get('kind') if d.get('kind') in ('nn', 'xn') else 'tt'
    it = s.items.filter(i=int(d['i'])).first() if kind == 'tt' and str(d.get('i', '')).strip() != '' else None
    if kind == 'tt' and not it:
        raise ApiError('invalid', 'Chọn món để gắn ảnh')
    have = ScPhoto.objects.filter(sc=s, kind=kind, i=it.i if it else None, gone__isnull=True)
    if it:  # DV-6C1: mỗi món 6 ảnh lúc nhận + 6 ảnh từ lúc sửa đến lúc trả
        have = have.filter(st='nhan') if it.st == 'nhan' else have.exclude(st='nhan')
    have = have.count()
    if not files or have + len(files) > MAX_N:
        raise ApiError('invalid', f'Tối đa {MAX_N} ảnh {("lúc nhận" if it.st == "nhan" else "lúc sửa / trả") if it else "mỗi món"} (đang có {have})')
    out = []
    os.makedirs(_path(f'sc/{s.no}'), exist_ok=True)
    for up in files:
        if up.size > MAX_MB * 1024 * 1024:
            raise ApiError('invalid', f'Ảnh {up.name} quá {MAX_MB}MB')
        try:
            im = Image.open(up)
            im.load()
        except Exception:  # noqa: BLE001 — mọi lỗi giải mã = không phải ảnh
            raise ApiError('invalid', f'{up.name}: không phải ảnh') from None
        im = ImageOps.exif_transpose(im).convert('RGB')
        im.thumbnail((SIDE, SIDE))
        buf = io.BytesIO()
        im.save(buf, 'JPEG', quality=82, optimize=True)  # ảnh mới: không mang EXIF / GPS của máy chụp
        f = f'sc/{s.no}/{secrets.token_hex(8)}.jpg'
        with open(_path(f), 'wb') as fp:
            fp.write(buf.getvalue())
        out.append(ScPhoto.objects.create(sc=s, i=it.i if it else None, kind=kind, st=it.st if it else 'tra', f=f, size=buf.tell(), by=user))
    from .services import _log
    _log(s, user, 'anh', f'{len(out)} ảnh {dict(nn="người nhận", xn="giấy xác nhận đã ký", tt="tình trạng")[kind]}', it.i if it else None)
    return [front1(p) for p in out]


def front1(p):
    return {'id': p.id, 'i': p.i, 'kind': p.kind, 'st': p.st, 'lot': p.lot, 'by': p.by.name, 'at': p.at.isoformat(), 'hid': p.hid,
            'gone': p.gone.isoformat() if p.gone else None}


def serve(pid, user):
    p = ScPhoto.objects.filter(pk=pid).first()
    if not p or p.gone or (p.hid and not user.mgr) or not os.path.exists(_path(p.f)):
        raise ApiError('not_found', 'Không có ảnh', status_code=404)
    r = FileResponse(open(_path(p.f), 'rb'), content_type='image/jpeg')  # noqa: SIM115 — FileResponse tự đóng
    r['Cache-Control'] = 'private, max-age=86400'
    return r


def hide(pid, d, user, request):
    if not user.mgr:
        raise ApiError('forbidden', 'Ẩn ảnh: Chủ / Người nhà', status_code=403)
    p = ScPhoto.objects.filter(pk=pid).select_related('sc').first()
    if not p:
        raise ApiError('not_found', 'Không có ảnh', status_code=404)
    p.hid = bool(d.get('hid'))
    p.save(update_fields=['hid'])
    from .services import _log, front
    _log(p.sc, user, 'anh', ('ẩn' if p.hid else 'hiện lại') + ' 1 ảnh', p.i)
    audit(request, 'sc_photo_hide', p.sc.no, None, {'id': p.id, 'hid': p.hid})
    return front(p.sc, user.mgr)


def keep(no, d, user, request):
    if not user.mgr:
        raise ApiError('forbidden', 'Giữ ảnh: Chủ / Người nhà', status_code=403)
    s = Sc.objects.filter(no=no).first()
    it = s and s.items.filter(i=int(d.get('i') or 0)).first()
    if not it:
        raise ApiError('invalid', 'Không có món')
    it.keep = bool(d.get('keep'))
    it.save(update_fields=['keep'])
    from .services import _log, front
    _log(s, user, 'anh', 'giữ ảnh (khiếu nại): không tự xoá' if it.keep else 'bỏ giữ ảnh: tự xoá theo hạn', it.i)
    audit(request, 'sc_photo_keep', no, None, {'i': it.i, 'keep': it.keep})
    return front(s, user.mgr)


def start(it, rule):
    """Mốc tính hạn ảnh tình trạng: trả khách (st_at lúc trả) · hết hạn giữ hàng = báo xong + thông báo cuối + ngày được xử lý; còn sửa = chưa có.
    DV-C2: khách bỏ đã xử lý (nhập kho / huỷ) = ngày xử lý; đang chờ xử lý = chưa có."""
    if it.st in ('tra', 'kho', 'huy'):
        return timezone.localdate(it.st_at)
    if it.st in DONE:
        r = list(rule or [30, 90, 15]) + [90, 15]
        return timezone.localdate(it.st_at) + timedelta(days=int(r[1]) + int(r[2]))
    return None


def due(it, rule, c=None):
    """Ngày ảnh tình trạng của món tự xoá (None = chưa có hạn / đang Giữ ảnh)."""
    m = None if it.keep else start(it, rule)
    return m + timedelta(days=(c or cfg())['tt']) if m else None


def _end(p, c):
    """Ngày file ảnh hết hạn giữ (None = chưa có hạn)."""
    if p.kind in ('nn', 'xn'):
        return timezone.localdate(p.at) + timedelta(days=c[p.kind])
    it = p.sc.items.filter(i=p.i).first()
    return it and due(it, p.sc.rule, c)


def purge(today=None, force=False):
    """Tự xoá file ảnh hết hạn, mỗi ngày một lần (lần gọi đầu sau 03:00 — rows() Dịch vụ / stats() Dữ liệu & sao lưu gọi;
    ponytail: không cần bộ hẹn giờ; tiệm đóng cửa cả ngày thì xoá vào lần mở kế). Giữ dòng ScPhoto (gone = ngày xoá) để thẻ món hiện "n ảnh đã tự xoá"."""
    now = timezone.localtime()
    today = today or now.date()
    s = Setting.objects.filter(key='photoPurge').first()
    if not force and ((s and s.value == today.isoformat()) or now.time() < time(3)):
        return 0
    Setting.objects.update_or_create(key='photoPurge', defaults={'value': today.isoformat()})
    c, n, per = cfg(), 0, {}
    for p in ScPhoto.objects.filter(gone__isnull=True).select_related('sc'):
        end = _end(p, c)
        if end and end <= today:
            try:
                os.remove(_path(p.f))
            except OSError:  # WIN-1: Windows khoá file đang mở (đang có máy xem) → bỏ qua
                pass
            p.gone = today
            p.save(update_fields=['gone'])
            n += 1
            per.setdefault(p.sc_id, [p.sc, 0])[1] += 1
    if per:
        from core.models import User
        from .services import _log
        sys = User.objects.filter(role='chu').order_by('id').first()  # nhật ký cần người: ghi dưới tên Chủ, ghi rõ "tự xoá"
        for sc, k in per.values():
            _log(sc, sys, 'anh', f'tự xoá {k} ảnh hết hạn giữ')
    return n


def stats():
    """GET svc/photo-cfg: thời hạn + dung lượng ảnh đang dùng, ổ còn trống, số ảnh sắp tự xoá 7 ngày tới."""
    purge()
    c, root, t = cfg(), settings.MEDIA_ROOT, timezone.localdate()
    live = list(ScPhoto.objects.filter(gone__isnull=True).select_related('sc'))
    soon = sum(1 for p in live if (e := _end(p, c)) and e <= t + timedelta(days=7))
    os.makedirs(root, exist_ok=True)
    return {'cfg': c, 'n': len(live), 'bytes': sum(p.size for p in live), 'free': shutil.disk_usage(root).free, 'soon': soon}

