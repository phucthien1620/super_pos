"""POS-2 ("đồng ý POS-2C1…C6"): C2 thẻ khách sửa địa chỉ (mọi vai trò, nhật ký) · đổi nhóm giá lưu hồ sơ (nhân viên cần mã duyệt PIN Chủ) ·
C4 sổ Hoá đơn gửi vốn lúc bán từng dòng + vốn hàng trả cho Chủ / Người nhà, nhân viên ngoài không nhận."""
from catalog.models import Product
from catalog.tests import user
from core.auth import appr_token
from core.models import AuditLog, User
from sales.tests import bill, cust, keo, shop  # noqa: F401 (fixture)

C1 = '/api/v1/sales/customers/c1'


def test_dia_chi_nhom_gia(shop):  # noqa: F811
    chu, lan = shop
    c = cust(lan)
    r = lan.put(C1, {**c, 'addrs': [{'addr': 'Kho 9 Nguyễn Huệ', 'recv': '', 'phone': '', 'fee': 0, 'last': ''}]}, format='json')
    assert r.status_code == 200 and r.json()['addrs'][0]['addr'] == 'Kho 9 Nguyễn Huệ'  # nhân viên sửa địa chỉ được
    log = AuditLog.objects.filter(action='cust_edit', obj='c1').latest('id')
    assert 'Kho 9' in str(log.after['addrs']) and log.before['addrs'] == '[]'
    c = cust(lan)
    assert lan.put(C1, {**c, 'group': 'Lẻ'}, format='json').status_code == 403  # đổi nhóm giá không mã duyệt
    user('Hoa', 'nha')
    nha = User.objects.get(name='Hoa')
    lan_u, chu_u = User.objects.get(name='Lan'), User.objects.get(name='Chủ')
    assert lan.put(C1, {**c, 'group': 'Lẻ', 'grpAppr': appr_token(nha, lan_u)}, format='json').status_code == 403  # mã Người nhà: không đủ (cần Chủ)
    assert lan.put(C1, {**c, 'group': 'Lẻ', 'limit': 0, 'grpAppr': appr_token(chu_u, lan_u)}, format='json').status_code == 403  # kèm đổi hạn mức: không
    r = lan.put(C1, {**c, 'group': 'Lẻ', 'grpAppr': appr_token(chu_u, lan_u)}, format='json')
    assert r.status_code == 200 and r.json()['group'] == 'Lẻ'
    log = AuditLog.objects.filter(action='cust_edit', obj='c1').latest('id')
    assert log.before['group'] == 'Thợ' and log.after['group'] == 'Lẻ' and log.after['duyệt'] == 'Chủ'
    assert chu.put(C1, {**cust(chu), 'group': 'Thợ'}, format='json').status_code == 200  # Chủ / Người nhà: thẳng


def test_von_lai_tung_hd(shop):  # noqa: F811
    chu, lan = shop
    assert lan.post('/api/v1/sales/invoices', bill('p2', [keo(2, 48000)], 48000, {'cash': 48000}), format='json').status_code == 201
    Product.objects.filter(pk='keo').update(cost_fix=20000)  # vốn đổi sau khi bán: HĐ vẫn theo vốn lúc bán
    rt = {'hd': 'HD000001', 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'how': 'Tiền mặt', 'back': 'kho', 'reason': 'Dư'}
    assert lan.post('/api/v1/sales/returns', rt, format='json').status_code == 201
    j = chu.get('/api/v1/sales/invoices').json()
    assert j['invoices'][0]['lines'][0]['c'] == 34600 and j['rets'][0]['c'] == 17300  # 2 × 17.300 lúc bán · hàng trả 1 × 17.300
    n = lan.get('/api/v1/sales/invoices').json()
    assert 'c' not in n['invoices'][0]['lines'][0] and 'c' not in n['rets'][0] and 'xf' not in n['invoices'][0]  # nhân viên ngoài không nhận vốn
