"""L2 ("đồng ý L1…L6"): hàng máy tự cập nhật (CN-1 ?since) / vừa lưu có ngày tạo (made) để xếp "Mới tạo" đúng ·
phiếu nhập trả dòng hàng một loại có vid null (nhớ giá NCC)."""
from catalog.test_hh5 import P, shop  # noqa: F401 (fixture)
from catalog.tests import KEO


def test_l2_made(shop):  # noqa: F811
    chu, _ = shop
    r = chu.post(P, {**KEO, 'id': 'k9', 'code': 'K9', 'barcode': ''}, format='json').json()
    assert r.get('made')
    ps = chu.get(P + '?since=2000-01-01T00:00:00Z').json()
    assert all(p.get('made') for p in ps if p['id'] == 'k9')
    sid = chu.post('/api/v1/purchase/suppliers', {'name': 'NCC L2', 'term': 30}, format='json').json()['id']
    ln = [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'price': 50000, 'dT': '%', 'dV': 10}]
    chu.post('/api/v1/purchase/receipts', {'uid': 'l2', 'sid': sid, 'lines': ln,
                                           'dT': '%', 'dV': 0, 'fee': 0, 'feeTo': 'other', 'feeBy': 'value', 'pay': 0}, format='json')
    ln = chu.get('/api/v1/purchase').json()['rc'][0]['lines'][0]
    assert 'vid' in ln and ln['vid'] is None and ln['dV'] == 10
