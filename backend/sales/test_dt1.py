"""DT-1 Đối tác ("đồng ý DT-C1"): SĐT mới trùng khách khác bị chặn (POS "VẪN TẠO" = dupOk) · ghi chú chung · liên kết khách ↔ NCC (một NCC một khách,
chỉ Chủ / Người nhà) · hồ sơ đầy đủ (HĐ khách lẻ cùng SĐT, mua 12 tháng + nợ NCC chỉ quản lý) · cấn trừ (≤ khoản nhỏ hơn, Người nhà cần PIN Chủ,
2 phiếu điều chỉnh) · lưu trữ chặn khi còn nợ · xe / thợ ngoài: sửa, lưu trữ, khách liên kết."""
from catalog.test_hh5 import bill, shop  # noqa: F401 (fixture)
from catalog.tests import user
from core.models import User
from purchase.models import SupMove
from sales.models import CustMove

C = '/api/v1/sales/customers'


def one(cl, cid, arch=False):
    return next(x for x in cl.get(C, {'arch': '1'} if arch else {}).json() if x['id'] == cid)


def put(cl, cid, **kw):
    return cl.put(f'{C}/{cid}', {**one(cl, cid), **kw}, format='json')


def test_doi_tac(shop):  # noqa: F811
    chu, lan = shop
    nha = user('Hoa', 'nha')
    a = chu.post(C, {'name': 'Anh Tư Thầu', 'phones': [{'n': '0909 111 222', 'lb': 'Chính'}, {'n': '0918333444', 'lb': 'Kế toán', 'nm': 'Chị Hạnh'}],
                     'limit': 5000000, 'group': 'Lẻ'}, format='json').json()['id']
    # SĐT trùng: chặn, kể cả số phụ, gõ khác dấu cách; POS "VẪN TẠO" (dupOk) vẫn tạo được
    r = chu.post(C, {'name': 'Thử', 'phones': [{'n': '0918 333 444', 'lb': 'Chính'}]}, format='json')
    assert r.status_code == 400 and 'đã thuộc khách "Anh Tư Thầu"' in r.json()['message']
    assert chu.post(C, {'name': 'Người nhà anh Tư', 'phones': [{'n': '0918333444', 'lb': 'Chính'}], 'dupOk': True}, format='json').status_code == 201
    b = chu.post(C, {'name': 'Chị Mai', 'phones': [{'n': '0912555777', 'lb': 'Chính'}]}, format='json').json()['id']
    assert 'đã thuộc' in put(chu, b, phones=[{'n': '0912555777', 'lb': 'Chính'}, {'n': '0909111222', 'lb': 'Số 2'}]).json()['message']
    # nhân viên: sửa ghi chú, SĐT được; liên kết NCC, lưu trữ không
    assert put(lan, a, memo='Lấy hàng sáng sớm').status_code == 200 and one(chu, a)['memo'] == 'Lấy hàng sáng sớm'
    sid = chu.post('/api/v1/purchase/suppliers', {'name': 'Kim khí Thành Long', 'phone': '0909111222', 'term': 30}, format='json').json()['id']
    assert put(lan, a, sup=sid).status_code == 403 and put(lan, a, arch=True).status_code == 403
    assert put(chu, a, sup=sid).status_code == 200 and one(chu, a)['sup'] == sid
    assert 'đã liên kết khách "Anh Tư Thầu"' in put(chu, b, sup=sid).json()['message']  # một NCC một khách
    assert put(lan, a, memo='x').status_code == 200  # nhân viên lưu cả hồ sơ (gửi lại đúng liên kết cũ) không bị chặn
    assert next(s for s in chu.get('/api/v1/purchase').json()['sup'] if s['id'] == sid)['cid'] == a
    # nợ hai bên
    chu.post('/api/v1/sales/adjs', {'cid': a, 'amt': 500000, 'why': 'Nợ đầu kỳ', 'dau': True}, format='json')
    chu.post('/api/v1/purchase/adjs', {'sid': sid, 'amt': 300000, 'why': 'Nợ đầu kỳ', 'dau': True}, format='json')
    # hồ sơ: HĐ khách lẻ cùng SĐT (gõ khác dấu cách) · quản lý thấy mua 12 tháng + nợ NCC, nhân viên không
    chu.post('/api/v1/sales/invoices', {**bill('dt1', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000}], 24000),
                                        'walk': {'name': 'Anh Tư', 'phone': '0909.111.222'}}, format='json')
    k = chu.get(f'{C}/{a}/card').json()
    assert [w['name'] for w in k['walk']] == ['Anh Tư'] and k['sup'] == {'id': sid, 'name': 'Kim khí Thành Long', 'debt': 300000} and k['buy'] == 0
    k = lan.get(f'{C}/{a}/card').json()
    assert 'sup' not in k and 'buy' not in k and len(k['walk']) == 1
    # cấn trừ
    o = '/api/v1/sales/offset'
    assert lan.post(o, {'cid': a, 'amt': 100000}, format='json').status_code == 403
    assert nha.post(o, {'cid': a, 'amt': 100000}, format='json').json()['code'] == 'need_approval'
    assert 'Tối đa 300.000đ' in chu.post(o, {'cid': a, 'amt': 400000}, format='json').json()['message']
    boss = User.objects.get(name='Chủ')
    tok = nha.post('/api/v1/auth/approve', {'user': boss.id, 'pin': '204816', 'why': 'Cấn trừ'}, format='json').json()['tok']
    r = nha.post(o, {'cid': a, 'amt': 200000, 'note': 'đối chiếu T10', 'appr': tok}, format='json').json()
    assert r['cust']['debt'] == 300000 and r['supDebt'] == 100000 and r['by'] == 'Chủ'
    assert CustMove.objects.get(ref=r['dck']).amt == -200000 and SupMove.objects.get(ref=r['dc']).amt == -200000
    # lưu trữ: còn nợ thì chặn; hết nợ thì được, rời danh sách thường, có ở ?arch=1
    assert 'Còn nợ 300.000đ' in put(chu, a, arch=True).json()['message']
    chu.post('/api/v1/sales/adjs', {'cid': a, 'amt': -300000, 'why': 'Khác: xoá', 'd': ''}, format='json')
    assert put(chu, a, arch=True).status_code == 200
    assert all(x['id'] != a for x in chu.get(C).json()) and one(chu, a, arch=True)['arch'] is True
    # thợ ngoài gắn khách: danh sách xe / thợ (công chỉ quản lý thấy) · sửa / lưu trữ chỉ quản lý
    x = chu.post('/api/v1/sales/partners', {'cid': b}, format='json').json()['id']
    d = next(z for z in chu.get('/api/v1/sales/drivers').json() if z['id'] == x)
    assert d['kind'] == 'th' and d['cname'] == 'Chị Mai' and d['cong'] == 0
    assert 'cong' not in next(z for z in lan.get('/api/v1/sales/drivers').json() if z['id'] == x)
    assert lan.put(f'/api/v1/sales/drivers/{x}', {'name': 'X'}, format='json').status_code == 403
    assert next(z for z in chu.put(f'/api/v1/sales/drivers/{x}', {'name': 'Chị Mai (thợ)', 'arch': True}, format='json').json() if z['id'] == x)['arch'] is True
    assert chu.get(f'{C}/{b}/card').json().get('tho') is None  # thợ đã lưu trữ: không còn nhãn
