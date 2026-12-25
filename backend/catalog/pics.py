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
        _touch(p)  # ANH-1
    return p.imgs


def _fit(c):
    """ANH-3: cách căn {x, y: tâm 0–100 %, z: phóng 1–3, t: hiện trọn ảnh}; None / căn giữa = bỏ."""
    try:
        x, y, z = (min(hi, max(0.0, round(float(c.get(n, dv)), 2))) for n, dv, hi in (('x', 50, 100), ('y', 50, 100), ('z', 1, 3)))
    except (TypeError, ValueError, AttributeError):
        raise ApiError('invalid', 'Cách căn ảnh không hợp lệ') from None
    if c.get('t'):
        return {'x': 50, 'y': 50, 'z': 1, 't': 1}
    return None if (x, y, z) == (50, 50, 1) else {'x': x, 'y': y, 'z': max(1.0, z)}


def fit(pid, d, user, request):
    """ANH-3 PUT catalog/products/<pid>/imgs {k, c}: căn ảnh (không đổi file gốc). Sửa hàng = Chủ / Người nhà."""
    if not user.mgr:
        raise ApiError('forbidden', 'Căn ảnh: Chủ / Người nhà', status_code=403)
    k, c = str(d.get('k') or ''), d.get('c')
    c = _fit(c) if c else None
    with transaction.atomic():
        p = _prod(pid)
        imgs = _clean(p.imgs)
        x = next((i for i in imgs if i['k'] == k), None)
        if not x:
            raise ApiError('invalid', 'Không có ảnh này')
        x.pop('c', None)
        if c:
            x['c'] = c
        p.imgs = imgs
        p.save(update_fields=['imgs', 'updated'])
        _touch(p)
    return p.imgs


def rot(pid, d, user, request):
    """ANH-4 ("duyệt ANH-4 code thẳng" 2026-12-17) PUT catalog/products/<pid>/imgs {k, r: 90 | 180 | 270 | -90}: xoay file ảnh theo chiều kim đồng hồ.
    Xoay thật file (800 + 200 làm lại từ 800) nên đúng ở mọi nơi dùng ảnh; ghi sang mã mới (bộ nhớ đệm trình duyệt / máy khác không giữ ảnh cũ),
    giữ vị trí trong nhóm, bỏ cách căn (khung đã đổi chiều). Quyền như căn ảnh: Chủ / Người nhà."""
    from PIL import Image
    if not user.mgr:
        raise ApiError('forbidden', 'Xoay ảnh: Chủ / Người nhà', status_code=403)
    k = str(d.get('k') or '')
    try:
        r = int(d.get('r')) % 360
    except (TypeError, ValueError):
        r = -1
    if r not in (90, 180, 270):
        raise ApiError('invalid', 'Góc xoay phải là 90, 180 hoặc 270 độ')
    T = getattr(Image, 'Transpose', Image)  # Pillow < 9.1 không có Image.Transpose
    tp = {90: T.ROTATE_270, 180: T.ROTATE_180, 270: T.ROTATE_90}[r]  # Pillow xoay ngược chiều kim đồng hồ
    with transaction.atomic():
        p = _prod(pid)
        imgs = _clean(p.imgs)
        x = next((i for i in imgs if i['k'] == k), None)
        if not x:
            raise ApiError('invalid', 'Không có ảnh này')
        try:
            with Image.open(_path(k, 800)) as im:
                big = im.convert('RGB').transpose(tp)
        except OSError:
            raise ApiError('invalid', 'Không đọc được file ảnh này: xoá rồi thêm lại') from None
        k2 = secrets.token_hex(10)
        for s in SIZES:
            c = big.copy()
            c.thumbnail((s, s))
            c.save(_path(k2, s), 'WEBP', quality=85)
        x['k'] = k2
        x.pop('c', None)
        p.imgs = imgs
        p.save(update_fields=['imgs', 'updated'])
        audit(request, 'img_rot', p.id, {'k': k}, {'k': k2, 'r': r})
        _touch(p)
    for s in SIZES:  # file cũ: không còn hàng nào dùng
        try:
            os.remove(_path(k, s))
        except OSError:
            pass
    return p.imgs


def main(pid, d, user, request):
    """PUT catalog/products/<pid>/imgs {main: k}: đưa ảnh k lên đầu nhóm của nó (ảnh chính) · {k, c}: căn ảnh (ANH-3) · {k, r}: xoay (ANH-4)."""
    if 'r' in d:
        return rot(pid, d, user, request)
    if 'c' in d:
        return fit(pid, d, user, request)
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
        except OSError:  # WIN-1: Windows không xoá được file đang có máy tải → để lại file thừa, không lỗi 500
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


# ---------------- ANH-1 Thêm ảnh nhanh ("đồng ý", wireframe anh-1.html) ----------------
# Danh sách phân trang ở máy chủ (> 20.000 mã / loại không làm chậm máy quầy): bảng gọn trong bộ nhớ (dựng lại khi hàng đổi — khoá = updated mới nhất
# + số hàng; thêm ảnh thì sửa tại chỗ), số bán 90 ngày giữ 10 phút. ponytail: mỗi tiến trình một bảng; nhiều tiến trình thì mỗi cái dựng một lần.
PAGE, SOLD_TTL = 60, 600
_IDX = {'key': None, 'rows': [], 'by': {}}
_SOLD = {'at': 0.0, 'm': {}}


def _sold():
    import time
    from datetime import timedelta

    from django.db.models import Count
    from django.utils import timezone

    from sales.models import InvoiceLine
    if time.monotonic() - _SOLD['at'] > SOLD_TTL:
        since = timezone.now() - timedelta(days=90)
        _SOLD['m'] = dict(InvoiceLine.objects.filter(inv__at__gte=since).values('product_id').annotate(n=Count('id')).values_list('product_id', 'n'))
        _SOLD['at'] = time.monotonic()
    return _SOLD['m']


def _fill(r, imgs):
    imgs = _clean(imgs)
    r['n'] = sum(1 for x in imgs if not x.get('v'))
    r['all'] = len(imgs)
    r['vimg'] = {x.get('v') for x in imgs if x.get('v')}
    r['miss'] = [k for k in r['own'] if k not in r['vimg']]  # loại có cờ ảnh riêng mà chưa có ảnh


def _idx():
    from django.db.models import Count, Max

    from .codes import fold
    from .models import Barcode, Variant
    from .services import GO
    a = Product.objects.aggregate(m=Max('updated'), n=Count('id'))
    k = (a['m'], a['n'])
    if _IDX['key'] == k:
        return _IDX
    vs, bars = {}, {}
    for pid, key, ov in Variant.objects.filter(gone=False).values_list('product_id', 'key', 'ov'):
        vs.setdefault(pid, []).append((key, bool((ov or {}).get('img'))))
    for pid, c in Barcode.objects.values_list('product_id', 'code'):
        bars.setdefault(pid, []).append(c)
    rows = []
    for pid, code, name, alias, cat, imgs in (Product.objects.exclude(st='luu').exclude(svc=True).exclude(pk=GO).order_by('name')
                                              .values_list('id', 'code', 'name', 'alias', 'cat_id', 'imgs')):
        r = {'id': pid, 'code': code, 'name': name, 'cat': cat, 'vs': [x[0] for x in vs.get(pid, [])], 'own': [x[0] for x in vs.get(pid, []) if x[1]],
             'hay': fold(f'{name} {alias} {code} {" ".join(bars.get(pid, []))}').lower()}
        _fill(r, imgs)
        rows.append(r)
    _IDX.update(key=k, rows=rows, by={r['id']: r for r in rows})
    return _IDX


def _touch(p):
    """sau thêm ảnh: sửa dòng trong bảng + khoá mới (không dựng lại cả bảng)."""
    r = _IDX['by'].get(p.id)
    if r is not None and _IDX['key'] is not None:
        _fill(r, p.imgs)
        _IDX['key'] = (p.updated, _IDX['key'][1])


def _cats(cid):
    from .models import Category
    if not cid:
        return None
    kids, out, todo = {}, set(), [cid]
    for i, par in Category.objects.values_list('id', 'parent_id'):
        kids.setdefault(par, []).append(i)
    while todo:
        c = todo.pop()
        if c not in out:
            out.add(c)
            todo += kids.get(c, [])
    return out


def todo(d, user):
    """GET catalog/pics/todo ?f=no | var | all &cat= (gồm nhóm con) &q= (không dấu, mọi từ) &o= (vị trí trang): 60 dòng / lần, xếp số bán 90 ngày.
    Trả {rows, total, more, left (hàng chưa có ảnh trong nhóm), today (ảnh đã thêm hôm nay)}."""
    from django.utils import timezone

    from core.models import AuditLog

    from .codes import fold
    f = d.get('f') if d.get('f') in ('no', 'var', 'all') else 'no'
    cs, toks = _cats(str(d.get('cat') or '')), fold(str(d.get('q') or '')).lower().split()
    try:
        o = max(0, int(d.get('o') or 0))
    except ValueError:
        o = 0
    sold = _sold()
    base = [r for r in _idx()['rows'] if cs is None or r['cat'] in cs]
    hit = [r for r in base if (f == 'all' or (f == 'no' and not r['all']) or (f == 'var' and r['miss'])) and all(t in r['hay'] for t in toks)]
    hit.sort(key=lambda r: -sold.get(r['id'], 0))  # sort ổn định: cùng số bán giữ theo tên
    t0 = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
    today = sum(int((x or {}).get('n') or 0) for x in AuditLog.objects.filter(action='img_add', at__gte=t0).values_list('after', flat=True))
    rows = [{'id': r['id'], 'code': r['code'], 'name': r['name'], 'cat': r['cat'], 'sold': sold.get(r['id'], 0), 'n': r['n'], 'vs': r['vs'], 'miss': r['miss']}
            for r in hit[o:o + PAGE]]
    return {'rows': rows, 'total': len(hit), 'more': o + PAGE < len(hit), 'left': sum(1 for r in base if not r['all']), 'today': today}
