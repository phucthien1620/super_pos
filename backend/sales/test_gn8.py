"""GN-8 giao theo lượt ("đồng ý" 2026-11-29): nhiều phiếu một lần, cùng người giao + số lượt trong ngày · thứ tự đi · phí xe ngoài
ghi phiếu đầu · phiếu lỗi báo riêng, phiếu khác vẫn chạy · gói khách lấy sau không vào lượt."""
from core.models import User
from sales.models import Ship
from sales.tests import bill, keo, shop  # noqa: F401

S = '/api/v1/sales/ships'
DL = {'on': True, 'name': 'Anh Tùng', 'phone': '0903000412', 'addr': '12 Lê Lợi', 'note': '', 'fee': 0, 'feeBy': 'Khách', 'cod': True}


def test_gn8_luot(shop):  # noqa: F811
    chu, lan = shop
    nos = [lan.post('/api/v1/sales/invoices', bill(f'l{i}', [keo(1, 24000)], 24000, {'cod': 24000}, delivery=DL), format='json').json()['ship'] for i in range(4)]
    u = 'u:%d' % User.objects.get(name='Lan').id
    assert lan.post(S, {'do': 'luot', 'nos': [], 'drv': u}, format='json').status_code == 400
    assert lan.post(S, {'do': 'luot', 'nos': nos[:2]}, format='json').status_code == 400  # chưa chọn người giao
    lan.post(S, {'no': nos[2], 'do': 'start', 'drv': u}, format='json')  # người khác đã bắt đầu phiếu này
    j = lan.post(S, {'do': 'luot', 'nos': [nos[1], nos[0], nos[2], 'PG999999'], 'drv': u}, format='json').json()
    assert j['luot'] == 1 and j['ok'] == [nos[1], nos[0]] and [e['no'] for e in j['errs']] == [nos[2], 'PG999999'], j
    lg = Ship.objects.get(no=nos[0]).log[-1]
    assert lg['luot'] == 1 and lg['i'] == 2 and lg['do'] == 'start' and Ship.objects.get(no=nos[1]).log[-1]['i'] == 1
    assert {s['no']: s['st'] for s in j['ships']}[nos[0]] == 'dang'
    x = lan.post('/api/v1/sales/drivers', {'name': 'Xe anh Tư', 'phone': '0908111222'}, format='json').json()['id']
    n5 = lan.post('/api/v1/sales/invoices', bill('l5', [keo(1, 24000)], 24000, {'cod': 24000}, delivery=DL), format='json').json()['ship']
    j = lan.post(S, {'do': 'luot', 'nos': [nos[3], n5], 'drv': x, 'xfee': 50000}, format='json').json()
    assert j['luot'] == 2 and not j['errs'] and Ship.objects.get(no=nos[3]).xfee == 50000 and Ship.objects.get(no=n5).xfee == 0  # phí xe trả một lần
    lay = lan.post('/api/v1/sales/invoices', bill('l6', [keo(1, 24000)], 24000, {'cod': 24000}, lay={'k': 1}), format='json').json()
    j = lan.post(S, {'do': 'luot', 'nos': [lay['ship']], 'drv': u}, format='json').json()
    assert j['luot'] is None and 'khách lấy' in j['errs'][0]['msg'], j


def test_xong_theo_ngay_xong(shop):  # noqa: F811  lỗi 2026-11-29: cột Xong lọc theo ngày xong (ngày lịch), không theo giờ lập
    from datetime import timedelta
    from django.utils import timezone
    chu, lan = shop
    a, b = (lan.post('/api/v1/sales/invoices', bill(f'x{i}', [keo(1, 24000)], 24000, {'cash': 24000}, delivery={**DL, 'cod': False}), format='json').json()['ship'] for i in range(2))
    u = 'u:%d' % User.objects.get(name='Lan').id
    for no in (a, b):
        lan.post(S, {'no': no, 'do': 'start', 'drv': u}, format='json'); lan.post(S, {'no': no, 'do': 'done'}, format='json')
    old = Ship.objects.get(no=a)
    old.log[-1]['at'] = (timezone.now() - timedelta(days=3)).isoformat(timespec='minutes'); old.save()
    nos = lambda d: {s['no'] for s in lan.get(S + f'?days={d}').json()['ships']}  # noqa: E731
    assert b in nos(1) and a not in nos(1) and a not in nos(2) and a in nos(7)
