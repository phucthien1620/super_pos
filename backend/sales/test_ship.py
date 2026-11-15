"""Giao nhận ("đồng ý GN-1…GN-4"): phiếu giao tự lập · COD không vào quỹ, không thành nợ · chuyển bước · thu thiếu → nợ khách
· thất bại · Nộp tiền (Chủ / Người nhà) → Sổ quỹ."""
from cash.models import Cash
from core.models import User
from sales.models import CustMove, Ship
from sales.tests import bill, cust, keo, shop  # noqa: F401

S = '/api/v1/sales/ships'
DL = {'on': True, 'name': 'Anh Tùng', 'phone': '0903000412', 'addr': '12 Lê Lợi', 'note': '', 'fee': 30000, 'feeBy': 'Khách', 'cod': True}


def test_ship_flow_cod_settle(shop):  # noqa: F811
    chu, lan = shop
    r = lan.post('/api/v1/sales/invoices', bill('g1', [keo(2, 48000)], 78000, {'cash': 28000, 'cod': 50000}, delivery=DL), format='json')
    assert r.status_code == 201 and r.json()['ship'] == 'PG000001', r.json()
    assert cust(chu)['debt'] == 0 and sum(c.amt for c in Cash.objects.filter(no=r.json()['no'])) == 28000  # COD: không thành nợ, không vào quỹ
    t = next(h for h in lan.get('/api/v1/sales/invoices').json()['invoices'] if h['no'] == r.json()['no'])['t']  # in lại HĐ: có phí giao khách chịu
    assert t['sub'] == 48000 and t['fee'] == 30000 and t['total'] == 78000
    bad = lan.post('/api/v1/sales/invoices', bill('g2', [keo(1, 24000)], 24000, {'cod': 24000}), format='json')
    assert bad.status_code == 400 and 'chỉ dùng cho bill có giao' in bad.json()['message']
    st = lan.get(S).json()
    s = st['ships'][0]
    assert s['st'] == 'cho' and s['cod'] == 50000 and s['fee'] == 30000 and s['addr'] == '12 Lê Lợi' and s['n'] == 1
    assert {'Chủ', 'Lan'} <= {d['name'] for d in st['drivers'] if d['kind'] == 'nv'}
    assert lan.post(S, {'no': 'PG000001', 'do': 'start'}, format='json').status_code == 400  # chưa chọn người giao
    x = lan.post('/api/v1/sales/drivers', {'name': 'Xe anh Tư', 'phone': '0908111222', 'plate': '51C-123.45'}, format='json').json()['id']
    assert lan.post(S, {'no': 'PG000001', 'do': 'start', 'drv': x, 'xfee': 40000}, format='json').json()['ships'][0]['st'] == 'dang'
    assert lan.post(S, {'no': 'PG000001', 'do': 'done', 'got': 45000}, format='json').json()['message'].startswith('Thu thiếu 5.000đ: chọn Khách nợ')  # GN2-2
    assert lan.post(S, {'no': 'PG000001', 'do': 'done', 'got': 60000, 'why': 'x'}, format='json').status_code == 400  # không thu quá
    s = lan.post(S, {'no': 'PG000001', 'do': 'done', 'got': 45000, 'short': 'no', 'why': 'khách trả thiếu, hẹn mai'}, format='json').json()['ships'][0]
    assert s['st'] == 'nop' and s['got'] == 45000 and cust(chu)['debt'] == 5000  # thu thiếu → nợ khách
    assert lan.post(S + '/nop', {'drv': x, 'how': 'tru'}, format='json').status_code == 403  # nhân viên không nộp tiền vào quỹ
    j = chu.post(S + '/nop', {'drv': x, 'how': 'tru', 'acc': 'tm'}, format='json').json()
    assert j['no'] == 'NT000001' and j['net'] == 5000 and Ship.objects.get(no='PG000001').st == 'xong'
    cs = {c.cat: c.amt for c in Cash.objects.filter(no='NT000001')}
    assert cs == {'Thu COD': 45000, 'Phí xe ngoài': -40000}, cs
    # nhân viên giao, không COD: Đã giao → Xong luôn
    r2 = lan.post('/api/v1/sales/invoices', bill('g3', [keo(1, 24000)], 24000, {'cash': 24000}, delivery={**DL, 'fee': 0, 'cod': False}), format='json').json()
    u = 'u:%d' % User.objects.get(name='Lan').id
    lan.post(S, {'no': r2['ship'], 'do': 'start', 'drv': u}, format='json')
    assert Ship.objects.get(no=r2['ship']).xfee == 0
    assert next(z for z in lan.post(S, {'no': r2['ship'], 'do': 'done'}, format='json').json()['ships'] if z['no'] == r2['ship'])['st'] == 'xong'
    # giao thất bại: bắt buộc lý do, phần COD huỷ, không thành nợ
    r3 = lan.post('/api/v1/sales/invoices', bill('g4', [keo(1, 24000)], 24000, {'cod': 24000}, delivery={**DL, 'fee': 0}), format='json').json()
    assert lan.post(S, {'no': r3['ship'], 'do': 'fail'}, format='json').status_code == 400
    lan.post(S, {'no': r3['ship'], 'do': 'fail', 'why': 'khách đi vắng'}, format='json')
    s3 = Ship.objects.get(no=r3['ship'])
    assert s3.st == 'xong' and s3.fail and s3.got == 0 and cust(chu)['debt'] == 5000
    assert not CustMove.objects.filter(ref=r3['no']).exclude(amt=0).exists()
    assert [e['st'] for e in s3.log] == ['cho', 'xong']
