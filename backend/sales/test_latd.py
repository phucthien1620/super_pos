"""Lát D: khách tối đa 3 SĐT (nhãn + tên người, mọi vai trò sửa được), phiếu điều chỉnh nợ khách DCK (Chủ / Người nhà có PIN Chủ;
giảm gạch HĐ cũ trước như thu nợ, không thu tiền), khách mới kèm nợ đầu kỳ."""
from core.auth import appr_token
from core.models import User
from catalog.tests import user
from sales.models import CustMove, DebtAdj
from sales.tests import bill, cust, keo, shop  # noqa: F401

A = '/api/v1/sales/adjs'


def test_sdt_khach(shop):  # noqa: F811
    chu, lan = shop
    assert cust(chu)['phones'] == [{'n': '0903000412', 'lb': 'Chính'}]
    ps = [{'n': '0903000412', 'lb': 'Chủ thầu'}, {'n': '0912000588', 'lb': 'Kế toán', 'nm': 'Cô Hạnh'}]
    c = cust(chu)
    r = lan.put('/api/v1/sales/customers/c1', {**c, 'phones': ps}, format='json')  # nhân viên ngoài sửa SĐT được
    assert r.status_code == 200 and r.json()['phones'][1]['nm'] == 'Cô Hạnh' and r.json()['phoneLabel'] == 'Chủ thầu'


def test_dieu_chinh_no_khach(shop):  # noqa: F811
    chu, lan = shop
    lan.post('/api/v1/sales/invoices', bill('a1', [keo(2, 48000)], 48000, {'debt': 48000}), format='json')
    lan.post('/api/v1/sales/invoices', bill('a2', [keo(1, 24000)], 24000, {'debt': 24000}), format='json')
    assert lan.post(A, {'cid': 'c1', 'amt': -10000, 'why': 'x'}, format='json').status_code == 403
    nha = user('Cô Hoa', 'nha')
    assert nha.post(A, {'cid': 'c1', 'amt': -10000, 'why': 'x'}, format='json').json()['code'] == 'need_approval'
    assert chu.post(A, {'cid': 'c1', 'amt': -100000, 'why': 'x'}, format='json').status_code == 400  # nợ 72.000: không âm
    j = chu.post(A, {'cid': 'c1', 'amt': -50000, 'why': 'Xoá nợ khó đòi'}, format='json').json()
    assert j['no'] == 'DCK000001' and j['cust']['debt'] == 22000
    assert DebtAdj.objects.get(no=j['no']).alloc == [{'no': 'HD000001', 'amt': 48000}, {'no': 'HD000002', 'amt': 2000}]  # HĐ cũ trước
    assert [o['no'] for o in j['owed']] == ['HD000002'] and j['owed'][0]['left'] == 22000
    hoa, chu_u = User.objects.get(name='Cô Hoa'), User.objects.get(name='Chủ')
    j = nha.post(A, {'cid': 'c1', 'amt': 30000, 'why': 'Lệch khi đối chiếu', 'appr': appr_token(chu_u, hoa)}, format='json').json()
    assert j['cust']['debt'] == 52000 and j['owed'][0] == {'no': '', 'at': '', 'age': 0, 'total': 30000, 'debt': 30000, 'left': 30000}  # tăng: nợ không gắn HĐ
    assert [a['no'] for a in cust(chu)['adjs']] == ['DCK000002', 'DCK000001']
    assert CustMove.objects.filter(kind='dc').count() == 2


def test_khach_moi_no_dau_ky(shop):  # noqa: F811
    chu, lan = shop
    body = {'name': 'Khách Lát D', 'type': 'than', 'phones': [{'n': '0944222333', 'lb': 'Chính'}, {'n': '0944222444', 'lb': 'Kế toán'}], 'd0': 500000}
    assert lan.post('/api/v1/sales/customers', body, format='json').status_code == 403
    r = chu.post('/api/v1/sales/customers', body, format='json').json()
    assert r['debt'] == 500000 and r['phone'] == '0944222333' and len(r['phones']) == 2 and r['adjs'][0]['why'] == 'Nợ đầu kỳ' and r['adjs'][0]['d'] is None
