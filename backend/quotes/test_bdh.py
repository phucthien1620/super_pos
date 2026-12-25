"""BDH-1 ("đồng ý" 2026-11-23, wireframe bdh-1.html): C2 đơn mới lấy ngay phần có sẵn + hẹn ngày phần còn lại (lần 2) ·
C3 báo giá hết hạn tự đóng · giờ lập · C4 đổi tên khách (tên gọi khác, nhật ký)."""
from quotes.tests import KEO
from sales.tests import shop  # noqa: F401


def test_c2_rest_batch(shop):  # noqa: F811
    chu, lan = shop
    b = {'kind': 'order', 'cid': 'c1', 'lines': [{**KEO, 'qty': 60}, {**KEO, 'qty': 1, 'price': 25000}], 'b1': 'now', 'rest': True, 'recv': {'mode': 'pickup', 'when': '2026-12-01'}}
    d = lan.post('/api/v1/docs', b, format='json').json()['doc']
    assert [x['n'] for x in d['batches']] == [1, 2]  # nhiều dòng: mỗi lần một phiếu (lỗi 2026-11-23: lần 1 lặp theo số dòng)
    assert [x['lines'] for x in d['batches']] == [[{'i': 0, 'qty': 50}, {'i': 1, 'qty': 1}], [{'i': 0, 'qty': 10}]]  # tồn 50: lần 1 lấy phần có, lần 2 hẹn phần còn lại
    assert 'due' not in d['batches'][0] and d['batches'][1]['due'] == '2026-12-01' and d['batches'][1]['st'] == 'Chờ giao'
    assert any(x['t'] == 'Lần 2: phần còn lại hẹn 01/12' for x in d['log'])
    d = lan.post('/api/v1/docs', {**b, 'uid': 'o2', 'rest': False}, format='json').json()['doc']
    assert not any('due' in x for x in d['batches'])  # không hẹn phần còn lại → không có lần hẹn ngày


def test_c3_expire_mk_wait(shop):  # noqa: F811
    from catalog.services import put_setting, setting
    from core.models import User
    from quotes.models import Doc
    from quotes.services import AUTO_WHY, _today
    chu, lan = shop
    a = lan.post('/api/v1/docs', {'kind': 'quote', 'cid': 'c1', 'lines': [KEO], 'days': 1}, format='json').json()['doc']
    b = lan.post('/api/v1/docs', {'kind': 'quote', 'uid': 'b', 'cid': 'c1', 'lines': [KEO], 'days': 1}, format='json').json()['doc']
    tel = lan.post('/api/v1/docs', {'kind': 'quote', 'uid': 't', 'tel': {}, 'days': 0, 'lines': [{**KEO, 'price': 30000}]}, format='json').json()['doc']
    assert a['mk'][10] == 'T' and a['mk'].endswith('+07:00')  # giờ lập (giờ máy tiệm)
    t = _today()
    for no, e in ((a['no'], t - 4), (b['no'], t - 3), (tel['no'], t - 1)):  # a quá 3 ngày · b đúng 3 ngày (còn nhắc) · BG ĐT hết hạn hôm qua
        x = Doc.objects.get(no=no); x.data['expOff'] = e; x.save()
    ds = {d['no']: d for d in lan.get('/api/v1/docs').json()}
    assert ds[a['no']]['status'] == 'Không chốt' and ds[a['no']]['why'] == AUTO_WHY and ds[a['no']]['follow'][-1]['by'] == 'Máy'
    assert ds[b['no']]['status'] == 'Chưa gửi' and ds[tel['no']]['status'] == 'Không chốt'
    s = setting('shop'); put_setting('shop', {**s, 'bg': {**(s.get('bg') or {}), 'off': 2}}, User.objects.get(name='Chủ'))
    assert {d['no']: d for d in lan.get('/api/v1/docs').json()}[b['no']]['status'] == 'Không chốt'  # số ngày theo Cài đặt
    # đơn: dòng thiếu tồn lúc lập → wt; báo khách hàng về (follow hv) → hết
    o = lan.post('/api/v1/docs', {'kind': 'order', 'uid': 'o', 'cid': 'c1', 'lines': [{**KEO, 'qty': 60}, {**KEO, 'qty': 1}]}, format='json').json()['doc']
    assert o['lines'][0].get('wt') == 1 and 'wt' not in o['lines'][1]
    o = lan.post(f'/api/v1/docs/{o["no"]}/act', {'a': 'follow', 't': 'Đã báo khách hàng về', 'hv': True}, format='json').json()['doc']
    assert not any('wt' in x for x in o['lines']) and o['follow'][-1]['t'] == 'Đã báo khách hàng về'


def test_c4_rename_customer(shop):  # noqa: F811
    from sales.tests import cust
    chu, lan = shop
    c = cust(lan)
    r = lan.put('/api/v1/sales/customers/c1', {**c, 'name': 'Ba Hùng – thợ điện Q8', 'alias': c['name']}, format='json')  # mọi vai trò đổi tên khách
    assert r.status_code == 200 and r.json()['name'] == 'Ba Hùng – thợ điện Q8' and r.json()['alias'] == c['name']
    h = lan.get('/api/v1/sales/names?k=kh&id=c1').json()
    assert h[0]['o'] == c['name'] and h[0]['n'] == 'Ba Hùng – thợ điện Q8' and h[0]['by']
    r = lan.put('/api/v1/sales/customers/c1', {**r.json(), 'name': '  '}, format='json')
    assert r.status_code == 400  # tên trống
