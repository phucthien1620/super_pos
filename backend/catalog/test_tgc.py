"""TGC-1 ("đồng ý" 2026-11-24): danh mục gửi Chủ / Người nhà mốc mới nhất từng hàng / loại — tA[key] = [giá lẻ đổi, giá bán đổi (gồm giá nhóm)],
cA[key] = [vốn đổi, nguồn]; báo giá NCC không tính là đổi giá; nhân viên không có mốc."""
from catalog.models import PriceLog
from catalog.tests import KEO
from purchase.tests import shop  # noqa: F401 (fixture)

P = '/api/v1/catalog/products/keo'


def _keo(c):
    return next(p for p in c.get('/api/v1/catalog').json()['products'] if p['id'] == 'keo')


def test_moc_gia_von(shop):  # noqa: F811
    chu, lan, _ = shop
    assert chu.put(P, {**KEO, 'base': 26000, 'costFix': 21000, 'costMode': 'cd'}, format='json').status_code == 200
    k = _keo(chu)
    le, ban = k['tA']['']
    assert le and ban >= le
    assert k['cA'][''][1] == 'Sửa tay' and k['cA'][''][0]
    # chỉ đổi giá nhóm → mốc giá bán đổi mới hơn, giá lẻ giữ
    assert chu.put(P, {**KEO, 'base': 26000, 'costFix': 21000, 'costMode': 'cd', 'gp': {'Thợ': {'p': 25000}}}, format='json').status_code == 200
    k2 = _keo(chu)
    assert k2['tA'][''][0] == le and k2['tA'][''][1] > le
    assert PriceLog.objects.filter(product_id='keo', what='giá nhóm / đơn vị').exists()
    assert 'tA' not in _keo(lan) and 'cA' not in _keo(lan)  # nhân viên: không có mốc giá / vốn
