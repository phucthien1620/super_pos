"""LS-1 ("đồng ý" 2026-11-23, wireframe ls-1.html): khách lấy sau — bill lưu HĐ (trừ kho) + phiếu PG kiểu "lay" (số kiện, để ở), phần chưa trả = COD
(không vào quỹ, không thành nợ) · quét tem: tìm phiếu theo số · giao tại quầy (tl): thu phần còn vào sổ quỹ "Thu khi khách lấy", ghi người nhận,
không giao lần hai · không "bắt đầu giao" · khách lẻ phải có tên hoặc SĐT."""
from cash.models import Cash
from sales.models import Ship
from sales.tests import bill, cust, keo, shop, stock  # noqa: F401
from sales.test_ship import S


def test_ls1_lay_sau(shop):  # noqa: F811
    chu, lan = shop
    k0, d0 = stock('keo'), cust(chu)['debt']
    a = lan.post('/api/v1/sales/invoices', bill('l1', [keo(2, 48000)], 48000, {'cash': 18000, 'cod': 30000}, lay={'k': 3, 'slot': 'kệ A2'}), format='json').json()
    s = Ship.objects.get(no=a['ship'])
    assert s.how == 'lay' and s.kien == 3 and s.slot == 'kệ A2' and s.cod == 30000 and s.st == 'cho' and stock('keo') == k0 - 2 and cust(chu)['debt'] == d0
    f = lan.get(S, {'no': a['ship'].lower()}).json()
    assert f['no'] == a['ship'] and f['kien'] == 3 and f['need'] == 30000 and f['cid'] == 'c1' and f['how'] == 'lay'
    assert lan.post(S, {'no': a['ship'], 'do': 'start', 'drv': 'u:1'}, format='json').status_code == 400  # không có người giao
    x = next(y for y in lan.post(S, {'no': a['ship'], 'do': 'tl', 'pay': 'cash', 'nhan': 'Hùng (con)'}, format='json').json()['ships'] if y['no'] == a['ship'])
    assert x['st'] == 'tl' and x['nhan'] == 'Hùng (con)' and {c.cat: c.amt for c in Cash.objects.filter(note__contains=a['ship'])} == {'Thu khi khách lấy': 30000}
    r = lan.post(S, {'no': a['ship'], 'do': 'tl', 'pay': 'cash'}, format='json')
    assert r.status_code == 400 and 'Xong' in r.json()['message']  # không giao lần hai
    assert lan.get(S, {'no': 'PG999999'}).status_code == 404
    # đã trả đủ: COD 0; khách lẻ không tên không SĐT → chặn; chọn cả Giao hàng → chặn
    b = lan.post('/api/v1/sales/invoices', bill('l2', [keo(1, 24000)], 24000, {'cash': 24000}, lay={}), format='json').json()
    assert Ship.objects.get(no=b['ship']).cod == 0 and Ship.objects.get(no=b['ship']).kien == 1
    w = lan.post('/api/v1/sales/invoices', {**bill('l3', [keo(1, 24000)], 24000, {'cash': 24000}, lay={}), 'cid': 'walk', 'walk': {}}, format='json')
    assert w.status_code == 400 and 'tên hoặc SĐT' in w.json()['message']
    w = lan.post('/api/v1/sales/invoices', {**bill('l4', [keo(1, 24000)], 24000, {'cash': 24000}, lay={}), 'cid': 'walk', 'walk': {'phone': '0909123456'}}, format='json')
    assert w.status_code == 201 and Ship.objects.get(no=w.json()['ship']).phone == '0909123456'


def test_ls1_ten_hang_go_tay(shop):  # noqa: F811
    """người dùng 2026-11-30: gói khách lấy sau có hàng gõ tay → hiện tên đã gõ (không phải "Hàng gõ tay"), không lặp ở ghi chú"""
    from sales.test_lv import go
    _, lan = shop
    a = lan.post('/api/v1/sales/invoices', bill('l9', [keo(1, 24000), go('Dây rút 20cm', 6000, 3, np='bs')], 30000, {'cash': 30000}, lay={'k': 1}), format='json').json()
    ls = lan.get(S, {'no': a['ship']}).json()['lines']
    assert [x['name'] for x in ls] == ['Keo dán ống', 'Dây rút 20cm'] and 'note' not in ls[1]
