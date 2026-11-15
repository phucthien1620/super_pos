"""Lát E · E-6: sổ nợ khách theo ngày chứng từ + khoá bán ghi nợ khi đã chốt đến hôm nay. Khách là ví dụ."""
from purchase.test_latd import iso
from sales.tests import bill, keo, shop  # noqa: F401

R = '/api/v1/books/recons'


def test_so_no_khach_va_khoa_ban_ghi_no(shop):  # noqa: F811
    chu, lan = shop
    lan.post('/api/v1/sales/invoices', bill('k1', [keo(2, 48000)], 48000, {'debt': 48000}), format='json')
    st = chu.get(f'{R}/kh/c1').json()
    assert [(r['k'], r['inc'], r['d']) for r in st['rows']] == [('bh', 48000, iso(0))]
    chu.post(R, {'kind': 'kh', 'id': 'c1', 'to': iso(0), 'amt': 48000, 'who': 'Anh Tùng'}, format='json')
    # chốt đến hôm nay: bán ghi nợ hôm nay lập sau đó bị khoá (nhân viên ngoài: cần PIN Chủ)
    r = lan.post('/api/v1/sales/invoices', bill('k2', [keo(1, 24000)], 24000, {'debt': 24000}), format='json')
    assert r.status_code == 409 and r.json()['code'] == 'rcn_locked' and 'PIN Chủ' in r.json()['message']
    assert lan.post('/api/v1/sales/invoices', bill('k3', [keo(1, 24000)], 24000, {'cash': 24000}), format='json').status_code == 201  # trả đủ: không đụng nợ
