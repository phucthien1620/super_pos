"""QD-1 ("duyệt QD-1 code thẳng" 2026-12-17): cờ rv "hiện quy đổi ngược" ở một đơn vị phụ — không ở đơn vị chính, nhiều thì giữ cái đầu,
nhân viên tạo hàng không bật được. Không migration (units là JSON). Hàng mẫu chỉ là ví dụ."""
from catalog.models import Product
from catalog.test_loai import front, shop  # noqa: F401 (fixture)
from catalog.tests import KEO, user

P = '/api/v1/catalog/products'


def test_rv_mot_don_vi_phu(shop):  # noqa: F811
    chu, _ = shop
    us = [{'n': 'kg', 'f': 1, 'rv': True}, {'n': 'm', 'f': 1.667, 'rv': True}, {'n': 'cuộn', 'f': 50, 'rv': 1}]
    r = chu.put(f'{P}/keo', {**KEO, 'units': us, 'saleUnit': 'kg', 'buyUnit': 'kg'}, format='json')
    assert r.status_code == 200, r.json()
    assert [u.get('rv') for u in front(chu, 'keo')['units']] == [None, True, None]
    # bỏ cờ → mất
    r = chu.put(f'{P}/keo', {**KEO, 'units': [{'n': 'kg', 'f': 1}, {'n': 'm', 'f': 1.667}], 'saleUnit': 'kg', 'buyUnit': 'kg'}, format='json')
    assert r.status_code == 200 and all('rv' not in u for u in Product.objects.get(pk='keo').units)


def test_nhan_vien_khong_bat(shop):  # noqa: F811
    nv = user('NV', 'nv')
    d = {**KEO, 'id': 'xich', 'code': 'XICH-8', 'name': 'Xích 8mm', 'barcode': '', 'units': [{'n': 'kg', 'f': 1}, {'n': 'm', 'f': 1.667, 'rv': True}], 'saleUnit': 'kg', 'buyUnit': 'kg'}
    r = nv.post(P, d, format='json')
    assert r.status_code in (200, 201), r.json()
    assert all('rv' not in u for u in Product.objects.get(code='XICH-8').units)
