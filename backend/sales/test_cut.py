"""Bước 7d · đoạn dở cắt lẻ ở máy chủ (G4 / G5): áp đúng kế hoạch POS gửi; đoạn đã đổi → 409 kèm danh sách mới; cuộn nguyên suy từ tồn."""
from catalog.tests import KEO
from quotes.tests import tok
from sales.tests import shop  # noqa: F401 — fixture shop

DAY = {**KEO, 'id': 'day', 'code': 'DAY-2.5', 'name': 'Dây điện 2.5', 'barcode': '', 'base': 10000, 'floor': 0, 'gp': {},
       'units': [{'n': 'm', 'f': 1}], 'saleUnit': 'm', 'buyUnit': 'm', 'cut': {'roll': 100, 'keep': 1}}


def sell(c, uid, m, plan):
    b = {'uid': uid, 'cid': 'walk', 'group': 'Lẻ', 'lines': [{'pid': 'day', 'vid': None, 'unit': 'm', 'qty': m, 'total': m * 10000, 'cut': {'q': m, **plan}}],
         'need': m * 10000, 'pay': {'cash': m * 10000}, 'discount': {'type': 'vnd', 'val': 0}}
    return c.post('/api/v1/sales/invoices', b, format='json')


def cut(c):
    return next(p for p in c.get('/api/v1/catalog').json()['products'] if p['id'] == 'day')['cut']


def test_cut_plan_server(shop):  # noqa: F811
    chu, lan = shop
    assert chu.post('/api/v1/catalog/products', DAY, format='json').status_code == 201
    chu.post('/api/v1/inventory/adjust', {'why': 'Tồn đầu', 'lines': [{'pid': 'day', 'v': 250.5}]}, format='json')
    assert cut(lan) == {'roll': 100, 'keep': 1, 'rem': [{'id': '#R-ĐK', 'len': 50.5}], 'rolls': 2}  # G5: phần lẻ tồn = 1 đoạn
    assert sell(lan, 'a', 10, {'mode': 'rem', 'src': '#R-ĐK'}).status_code == 201
    r = sell(lan, 'b', 45, {'mode': 'rem', 'src': '#R-ĐK'})  # máy khác vừa cắt: đoạn chỉ còn 40,5 m
    assert r.status_code == 409 and r.json()['details']['rem'] == [{'id': '#R-ĐK', 'len': 40.5}]
    j = sell(lan, 'c', 30, {'mode': 'roll', 'n': 1}).json()
    assert j['cut']['day']['rolls'] == 1 and j['cut']['day']['rem'] == [{'id': '#R-ĐK', 'len': 40.5}, {'id': '#R-0001', 'len': 70.0}]
    j = sell(lan, 'd', 130, {'mode': 'split', 'n': 1, 'src': '#R-0001'}).json()  # 1 cuộn nguyên + 30 m cắt từ #R-0001
    assert j['cut']['day'] == {'roll': 100, 'keep': 1, 'rem': [{'id': '#R-ĐK', 'len': 40.5}, {'id': '#R-0001', 'len': 40.0}], 'rolls': 0}
    assert j['stock'] == [{'pid': 'day', 'vid': None, 'v': 80.5}]
    assert sell(lan, 'e', 5, {'mode': 'roll', 'n': 1}).status_code == 409  # hết cuộn nguyên
    assert sell(lan, 'f', 5, {'mode': 'none'}).status_code == 400
    assert sell(lan, 'g', 50, {'mode': 'join', 'use': [{'id': '#R-ĐK', 't': 40.5}, {'id': '#R-0001', 't': 9.5}]}).status_code == 201
    # sửa hồ sơ hàng không xoá danh sách đoạn dở
    assert chu.put('/api/v1/catalog/products/day', {**DAY, 'cut': {'roll': 100, 'keep': 2, 'rem': []}}, format='json').status_code == 200
    assert cut(chu)['rem'] == [{'id': '#R-0001', 'len': 30.5}] and cut(chu)['keep'] == 2
    # đoạn dư tìm thấy trên kệ: cộng tồn → nhân viên ngoài cần mã duyệt
    assert lan.post('/api/v1/inventory/rem', {'pid': 'day', 'len': 2.5}, format='json').status_code == 403
    j = lan.post('/api/v1/inventory/rem', {'pid': 'day', 'len': 2.5, 'appr': tok(lan, 'Tạo đoạn dở')}, format='json').json()
    assert j['id'] == '#R-0002' and j['stock'][0]['v'] == 33 and j['cut']['day']['rolls'] == 0
    # trả 3 m về kho = đoạn dở mới
    r = {'hd': 'HD000001', 'rows': [{'i': 0, 'qty': 3, 'refund': 30000}], 'back': 'kho', 'how': 'Tiền mặt'}
    r = lan.post('/api/v1/sales/returns', r, format='json').json()
    assert r['cut']['day']['rem'][-1] == {'id': '#R-0003', 'len': 3.0}


def test_cut_don_vi_goc(shop):  # noqa: F811
    """CL-A: hàng cắt lẻ / lượng nhỏ: đơn vị gốc phải là đơn vị nhỏ nhất · bán theo cuộn: kế hoạch cắt tính theo mét · còn tồn không đổi đơn vị gốc."""
    chu, lan = shop
    kg = {**DAY, 'units': [{'n': 'kg', 'f': 1}, {'n': 'm', 'f': 0.2}], 'saleUnit': 'm', 'buyUnit': 'kg'}
    r = chu.post('/api/v1/catalog/products', kg, format='json')
    assert r.status_code == 400 and 'đơn vị đầu tiên' in r.json()['message']
    nho = {**kg, 'cut': None, 'small': [{'at': 0.5, 'pct': 0}]}
    assert chu.post('/api/v1/catalog/products', nho, format='json').status_code == 400
    cu = {**DAY, 'units': [{'n': 'm', 'f': 1}, {'n': 'cuộn', 'f': 100}]}
    assert chu.post('/api/v1/catalog/products', cu, format='json').status_code == 201
    chu.post('/api/v1/inventory/adjust', {'why': 'Tồn đầu', 'lines': [{'pid': 'day', 'v': 200}]}, format='json')
    b = {'uid': 'cu1', 'cid': 'walk', 'group': 'Lẻ', 'lines': [{'pid': 'day', 'vid': None, 'unit': 'cuộn', 'qty': 1, 'total': 1000000,
                                                          'cut': {'q': 100, 'mode': 'roll', 'n': 1}}],
         'need': 1000000, 'pay': {'cash': 1000000}, 'discount': {'type': 'vnd', 'val': 0}}
    j = lan.post('/api/v1/sales/invoices', b, format='json').json()
    assert j['cut']['day']['rolls'] == 1 and j['stock'][0]['v'] == 100
    r = chu.put('/api/v1/catalog/products/day', {**cu, 'units': [{'n': 'cuộn', 'f': 1}], 'saleUnit': 'cuộn', 'buyUnit': 'cuộn', 'cut': None}, format='json')
    assert r.status_code == 400 and r.json()['code'] == 'in_use'


def test_cl2_doan_do(shop):  # noqa: F811
    """CL-2: tạo hàng khai đoạn dở có sẵn (máy chủ cấp mã) · Sửa đoạn dở: chênh tồn cần lý do → phiếu chỉnh tồn · danh sách đã đổi → 409 · nhân viên 403."""
    chu, lan = shop
    r = chu.post('/api/v1/catalog/products', {**DAY, 'cut': {'roll': 100, 'keep': 1, 'init': [12.5, 100]}}, format='json')
    assert r.status_code == 400 and 'cuộn nguyên' in r.json()['message']
    assert chu.post('/api/v1/catalog/products', {**DAY, 'cut': {'roll': 100, 'keep': 1, 'init': [12.5, 3, 0.8]}}, format='json').status_code == 201
    chu.post('/api/v1/inventory/adjust', {'why': 'Tồn khi tạo hàng', 'lines': [{'pid': 'day', 'v': 316.3}]}, format='json')
    c = cut(chu)
    assert [x['len'] for x in c['rem']] == [12.5, 3, 0.8] and all(x['id'].startswith('#R-') for x in c['rem']) and c['rolls'] == 3
    a, b, z = (x['id'] for x in c['rem'])
    body = {'pid': 'day', 'rolls': 3, 'rem': [{'id': a, 'len': 10}, {'id': z, 'len': 0.8}, {'len': 2}]}
    assert lan.post('/api/v1/inventory/rem-set', {**body, 'why': 'x'}, format='json').status_code == 403
    r = chu.post('/api/v1/inventory/rem-set', body, format='json')
    assert r.status_code == 400 and r.json()['details']['field'] == 'why'
    j = chu.post('/api/v1/inventory/rem-set', {**body, 'why': 'Kiểm kê lệch'}, format='json').json()
    assert j['no'] and j['stock'][0]['v'] == 312.8 and [x['len'] for x in j['cut']['day']['rem']] == [10, 0.8, 2] and j['cut']['day']['rolls'] == 3
    assert j['cut']['day']['rem'][0]['id'] == a and j['cut']['day']['rem'][2]['id'] not in (a, b, z)
    rem = [{'id': a, 'len': 6}, {'id': z, 'len': 4.8}, {'id': j['cut']['day']['rem'][2]['id'], 'len': 2}]
    j = chu.post('/api/v1/inventory/rem-set', {'pid': 'day', 'rolls': 3, 'rem': rem}, format='json').json()
    assert j['no'] == '' and j['stock'][0]['v'] == 312.8  # đo lại, tổng không đổi → không ra phiếu
    r = chu.post('/api/v1/inventory/rem-set', {'pid': 'day', 'rolls': 3, 'rem': [{'id': b, 'len': 3}], 'why': 'x'}, format='json')
    assert r.status_code == 409  # #b đã bị bỏ
