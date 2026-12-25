"""NG-1 nguồn hàng: mã lô L + số phiếu + yymmdd · tra theo mã lô / HĐ bán (nhập trước bán trước) · nhân viên không thấy giá nhập · tem lấy lô gần nhất."""
from django.utils import timezone

from purchase.tests import KEO_L, draft, shop  # noqa: F401
from sales.tests import TUNG

S = '/api/v1/purchase/src'


def test_ng1_lo_hd_quyen(shop):  # noqa: F811
    chu, lan, sid = shop
    sid2 = chu.post('/api/v1/purchase/suppliers', {'name': 'Cửa hàng Ba Hưng'}, format='json').data['id']
    assert chu.post('/api/v1/purchase/receipts', draft('n1', sid, [KEO_L]), format='json').data['no'] == 'PN000001'  # 1 thùng = 24 lon
    assert chu.post('/api/v1/purchase/receipts', draft('n2', sid2, [{**KEO_L, 'price': 500000}]), format='json').data['no'] == 'PN000002'
    chu.post('/api/v1/sales/customers', TUNG, format='json')
    b = {'cid': 'c1', 'group': 'Lẻ', 'pay': {'cash': 0}, 'discount': {'type': 'vnd', 'val': 0}}
    h1 = chu.post('/api/v1/sales/invoices', {**b, 'uid': 'h1', 'lines': [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 30, 'total': 720000}], 'need': 720000, 'pay': {'cash': 720000}}, format='json')
    h2 = chu.post('/api/v1/sales/invoices', {**b, 'uid': 'h2', 'lines': [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'total': 48000}], 'need': 48000, 'pay': {'cash': 48000}}, format='json')
    assert h1.status_code == 201 and h2.status_code == 201, (h1.data, h2.data)
    yy = timezone.localtime().strftime('%y%m%d')
    r = chu.get(S, {'pid': 'keo'}).json()
    assert [(x['no'], x['lot'], x['sup'], x['qty']) for x in r['rows']] == [('PN000002', 'L0002·' + yy, 'Cửa hàng Ba Hưng', 24), ('PN000001', 'L0001·' + yy, 'Bình Minh đại lý', 24)]
    assert r['rows'][0]['price'] == 500000
    # mã lô (gõ tắt / đủ / phiếu không có món)
    for q in ('L0001', 'l1', 'L0001·' + yy):
        h = chu.get(S, {'pid': 'keo', 'q': q}).json()['hit']
        assert h['how'] == 'lot' and h['no'] == 'PN000001' and h['sup'] == 'Bình Minh đại lý', q
    assert 'không có món này' in chu.get(S, {'pid': 'ong', 'vid': '21-1.6', 'q': 'L0001'}).json()['err']
    assert 'Không có phiếu nhập' in chu.get(S, {'pid': 'keo', 'q': 'L0099'}).json()['err']
    # HĐ bán: nhập trước bán trước — HĐ 1 (30 lon, bắt đầu từ lon 1) → PN000001; HĐ 2 (lon 31–32) → PN000002, khả năng khác PN000001
    n1, n2 = h1.data['no'], h2.data['no']
    a = chu.get(S, {'pid': 'keo', 'q': n1}).json()['hit']
    assert a['how'] == 'hd' and a['no'] == 'PN000001' and a['sold']['no'] == n1
    c = chu.get(S, {'pid': 'keo', 'q': n2.lower()}).json()['hit']
    assert c['no'] == 'PN000002' and c['alt']['no'] == 'PN000001'
    # nhân viên ngoài: thấy NCC, không có giá nhập
    x = lan.get(S, {'pid': 'keo', 'q': 'L0002'}).json()
    assert x['hit']['sup'] == 'Cửa hàng Ba Hưng' and 'price' not in x['hit'] and all('price' not in y for y in x['rows'])
    # tem: lô gần nhất
    assert chu.get(S + '/last', {'ids': 'keo|,ong|21-1.6'}).json() == {'keo|': 'L0002·' + yy}
    # C: tiếp nhận sửa chữa — ô Nguồn trống + HĐ → máy đoán (hd); gõ mã lô → theo tem (lot); lưu cùng món
    it = {'hd': n1, 'hdi': 0, 'kind': 'sc', 'tt': 'Lon móp', 'loi': 'Keo vón'}
    base = {'name': 'Anh Tùng', 'phone': '0903000412', 'cid': 'c1', 'hen': '2099-01-01'}
    s = chu.post('/api/v1/svc/sc', {**base, 'items': [it, {**it, 'ng': {'how': 'lot', 'q': 'L0002'}}]}, format='json')
    assert s.status_code == 201, s.json()
    g = [x['ng'] for x in s.json()['items']]
    assert (g[0]['how'], g[0]['no'], g[0]['sup']) == ('hd', 'PN000001', 'Bình Minh đại lý') and (g[1]['how'], g[1]['no']) == ('lot', 'PN000002'), g
