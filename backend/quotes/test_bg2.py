"""BG-2 ("đồng ý" 2026-11-28): báo giá đã bán ở HĐ lập riêng (gõ lại hàng) → "Đã bán ở HĐ khác" gắn HĐ: hết chờ lập bill.
Báo giá đã ghi kết quả (Chốt…): chỉ gắn HĐ · còn mở: SL chốt = SL bán ở HĐ · HĐ không có món của báo giá / không có HĐ → báo · gắn rồi không gắn lại."""
from quotes.tests import KEO, act
from sales.tests import bill, keo, shop  # noqa: F401


def test_bg2_gan_hd(shop):  # noqa: F811
    chu, lan = shop
    mk = lambda u: lan.post('/api/v1/docs', {'uid': u, 'kind': 'quote', 'cid': 'c1', 'lines': [KEO], 'days': 7}, format='json').json()['doc']['no']  # noqa: E731
    a, b = mk('g1'), mk('g2')
    d = act(lan, a, a='result', cq=[10]).json()['doc']
    assert d['status'] == 'Chốt toàn phần' and not d.get('bill')  # Để sau → "chờ lập bill"
    hd = lan.post('/api/v1/sales/invoices', bill('h1', [keo(10, 240000)], 240000, {'cash': 240000}), format='json').json()['no']  # bán gõ lại hàng, không từ báo giá
    assert act(lan, a, a='link', inv='HD999999').status_code == 400
    r = act(lan, a, a='link', inv=hd.lower()).json()
    assert r['doc']['bill'] == hd and r['doc']['status'] == 'Chốt toàn phần' and 'gắn tay' in r['doc']['follow'][-1]['t'], r
    assert 'đã gắn' in act(lan, a, a='link', inv=hd).json()['message']
    # còn mở (chưa ghi kết quả): SL chốt theo HĐ — bán 4 / báo 10 → chốt một phần
    hd2 = lan.post('/api/v1/sales/invoices', bill('h2', [keo(4, 96000)], 96000, {'cash': 96000}), format='json').json()['no']
    d = act(lan, b, a='link', inv=hd2).json()['doc']
    assert d['bill'] == hd2 and d['status'] == 'Chốt một phần' and d['lines'][0]['cq'] == 4, d
