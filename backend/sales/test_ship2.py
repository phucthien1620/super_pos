"""Giao nhận v2 ("đồng ý GN-C1…C6", wireframe giao-nhan.html đã duyệt 2026-10-31):
GN2-1 CK lúc giao (chỉ Chủ / Người nhà xác nhận, phiếu thu ngay, không tính vào tiền nộp) · GN2-2 thu thiếu: Khách nợ (HĐ gốc, khách mua nhanh → khách
thân thiết theo SĐT, cần duyệt) / Lý do khác (cần duyệt) · GN2-3 SĐT người giao · GN2-4 khách trả lại khi giao (phiếu trả lúc nộp) + Sửa đơn (Trừ COD)."""
from cash.models import Cash
from core.models import User
from sales.models import Customer, Invoice, Return, Ship
from sales.tests import bill, cust, keo, shop, stock  # noqa: F401

S = '/api/v1/sales/ships'
DL = {'on': True, 'name': 'Anh Tùng', 'phone': '0903000412', 'addr': '12 Lê Lợi', 'note': '', 'fee': 0, 'feeBy': 'Khách', 'cod': True}


def tok(c, why='x'):
    boss = User.objects.get(name='Chủ')
    return c.post('/api/v1/auth/approve', {'user': boss.id, 'pin': '204816', 'why': why}, format='json').json()['tok']


def ship(c, uid, n=2, **kw):
    r = c.post('/api/v1/sales/invoices', bill(uid, [keo(n, 24000 * n)], 24000 * n, {'cod': 24000 * n}, delivery=DL, **kw), format='json').json()
    u = 'u:%d' % User.objects.get(name='Lan').id
    c.post(S, {'no': r['ship'], 'do': 'start', 'drv': u}, format='json')
    return r['ship'], r['no']


def one(j, no):
    return next(x for x in j['ships'] if x['no'] == no)


def test_ck_luc_giao_chi_chu_xac_nhan(shop):  # noqa: F811
    chu, lan = shop
    pg, hd = ship(lan, 'k1')
    assert lan.post(S, {'no': pg, 'do': 'ck', 'amt': 60000}, format='json').status_code == 400  # quá số cần thu
    assert one(lan.post(S, {'no': pg, 'do': 'ck', 'amt': 30000}, format='json').json(), pg)['ckw'] == 30000
    assert lan.post(S, {'no': pg, 'do': 'done', 'got': 18000}, format='json').status_code == 400  # đang chờ CK
    assert lan.post(S, {'no': pg, 'do': 'ckok'}, format='json').status_code == 403  # nhân viên không xác nhận
    j = chu.post(S, {'no': pg, 'do': 'ckok'}, format='json').json()
    assert one(j, pg)['ck'] == 30000 and one(j, pg)['ckw'] == 0
    assert {c.cat: c.amt for c in Cash.objects.filter(cat='Thu COD (CK)')} == {'Thu COD (CK)': 30000} and Cash.objects.get(cat='Thu COD (CK)').acc == 'nh'
    s = one(lan.post(S, {'no': pg, 'do': 'done', 'got': 18000}, format='json').json(), pg)
    assert s['st'] == 'nop' and s['got'] == 18000
    u = 'u:%d' % User.objects.get(name='Lan').id
    j = chu.post(S + '/nop', {'drv': u, 'how': 'du', 'acc': 'tm'}, format='json').json()
    assert j['cod'] == 18000  # chỉ tiền mặt
    # Chưa thấy → CK chờ huỷ, thu tiền mặt đủ
    pg2, _ = ship(lan, 'k2', 1)
    lan.post(S, {'no': pg2, 'do': 'ck', 'amt': 24000}, format='json')
    assert one(chu.post(S, {'no': pg2, 'do': 'ckno'}, format='json').json(), pg2)['ckw'] == 0
    assert one(lan.post(S, {'no': pg2, 'do': 'done', 'got': 24000}, format='json').json(), pg2)['st'] == 'nop'


def test_thu_thieu_khach_no_va_ly_do_khac(shop):  # noqa: F811
    chu, lan = shop
    pg, hd = ship(lan, 't1')
    assert lan.post(S, {'no': pg, 'do': 'done', 'got': 40000, 'short': 'khac'}, format='json').status_code == 400  # thiếu lý do
    r = lan.post(S, {'no': pg, 'do': 'done', 'got': 40000, 'short': 'khac', 'why': 'bớt giá hàng móp'}, format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'
    s = one(lan.post(S, {'no': pg, 'do': 'done', 'got': 40000, 'short': 'khac', 'why': 'bớt giá hàng móp', 'appr': tok(lan)}, format='json').json(), pg)
    assert s['debt'] == 0 and cust(chu)['debt'] == 0
    pg2, hd2 = ship(lan, 't2')  # khách thân thiết hạn mức 100.000: nợ 48.000 trong hạn mức → không cần duyệt
    s = one(lan.post(S, {'no': pg2, 'do': 'done', 'got': 0, 'short': 'no'}, format='json').json(), pg2)
    assert s['debt'] == 48000 and cust(chu)['debt'] == 48000 and Invoice.objects.get(no=hd2).debt == 48000
    assert any(o['no'] == hd2 and o['left'] == 48000 for o in chu.get('/api/v1/sales/customers/c1/owed').json())  # nợ gắn đúng HĐ gốc


def test_khach_mua_nhanh_no_tao_khach_than(shop):  # noqa: F811
    chu, lan = shop
    dl = {**DL, 'name': 'Chú Sáu', 'phone': '0918 765 432'}
    r = lan.post('/api/v1/sales/invoices', {**bill('w1', [keo(1, 24000)], 24000, {'cod': 24000}, delivery=dl), 'cid': 'walk',
                                            'walk': {'name': 'Chú Sáu', 'phone': '0918 765 432'}}, format='json').json()
    lan.post(S, {'no': r['ship'], 'do': 'start', 'drv': 'u:%d' % User.objects.get(name='Lan').id}, format='json')
    assert lan.post(S, {'no': r['ship'], 'do': 'done', 'got': 4000, 'short': 'no'}, format='json').status_code == 403  # cần duyệt
    lan.post(S, {'no': r['ship'], 'do': 'done', 'got': 4000, 'short': 'no', 'appr': tok(lan)}, format='json')
    inv = Invoice.objects.get(no=r['no'])
    c = Customer.objects.get(pk=inv.customer_id)
    assert c.type == 'than' and c.name == 'Chú Sáu' and inv.debt == 20000


def test_khach_tra_lai_khi_giao_phieu_tra_luc_nop(shop):  # noqa: F811
    chu, lan = shop
    s0 = stock('keo')
    pg, hd = ship(lan, 'r1', 3)
    k = f'{hd}:0'
    assert lan.post(S, {'no': pg, 'do': 'done', 'got': 72000, 'ret': {k: 1}}, format='json').status_code == 400  # thu quá sau trừ hàng trả
    s = one(lan.post(S, {'no': pg, 'do': 'done', 'got': 48000, 'ret': {k: 1}}, format='json').json(), pg)
    assert s['need'] == 48000 and s['ret'] == {k: 1} and s['st'] == 'nop'
    j = chu.post(S + '/nop', {'drv': 'u:%d' % User.objects.get(name='Lan').id, 'how': 'du', 'acc': 'tm'}, format='json').json()
    assert j['cod'] == 48000 and len(j['th']) == 1 and stock('keo') == s0 - 2
    assert Return.objects.get(no=j['th'][0]).how.startswith('Trừ COD') and not Cash.objects.filter(cat='Hoàn tiền trả hàng').exists()


def test_sua_don_cho_giao_tru_cod_va_them_hang(shop):  # noqa: F811
    chu, lan = shop
    r = lan.post('/api/v1/sales/invoices', bill('s1', [keo(3, 72000)], 72000, {'cod': 72000}, delivery=DL), format='json').json()
    pg, hd = r['ship'], r['no']
    # bớt 1 lon: đổi hàng không mua thêm, hoàn 24.000 trừ vào COD
    rt = {'hd': hd, 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'reason': 'Khách sửa đơn'}
    b = bill('s2', [], -24000, {'cash': 0}, delivery=DL, pg=pg, refundHow='Trừ COD', ret=rt)
    x = lan.post('/api/v1/sales/invoices', b, format='json')
    assert x.status_code == 201 and 'ship' in x.json() and x.json()['ship'] == pg, x.json()
    s = one(lan.get(S).json(), pg)
    assert s['cod'] == 48000 and s['n'] == 1 and s['lines'][0]['qty'] == 2 and Ship.objects.count() == 1
    # thêm 1 lon: COD +24.000, dòng HĐ sửa hiện trên phiếu
    y = lan.post('/api/v1/sales/invoices', bill('s3', [keo(1, 24000)], 24000, {'cod': 24000}, delivery=DL, pg=pg), format='json').json()
    s = one(lan.get(S).json(), pg)
    assert s['cod'] == 72000 and s['more'] == [x.json()['no'], y['no']] and sum(z['qty'] for z in s['lines']) == 3 and Ship.objects.count() == 1
    assert s['lines'][0]['q0'] == 3 and s['lines'][0]['k'].startswith(hd + ':') and 'q0' not in s['lines'][1]  # PG-S1: dòng gốc đã bớt (3 → 2) · dòng thêm
    assert lan.post('/api/v1/sales/invoices', bill('s4', [], -1, {'cash': 0}, refundHow='Trừ COD'), format='json').status_code == 400


def test_sdt_nguoi_giao(shop):  # noqa: F811
    chu, lan = shop
    u = User.objects.get(name='Lan')
    assert lan.patch(f'/api/v1/auth/staff/{u.id}', {'phone': '0907 555 102'}, format='json').status_code == 403  # chỉ Chủ sửa
    assert chu.patch(f'/api/v1/auth/staff/{u.id}', {'phone': '0907 555 102'}, format='json').json()['phone'] == '0907 555 102'
    boss = User.objects.get(name='Chủ')
    assert chu.patch(f'/api/v1/auth/staff/{boss.id}', {'phone': '0907 555 100'}, format='json').status_code == 200  # tự sửa SĐT mình
    pg, _ = ship(lan, 'p1', 1)
    s = one(lan.get(S).json(), pg)
    assert s['drvName'] == 'Lan' and s['drvPhone'] == '0907 555 102'
    assert any(d['phone'] == '0907 555 102' for d in lan.get(S).json()['drivers'])


def test_hen_gio_giao_va_doi_hen(shop):  # noqa: F811
    """GH-1: bill có giao mang giờ hẹn sang phiếu giao; Đổi hẹn ghi nhật ký từ → mới; giờ sai báo lỗi; phiếu đã giao không đổi được."""
    chu, lan = shop
    hb = bill('h1', [keo(1, 24000)], 24000, {'cod': 24000}, delivery={**DL, 'when': '2026-11-01 14:30'})
    r = lan.post('/api/v1/sales/invoices', hb, format='json').json()
    pg = r['ship']
    assert one(lan.get(S).json(), pg)['when'] == '2026-11-01 14:30'
    assert lan.post(S, {'no': pg, 'do': 'when', 'when': '2026-11-01 25:00'}, format='json').status_code == 400
    assert lan.post(S, {'no': pg, 'do': 'when', 'when': '2026-11-01 14:30'}, format='json').status_code == 400  # chưa đổi
    s = one(lan.post(S, {'no': pg, 'do': 'when', 'when': '2026-11-02 Chiều'}, format='json').json(), pg)
    assert s['when'] == '2026-11-02 Chiều' and s['log'][-1]['do'] == 'when' and s['log'][-1]['from'] == '2026-11-01 14:30' and s['log'][-1]['by'] == 'Lan'
    bad = bill('h2', [keo(1, 24000)], 24000, {'cod': 24000}, delivery={**DL, 'when': 'chiều nay'})
    assert lan.post('/api/v1/sales/invoices', bad, format='json').status_code == 400
    lan.post(S, {'no': pg, 'do': 'start', 'drv': 'u:%d' % User.objects.get(name='Lan').id}, format='json')
    lan.post(S, {'no': pg, 'do': 'done', 'got': 24000}, format='json')
    assert lan.post(S, {'no': pg, 'do': 'when', 'when': '2026-11-03'}, format='json').status_code == 400


def test_don_dat_gio_hen_sang_phieu_giao(monkeypatch):
    """GH-1: đơn đặt giữ giờ hẹn (wt) khi lưu; phiếu giao từ đơn đặt = ngày hẹn + giờ hẹn."""
    from types import SimpleNamespace as N

    from quotes.services import recv
    from sales import ship as sp
    r = recv({'mode': 'ship', 'phone': '0903', 'addr': '12 Lê Lợi', 'when': '2026-11-03', 'wt': 'Sáng', 'junk': 1})
    assert r['wt'] == 'Sáng' and 'junk' not in r and 'wt' not in recv({'mode': 'proxy', 'name': 'Tư', 'phone': '1', 'wt': '9:00'})
    got = {}
    monkeypatch.setattr(sp, 'Ship', type('S', (), {'__init__': lambda self, **kw: got.update(kw), 'save': lambda self: None}))  # chỉ xem tham số, không ghi DB
    monkeypatch.setattr(sp, 'next_no', lambda *a: 'PG1')
    monkeypatch.setattr(sp, '_ev', lambda *a, **k: {})
    sp.make(N(customer_id=None, walk={'name': 'A'}, no='HD1', by=None), None, N(no='DH1', data={'recv': r}), 1, 0)
    assert got['when'] == '2026-11-03 Sáng'
