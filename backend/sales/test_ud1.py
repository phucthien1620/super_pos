"""UD-1 đợt 1 ("đồng ý" 2026-12-09, wireframe ud-1.html mục 4): ưu đãi theo đơn — hỗ trợ phí giao = min(mốc theo tiền đơn, y% lãi đơn).
Keo: giá 24.000 · vốn 17.300 → lãi 6.700 / lon. 50 lon = 1.200.000, lãi 335.000."""
from catalog.test_hh5 import bill, shop  # noqa: F401 (fixture)
from sales.models import Invoice
from sales.test_km1 import keo, tok

ST = '/api/v1/catalog/settings/ud'
U = '/api/v1/sales/ud'
S = '/api/v1/sales/invoices'
PG = {'id': 'g', 'n': 'Giao T12', 'on': True, 'from': '', 'to': '', 'y': 30, 'tiers': [{'at': 1000000, 'giao': 50000, 'phieu': 100000}], 'sc': {'all': True}}


def test_cai_dat_kin(shop):  # noqa: F811
    chu, lan = shop
    assert lan.put(ST, [PG], format='json').status_code == 403  # nhân viên không sửa
    assert chu.put(ST, [{**PG, 'tiers': []}], format='json').status_code == 400  # cần mốc
    assert chu.put(ST, [{**PG, 'y': 120}], format='json').status_code == 400
    v = chu.put(ST, [PG], format='json').json()
    assert v[0]['y'] == 30 and v[0]['sc']['all'] is True
    assert 'ud' in chu.get('/api/v1/catalog').json() and 'ud' not in lan.get('/api/v1/catalog').json()  # % lãi chỉ Chủ / Người nhà


def test_tinh_ho_tro(shop):  # noqa: F811
    chu, lan = shop
    chu.put(ST, [PG], format='json')
    r = lan.post(U, {'lines': [keo(50, 1200000)]}, format='json').json()
    assert r == {'id': 'g', 'n': 'Giao T12', 'giao': 50000, 'phieu': 50000}  # quỹ 100.500: giao 50.000, còn 50.500 → phiếu 50.000 · không lộ lãi / y / quỹ
    assert lan.post(U, {'lines': [keo(50, 1200000)], 'giao': 20000}, format='json').json()['phieu'] == 80000  # hỗ trợ giao ít hơn → phiếu nhiều hơn
    r = lan.post(U, {'lines': [keo(40, 960000)]}, format='json').json()
    assert r['giao'] == 0 and r['phieu'] == 0 and r['next'] == {'need': 40000, 'giao': 50000, 'phieu': 100000}  # chưa đạt mốc → "mua thêm 40.000"
    chu.put(ST, [{**PG, 'y': 10}], format='json')
    assert lan.post(U, {'lines': [keo(50, 1200000)]}, format='json').json()['giao'] == 33000  # lãi mỏng: 10% × 335.000 = 33.500 → 33.000
    chu.put(ST, [{**PG, 'sc': {'all': True, 'xcats': ['son']}}], format='json')
    assert lan.post(U, {'lines': [keo(50, 1200000)]}, format='json').json()['giao'] == 0  # nhóm Sơn bị loại trừ
    chu.put(ST, [{**PG, 'on': False}], format='json')
    assert lan.post(U, {'lines': [keo(50, 1200000)]}, format='json').json() == {}


def test_ban_co_ho_tro(shop):  # noqa: F811
    chu, lan = shop
    chu.put(ST, [PG], format='json')
    dl = lambda v: {'on': True, 'fee': 10000, 'feeBy': 'Khách', 'ud': {'id': 'g', 'v': v}, 'name': 'A', 'phone': '0900000000', 'addr': 'x'}  # noqa: E731
    b = {**bill('a', [keo(50, 1200000)], 1210000), 'delivery': dl(50000)}
    assert lan.post(S, b, format='json').status_code == 201
    inv = Invoice.objects.get(uid='a')
    assert inv.info['ud'] == {'id': 'g', 'n': 'Giao T12', 'giao': 50000} and inv.info['fee'] == 10000
    assert next(h for h in lan.get('/api/v1/sales/invoices').json()['invoices'] if h['no'] == inv.no)['t']['ud']['giao'] == 50000  # in lại HĐ
    b = {**bill('b', [keo(1, 24000)], 34000), 'delivery': dl(60000)}
    assert lan.post(S, b, format='json').json()['code'] == 'need_approval'  # vượt mức chương trình
    assert lan.post(S, {**b, 'udAppr': tok(lan)}, format='json').status_code == 201
    assert any(x['why'] == 'ud' for x in Invoice.objects.get(uid='b').info['appr'])


PV = {'id': 'p', 'n': 'Phiếu T12', 'on': True, 'y': 30, 'tiers': [{'at': 400000, 'giao': 0, 'phieu': 60000}], 'sc': {'all': True}, 'ph': {'days': 30, 'minx': 2, 'from': 10000}}
V = '/api/v1/sales/vouchers'


def test_phieu_mua_hang(shop):  # noqa: F811
    """đợt 2: HĐ đạt mốc phát phiếu (quỹ − hỗ trợ giao) · dùng ở HĐ sau trừ tiền hàng · một lần · hết hạn / đơn chưa đủ báo lý do"""
    from datetime import date
    from sales.models import Voucher
    chu, lan = shop
    assert chu.put(ST, [{**PV, 'ph': {'days': 0}}], format='json').status_code == 400
    chu.put(ST, [PV], format='json')
    r = lan.post(S, bill('v1', [keo(25, 600000)], 600000), format='json').json()
    ph = r['ph']  # 25 lon lãi 167.500 → quỹ 50.250 → phiếu 50.000, dùng cho đơn từ 100.000
    assert ph['v'] == 50000 and ph['min'] == 100000 and ph['st'] == 'con' and ph['code'].startswith('PMH') and ph['inv'] == r['no']
    assert lan.post(S, {**bill('v1b', [keo(20, 480000)], 480000), 'udPh': False}, format='json').json().get('ph') is None  # bỏ tick = không phát
    w = lan.get(V, {'code': ph['code'], 'sub': 50000}).json()
    assert w['why'] == 'cần đơn từ 100.000đ tiền hàng'
    assert lan.post(S, {**bill('v2', [keo(5, 120000)], 70000), 'pmh': ph['code'].lower()}, format='json').status_code == 201
    inv = Invoice.objects.get(uid='v2')
    assert inv.info['pmh'] == {'code': ph['code'], 'v': 50000} and inv.total == 70000
    v = Voucher.objects.get(code=ph['code'])
    assert v.st == 'dung' and v.used == inv
    e = lan.post(S, {**bill('v3', [keo(5, 120000)], 70000), 'pmh': ph['code']}, format='json').json()
    assert e['code'] == 'invalid' and f'đã dùng ở HĐ {inv.no}' in e['message']
    assert lan.post(S, {**bill('v4', [keo(5, 120000)], 70000), 'pmh': 'PMH000000'}, format='json').json()['code'] == 'invalid'
    v.st, v.exp = 'cho', date(2020, 1, 1)
    v.save()
    w = lan.get(V, {'code': v.code, 'sub': 500000}).json()
    assert w['st'] == 'con' and w['why'].startswith('hết hạn')  # HĐ gốc trả đủ → chờ thành còn; nhưng đã hết hạn
    assert lan.post(V, {'code': v.code}, format='json').json()['prn'] == 1
    assert len(lan.get(V).json()['vouchers']) == 1
    r = chu.get('/api/v1/books', {'types': 'pmh'}).json()['rows']
    assert [(x['k'], x['no'], x['amt'], x['ref']) for x in r] == [('pmh', v.code, 50000, ph['inv'])] and r[0]['st'] == 'Hết hạn'  # Sổ chứng từ


R = '/api/v1/sales/returns'


def test_tra_hang_phieu(shop):  # noqa: F811
    """đợt 3: trả HĐ đã phát phiếu — chưa dùng → huỷ, đã dùng → trừ tiền hoàn (một lần) · trả hết đơn có hỗ trợ giao → trừ hỗ trợ ·
    Việc cần làm phiếu sắp hết hạn · Báo cáo › Ưu đãi"""
    from datetime import timedelta
    from django.utils import timezone
    from sales.models import Customer, Return, Voucher
    chu, lan = shop
    chu.put(ST, [PV, {**PG, 'id': 'g2', 'tiers': [{'at': 10000, 'giao': 5000, 'phieu': 0}]}], format='json')
    a = lan.post(S, bill('t1', [keo(20, 480000)], 480000), format='json').json()['ph']  # 20 lon lãi 134.000 → quỹ 40.200 → phiếu 40.000
    assert a['v'] == 40000
    h = next(x for x in lan.get('/api/v1/sales/invoices').json()['invoices'] if x['no'] == a['inv'])
    assert h['phs'] == [{'code': a['code'], 'v': 40000, 'st': 'con'}]  # hộp Trả hàng tính trước
    r = lan.post(R, {'hd': a['inv'], 'how': 'Tiền mặt', 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}]}, format='json').json()
    v = Voucher.objects.get(code=a['code'])
    assert r['refund'] == 24000 and v.st == 'huy' and v.ret == r['no']  # chưa dùng → huỷ, hoàn đủ
    assert Return.objects.get(no=r['no']).info == {'vc': [{'code': a['code'], 'st': 'huy', 'cut': 0}], 'gross': 24000}
    assert 'đã huỷ' in lan.get(V, {'code': a['code'], 'sub': 500000}).json()['why']
    b = lan.post(S, bill('t2', [keo(20, 480000)], 480000), format='json').json()['ph']
    assert lan.post(S, {**bill('t3', [keo(4, 96000)], 56000), 'pmh': b['code']}, format='json').status_code == 201  # dùng phiếu 40.000
    r = lan.post(R, {'hd': b['inv'], 'how': 'Tiền mặt', 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}]}, format='json').json()
    assert r['refund'] == 0 and Voucher.objects.get(code=b['code']).ret == r['no']  # đã dùng → trừ 24.000 (hết tiền hoàn)
    r = lan.post(R, {'hd': b['inv'], 'how': 'Tiền mặt', 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}]}, format='json').json()
    assert r['refund'] == 24000  # phiếu đã xử lý: không trừ lần nữa
    dl = {'on': True, 'fee': 10000, 'feeBy': 'Khách', 'ud': {'id': 'g2', 'v': 5000}, 'name': 'A', 'phone': '0900000000', 'addr': 'x'}
    x = lan.post(S, {**bill('t4', [keo(2, 48000)], 58000), 'udPh': False, 'delivery': dl, 'udAppr': tok(lan)}, format='json')
    assert x.status_code == 201, x.json()
    hd = Invoice.objects.get(uid='t4').no
    assert lan.post(R, {'hd': hd, 'how': 'Tiền mặt', 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}]}, format='json').json()['refund'] == 24000  # chưa hết đơn
    r = lan.post(R, {'hd': hd, 'how': 'Tiền mặt', 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}]}, format='json').json()
    assert r['refund'] == 19000 and r['ud']['ud'] == 5000  # trả hết đơn → trừ hỗ trợ giao
    c = Customer.objects.create(name='Anh Hùng', phone='0903000000')
    t = timezone.localdate()
    Voucher.objects.create(code='PMH111111', v=30000, exp=t + timedelta(days=2), customer=c, inv=Invoice.objects.get(uid='t1'))
    Voucher.objects.create(code='PMH222222', v=30000, exp=t + timedelta(days=9), customer=c, inv=Invoice.objects.get(uid='t1'))
    assert lan.get(V, {'soon': 1}).status_code == 403
    s = chu.get(V, {'soon': 1}).json()['vouchers']
    assert [(x['code'], x['left'], x['phone']) for x in s] == [('PMH111111', 2, '0903000000')]
    assert chu.post(V, {'code': 'PMH111111', 'bao': 1}, format='json').status_code == 200 and not chu.get(V, {'soon': 1}).json()['vouchers']
    rp = chu.get('/api/v1/reports/ud').json()
    assert rp['ph']['all']['n'] == 4 and rp['ph']['huy']['n'] == 1 and rp['ph']['dung'] == {'n': 1, 'v': 40000} and rp['ph']['con']['n'] == 2
    assert rp['giao'] == {'n': 1, 'v': 5000} and rp['cost'] == 45000 and rp['back']['dt'] == 56000
    assert lan.get('/api/v1/reports/ud').status_code == 403
