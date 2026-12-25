"""HHU-1 ("đồng ý" 2026-11-28): đổi đơn vị chính khi còn tồn (100g → kg) → quy đổi tồn / vốn / mức tối thiểu / mốc lượng nhỏ, không bắt tồn về 0."""
from catalog.models import Product, StockDoc
from catalog.tests import CATS, KEO, user
from purchase.tests import stock


def test_hhu1_doi_dv_chinh_quy_doi(db):
    chu = user('Chủ', 'chu')
    chu.put('/api/v1/catalog/cats', CATS, format='json')
    p = {**KEO, 'units': [{'n': '100g', 'f': 1}, {'n': 'kg', 'f': 10}], 'saleUnit': '100g', 'buyUnit': 'kg', 'base': 12000, 'min': 20, 'costFix': 10000,
         'small': [{'at': 0.5, 'pct': 10}]}
    assert chu.post('/api/v1/catalog/products', p, format='json').status_code == 201
    Product.objects.filter(pk='keo').update(cost_fix=10000)
    chu.post('/api/v1/inventory/adjust', {'why': 'Tồn đầu', 'lines': [{'pid': 'keo', 'v': 35}]}, format='json')
    q = {**p, 'units': [{'n': 'kg', 'f': 1}, {'n': '100g', 'f': 0.1}], 'saleUnit': 'kg', 'buyUnit': 'kg', 'base': 115000, 'small': []}
    r = chu.put('/api/v1/catalog/products/keo', q, format='json')
    assert r.status_code == 200, r.json()
    x = Product.objects.get(pk='keo')
    assert stock('keo') == 3.5 and x.cost_fix == 100000 and x.min == 2
    assert StockDoc.objects.filter(why__startswith='Đổi đơn vị chính 100g → kg').exists()
    # tên mới hẳn, không có đơn vị cũ, không gửi hệ số → vẫn chặn; gửi baseF → quy đổi
    r = chu.put('/api/v1/catalog/products/keo', {**q, 'units': [{'n': 'bao', 'f': 1}], 'saleUnit': 'bao', 'buyUnit': 'bao'}, format='json')
    assert r.json()['code'] == 'in_use'
    r = chu.put('/api/v1/catalog/products/keo', {**q, 'units': [{'n': 'bao', 'f': 1}], 'saleUnit': 'bao', 'buyUnit': 'bao', 'baseF': 0.5}, format='json')
    assert r.status_code == 200 and stock('keo') == 1.75
