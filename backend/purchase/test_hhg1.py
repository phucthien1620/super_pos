"""HHG-1 W3 ("đồng ý" 2026-12-05): trạng thái riêng từng loại — Ngừng bán / Chưa bán (NCC có); loại Chưa bán không cần giá, chỉ Chủ / Người nhà đặt,
ghi khách hỏi theo loại, "đã thêm" khi loại đó thành Đang bán; kiểm kho bỏ loại Chưa bán."""
import copy

from catalog.models import Variant
from catalog.test_hh5 import P, shop  # noqa: F401 (fixture)
from catalog.tests import ONG

A = '/api/v1/purchase/asks'


def _ong(st27, price27=52000):
    o = copy.deepcopy(ONG)
    o['variants']['price']['27-1.8'] = price27
    o['variants'].setdefault('ov', {})['27-1.8'] = {'st': st27} if st27 else {}
    return o


def test_trang_thai_loai(shop):  # noqa: F811
    chu, lan = shop
    assert chu.put(f'{P}/ong', _ong('bad'), format='json').status_code == 400
    assert lan.put(f'{P}/ong', _ong('ncc', 0), format='json').status_code == 403  # nhân viên ngoài không đặt Chưa bán
    assert chu.put(f'{P}/ong', _ong('ncc', 0), format='json').status_code == 200  # loại Chưa bán: không cần giá
    assert Variant.objects.get(product_id='ong', key='27-1.8').ov['st'] == 'ncc'
    assert chu.put(f'{P}/ong', _ong('ngung'), format='json').status_code == 200
    assert chu.put(f'{P}/ong', _ong(None, 0), format='json').status_code == 400  # Đang bán vẫn bắt buộc giá


def test_khach_hoi_loai_chua_ban(shop):  # noqa: F811
    chu, _ = shop
    chu.put(f'{P}/ong', _ong('ncc', 0), format='json')
    assert chu.post(A, {'kind': 'n', 'pid': 'ong', 'vk': '21-1.6'}, format='json').status_code == 400  # loại đang bán
    r = chu.post(A, {'kind': 'n', 'pid': 'ong', 'vk': '27-1.8'}, format='json')
    assert r.status_code in (200, 201)
    row = lambda: next(x for x in chu.get(A).json() if x['kind'] == 'n')  # noqa: E731
    assert row()['st'] == 'mo'
    chu.put(f'{P}/ong', _ong(None), format='json')  # Bắt đầu bán loại đó
    assert row()['st'] == 'them'
