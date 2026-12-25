"""HD-DK1 (DUYỆT WIREFRAME hd-dk1.html 2026-12-12): đổi khách của HĐ sau bán — nợ + điểm chuyển sổ, giá giữ nguyên, chặn HĐ đã trả / dùng điểm / nợ đã thu một phần,
nhân viên cần PIN, lưu vết cx."""
from quotes.tests import tok
from sales.models import Invoice
from sales.tests import TUNG, bill, cust, keo, shop  # noqa: F401

U = '/api/v1/sales/invoices'
BA = {**TUNG, 'id': 'c2', 'name': 'Chị Ba', 'member': False, 'group': 'Lẻ', 'phone': '0903000999', 'limit': 500000}


def ba(c):
    return next(x for x in c.get('/api/v1/sales/customers').json() if x['id'] == 'c2')


def test_hddk1_change_customer(shop):  # noqa: F811
    chu, lan = shop
    assert chu.post('/api/v1/sales/customers', BA, format='json').status_code == 201
    w = lan.post(U, bill('w1', [keo(2, 48000)], 48000, {'cash': 48000}, cid='walk', walk={'name': 'Anh Hai', 'phone': '0909111222'}), format='json').json()['no']
    r = lan.post(f'{U}/{w}/cust', {'cid': 'c1', 'why': 'quên chọn khách'}, format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'  # nhân viên cần PIN
    assert lan.post(f'{U}/{w}/cust', {'cid': 'c1', 'appr': tok(lan)}, format='json').status_code == 400  # thiếu lý do
    h = lan.post(f'{U}/{w}/cust', {'cid': 'c1', 'why': 'quên chọn khách', 'appr': tok(lan)}, format='json').json()['invoices'][0]
    assert h['cid'] == 'c1' and h['name'] == 'Anh Tùng' and h['lines'][0]['total'] == 48000  # giá giữ nguyên
    assert h['cx'][0]['from'] == 'Khách mua nhanh · Anh Hai · 0909111222' and h['cx'][0]['to'] == 'Anh Tùng' and h['cx'][0]['ok'] == 'Chủ'
    assert cust(chu)['points'] == 4  # thành viên mới: cộng điểm theo tiền thực trả
    assert chu.post(f'{U}/{w}/cust', {'cid': 'c1', 'why': 'x'}, format='json').status_code == 400  # trùng khách hiện tại
    # khách A → B: nợ + điểm chuyển sổ
    n = lan.post(U, bill('d1', [keo(2, 48000)], 48000, {'cash': 20000, 'debt': 28000}), format='json').json()['no']
    assert cust(chu)['debt'] == 28000 and cust(chu)['points'] == 6
    h = chu.post(f'{U}/{n}/cust', {'cid': 'c2', 'why': 'chọn nhầm'}, format='json').json()['invoices'][0]
    assert h['cid'] == 'c2' and 'ok' not in h['cx'][0]
    assert cust(chu)['debt'] == 0 and cust(chu)['points'] == 4 and ba(chu)['debt'] == 28000 and ba(chu)['points'] == 0  # Chị Ba không phải thành viên
    assert Invoice.objects.get(no=n).customer_id == 'c2' and [x['no'] for x in chu.get('/api/v1/sales/customers/c2/owed').json()] == [n]
    # chặn: nợ đã thu một phần · đã trả hàng · đã dùng điểm
    assert lan.post('/api/v1/sales/receipts', {'cid': 'c2', 'pay': {'cash': 10000}, 'alloc': [{'no': n, 'amt': 10000}]}, format='json').status_code in (200, 201)
    r = chu.post(f'{U}/{n}/cust', {'cid': 'c1', 'why': 'x'}, format='json')
    assert r.status_code == 400 and 'thu một phần' in r.json()['message'] and 'trả hàng HĐ này rồi bán lại' in r.json()['message']
    p = lan.post(U, bill('p1', [keo(1, 24000)], 23000, {'cash': 23000}, usePoints=4), format='json')
    assert p.status_code == 201, p.json()
    r = chu.post(f'{U}/{p.json()["no"]}/cust', {'cid': 'c2', 'why': 'x'}, format='json')
    assert r.status_code == 400 and 'điểm' in r.json()['message']


def test_cx2_ve_khach_mua_nhanh(shop):  # noqa: F811
    """CX-2: khách lẻ bị chọn nhầm khách có hồ sơ → đổi về Khách mua nhanh (tên / SĐT tuỳ chọn): điểm HĐ trừ khỏi khách cũ,
    hết trong Khách từng mua; HĐ có ghi nợ bị chặn; HĐ đã là khách mua nhanh bị chặn."""
    chu, lan = shop
    n = lan.post(U, bill('x1', [keo(2, 48000)], 48000, {'cash': 48000}), format='json').json()['no']  # nhầm Anh Tùng (thành viên)
    assert cust(chu)['points'] == 4
    pm = lambda: chu.get('/api/v1/sales/customers').json()  # noqa: E731
    assert any(x.get('pm') for x in pm() if x['id'] == 'c1')
    h = chu.post(f'{U}/{n}/cust', {'cid': 'walk', 'why': 'chọn nhầm khách', 'name': 'Chú Năm', 'phone': '0909 000 111'}, format='json').json()['invoices'][0]
    assert h['cid'] == 'walk' and h['lines'][0]['total'] == 48000 and h['cx'][-1]['to'] == 'Khách mua nhanh · Chú Năm · 0909 000 111'
    assert cust(chu)['points'] == 0 and Invoice.objects.get(no=n).customer_id is None
    assert not any(x.get('pm') for x in pm() if x['id'] == 'c1')  # hết trong Khách từng mua
    r = chu.post(f'{U}/{n}/cust', {'cid': 'walk', 'why': 'x'}, format='json')
    assert r.status_code == 400 and 'đã là khách mua nhanh' in r.json()['message']
    d = lan.post(U, bill('x2', [keo(2, 48000)], 48000, {'cash': 20000, 'debt': 28000}), format='json').json()['no']
    r = chu.post(f'{U}/{d}/cust', {'cid': 'walk', 'why': 'x'}, format='json')
    assert r.status_code == 400 and 'ghi nợ 28.000đ' in r.json()['message'] and cust(chu)['debt'] == 28000
