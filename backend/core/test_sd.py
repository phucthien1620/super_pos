"""P20 Soạn đơn (SD-1…SD-5): người chỉ soạn đơn bị chặn mọi lệnh ngoài soạn / gửi đơn; danh mục, khách không có giá / vốn / tồn / nợ;
đơn soạn: quầy nào rảnh nhận trước → đang tính → trả lại sửa (bắt buộc lời nhắn) → gửi lại → thanh toán → "Đã thanh toán HĐ …"."""
from rest_framework.test import APIClient

from core.models import User
from core.test_mm import sync
from sales.tests import bill, keo, shop  # noqa: F401 — fixture shop


def soan(chu, **kw):
    r = chu.post('/api/v1/auth/staff', {'name': 'Hùng', 'role': 'nv', 'soan': True, **kw}, format='json')
    assert r.status_code == 201 and r.json()['user']['soan'] is True
    User.objects.filter(name='Hùng').update(must_change=False)  # đã đổi PIN tạm
    c = APIClient()
    c.force_authenticate(User.objects.get(name='Hùng'))
    return c


def test_chan_lenh_va_loc_truong(shop):  # noqa: F811
    chu, lan = shop
    h = soan(chu)
    for path in ('/api/v1/catalog', '/api/v1/sales/customers', '/api/v1/sales/invoices', '/api/v1/purchase', '/api/v1/cash', '/api/v1/drafts', '/api/v1/docs'):
        assert h.get(path).status_code == 403, path
    assert h.post('/api/v1/sales/invoices', bill('x1', [keo(1, 24000)], 24000, {'cash': 24000}), format='json').status_code == 403
    assert h.post('/api/v1/mm/sync', {'may': 'dth'}, format='json').status_code == 403
    assert h.get('/api/v1/auth/me').json()['soan'] is True
    c = h.get('/api/v1/sd/cat').json()
    txt = str(c)
    keo_ = next(p for p in c['products'] if p['id'] == 'keo')
    assert c['pv'] is False and keo_['st3'] == 'con' and not {'base', 'floor', 'stock', 'costFix', 'tiers', 'gp'} & keo_.keys()
    son = next(p for p in c['products'] if p['id'] == 'son5')
    assert son['variants']['keys'] == ['5L'] and 'price' not in son['variants'] and 'cost' not in son['variants']
    assert all(set(u) == {'n', 'f'} for p in c['products'] for u in p['units'])
    assert '24000' not in txt and '17300' not in txt and 'debt' not in txt and 'limit' not in txt and 'group' not in txt
    assert [x['name'] for x in c['custs']] == ['Anh Tùng']
    # Chủ bật "Được xem giá bán": thấy giá niêm yết, vẫn không thấy vốn
    hid = User.objects.get(name='Hùng').id
    assert chu.patch(f'/api/v1/auth/staff/{hid}', {'pv': True}, format='json').json()['pv'] is True
    h.force_authenticate(User.objects.get(pk=hid))
    c = h.get('/api/v1/sd/cat').json()
    assert next(p for p in c['products'] if p['id'] == 'keo')['base'] == 24000 and '17300' not in str(c)
    # chỉ nhân viên mới là người soạn; đổi sang Người nhà thì bỏ cờ
    assert chu.patch(f'/api/v1/auth/staff/{hid}', {'role': 'nha'}, format='json').json()['soan'] is False
    # nhân viên thường không bị chặn
    assert lan.get('/api/v1/catalog').status_code == 200


def test_luong_don_soan(shop):  # noqa: F811
    chu, lan = shop
    h = soan(chu)
    sync(lan, 'q1'), sync(chu, 'q2')
    ln = [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'note': 'lấy lon mới', 'total': 1},
          {'pid': 'son5', 'vid': '5L', 'unit': 'lít', 'qty': 0.25, 'as': '1 xị'}]
    assert h.post('/api/v1/sd/orders', {'may': 'dth', 'lines': [{'pid': 'son5', 'unit': 'lon', 'qty': 1}]}, format='json').status_code == 400  # chưa chọn loại
    assert h.post('/api/v1/sd/orders', {'may': 'dth', 'lines': [{'pid': 'keo', 'unit': 'lon', 'qty': 0}]}, format='json').status_code == 400
    g = h.get('/api/v1/sd/orders').json()
    assert sorted(q['quay'] for q in g['quays']) == ['Quầy 1', 'Quầy 2']
    o = h.post('/api/v1/sd/orders', {'may': 'dth', 'quay': 'Điện thoại Hùng', 'cust': {'id': 'c1'}, 'lines': ln, 'msg': 'khách chờ xe tải'},
               format='json').json()
    assert o['st'] == 'cho' and o['to'] == '' and 'total' not in o['lines'][0]
    # quầy nào rảnh: cả hai quầy thấy; Lan nhận trước, Chủ nhận sau bị báo
    for c, may in ((lan, 'q1'), (chu, 'q2')):
        x = sync(c, may)['orders']
        assert [(y['kind'], y['st'], y['from']['user'], y['msg']) for y in x] == [('soan', 'cho', 'Hùng', 'khách chờ xe tải')] and 'bill' not in x[0]
    t = lan.post(f"/api/v1/mm/take/{o['id']}", {'may': 'q1'}, format='json').json()
    assert t['sd']['lines'][1]['as'] == '1 xị' and t['sd']['cust'] == {'id': 'c1'}
    r = chu.post(f"/api/v1/mm/take/{o['id']}", {'may': 'q2'}, format='json')
    assert r.status_code == 409 and 'Lan · Quầy 1' in r.json()['message']
    assert h.get('/api/v1/sd/orders').json()['orders'][0]['by'] == 'Lan · Quầy 1'
    # trả lại sửa: bắt buộc lời nhắn; quầy khác (không nhận) không trả được
    assert lan.post(f"/api/v1/mm/back/{o['id']}", {'may': 'q1', 'msg': ' '}, format='json').status_code == 400
    assert chu.post(f"/api/v1/mm/back/{o['id']}", {'may': 'q2', 'msg': 'x'}, format='json').status_code == 409
    assert lan.post(f"/api/v1/mm/back/{o['id']}", {'may': 'q1', 'msg': 'Keo hết lon nhỏ, đổi lon lớn'}, format='json').json()['st'] == 'tra'
    m = h.get('/api/v1/sd/orders').json()['orders'][0]
    assert m['st'] == 'tra' and m['back'] == 'Keo hết lon nhỏ, đổi lon lớn'
    assert sync(chu, 'q2')['orders'] == []
    # sửa rồi gửi lại riêng Quầy 2
    nc = {'isNew': True, 'name': 'Chú Ba', 'phone': '0909'}
    o = h.post('/api/v1/sd/orders', {'may': 'dth', 'cust': nc, 'lines': ln[:1], 'to': 'q2', 'edit': o['id']}, format='json').json()
    assert o['st'] == 'cho' and o['back'] == '' and o['cust'] == {'isNew': True, 'name': 'Chú Ba', 'phone': '0909'}
    assert sync(lan, 'q1')['orders'] == [] and len(sync(chu, 'q2')['orders']) == 1
    assert h.post('/api/v1/sd/orders', {'may': 'dth', 'lines': ln[:1], 'edit': o['id']}, format='json').status_code == 409  # không còn trả lại
    chu.post(f"/api/v1/mm/take/{o['id']}", {'may': 'q2'}, format='json')
    r = chu.post('/api/v1/sales/invoices', {**bill('sd1', [keo(2, 48000)], 48000, {'cash': 48000}), 'cid': 'walk', 'sd': o['id']}, format='json')
    assert r.status_code == 201, r.json()
    m = h.get('/api/v1/sd/orders').json()['orders'][0]
    assert m['st'] == 'xong' and m['hd'] == r.json()['no']
    # nháp đang soạn: của riêng người soạn, quầy không thấy trong kho nháp
    assert h.put('/api/v1/sd/draft', {'lines': ln[:1], 'cust': None}, format='json').status_code == 204
    assert h.get('/api/v1/sd/draft').json()['lines'][0]['pid'] == 'keo'
    assert all(d['kind'] != 'sd' for d in chu.get('/api/v1/drafts').json())
