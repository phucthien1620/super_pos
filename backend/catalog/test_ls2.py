"""Lỗi 2026-11-29: tem khách lấy sau in khác máy in ở mỗi máy quầy → chọn chung ở Cài đặt › Máy in (shop.lsMay), Chủ / Người nhà đổi."""
from sales.tests import shop  # noqa: F401


def test_ls_may_shared(shop):  # noqa: F811
    chu, lan = shop
    cur = lambda: chu.get('/api/v1/catalog').json()['shop']  # noqa: E731
    s = cur()
    assert lan.put('/api/v1/catalog/settings/shop', {**s, 'lsMay': 'k80'}, format='json').status_code == 403  # nhân viên không đổi
    assert chu.put('/api/v1/catalog/settings/shop', {**s, 'lsMay': 'a4'}, format='json').status_code == 400
    assert chu.put('/api/v1/catalog/settings/shop', {**s, 'lsMay': 'k80'}, format='json').status_code == 200
    assert cur()['lsMay'] == 'k80' and lan.get('/api/v1/catalog').json()['shop']['lsMay'] == 'k80'  # máy nhân viên cũng nhận
