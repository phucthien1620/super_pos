"""GN-9 ("đồng ý" 2026-12-07): người giao về, quét nhiều phiếu → do=ve một lần: đủ · CK (Chủ nhận luôn) · thất bại · ghi bù phiếu Chờ giao
→ một phiếu thu chỉ các phiếu đã quét (phiếu chưa quét vẫn Đang giao) · nhân viên: chỉ ghi đã giao, không nộp, không nhận CK · phiếu người khác / đã xong báo lỗi, không ghi gì."""
from cash.models import Cash
from sales.models import Ship
from sales.tests import bill, keo, shop  # noqa: F401

S = '/api/v1/sales/ships'
DL = {'on': True, 'name': 'Anh Tùng', 'phone': '0903000412', 'addr': '12 Lê Lợi', 'note': '', 'fee': 0, 'feeBy': 'Khách', 'cod': True}


def test_gn9(shop):  # noqa: F811
    chu, lan = shop
    sell = lambda i: lan.post('/api/v1/sales/invoices', bill(f'v{i}', [keo(1, 24000)], 24000, {'cod': 24000}, delivery=DL), format='json')  # noqa: E731
    p = [sell(i).json()['ship'] for i in range(6)]
    ds = lan.get(S).json()['drivers']
    me, lan_id = (next(d['id'] for d in ds if d['name'] == n) for n in ('Chủ', 'Lan'))
    for x in p[:4]:
        chu.post(S, {'no': x, 'do': 'start', 'drv': me}, format='json')
    chu.post(S, {'no': p[5], 'do': 'start', 'drv': lan_id}, format='json')
    rows = [{'no': p[0]}, {'no': p[1], 'ck': 24000, 'got': 0}, {'no': p[2], 'do': 'fail', 'why': 'khách đi vắng'}, {'no': p[4]}]  # p[4] Chờ giao → ghi bù
    # nhân viên: không nộp được, không ghi gì
    r = lan.post(S, {'do': 've', 'drv': me, 'rows': rows, 'nop': {'acc': 'tm'}}, format='json')
    assert r.status_code == 403 and Ship.objects.get(no=p[0]).st == 'dang'
    # phiếu của người khác → lỗi, không ghi gì
    r = chu.post(S, {'do': 've', 'drv': me, 'rows': [{'no': p[0]}, {'no': p[5]}]}, format='json')
    assert r.status_code == 400 and p[5] in r.json()['message'] and Ship.objects.get(no=p[0]).st == 'dang'
    j = chu.post(S, {'do': 've', 'drv': me, 'rows': rows, 'nop': {'acc': 'tm', 'how': 'du'}}, format='json').json()
    st = {s['no']: s['st'] for s in j['ships']}
    assert st[p[0]] == st[p[1]] == st[p[2]] == st[p[4]] == 'xong' and st[p[3]] == 'dang', st  # p[3] chưa quét: vẫn Đang giao
    assert j['cod'] == 48000 and sum(c.amt for c in Cash.objects.filter(no=j['no'])) == 48000  # p[0] + p[4] tiền mặt; p[1] CK riêng
    assert Ship.objects.get(no=p[1]).ck == 24000
    lg = Ship.objects.get(no=p[4]).log
    assert [e.get('do') for e in lg][-3:] == ['start', 'done', 'nop'] and lg[-3].get('bu') == 1
    # đã xong → báo, không thêm
    r = chu.post(S, {'do': 've', 'drv': me, 'rows': [{'no': p[0]}]}, format='json')
    assert r.status_code == 400 and r.json()['message'].startswith(p[0])
    # nhân viên: ghi đã giao (không nộp) → Chờ nộp tiền
    j = lan.post(S, {'do': 've', 'drv': me, 'rows': [{'no': p[3]}]}, format='json').json()
    assert next(s for s in j['ships'] if s['no'] == p[3])['st'] == 'nop'
