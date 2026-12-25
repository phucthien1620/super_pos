"""TT-1 ("đồng ý", wireframe tt-1.html): tên hiển thị / tên khác nhiều tên của giá trị · chặn tên trùng · Excel nhận mọi tên ·
gộp giá trị trên máy chủ (đổi mã loại mọi chỗ) · Mã SP cũ thành mã cũ."""
from catalog.models import Barcode, Product, Setting, Variant
from catalog.test_hh5 import P, bill, shop, stock  # noqa: F401
from catalog.tests import ONG, user
from django.utils import timezone

from core.models import Draft
from sales.models import InvoiceLine

S = '/api/v1/catalog/settings/attrDefs'
PHI = {'key': 'phi', 'label': 'Đường kính', 'pre': 'Ø', 'values': ['21', '21.0', '27']}


def test_ten_hien_thi_ten_khac(shop):  # noqa: F811
    chu, lan = shop
    ok = chu.put(S, [{**PHI, 'names': {'21': 'Phi 21 (DN15)'}, 'alias': {'21': 'DN15, 1/2"', '27': 'DN20'}}], format='json')
    assert ok.status_code == 200, ok.json()
    bad = lambda v: chu.put(S, [v], format='json').json()  # noqa: E731
    r = bad({**PHI, 'alias': {'21': 'DN15', '27': 'dn 15'}})  # tên khác trùng tên khác của giá trị khác
    assert r['code'] == 'invalid' and 'trùng giữa giá trị 21 và 27' in r['message']
    assert 'trùng' in bad({**PHI, 'names': {'27': 'ø21'}})['message']  # tên hiển thị trùng tên mặc định Ø21
    assert 'tối đa 40' in bad({**PHI, 'names': {'21': 'x' * 41}})['message']
    assert lan.put(S, [PHI], format='json').status_code == 403  # nhân viên chỉ xem
    # Excel thuộc tính: cột Tên hiển thị
    from imports.lists import tt_rows
    r21 = next(r for r in tt_rows() if r.get('val') == '21')
    assert r21['name'] == 'Phi 21 (DN15)' and r21['alias'] == 'DN15, 1/2"'
    # nhập danh mục: ô giá trị ghi tên hiển thị / tên khác → đúng giá trị
    from imports.services import _attr_defs, val_find
    d = _attr_defs()['phi']
    assert val_find(d, 'Phi 21 (DN15)') == '21' and val_find(d, '1/2"') == '21' and val_find(d, 'dn20') == '27' and val_find(d, 'Ø27') == '27'
    assert val_find(d, 'DN99') is None


def test_gop_gia_tri(shop):  # noqa: F811
    chu, lan = shop
    o2 = {**ONG, 'id': 'ong2', 'code': 'PVC-TP', 'name': 'Ống PVC Tiền Phong',
          'variants': {'attrs': [{'key': 'phi', 'label': 'Ø', 'values': ['21.0', '27']}, ONG['variants']['attrs'][1]],
                       'price': {'21.0-1.6': 40000, '27-1.8': 50000}}}
    o3 = {**ONG, 'id': 'ong3', 'code': 'PVC-DA', 'name': 'Ống PVC Đạt Hoà',
          'variants': {'attrs': [{'key': 'phi', 'label': 'Ø', 'values': ['21', '21.0']}, ONG['variants']['attrs'][1]], 'price': {'21-1.6': 1, '21.0-1.6': 2}}}
    for x in (o2, o3):
        assert chu.post(P, x, format='json').status_code == 201
    assert chu.put(S, [{**PHI, 'codes': {'21.0': '210'}, 'alias': {'21.0': 'DN15b'}}], format='json').status_code == 200
    chu.post('/api/v1/inventory/adjust', {'why': 'x', 'lines': [{'pid': 'ong2', 'vid': '21.0-1.6', 'v': 12}]}, format='json')
    r = chu.post('/api/v1/sales/invoices', bill('t1', [{'pid': 'ong2', 'vid': '21.0-1.6', 'unit': 'cây', 'qty': 2, 'total': 80000}], 80000), format='json')
    assert r.status_code == 201, r.json()
    Setting.objects.update_or_create(key='pinned', defaults={'value': [{'id': 'g', 'items': ['v:ong2|21.0-1.6', 'p:keo']}]})
    Draft.objects.create(id='pos-bills-x', kind='pos', title='bill giữ', at=timezone.now(),
                         data={'lines': [{'pid': 'ong2', 'vid': '21.0-1.6', 'qty': 1}, {'pid': 'ong', 'vid': '21-1.6'}]})
    U = '/api/v1/catalog/attrs/phi/merge'
    # hàng có cả 21 và 21.0 → chặn
    r = chu.post(U, {'src': '21.0', 'to': '21', 'backup': False}, format='json').json()
    assert r['code'] == 'in_use' and 'Ống PVC Đạt Hoà' in r['message']
    Product.objects.filter(pk='ong3').delete()
    assert user('Hoa', 'nha').post(U, {'src': '21.0', 'to': '21'}, format='json').status_code == 403  # chỉ Chủ
    j = chu.post(U, {'src': '21.0', 'to': '21', 'backup': False}, format='json').json()
    assert j['products'] == 1 and j['vars'] == 1 and j['docs'] >= 2, j
    v = Variant.objects.get(product_id='ong2', key='21-1.6')
    assert stock('ong2', '21-1.6') == 10 and InvoiceLine.objects.get(inv__uid='t1').variant_id == v.id  # tồn, hoá đơn bám đúng loại
    assert Setting.objects.get(pk='pinned').value[0]['items'] == ['v:ong2|21-1.6', 'p:keo']
    assert Draft.objects.get(pk='pos-bills-x').data['lines'] == [{'pid': 'ong2', 'vid': '21-1.6', 'qty': 1}, {'pid': 'ong', 'vid': '21-1.6'}]
    assert Product.objects.get(pk='ong2').attrs[0]['values'] == ['21', '27']
    d = next(a for a in Setting.objects.get(pk='attrDefs').value if a['key'] == 'phi')
    assert d['values'] == ['21', '27'] and d['alias']['21'] == 'Ø21.0, 21.0, DN15b' and '21.0' not in (d.get('codes') or {})
    assert Barcode.objects.get(code='PVC-TP-210-16').src == 'cu'  # Mã SP cũ (mã 210) → mã cũ, quét vẫn ra
    c = next(p for p in chu.get('/api/v1/catalog').json()['products'] if p['id'] == 'ong2')
    assert '21-1.6' in c['variants']['price'] and any(b['c'] == 'PVC-TP-210-16' and b['k'] == '21-1.6' for b in c['bars'])


def test_doi_ten_trong_ma_giu_ma_cu(shop):  # noqa: F811
    chu, _ = shop
    a = [{**ONG['variants']['attrs'][0], 'codes': {'21': 'D21'}}, ONG['variants']['attrs'][1]]
    r = chu.put(f'{P}/ong', {**ONG, 'variants': {**ONG['variants'], 'attrs': a}}, format='json')
    assert r.status_code == 200, r.json()
    assert Barcode.objects.get(code='PVC-BM-21-16').src == 'cu' and any(b['c'] == 'PVC-BM-21-16' and b['src'] == 'cu' for b in r.json()['bars'])
