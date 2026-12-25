"""UT-1 (DUYỆT WIREFRAME ut-1.html): cờ ưu tiên bán — chỉ Chủ / Người nhà; chọn loại (một hàng); tự gỡ quá hạn; sửa hồ sơ không mất cờ."""
from datetime import timedelta

from django.utils import timezone

from catalog.models import Product
from catalog.test_hh5 import P, shop  # noqa: F401
from catalog.tests import user

U = '/api/v1/catalog/prio'


def _front(c, pid):
    return next(p for p in c.get('/api/v1/catalog').json()['products'] if p['id'] == pid)


def test_co_uu_tien(shop):  # noqa: F811
    chu, lan = shop
    assert lan.post(U, {'ids': ['ong'], 'on': True}, format='json').status_code == 403  # nhân viên chỉ thấy
    today = timezone.localdate()
    r = chu.post(U, {'ids': ['ong'], 'on': True, 'vs': ['21-1.6'], 'why': 'tồn lâu', 'until': (today + timedelta(days=5)).isoformat()}, format='json')
    assert r.status_code == 200, r.json()
    f = _front(lan, 'ong')['prio']  # nhân viên nhận cờ + lời gợi ý
    assert f['vs'] == ['21-1.6'] and f['why'] == 'tồn lâu' and f['by'] == 'Chủ'
    assert chu.post(U, {'ids': ['ong'], 'on': True, 'vs': ['99-9']}, format='json').json()['code'] == 'invalid'
    assert chu.post(U, {'ids': ['ong', 'keo'], 'on': True, 'vs': ['21-1.6']}, format='json').json()['code'] == 'invalid'
    assert chu.post(U, {'ids': ['ong'], 'on': True, 'until': (today - timedelta(days=1)).isoformat()}, format='json').json()['code'] == 'invalid'
    assert chu.post(U, {'ids': ['ong'], 'on': True, 'why': 'x' * 121}, format='json').json()['code'] == 'invalid'
    # sửa hồ sơ (kể cả máy gửi bản gốc cũ không có cờ) → cờ giữ
    p = _front(chu, 'ong')
    b0 = {k: v for k, v in p.items() if k != 'prio'}
    assert chu.put(f'{P}/ong', {**b0, 'name': 'Ống PVC BM', 'base0': b0}, format='json').status_code == 200
    assert Product.objects.get(pk='ong').prio['why'] == 'tồn lâu'
    # nhiều hàng một lần (cả hàng) · Người nhà được
    assert user('Hoa', 'nha').post(U, {'ids': ['ong', 'keo'], 'on': True}, format='json').status_code == 200
    assert 'vs' not in Product.objects.get(pk='ong').prio and Product.objects.get(pk='keo').prio['by'] == 'Hoa'
    # quá ngày tự gỡ → không gửi
    Product.objects.filter(pk='keo').update(prio={'until': (today - timedelta(days=1)).isoformat(), 'by': 'Chủ', 'at': '2026-01-01'})
    assert 'prio' not in _front(chu, 'keo')
    assert chu.post(U, {'ids': ['ong'], 'on': False}, format='json').json()['prio'] is None
    assert 'prio' not in _front(chu, 'ong')
