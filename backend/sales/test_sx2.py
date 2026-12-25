"""SX-1 đợt 2 ("làm đợt 2 SX-1", wireframe sx-1.html W4): Món H = đoạn M (hàng cắt lẻ) + N — dòng kcut áp đúng đoạn quầy chọn, độ dài sửa mỗi lần (kq),
đoạn đổi → 409; trả H: đoạn M về đoạn dở mới; Ẩn: nhân viên vẫn thấy thành phần cắt (j)."""
from catalog.tests import KEO
from sales.test_cut import DAY, cut
from sales.tests import shop  # noqa: F401

MH = {**KEO, 'id': 'mh', 'code': 'MH', 'name': 'Món H', 'barcode': '', 'base': 150000, 'floor': 0, 'gp': {}, 'units': [{'n': 'bộ', 'f': 1}],
      'saleUnit': 'bộ', 'buyUnit': 'bộ',
      'cb': {'pack': False, 'items': [{'pid': 'keo', 'vid': '', 'unit': 'lon', 'q': 1}, {'pid': 'day', 'vid': '', 'unit': 'm', 'q': 1.5}]}}


def sell(c, uid, kq, kcut, qty=1):
    ln = {'pid': 'mh', 'vid': None, 'unit': 'bộ', 'qty': qty, 'total': 150000 * qty, 'kcut': kcut, **({'kq': kq} if kq else {})}
    return c.post('/api/v1/sales/invoices', {'uid': uid, 'cid': 'walk', 'group': 'Lẻ', 'lines': [ln], 'need': 150000 * qty, 'pay': {'cash': 150000 * qty},
                                              'discount': {'type': 'vnd', 'val': 0}}, format='json')


def test_mon_h_doan_cat(shop):  # noqa: F811
    chu, lan = shop
    assert chu.post('/api/v1/catalog/products', DAY, format='json').status_code == 201
    chu.post('/api/v1/inventory/adjust', {'why': 'Tồn đầu', 'lines': [{'pid': 'day', 'v': 101.8}]}, format='json')  # 1 cuộn + đoạn 1,8 m
    assert chu.post('/api/v1/catalog/products', MH, format='json').status_code == 201
    # tận dụng đoạn lẻ: gõ độ dài thật 1,8 m (≤ đoạn) — cắt hết đoạn #R-ĐK
    r = sell(lan, 'h1', [None, 1.8], {'1': {'mode': 'rem', 'q': 1.8, 'src': '#R-ĐK'}})
    assert r.status_code == 201, r.json()
    assert cut(lan)['rem'] == [] and cut(lan)['rolls'] == 1
    # theo công thức 1,5 m từ cuộn mới → dư 98,5 thành đoạn dở
    assert sell(lan, 'h2', None, {'1': {'mode': 'roll', 'q': 1.5, 'n': 1}}).status_code == 201
    assert cut(lan)['rem'] == [{'id': '#R-0001', 'len': 98.5}] and cut(lan)['rolls'] == 0
    r = sell(lan, 'h3', None, {'1': {'mode': 'rem', 'q': 1.5, 'src': '#R-ĐK'}})  # đoạn đã hết → chọn lại
    assert r.status_code == 409 and r.json()['code'] == 'cut_changed'
    assert sell(lan, 'h4', None, {'0': {'mode': 'rem', 'q': 1}}).json()['message'].endswith('không phải hàng cắt lẻ')
    assert sell(lan, 'h5', None, {'1': {'mode': 'rem', 'q': 2, 'src': '#R-0001'}}).status_code == 400  # số mét không khớp 1,5
    # trả Món H (HĐ h1): đoạn 1,8 m về đoạn dở mới
    rb = {'hd': 'HD000001', 'rows': [{'i': 0, 'qty': 1, 'refund': 150000}], 'back': 'kho', 'how': 'Tiền mặt'}
    assert lan.post('/api/v1/sales/returns', rb, format='json').status_code in (200, 201)
    assert [x['len'] for x in cut(lan)['rem']] == [98.5, 1.8]
    # Ẩn: nhân viên chỉ nhận thành phần cắt, kèm vị trí j
    assert chu.put('/api/v1/catalog/products/mh', {**MH, 'cb': {**MH['cb'], 'show': 'an'}}, format='json').status_code == 200
    c = next(p for p in lan.get('/api/v1/catalog').json()['products'] if p['id'] == 'mh')['cb']
    assert c['items'] == [{'pid': 'day', 'vid': '', 'unit': 'm', 'q': 1.5, 'j': 1}] and c['nk'] == 2
