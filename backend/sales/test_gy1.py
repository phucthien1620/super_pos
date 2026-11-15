"""GY-C4 ("đồng ý GY-C1…C4"): phiếu Chờ giao → Khách tự lấy (bỏ phí giao, thu phần còn tại quầy / ghi nợ, đã trả phí thì hoàn) ·
Huỷ đơn (lý do, nhân viên cần PIN, hàng về kho, hoàn đã trả, gạch nợ, COD thôi, doanh thu về 0) · Đang giao không dùng được."""
from cash.models import Cash
from core.auth import appr_token
from core.models import User
from sales.models import Invoice, Return, Ship
from sales.tests import bill, cust, keo, shop, stock  # noqa: F401
from sales.test_ship import DL, S


def test_khach_tu_lay_huy_don(shop):  # noqa: F811
    chu, lan = shop
    sell = lambda uid, pay: lan.post('/api/v1/sales/invoices', bill(uid, [keo(2, 48000)], 78000, pay, delivery=DL), format='json').json()  # noqa: E731
    cat = lambda no: {c.cat: c.amt for c in Cash.objects.filter(note__contains=no)}  # noqa: E731
    # tự lấy: COD 50.000 gồm phí 30.000 → thu tại quầy 20.000 (nhân viên làm được)
    a = sell('t1', {'cash': 28000, 'cod': 50000})
    s = next(x for x in lan.post(S, {'no': a['ship'], 'do': 'tl', 'pay': 'cash'}, format='json').json()['ships'] if x['no'] == a['ship'])
    assert s['st'] == 'tl' and cat(a['ship']) == {'Thu tại quầy (khách tự lấy)': 20000}
    assert Invoice.objects.get(no=a['no']).info['feeOff'] == 30000 and Ship.objects.get(no=a['ship']).log[-1]['do'] == 'tl'
    assert next(h for h in lan.get('/api/v1/sales/invoices').json()['invoices'] if h['no'] == a['no'])['t']['feeOff'] == 30000  # in lại HĐ: dòng Bỏ phí giao
    assert s['paid'] == 28000
    assert lan.post(S, {'no': a['ship'], 'do': 'huy', 'why': 'x'}, format='json').status_code == 400  # không còn Chờ giao
    # tự lấy, khách đã trả cả phí giao → phiếu chi hoàn 30.000 (CK)
    b = sell('t2', {'cash': 78000})
    lan.post(S, {'no': b['ship'], 'do': 'tl', 'pay': 'ck'}, format='json')
    assert cat(b['ship']) == {'Hoàn phí giao (khách tự lấy)': -30000} and Cash.objects.get(note__contains=b['ship']).acc == 'nh'
    # tự lấy, phần còn ghi nợ khách
    d0 = cust(chu)['debt']
    c = sell('t3', {'cash': 28000, 'cod': 50000})
    chu.post(S, {'no': c['ship'], 'do': 'tl', 'pay': 'debt'}, format='json')
    assert cust(chu)['debt'] == d0 + 20000 and not cat(c['ship'])
    # huỷ đơn: trả 28.000 tiền mặt + nợ 20.000 + COD 30.000 → hoàn 28.000, gạch nợ 20.000, hàng về kho
    e, k0, d1 = sell('t4', {'cash': 28000, 'debt': 20000, 'cod': 30000}), stock('keo'), cust(chu)['debt']
    assert cust(chu)['debt'] == d1
    assert lan.post(S, {'no': e['ship'], 'do': 'huy'}, format='json').json()['details']['field'] == 'why'
    assert lan.post(S, {'no': e['ship'], 'do': 'huy', 'why': 'khách đổi ý'}, format='json').json()['code'] == 'need_approval'
    tok = appr_token(User.objects.get(name='Chủ'), User.objects.get(name='Lan'))
    s = next(x for x in lan.post(S, {'no': e['ship'], 'do': 'huy', 'why': 'khách đổi ý', 'appr': tok}, format='json').json()['ships'] if x['no'] == e['ship'])
    r = Return.objects.get(inv__no=e['no'])
    assert s['st'] == 'huy' and stock('keo') == k0 + 2 and cust(chu)['debt'] == d1 - 20000 and r.refund == 48000 and 'gạch nợ 20.000đ' in r.how
    assert {c.cat: c.amt for c in Cash.objects.filter(no=r.no)} == {'Hoàn tiền huỷ đơn': -28000}
    rp = chu.get('/api/v1/reports/sales', {'by': 'khach'}).json()
    assert rp['cards']['ret'] >= 48000  # doanh thu hàng của HĐ huỷ trừ hết
    # Đang giao: không còn 2 nút
    f = sell('t5', {'cash': 78000})
    lan.post(S, {'no': f['ship'], 'do': 'start', 'drv': 'u:%d' % User.objects.get(name='Lan').id}, format='json')
    assert lan.post(S, {'no': f['ship'], 'do': 'tl'}, format='json').status_code == 400
