"""DT-2C1 gộp hồ sơ khách ("đồng ý DT-2"): chỉ Chủ + PIN (mã duyệt, kể cả Chủ đang đăng nhập) · xem trước · chuyển HĐ (cả vai mua hộ), nợ, điểm,
SĐT (tối đa 3, số thừa vào ghi chú), địa chỉ · giữ nhóm giá / hạn mức hồ sơ giữ lại · hồ sơ bị gộp lưu trữ "đã gộp vào" · chặn: chính nó, đã lưu trữ."""
from core.auth import appr_token
from core.models import User
from sales.models import Customer, Invoice
from sales.tests import bill, keo, shop  # noqa: F401

A = {'id': 'a1', 'name': 'Anh Tùng (trùng)', 'type': 'than', 'member': True, 'group': 'Lẻ', 'limit': 200000,
     'phones': [{'n': '0944 444 444', 'lb': 'Chính'}], 'addrs': [{'addr': '12 Lê Lợi', 'fee': 20000}]}


def test_gop_ho_so(shop):  # noqa: F811
    chu, lan = shop
    assert chu.post('/api/v1/sales/customers', A, format='json').status_code == 201
    # hồ sơ trùng (tạo trước khi có chặn trùng SĐT): cùng số 0903 000 412, thêm số vợ
    Customer.objects.filter(pk='a1').update(phones=[{'n': '0903 000 412', 'lb': 'Chính'}, {'n': '0911 111 111', 'lb': 'Vợ'}])
    Customer.objects.filter(pk='c1').update(phones=[{'n': '0903000412', 'lb': 'Chính'}, {'n': '0922 222 222', 'lb': 'Số 2'}])
    lan.post('/api/v1/sales/invoices', bill('m1', [keo(1, 24000)], 24000, {'debt': 24000}, cid='a1'), format='json')
    lan.post('/api/v1/sales/invoices', bill('m2', [keo(2, 48000)], 48000, {'cash': 48000}, buyer='a1'), format='json')
    M = '/api/v1/sales/merge'
    assert lan.post(M, {'src': 'a1', 'dst': 'c1', 'preview': True}, format='json').status_code == 403
    assert chu.post(M, {'src': 'a1', 'dst': 'a1', 'preview': True}, format='json').status_code == 400
    pv = chu.post(M, {'src': 'a1', 'dst': 'c1', 'preview': True}, format='json').json()
    assert pv['hd'] == 3 and pv['debt'] == 24000 and [p['n'] for p in pv['phones']] == ['0903000412', '0922 222 222', '0911 111 111'] and pv['extra'] == []
    assert pv['keep'] == {'group': 'Thợ', 'limit': 100000}
    assert set(pv['diff']) == {'Nhóm giá', 'Hạn mức'}
    r = chu.post(M, {'src': 'a1', 'dst': 'c1'}, format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'  # Chủ đang đăng nhập vẫn phải gõ PIN
    u = User.objects.get(name='Chủ')
    j = chu.post(M, {'src': 'a1', 'dst': 'c1', 'appr': appr_token(u, u)}, format='json').json()
    c = j['cust']
    assert c['debt'] == 24000 and c['group'] == 'Thợ' and c['limit'] == 100000 and len(c['phones']) == 3
    assert c['addrs'][-1]['addr'] == '12 Lê Lợi'
    assert [p['lb'] for p in c['phones']] == ['Chính', 'Số 2', 'Vợ']
    assert Invoice.objects.filter(customer_id='c1').count() == 2 and Invoice.objects.filter(buyer_id='c1').count() == 1
    a = Customer.objects.get(pk='a1')
    assert a.arch and a.merged == 'c1' and 'Đã gộp vào Anh Tùng' in a.memo
    assert chu.post(M, {'src': 'a1', 'dst': 'c1', 'preview': True}, format='json').status_code == 400  # đã lưu trữ
