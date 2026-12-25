"""HH-7 ("đồng ý HH-7C1…C5"): ảnh hàng (3 ảnh mỗi nhóm, WebP 800 + 200, bỏ EXIF, chặn không phải ảnh / quá 5MB, nhân viên thêm được, xoá Chủ / Người nhà,
lưu hồ sơ không ghi đè ảnh, xem phải đăng nhập) · hàng đi kèm (hai chiều, nhãn, chỉ Chủ / Người nhà, trùng cặp chặn, xoá hàng bỏ liên kết)."""
import io
import os

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from catalog.models import Product, ProductLink
from core.models import AuditLog
from sales.tests import shop  # noqa: F401 (fixture)

P = '/api/v1/catalog/products'


def jpg(w=2400, h=1600, name='a.jpg'):
    im, ex = Image.new('RGB', (w, h), (30, 90, 200)), Image.Exif()
    ex[0x010F] = 'MayChupThu'
    buf = io.BytesIO()
    im.save(buf, 'JPEG', exif=ex)
    return SimpleUploadedFile(name, buf.getvalue(), 'image/jpeg')


def up(c, pid, n=1, **kw):
    return c.post(f'{P}/{pid}/imgs', {'files': [jpg() for _ in range(n)], **kw}, format='multipart')


def test_anh_hang(shop, settings, tmp_path):  # noqa: F811
    settings.MEDIA_ROOT = str(tmp_path)
    chu, lan = shop
    r = up(lan, 'keo', 2)
    assert r.status_code == 201, r.json()  # nhân viên thêm được
    imgs = r.json()
    assert len(imgs) == 2 and all(x['v'] == '' for x in imgs)
    k = imgs[1]['k']
    with Image.open(tmp_path / 'sp' / f'{k}-800.webp') as big, Image.open(tmp_path / 'sp' / f'{k}-200.webp') as small:
        assert big.format == 'WEBP' and max(big.size) == 800 and max(small.size) == 200 and not big.getexif()  # nén lại, bỏ EXIF
    r = up(lan, 'keo', 2)
    assert r.status_code == 400 and 'Tối đa 3 ảnh' in r.json()['message']
    bad = lan.post(f'{P}/keo/imgs', {'files': [SimpleUploadedFile('x.jpg', b'not image', 'image/jpeg')]}, format='multipart')
    assert bad.status_code == 400 and 'không phải ảnh' in bad.json()['message']
    assert up(lan, 'son5', 1, v='9L').status_code == 400  # loại không có
    r = up(lan, 'son5', 3, v='5L')
    assert r.status_code == 201 and len(r.json()) == 3  # ảnh riêng loại: 3 ảnh riêng, không tính chung với ảnh hàng
    # đặt ảnh chính (mọi vai trò) · lưu hồ sơ không ghi đè ảnh
    r = lan.put(f'{P}/keo/imgs', {'main': k}, format='json')
    assert r.status_code == 200 and r.json()[0]['k'] == k
    p = next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'keo')
    assert [x['k'] for x in p['imgs']][0] == k
    assert chu.put(f'{P}/keo', {**p, 'imgs': []}, format='json').status_code == 200
    assert len(Product.objects.get(pk='keo').imgs) == 2
    # xem: phải đăng nhập · 200 / 800
    g = lan.get(f'/api/v1/catalog/img/{k}?s=200')
    assert g.status_code == 200 and g['Content-Type'] == 'image/webp'
    g.close()  # WIN-1: đóng file (Windows không xoá được file đang mở)
    assert APIClient().get(f'/api/v1/catalog/img/{k}').status_code in (401, 403)
    assert lan.get('/api/v1/catalog/img/..%2Fx').status_code == 404
    # xoá: Chủ / Người nhà · file mất · nhật ký
    assert lan.delete(f'{P}/keo/imgs/{k}').status_code == 403
    r = chu.delete(f'{P}/keo/imgs/{k}')
    assert r.status_code == 200 and len(r.json()) == 1 and not os.path.exists(tmp_path / 'sp' / f'{k}-800.webp')
    assert AuditLog.objects.filter(action='img_del', obj='keo').exists() and AuditLog.objects.filter(action='img_add').count() == 2


def test_hang_di_kem(shop):  # noqa: F811
    chu, lan = shop
    L = '/api/v1/catalog/links'
    assert lan.post(L, {'a': 'keo', 'b': 'ong'}, format='json').status_code == 403  # nhân viên chỉ xem
    r = chu.post(L, {'a': 'keo', 'b': 'son5', 'bv': '5L', 'la': 'sơn phủ', 'lb': 'dùng với keo'}, format='json')
    assert r.status_code == 201, r.json()
    lid = r.json()['id']
    assert chu.post(L, {'a': 'son5', 'b': 'keo'}, format='json').status_code == 400  # cặp đã có (chiều ngược)
    assert chu.post(L, {'a': 'keo', 'b': 'keo'}, format='json').status_code == 400
    assert chu.post(L, {'a': 'keo', 'b': 'son5', 'bv': '9L'}, format='json').status_code == 400
    ls = lan.get('/api/v1/catalog').json()['links']  # nhân viên nhận để xem / POS
    assert ls == [{'id': lid, 'a': 'keo', 'av': '', 'b': 'son5', 'bv': '5L', 'la': 'sơn phủ', 'lb': 'dùng với keo'}]
    assert lan.put(f'{L}/{lid}', {'la': 'x'}, format='json').status_code == 403
    r = chu.put(f'{L}/{lid}', {'lb': '  cho keo  '}, format='json')
    assert r.status_code == 200 and r.json()[0]['lb'] == 'cho keo' and r.json()[0]['la'] == 'sơn phủ'
    assert chu.post(L, {'a': 'ong', 'b': 'keo'}, format='json').status_code == 201
    assert len(chu.delete(f'{L}/{lid}').json()) == 1 and AuditLog.objects.filter(action='link_del').exists()
    Product.objects.get(pk='ong').delete()
    assert not ProductLink.objects.exists()  # xoá hàng: liên kết của hàng đó mất theo
