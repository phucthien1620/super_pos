"""MA-1 ("đồng ý" 2026-11-28): books/find?no= — ô tìm POS nhận số phiếu; quyền như sổ chứng từ."""
from purchase.tests import KEO_L, draft
from sales.tests import TUNG, bill, keo, shop  # noqa: F401


def test_ma1_tim_so_phieu(shop):  # noqa: F811
    chu, lan = shop
    hd = lan.post('/api/v1/sales/invoices', bill('m1', [keo(2, 48000)], 48000, {'cash': 48000}), format='json').data['no']
    sid = chu.post('/api/v1/purchase/suppliers', {'name': 'NCC ma1'}, format='json').data['id']
    pn = chu.post('/api/v1/purchase/receipts', draft('m1', sid, [KEO_L]), format='json').data['no']
    r = chu.get('/api/v1/books/find', {'no': hd.lower()}).json()['row']
    assert r['k'] == 'ban' and r['no'] == hd and r['who'] == TUNG['name'] and r['amt'] == 48000
    assert chu.get('/api/v1/books/find', {'no': pn}).json()['row']['amt'] == 480000
    assert lan.get('/api/v1/books/find', {'no': pn}).json() == {'row': None, 'deny': True}  # nhân viên ngoài: không phiếu nhập
    assert lan.get('/api/v1/books/find', {'no': hd}).json()['row']['no'] == hd
    assert chu.get('/api/v1/books/find', {'no': 'HD999999'}).json()['row'] is None
    assert chu.get('/api/v1/books/find', {'no': 'keo'}).json()['row'] is None
