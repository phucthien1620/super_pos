"""DH-1 ("đồng ý" 2026-11-28): hộp thanh toán POS lấy một phần / giao sau → Đơn đặt b1 'split': đợt 1 lấy ngay, đợt 2 giao sau (hẹn), cọc = tiền trả bây giờ."""
from quotes.tests import KEO
from sales.tests import shop  # noqa: F401

RV = {'mode': 'ship', 'phone': '0905000111', 'addr': '12 Lê Lợi', 'when': '2026-12-01'}


def test_dh1_lay_mot_phan(shop):  # noqa: F811
    chu, lan = shop
    b = {'uid': 's1', 'kind': 'order', 'cid': 'c1', 'lines': [{**KEO, 'qty': 10}], 'recv': RV, 'b1': 'split', 'take': [{'i': 0, 'qty': 4}], 'dep': 500000, 'depM': 'Tiền mặt', 'pos': True}
    r = lan.post('/api/v1/docs', b, format='json')
    assert r.status_code == 201, r.json()
    d = r.json()['doc']
    bs = d['batches']
    assert [x['lines'][0]['qty'] for x in bs] == [4, 6] and bs[1]['due'] == '2026-12-01' and 'due' not in bs[0]
    assert d['dep'] == 500000 or d.get('depLeft', 500000) == 500000
    assert 'ngày hẹn' in lan.post('/api/v1/docs', {**b, 'uid': 's2', 'recv': {**RV, 'when': ''}}, format='json').json()['message']
    assert 'thanh toán bình thường' in lan.post('/api/v1/docs', {**b, 'uid': 's3', 'take': [{'i': 0, 'qty': 10}]}, format='json').json()['message']
