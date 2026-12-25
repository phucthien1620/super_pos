"""HHD-1 đợt 2 ("đồng ý" 2026-12-02): hàng "Chưa bán (NCC có)" — chỉ Chủ / Người nhà đặt; không bán; khách hỏi kind n (gộp theo hàng);
Bắt đầu bán (đổi Đang bán) → món khách hỏi "đã thêm" + vào Cần mua."""
from catalog.models import Product
from sales.tests import bill, keo, shop  # noqa: F401 — fixture shop


def test_ncc(shop):  # noqa: F811
    chu, lan = shop
    p = Product.objects.get(pk='keo')
    d = chu.get('/api/v1/catalog').json()
    body = next(x for x in d['products'] if x['id'] == 'keo')
    assert lan.put('/api/v1/catalog/products/keo', {**body, 'st': 'ncc'}, format='json').status_code == 403  # nhân viên không đặt Chưa bán
    assert chu.put('/api/v1/catalog/products/keo', {**body, 'st': 'xyz'}, format='json').status_code == 400
    assert chu.put('/api/v1/catalog/products/keo', {**body, 'st': 'ncc'}, format='json').status_code == 200
    p.refresh_from_db()
    assert p.st == 'ncc'
    assert lan.post('/api/v1/sales/invoices', bill('n1', [keo(1, 24000)], 24000, {'cash': 24000}), format='json').status_code == 400  # không bán
    r1 = lan.post('/api/v1/purchase/asks', {'kind': 'n', 'pid': 'keo', 'phone': '0912 000 111'}, format='json').json()
    lan.post('/api/v1/purchase/asks', {'kind': 'n', 'pid': 'keo'}, format='json')
    rows = chu.get('/api/v1/purchase/asks').json()
    a = next(x for x in rows if x['id'] == r1['row']['id'])
    assert (a['kind'], a['pid'], a['n'], a['st']) == ('n', 'keo', 2, 'mo')
    assert lan.post('/api/v1/purchase/asks', {'kind': 'n', 'pid': 'son5'}, format='json').status_code == 400  # hàng đang bán: không phải kind n
    assert chu.put('/api/v1/catalog/products/keo', {**body, 'st': 'ban'}, format='json').status_code == 200  # Bắt đầu bán
    a = next(x for x in chu.get('/api/v1/purchase/asks').json() if x['id'] == r1['row']['id'])
    assert a['st'] == 'them'
    need = chu.get('/api/v1/purchase').json()['need']
    assert any(x['pid'] == 'keo' and x.get('asks') == 2 for x in need)
