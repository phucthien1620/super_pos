"""DV-3 ("đồng ý DV-3C1…C4"): ảnh nén lại + bỏ EXIF, chặn không phải ảnh / quá 6 · xem phải đăng nhập, ảnh ẩn chỉ Chủ / Người nhà ·
Giữ ảnh · trả khách: có phiếu / nhận hộ / không mang phiếu (đủ SĐT, tên, ảnh, nhân viên cần PIN) · tự xoá theo mốc (trả / hết hạn giữ hàng / người nhận) ·
thời hạn + dung lượng."""
import io
import os
from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from core.auth import appr_token
from core.models import User
from svc import photo
from svc.models import ScItem, ScLog, ScPhoto

S = '/api/v1/svc/sc'


def jpg(w=3000, h=2000):
    im, ex = Image.new('RGB', (w, h), (200, 30, 30)), Image.Exif()
    ex[0x010F] = 'MayChupThu'  # Make — phải mất sau khi máy chủ nén lại
    buf = io.BytesIO()
    im.save(buf, 'JPEG', exif=ex)
    return SimpleUploadedFile('a.jpg', buf.getvalue(), 'image/jpeg')


def up(c, no, n=1, **kw):
    return c.post(f'{S}/{no}/photo', {'files': [jpg() for _ in range(n)], **kw}, format='multipart')


def test_anh_va_nguoi_nhan(shop, settings, tmp_path):  # noqa: F811
    settings.MEDIA_ROOT = str(tmp_path)
    chu, lan = shop
    hen = (timezone.localdate() + timedelta(days=1)).isoformat()
    its = [{'name': 'Máy khoan', 'kind': 'sc', 'tt': 'Trầy'}, {'name': 'Quạt', 'kind': 'sc', 'tt': 'Cũ'}]
    s = chu.post(S, {'name': 'Chị Mai', 'phone': '0912 555 777', 'hen': hen, 'items': its}, format='json').json()
    no = s['no']
    # ảnh: nén ≤ 1600px, bỏ EXIF; không phải ảnh / quá 6 bị chặn
    r = up(lan, no, 2, i=0, kind='tt')
    assert r.status_code == 201, r.json()
    p = ScPhoto.objects.get(pk=r.json()[0]['id'])
    with Image.open(os.path.join(settings.MEDIA_ROOT, p.f)) as im:  # WIN-1: đóng file (Windows không xoá được file đang mở)
        assert max(im.size) == 1600 and not im.getexif() and p.st == 'nhan'
    bad = lan.post(f'{S}/{no}/photo', {'i': 0, 'files': [SimpleUploadedFile('x.jpg', b'khong phai anh', 'image/jpeg')]}, format='multipart')
    assert bad.status_code == 400 and 'không phải ảnh' in bad.json()['message']
    assert up(lan, no, 5, i=0).status_code == 400 and up(lan, no, 4, i=0).status_code == 201  # tối đa 6
    # xem: phải đăng nhập; ảnh ẩn: nhân viên 404, Chủ xem được; nhân viên không ẩn được
    pid = p.id
    assert APIClient().get(f'/api/v1/svc/photo/{pid}').status_code == 401
    g = lan.get(f'/api/v1/svc/photo/{pid}')
    assert g.status_code == 200 and g['Content-Type'] == 'image/jpeg'
    g.close()
    assert lan.post(f'/api/v1/svc/photo/{pid}', {'hid': True}, format='json').status_code == 403
    assert chu.post(f'/api/v1/svc/photo/{pid}', {'hid': True}, format='json').json()['photos'][0]['hid']
    g = chu.get(f'/api/v1/svc/photo/{pid}')
    assert lan.get(f'/api/v1/svc/photo/{pid}').status_code == 404 and g.status_code == 200
    g.close()
    # Giữ ảnh: chỉ Chủ / Người nhà
    assert lan.post(f'{S}/{no}/keep', {'i': 1, 'keep': True}, format='json').status_code == 403
    # món 0 trả: không mang phiếu · món 1 chờ trả (không sửa được) đến hết hạn giữ hàng
    for i in (0, 1):
        lan.post(f'{S}/{no}/step', {'i': i, 'a': 'kiem'}, format='json')
        lan.post(f'{S}/{no}/step', {'i': i, 'a': 'kh'}, format='json')
    T = lambda rv: lan.post(f'{S}/{no}/tra', {'items': [0], 'scans': {'0': 'q'}, 'recv': rv}, format='json')  # noqa: E731
    assert 'Chọn người nhận' in T({}).json()['message']
    assert 'không khớp' in T({'k': 'co', 'scan': 'SC999999'}).json()['message']
    assert 'Nhận hộ' in T({'k': 'ho', 'scan': no, 'name': 'Anh Tư'}).json()['message']
    assert 'SĐT không khớp' in T({'k': 'khong', 'phone': '0912555000', 'name': 'Chị Mai'}).json()['message']
    assert 'Chụp giấy xác nhận' in T({'k': 'khong', 'phone': '0912555777', 'name': 'Chị Mai'}).json()['message']
    nn = up(lan, no, 1, kind='xn').json()[0]['id']
    assert T({'k': 'khong', 'phone': '912 555 777', 'name': 'Chị Mai', 'photos': [nn]}).json()['code'] == 'need_approval'  # nhân viên: PIN
    tok = appr_token(User.objects.get(name='Chủ'), User.objects.get(name='Lan'))
    j = T({'k': 'khong', 'phone': '+84 912 555 777', 'name': 'Chị Mai', 'photos': [nn], 'call': True, 'appr': tok}).json()
    assert j['items'][0]['st'] == 'tra'
    lg = ScLog.objects.filter(sc__no=no, ev='tra').last().txt
    assert 'giấy xác nhận đã ký (1 ảnh) · chưa gửi Zalo · đã gọi xác nhận chủ phiếu · Chủ duyệt PIN' in lg
    # tự xoá: món 0 trả hôm nay → +90 ngày · món 1 chờ trả → hết hạn giữ hàng (báo xong + 90 + 15) + 90 · người nhận +30 · Giữ ảnh thì không
    t = timezone.localdate()
    assert j['due'] == {'0': (t + timedelta(days=90)).isoformat(), '1': (t + timedelta(days=195)).isoformat()}
    up(lan, no, 1, i=1)
    assert photo.purge(t + timedelta(days=29), force=True) == 0
    assert not ScPhoto.objects.get(pk=nn).gone  # giấy xác nhận giữ 180 ngày
    assert photo.purge(t + timedelta(days=90), force=True) == 6 and not os.path.exists(os.path.join(settings.MEDIA_ROOT, p.f))
    assert chu.get(f'/api/v1/svc/photo/{pid}').status_code == 404  # đã tự xoá
    chu.post(f'{S}/{no}/keep', {'i': 1, 'keep': True}, format='json')
    assert photo.purge(t + timedelta(days=400), force=True) == 1 and ScItem.objects.get(sc__no=no, i=1).keep  # Giữ ảnh: chỉ giấy xác nhận hết hạn
    chu.post(f'{S}/{no}/keep', {'i': 1, 'keep': False}, format='json')
    assert photo.purge(t + timedelta(days=400), force=True) == 1
    assert ScPhoto.objects.get(pk=nn).gone  # giấy xác nhận: hết 180 ngày
    assert ScLog.objects.filter(sc__no=no, ev='anh', txt__startswith='tự xoá').count() == 3
    # thời hạn + dung lượng
    assert lan.put('/api/v1/svc/photo-cfg', {'tt': 60, 'nn': 30}, format='json').status_code == 403
    assert chu.put('/api/v1/svc/photo-cfg', {'tt': 10, 'nn': 30}, format='json').status_code == 400
    st = chu.put('/api/v1/svc/photo-cfg', {'tt': 180, 'nn': 7}, format='json').json()
    assert st['cfg'] == {'tt': 180, 'nn': 7, 'xn': 180} and st['n'] == 0 and st['free'] > 0
    up(lan, no, 1, i=0)
    assert lan.get('/api/v1/svc/photo-cfg').json()['n'] == 1  # ảnh mới (món đã trả hôm nay: còn 180 ngày)
