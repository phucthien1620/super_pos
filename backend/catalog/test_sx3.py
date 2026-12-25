"""SX-2 ("đồng ý", wireframe sx-2.html): mỗi mẻ (cb.mb) · đếm trộn tại chỗ (trộn thêm kèm HĐ) 7 / 30 ngày · nhân viên + Ẩn nhận số bộ sẵn (nr)."""
from decimal import Decimal

from catalog.models import Product
from catalog.test_hh5 import P, bill, shop, stock  # noqa: F401
from catalog.test_sx1 import HBC, MA

T = '/api/v1/catalog/tron'


def test_moi_me_va_tron_tai_cho(shop):  # noqa: F811
    chu, lan = shop
    assert chu.post(P, {**HBC, 'min': 3, 'cb': {**HBC['cb'], 'mb': 5}}, format='json').status_code == 201
    assert chu.post(P, MA, format='json').status_code == 201
    h = Product.objects.get(pk='hbc')
    assert h.cb['mb'] == 5 and h.min == 3
    assert 'Mỗi mẻ' in chu.put(f'{P}/hbc', {**HBC, 'cb': {**HBC['cb'], 'mb': -1}}, format='json').json()['message']
    assert chu.put(f'{P}/hbc', {**HBC, 'min': 3}, format='json').status_code == 200 and Product.objects.get(pk='hbc').cb['mb'] == 5  # không gửi mb → giữ
    assert lan.get(T).json() == {}
    # bán 2 Món A khi hỗn hợp 0 → trộn thêm 2 kèm HĐ (nhân viên) → đếm 1 lần trộn tại chỗ
    ln = {'pid': 'ma', 'vid': None, 'unit': 'bộ', 'qty': 2, 'total': 170000, 'mkk': {'id': 'hbc', 'n': 2}}
    assert lan.post('/api/v1/sales/invoices', bill('t1', [ln], 170000), format='json').status_code == 201
    chu.post('/api/v1/catalog/products/hbc/pack', {'mode': 'd', 'n': 1}, format='json')  # trộn tay ở Hàng hoá: không tính
    assert chu.get(T).json() == {'hbc': [1, 1]} and stock('hbc') == Decimal(1)
    # nhân viên + Ẩn: n (tính cả phần trộn thêm được) và nr (chỉ hỗn hợp đã có: 1 kg → 1 bộ)
    chu.put(f'{P}/ma', {**MA, 'cb': {**MA['cb'], 'show': 'an'}}, format='json')
    c = next(p for p in lan.get('/api/v1/catalog').json()['products'] if p['id'] == 'ma')['cb']
    assert c['nr'] == 1 and c['n'] > c['nr']
