"""Lát 0 (DUYỆT WIREFRAME Hàng hoá · Lát 0): xoá / lưu trữ thuộc tính, chặn trùng mã trong SKU, giữ mã cũ khi nâng cấp, nhập Excel theo quy tắc mã mới.
Thuộc tính, hàng là ví dụ."""
from catalog.codes import freeze
from catalog.models import Product
from catalog.tests import CATS, user
from imports.tests import book, up

DEFS = [{'key': 'cs', 'label': 'Công suất', 'values': ['370W', '750W']}, {'key': 'thu', 'label': 'Thử', 'values': ['A']}]
BOM = {'Mã SP': 'BOM', 'Tên hàng': 'Bơm thử', 'Nhóm hàng': 'Sơn', 'ĐV gốc': 'cái', 'Thuộc tính 1': 'Công suất', 'Giá trị 1': '370W', 'Giá lẻ': 100000}


def _chu(db):
    c = user('Chủ', 'chu')
    c.put('/api/v1/catalog/cats', CATS, format='json')
    assert c.put('/api/v1/catalog/settings/attrDefs', DEFS, format='json').status_code == 200
    return c


def test_xoa_chi_khi_chua_dung_va_chan_trung_ma(db):
    c = _chu(db)
    r = up(c, book(c, 'dm', [BOM]))
    c.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    assert Product.objects.filter(code='BOM').exists()
    gone = c.put('/api/v1/catalog/settings/attrDefs', [DEFS[1]], format='json')
    assert gone.status_code == 400 and gone.json()['code'] == 'in_use'  # đang dùng: chỉ lưu trữ
    arch = [{**DEFS[0], 'arch': True}]
    assert c.put('/api/v1/catalog/settings/attrDefs', arch, format='json').status_code == 200  # xoá "Thử" (chưa dùng) + lưu trữ "Công suất"
    clash = c.put('/api/v1/catalog/settings/attrDefs', [{**arch[0], 'values': ['370W', '750W', '370']}], format='json')
    assert clash.status_code == 400 and '370' in clash.json()['message']
    v = {'attrs': [{'key': 'cs', 'label': 'Công suất', 'values': ['5', '5W']}], 'price': {'5': 1, '5W': 1}, 'stock': {}}
    b2 = {'id': 'b2', 'code': 'B2', 'name': 'Bơm cũ', 'cat': 'son', 'units': [{'n': 'cái', 'f': 1}], 'saleUnit': 'cái', 'buyUnit': 'cái', 'variants': v}
    assert c.post('/api/v1/catalog/products', b2, format='json').status_code < 300
    old = c.put('/api/v1/catalog/settings/attrDefs', [{**arch[0], 'values': ['370W', '750W', '5', '5W']}], format='json')
    assert old.status_code == 200, old.json()  # trùng có sẵn ở hàng đang dùng (dữ liệu cũ): vẫn lưu được, giao diện tô để sửa dần
    fixed = [{**arch[0], 'values': ['370W', '750W', '370'], 'codes': {'370': 'X370'}}]
    assert c.put('/api/v1/catalog/settings/attrDefs', fixed, format='json').status_code == 200


def test_nhap_excel_ma_goi_nho_chuan_hoa_va_trung_ma(db):
    c = _chu(db)
    rows = [{**BOM, 'Mã SP': None, 'Tên hàng': 'Bơm chìm 750W', 'Giá trị 1': '750w'},
            {'Tên hàng': 'Bơm chìm 750W loại 2', 'Nhóm hàng': 'Sơn', 'ĐV gốc': 'cái', 'Giá lẻ': 5000},
            {**BOM, 'Mã SP': 'BX', 'Tên hàng': 'Bơm khác', 'Giá trị 1': '370'}]
    r = up(c, book(c, 'dm', rows))
    ok = [x for x in r['rows'] if x['k'] == 'new']
    err = [x for x in r['rows'] if x['k'] == 'err']
    assert len(ok) == 2 and len(err) == 1 and 'trùng mã' in err[0]['err']['m'], r['rows']
    c.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json')
    ps = {p.name: p for p in Product.objects.all()}
    assert ps['Bơm chìm 750W'].code == 'BC750' and ps['Bơm chìm 750W'].attrs[0]['values'] == ['750W']  # 750w → 750W, mã ≤ 8 ký tự thay SP00001
    assert ps['Bơm chìm 750W loại 2'].code == 'BCL750' and all(len(p.code) <= 8 for p in ps.values())


def test_giu_ma_cu_khi_nang_cap():
    defs = [{'key': 'cs', 'values': ['370W', '1.6', 'Inox', 'chưa dùng'], 'codes': {'Inox': 'IN'}}]
    p1 = [{'key': 'cs', 'values': ['370W', '1.6', 'Inox']}]
    p2 = [{'label': 'Riêng', 'values': ['5L']}]
    assert freeze(defs, [p1, p2]) == 2
    assert defs[0]['codes'] == {'Inox': 'IN', '370W': '370W'}  # 1.6 → 16 cả hai quy tắc: không cần giữ; "chưa dùng" theo quy tắc mới
    assert p1[0]['codes'] == defs[0]['codes'] and p2[0]['codes'] == {'5L': '5L'}
