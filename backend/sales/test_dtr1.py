"""DTR-1 (lỗi người dùng 2026-12-19): khách lấy sau + thu khi lấy, chưa lấy mà Đổi / Trả → trước đây hoàn tiền mặt / chỉ thu chênh như đã thu đủ.
Nay trừ vào số chưa thu của phiếu trước, chỉ hoàn tiền thật phần khách đã trả."""
from cash.models import Cash
from core.models import User
from sales.models import Ship
from sales.test_ship2 import DL, S
from sales.tests import bill, cust, keo, shop, stock  # noqa: F401

INV, RET = '/api/v1/sales/invoices', '/api/v1/sales/returns'


def lay(c, uid, n, cash, cod, **kw):
    r = c.post(INV, bill(uid, [keo(n, 24000 * n)], cash + cod, {'cash': cash, 'cod': cod}, **{'lay': {'k': 1}, **kw}), format='json')
    assert r.status_code == 201, r.json()
    return r.json()['no'], r.json()['ship']


def tra(c, hd, n, how='Tiền mặt', v=None):
    return c.post(RET, {'hd': hd, 'how': how, 'back': 'kho', 'reason': 'x', 'rows': [{'i': 0, 'qty': n, 'refund': v or 24000 * n}]}, format='json')


def chi():
    return sum(-x for x in Cash.objects.filter(src='th').values_list('amt', flat=True))


def test_chua_thu_dong_nao_tra_hang_khong_hoan_tien(shop):  # noqa: F811
    _, lan = shop
    k0 = stock('keo')
    hd, pg = lay(lan, 'a', 3, 0, 72000)
    q = lan.get(S, {'hd': hd}).json()['pg']
    assert q == {'no': pg, 'st': 'cho', 'how': 'lay', 'fail': False, 'left': 72000, 'max': 72000}
    r = tra(lan, hd, 1).json()
    assert r['hoan'] == 0 and pg in r['how'] and chi() == 0 and Ship.objects.get(no=pg).cod == 48000 and stock('keo') == k0 - 2
    assert tra(lan, hd, 2).status_code == 201  # trả hết → phiếu tự huỷ
    assert chi() == 0 and Ship.objects.get(no=pg).st == 'huy' and stock('keo') == k0
    assert lan.get(S, {'hd': hd}).json()['pg'] is None


def test_tra_truoc_mot_phan_va_giam_gia(shop):  # noqa: F811
    _, lan = shop
    hd, pg = lay(lan, 'b', 3, 30000, 42000)
    r = tra(lan, hd, 2).json()  # 48.000: trừ 42.000 chưa thu, hoàn 6.000
    assert r['hoan'] == 6000 and chi() == 6000 and Ship.objects.get(no=pg).cod == 0 and Ship.objects.get(no=pg).st == 'cho'
    assert lan.post(S, {'no': pg, 'do': 'huy', 'why': 'x'}, format='json').status_code == 403
    chu = shop[0]
    assert chu.post(S, {'no': pg, 'do': 'huy', 'why': 'x'}, format='json').status_code == 200
    assert chi() == 30000  # huỷ nốt: tổng hoàn = đúng số khách đã trả
    # giảm giá bill 1.000: trả hết không hoàn khoản giảm
    hd, pg = lay(lan, 'c', 1, 0, 23000, discount={'type': 'vnd', 'val': 1000})
    assert tra(lan, hd, 1).json()['hoan'] == 0 and chi() == 30000


def test_sua_don_tra_het_bill_co_giam_gia(shop):  # noqa: F811
    _, lan = shop
    hd, pg = lay(lan, 'h', 1, 0, 23000, discount={'type': 'vnd', 'val': 1000})
    b = bill('h1', [], -23000, {'cash': 0}, delivery=DL, pg=pg, refundHow='Trừ COD', ret={'hd': hd, 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'reason': 'x'})
    assert lan.post(INV, b, format='json').status_code == 201
    assert chi() == 0 and Ship.objects.get(no=pg).st == 'huy'


def test_doi_hang(shop):  # noqa: F811
    _, lan = shop
    hd, pg = lay(lan, 'd', 2, 0, 48000)
    rt = {'hd': hd, 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'reason': 'x'}
    x = lan.post(INV, bill('d1', [keo(2, 48000)], 24000, {'cash': 24000}, ret=rt), format='json')
    assert x.status_code == 400 and x.json()['code'] == 'ship_open' and pg in x.json()['message']
    # chênh 24.000 thu khi lấy → phiếu 72.000 = đúng 3 lon
    assert lan.post(INV, bill('d2', [keo(2, 48000)], 24000, {'cod': 24000}, ret=rt, delivery=DL, pg=pg), format='json').status_code == 201
    s = Ship.objects.get(no=pg)
    assert s.cod == 72000 and s.how == 'lay'
    # trả món của HĐ sửa đơn: vẫn nhận ra phiếu đang chờ
    assert tra(lan, s.more[0], 1).json()['hoan'] == 0 and Ship.objects.get(no=pg).cod == 48000 and chi() == 0


def test_doi_hang_hoan_vuot_chua_thu(shop):  # noqa: F811
    _, lan = shop
    hd, pg = lay(lan, 'e', 3, 60000, 12000)
    b = lambda u, rh: bill(u, [], -24000, {'cash': 0}, delivery=DL, pg=pg, refundHow=rh, ret={'hd': hd, 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'reason': 'x'})  # noqa: E731
    assert lan.post(INV, b('e1', 'Trừ COD'), format='json').status_code == 400
    assert lan.post(INV, b('e2', 'Tiền mặt'), format='json').status_code == 201
    assert chi() == 12000 and Ship.objects.get(no=pg).cod == 0


def test_dang_giao_va_giao_that_bai(shop):  # noqa: F811
    _, lan = shop
    hd, pg = lay(lan, 'f', 2, 0, 48000, lay=None, delivery=DL)
    lan.post(S, {'no': pg, 'do': 'start', 'drv': 'u:%d' % User.objects.get(name='Lan').id}, format='json')
    assert tra(lan, hd, 1).json()['code'] == 'ship_open'
    lan.post(S, {'no': pg, 'do': 'fail', 'why': 'vắng nhà'}, format='json')
    assert tra(lan, hd, 2).json()['hoan'] == 0 and chi() == 0  # hàng về kho, không hoàn tiền chưa từng thu


def test_da_lay_thi_hoan_nhu_cu(shop):  # noqa: F811
    _, lan = shop
    hd, pg = lay(lan, 'g', 2, 0, 48000)
    lan.post(S, {'no': pg, 'do': 'tl', 'pay': 'cash'}, format='json')
    assert tra(lan, hd, 1).json()['hoan'] == 24000 and chi() == 24000


def test_dtr2_bill_giam_gia_da_thu_du(shop):  # noqa: F811
    """HĐ 72.000 giảm 10.000, khách trả 62.000: trả từng phần / trả hết / đổi hàng đều không hoàn quá 62.000"""
    from reports.services import _lines
    from sales.models import Return
    from django.utils import timezone
    from datetime import timedelta
    chu, lan = shop
    ban = lambda u: chu.post(INV, bill(u, [keo(3, 72000)], 62000, {'cash': 62000}, discount={'type': 'vnd', 'val': 10000}), format='json').json()['no']  # noqa: E731
    hd = ban('m1')
    assert lan.get(S, {'hd': hd}).json() == {'max': 62000, 'pg': None}
    assert tra(lan, hd, 1).json()['refund'] == 24000
    assert tra(lan, hd, 2).json()['refund'] == 38000 and chi() == 62000
    x = Return.objects.latest('id').rows[0]
    assert x['refund'] == 38000 and x['g0'] == 48000
    t = timezone.now()
    assert sum(y['rev'] for y in _lines(t - timedelta(days=1), t + timedelta(days=1))[1]) == 0  # doanh thu bán − trả = 0
    hd = ban('m2')
    rt = {'hd': hd, 'rows': [{'i': 0, 'qty': 3, 'refund': 72000}], 'reason': 'x'}
    assert lan.post(INV, bill('m3', [keo(3, 72000)], 0, {'cash': 0}, ret=rt), format='json').json()['code'] == 'mismatch'
    assert lan.post(INV, bill('m4', [keo(3, 72000)], 10000, {'cash': 10000}, ret=rt), format='json').status_code == 201
