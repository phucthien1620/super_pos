"""Người dùng 2026-11-28: đổi đơn vị gốc chỉ khác hoa / thường (Cái → cái) khi còn tồn: cùng đơn vị, không bắt chỉnh tồn về 0; đổi hẳn (cái → hộp) vẫn chặn."""
from catalog.tests import CATS, KEO, user


def test_doi_dv_goc_chi_khac_hoa_thuong(db):
    chu = user('Chủ', 'chu')
    chu.put('/api/v1/catalog/cats', CATS, format='json')
    p = {**KEO, 'units': [{'n': 'Lon', 'f': 1}], 'saleUnit': 'Lon', 'buyUnit': 'Lon'}
    assert chu.post('/api/v1/catalog/products', p, format='json').status_code == 201
    chu.post('/api/v1/inventory/adjust', {'why': 'Tồn đầu', 'lines': [{'pid': 'keo', 'v': 5}]}, format='json')
    r = chu.put('/api/v1/catalog/products/keo', {**p, 'units': [{'n': 'lon', 'f': 1}], 'saleUnit': 'lon', 'buyUnit': 'lon'}, format='json')
    assert r.status_code == 200, r.json()
    r = chu.put('/api/v1/catalog/products/keo', {**p, 'units': [{'n': 'hộp', 'f': 1}], 'saleUnit': 'hộp', 'buyUnit': 'hộp'}, format='json')
    assert r.json()['code'] == 'in_use'
