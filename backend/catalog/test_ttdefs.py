"""Lỗi 2026-11-21: thuộc tính / giá trị tạo ở hộp Hàng mới POS / thêm thành loại / gộp hàng chỉ ghi vào hàng → tab Thuộc tính dùng chung không thấy.
Máy chủ gửi danh sách = đã lưu + thuộc tính / giá trị hàng đang dùng (catalog.services.attr_defs)."""
from catalog.tests import CATS, ONG, user


def test_attr_defs_gop_theo_hang(db):
    chu = user('Chủ', 'chu')
    assert chu.put('/api/v1/catalog/cats', CATS, format='json').status_code == 200
    assert chu.put('/api/v1/catalog/settings/attrDefs', [{'key': 'phi', 'label': 'Ø', 'pre': 'Ø', 'values': ['21']}], format='json').status_code == 200
    assert chu.post('/api/v1/catalog/products', ONG, format='json').status_code == 201
    d = {a['key']: a for a in chu.get('/api/v1/catalog').json()['attrDefs']}
    assert d['phi']['values'] == ['21', '27'] and d['phi']['pre'] == 'Ø'  # giá trị 27 chỉ có ở hàng → hiện
    assert d['day']['label'] == 'Dày' and d['day']['values'] == ['1.6', '1.8']  # thuộc tính chưa có trong danh sách → hiện
    lan = user('Lan', 'nv')
    assert 'day' in {a['key'] for a in lan.get('/api/v1/catalog').json()['attrDefs']}
    # Chủ sửa thuộc tính ở tab (gửi cả danh sách đã gộp) → lưu được
    assert chu.put('/api/v1/catalog/settings/attrDefs', list(d.values()), format='json').status_code == 200
    from catalog.services import setting
    assert {a['key'] for a in setting('attrDefs')} == {'phi', 'day'}
