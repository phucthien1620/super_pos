"""ANH-4: xoay ảnh hàng — xoay thật file 800 + 200, mã mới (file cũ xoá), giữ vị trí, bỏ cách căn, chỉ Chủ / Người nhà, góc sai bị chặn."""
import os

from PIL import Image

from catalog.models import Product
from catalog.pics import _path
from catalog.test_hh7 import P, up
from sales.tests import shop  # noqa: F401 (fixture)


def test_xoay_anh(shop, settings, tmp_path):  # noqa: F811
    settings.MEDIA_ROOT = str(tmp_path)
    chu, lan = shop
    ks = [x['k'] for x in up(chu, 'keo', n=2).json()]
    k = ks[0]
    chu.put(f'{P}/keo/imgs', {'k': k, 'c': {'x': 10, 'y': 20, 'z': 2}}, format='json')
    with Image.open(_path(k, 800)) as im:
        assert im.size == (800, 533)  # ảnh ngang 2400 × 1600
    assert lan.put(f'{P}/keo/imgs', {'k': k, 'r': 90}, format='json').status_code == 403
    assert chu.put(f'{P}/keo/imgs', {'k': k, 'r': 45}, format='json').status_code == 400
    assert chu.put(f'{P}/keo/imgs', {'k': k, 'r': 'a'}, format='json').status_code == 400
    r = chu.put(f'{P}/keo/imgs', {'k': k, 'r': 90}, format='json')
    assert r.status_code == 200
    x = r.json()[0]
    k2 = x['k']
    assert k2 != k and 'c' not in x and r.json()[1]['k'] == ks[1]  # mã mới, giữ vị trí, bỏ căn
    with Image.open(_path(k2, 800)) as a, Image.open(_path(k2, 200)) as b:
        assert a.size == (533, 800) and b.size[1] == 200 and b.size[0] < 200 and not a.info.get('exif')
    assert not os.path.exists(_path(k, 800)) and not os.path.exists(_path(k, 200))
    r = chu.put(f'{P}/keo/imgs', {'k': k2, 'r': -90}, format='json')  # -90 = xoay trái
    with Image.open(_path(r.json()[0]['k'], 800)) as a:
        assert a.size == (800, 533)
    assert Product.objects.get(pk='keo').imgs[0]['k'] == r.json()[0]['k']
    assert chu.put(f'{P}/keo/imgs', {'k': 'khongco', 'r': 90}, format='json').status_code == 400
