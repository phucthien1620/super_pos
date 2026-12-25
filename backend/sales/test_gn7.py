"""GN-7 ("đồng ý GN-7"): Chủ / Người nhà bấm Đã giao + "người giao nộp tiền luôn" → một lần: đã giao + phiếu thu Sổ quỹ chỉ cho phiếu này → Xong;
phiếu khác của cùng người giao vẫn chờ nộp · nhân viên không làm được (không ghi gì) · xe ngoài có phí: nộp phần còn lại (trừ phí)."""
from cash.models import Cash
from sales.models import Ship
from sales.tests import bill, keo, shop  # noqa: F401

S = '/api/v1/sales/ships'
DL = {'on': True, 'name': 'Anh Tùng', 'phone': '0903000412', 'addr': '12 Lê Lợi', 'note': '', 'fee': 0, 'feeBy': 'Khách', 'cod': True}


def test_gn7(shop):  # noqa: F811
    chu, lan = shop
    sell = lambda i: lan.post('/api/v1/sales/invoices', bill(f'n{i}', [keo(1, 24000)], 24000, {'cod': 24000}, delivery=DL), format='json')  # noqa: E731
    pgs = [sell(i).json()['ship'] for i in range(3)]
    me = next(d['id'] for d in lan.get(S).json()['drivers'] if d['name'] == 'Chủ')
    for p in pgs[:2]:
        assert lan.post(S, {'no': p, 'do': 'start', 'drv': me}, format='json').status_code == 200
    assert lan.post(S, {'no': pgs[0], 'do': 'done', 'got': 24000, 'may': 'Quầy thử'}, format='json').status_code == 200  # như nay: chờ nộp
    e = Ship.objects.get(no=pgs[0]).log[-1]
    assert (e['st'], e['by'], e['may']) == ('nop', 'Lan', 'Quầy thử')  # GN-11 ai bấm · máy nào
    r = lan.post(S, {'no': pgs[1], 'do': 'done', 'got': 24000, 'nop': {'acc': 'tm'}}, format='json')
    assert r.status_code == 403 and Ship.objects.get(no=pgs[1]).st == 'dang'  # nhân viên: không ghi gì
    j = chu.post(S, {'no': pgs[1], 'do': 'done', 'got': 24000, 'nop': {'acc': 'tm', 'how': 'du'}}, format='json').json()
    st = {s['no']: s['st'] for s in j['ships']}
    assert st[pgs[1]] == 'xong' and st[pgs[0]] == 'nop' and j['no'].startswith('NT') and j['cod'] == 24000
    assert sum(c.amt for c in Cash.objects.filter(no=j['no'])) == 24000
    assert [e.get('do') for e in Ship.objects.get(no=pgs[1]).log][-2:] == ['done', 'nop'], Ship.objects.get(no=pgs[1]).log  # nhật ký đủ 2 việc
    # xe ngoài có phí 10.000: nộp phần còn lại
    x = chu.post('/api/v1/sales/drivers', {'name': 'Xe Tư', 'phone': '', 'plate': '', 'kind': 'xe'}, format='json').json()['id']
    chu.post(S, {'no': pgs[2], 'do': 'start', 'drv': x, 'xfee': 10000}, format='json')
    j = chu.post(S, {'no': pgs[2], 'do': 'done', 'got': 24000, 'nop': {'acc': 'tm', 'how': 'tru'}}, format='json').json()
    assert j['net'] == 14000 and next(s for s in j['ships'] if s['no'] == pgs[2])['st'] == 'xong'
    assert sum(c.amt for c in Cash.objects.filter(no=j['no'])) == 14000
