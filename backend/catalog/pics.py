"""HH-7 ("đồng ý HH-7C1…C5", wireframe hh-7.html): ảnh hàng + hàng đi kèm.
Ảnh: Product.imgs = [{k, v}] (k = tên file ngẫu nhiên, v = khoá loại; '' = ảnh của hàng), mỗi nhóm (hàng / từng loại) tối đa 3, đầu nhóm = ảnh chính.
File MEDIA_ROOT/sp/<k>-800.webp + -200.webp: máy chủ mở bằng Pillow (không phải ảnh → chặn), xoay theo EXIF, bỏ EXIF / GPS.
Thêm: mọi vai trò · đặt ảnh chính / xoá: Chủ / Người nhà (xoá) — đặt chính mọi vai trò (không mất gì) · xem: phải đăng nhập.
Lệnh lưu hồ sơ hàng không ghi imgs (máy chủ là gốc). Hàng đi kèm: ProductLink hai chiều, nhãn mỗi chiều, chỉ Chủ / Người nhà sửa."""
import io
import os
import re
import secrets

from django.conf import settings
from django.db import transaction
from django.http import FileResponse, Http404

from core.errors import ApiError
from core.models import audit

from .models import Product, ProductLink

MAX_N, MAX_MB, SIZES = 3, 5, (800, 200)


def _path(k, s):
    return os.path.join(settings.MEDIA_ROOT, 'sp', f'{k}-{s}.webp')


def _prod(pid):
    p = Product.objects.select_for_update().filter(pk=pid).first()
    if not p:
        raise ApiError('invalid', 'Không có hàng')
    return p


def _clean(imgs):
    return [x for x in imgs or [] if isinstance(x, dict) and x.get('k')]


def add(pid, d, files, user, request):
    """POST catalog/products/<pid>/imgs (multipart: v = khoá loại hoặc trống, files[]). Trả imgs mới."""
    from PIL import Image, ImageOps
    v = str(d.get('v') or '')
    with transaction.atomic():
        p = _prod(pid)
        if v and not p.vars.filter(key=v, gone=False).exists():
            raise ApiError('invalid', 'Không có loại này')
        imgs = _clean(p.imgs)
        have = sum(1 for x in imgs if x.get('v', '') == v)
        if not files or have + len(files) > MAX_N:
            raise ApiError('invalid', f'Tối đa {MAX_N} ảnh {"mỗi loại" if v else "mỗi hàng"} (đang có {have}): xoá bớt để thêm')
        os.makedirs(os.path.join(settings.MEDIA_ROOT, 'sp'), exist_ok=True)
        new = []
        for up in files:
            if up.size > MAX_MB * 1024 * 1024:
                raise ApiError('invalid', f'Ảnh {up.name} quá {MAX_MB}MB')
            try:
                im = Image.open(up)
                im.load()
            except Exception:  # noqa: BLE001 — mọi lỗi giải mã = không phải ảnh
                raise ApiError('invalid', f'{up.name}: không phải ảnh') from None
            im = ImageOps.exif_transpose(im).convert('RGB')
            k = secrets.token_hex(10)
            for s in SIZES:
                c = im.copy()
                c.thumbnail((s, s))
                buf = io.BytesIO()
                c.save(buf, 'WEBP', quality=80)  # ảnh mới: không mang EXIF / GPS của máy chụp
                with open(_path(k, s), 'wb') as fp:
                    fp.write(buf.getvalue())
            new.append({'k': k, 'v': v})
        p.imgs = imgs + new
        p.save(update_fields=['imgs', 'updated'])
        audit(request, 'img_add', p.id, None, {'v': v, 'n': len(new)})
    return p.imgs


def main(pid, d, user, request):
    """PUT catalog/products/<pid>/imgs {main: k}: đưa ảnh k lên đầu nhóm của nó (ảnh chính)."""
    k = str(d.get('main') or '')
    with transaction.atomic():
        p = _prod(pid)
        imgs = _clean(p.imgs)
        x = next((i for i in imgs if i['k'] == k), None)
        if not x:
            raise ApiError('invalid', 'Không có ảnh này')
        imgs.remove(x)
        p.imgs = [x, *imgs]
        p.save(update_fields=['imgs', 'updated'])
    return p.imgs


def delete(pid, k, user, request):
    if not user.mgr:
        raise ApiError('forbidden', 'Xoá ảnh: Chủ / Người nhà', status_code=403)
    with transaction.atomic():
        p = _prod(pid)
        imgs = _clean(p.imgs)
        x = next((i for i in imgs if i['k'] == k), None)
        if not x:
            raise ApiError('invalid', 'Không có ảnh này')
        imgs.remove(x)
        p.imgs = imgs
        p.save(update_fields=['imgs', 'updated'])
        audit(request, 'img_del', p.id, x, None)
    for s in SIZES:  # ponytail: xoá file ngay (sao lưu đêm trước vẫn còn bản chép)
        try:
            os.remove(_path(k, s))
        except FileNotFoundError:
            pass
    return p.imgs


def serve(k, s):
    if not re.fullmatch(r'[0-9a-f]{20}', k or ''):
        raise Http404
    s = 800 if str(s) == '800' else 200
    try:
        r = FileResponse(open(_path(k, s), 'rb'), content_type='image/webp')  # noqa: SIM115 — FileResponse tự đóng
    except FileNotFoundError:
        raise Http404 from None
    r['Cache-Control'] = 'private, max-age=604800, immutable'  # tên file ngẫu nhiên, không đổi nội dung
    return r


# ---------------- hàng đi kèm ----------------
def links():
    return [{'id': x.id, 'a': x.a_id, 'av': x.av, 'b': x.b_id, 'bv': x.bv, 'la': x.la, 'lb': x.lb} for x in ProductLink.objects.order_by('id')]


def _mgr(user):
    if not user.mgr:
        raise ApiError('forbidden', 'Hàng đi kèm: Chủ / Người nhà sửa', status_code=403)


def link_add(d, user, request):
    """POST catalog/links {a, av?, b, bv?}: liên kết hai chiều (một cặp một dòng)."""
    _mgr(user)
    a, b, av, bv = str(d.get('a') or ''), str(d.get('b') or ''), str(d.get('av') or ''), str(d.get('bv') or '')
    if not a or a == b:
        raise ApiError('invalid', 'Chọn hàng khác để liên kết')
    for pid, v in ((a, av), (b, bv)):
        p = Product.objects.filter(pk=pid).first()
        if not p:
            raise ApiError('invalid', 'Không có hàng')
        if v and not p.vars.filter(key=v, gone=False).exists():
            raise ApiError('invalid', f'{p.name}: không có loại này')
    q = ProductLink.objects
    if q.filter(a_id=a, b_id=b).exists() or q.filter(a_id=b, b_id=a).exists():
        raise ApiError('invalid', 'Hai hàng này đã liên kết')
    x = q.create(a_id=a, av=av, b_id=b, bv=bv, la=str(d.get('la') or '')[:40], lb=str(d.get('lb') or '')[:40], by=user.name)
    audit(request, 'link_add', f'{a}↔{b}', None, {'av': av, 'bv': bv})
    return {'id': x.id, 'links': links()}


def link_save(lid, d, user, request):
    """PUT catalog/links/<id> {la?, lb?}: nhãn mỗi chiều."""
    _mgr(user)
    x = ProductLink.objects.filter(pk=lid).first()
    if not x:
        raise ApiError('invalid', 'Không có liên kết')
    for f in ('la', 'lb'):
        if f in d:
            setattr(x, f, str(d.get(f) or '').strip()[:40])
    x.save()
    return links()


def link_del(lid, user, request):
    _mgr(user)
    x = ProductLink.objects.filter(pk=lid).first()
    if not x:
        raise ApiError('invalid', 'Không có liên kết')
    audit(request, 'link_del', f'{x.a_id}↔{x.b_id}', {'av': x.av, 'bv': x.bv, 'la': x.la, 'lb': x.lb}, None)
    x.delete()
    return links()
