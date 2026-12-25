"""ANH-3: căn ảnh hàng (tâm + phóng / hiện trọn ảnh) — không đổi file, chỉ Chủ / Người nhà, giá trị ngoài khoảng bị kẹp, căn giữa = bỏ."""
from catalog.models import Product
from catalog.test_hh7 import P, up
from sales.tests import shop  # noqa: F401 (fixture)


def test_can_anh(shop, settings, tmp_path):  # noqa: F811
    settings.MEDIA_ROOT = str(tmp_path)
    chu, lan = shop
    k = up(chu, 'keo').json()[0]['k']
    assert lan.put(f'{P}/keo/imgs', {'k': k, 'c': {'x': 10, 'y': 20, 'z': 2}}, format='json').status_code == 403
    r = chu.put(f'{P}/keo/imgs', {'k': k, 'c': {'x': -5, 'y': 20, 'z': 9}}, format='json')
    assert r.status_code == 200 and r.json()[0]['c'] == {'x': 0.0, 'y': 20.0, 'z': 3.0}
    r = chu.put(f'{P}/keo/imgs', {'k': k, 'c': {'t': 1}}, format='json')
    assert r.json()[0]['c']['t'] == 1
    assert chu.put(f'{P}/keo/imgs', {'k': k, 'c': {'x': 'a'}}, format='json').status_code == 400
    chu.put(f'{P}/keo/imgs', {'k': k, 'c': {'x': 50, 'y': 50, 'z': 1}}, format='json')
    assert 'c' not in Product.objects.get(pk='keo').imgs[0]  # căn giữa = bỏ
    assert chu.put(f'{P}/keo/imgs', {'k': 'khongco', 'c': {'t': 1}}, format='json').status_code == 400
