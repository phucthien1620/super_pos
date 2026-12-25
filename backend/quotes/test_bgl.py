"""GMH-1 + BGL-1 ("đồng ý" 2026-11-23, wireframe gmh-1.html): báo giá qua điện thoại không khách (số gọi đến chỉ lưu máy chủ) ·
dòng bill lấy giá từ báo giá (bq / bqi): còn hạn + dòng đã duyệt → không hỏi PIN lần hai; thanh toán xong BG ghi SL chốt + ghi chú ·
huỷ / sửa giá BG ĐT · hạn mặc định chỉ Chủ đổi · giá cũ ghi thêm theo người mua hộ."""
from quotes.models import Doc
from quotes.tests import KEO, act, tok
from sales.models import Invoice
from sales.test_kh1 import HUNG
from sales.tests import bill, keo, shop  # noqa: F401

TEL = {'kind': 'quote', 'tel': {'ph': '0909 123 123', 'name': ' Anh Sáu ', 'note': 'anh sửa nhà hẻm 5'}, 'days': 1,
       'lines': [{**KEO, 'qty': 20, 'price': 20000}, {**KEO, 'qty': 2, 'price': 26000}]}


def sell(c, b):
    return c.post('/api/v1/sales/invoices', b, format='json')


def test_bgl_tel_quote_sell_close(shop):  # noqa: F811
    chu, lan = shop
    r = lan.post('/api/v1/docs', TEL, format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'  # nhân viên ngoài báo dưới sàn → duyệt như POS
    d = lan.post('/api/v1/docs', {**TEL, 'appr': tok(lan)}, format='json').json()['doc']
    assert d['cid'] == '' and d['status'] == 'Đã gửi' and d['expOff'] == 1 and d['tel']['p3'] == '123' and (d['tel']['ph'], d['tel']['name']) == ('0909123123', 'Anh Sáu')  # BGL-3
    assert d['tel']['note'] == 'anh sửa nhà hẻm 5' and d['lines'][0]['ok'] and Doc.objects.get(no=d['no']).data['tel']['ph'] == '0909123123'
    assert lan.post('/api/v1/docs', {**TEL, 'uid': 'h0', 'tel': {}, 'days': 0, 'lines': [KEO]}, format='json').json()['doc']['expOff'] == 0  # hạn: hôm nay
    assert lan.post('/api/v1/docs', {'kind': 'quote', 'lines': [KEO]}, format='json').status_code == 400  # không khách, không phải ĐT
    assert lan.post('/api/v1/docs', {'kind': 'quote', 'cid': 'c1', 'days': 0, 'lines': [KEO]}, format='json').json()['doc']['expOff'] == 1
    # bill không lấy giá báo: dưới sàn → cần duyệt; lấy giá báo (bq): không hỏi lần hai
    r = sell(lan, bill('t1', [keo(5, 100000)], 100000, {'cash': 100000}))
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'
    r = sell(lan, bill('t2', [keo(5, 100000, bq=d['no'], bqi=0, bqn='khách nói 18.000')], 100000, {'cash': 100000}))
    assert r.status_code == 201, r.json()
    q = r.json()['docs'][0]
    assert q['no'] == d['no'] and q['status'] == 'Chốt một phần' and q['bill'] == r.json()['no'] and [x['cq'] for x in q['lines']] == [5, 0]
    assert 'khách nói 18.000' in q['follow'][-1]['t'] and Invoice.objects.get(no=r.json()['no']).info['bq'] == [{'no': d['no'], 'n': 'khách nói 18.000'}]
    r = sell(lan, bill('t3', [keo(1, 20000, bq=d['no'], bqi=0)], 20000, {'cash': 20000}))
    assert r.status_code == 400 and 'đã đóng' in r.json()['message']  # máy khác vừa bán → báo, không ghi đè


def test_bgl_expired_void_price(shop):  # noqa: F811
    chu, lan = shop
    d = chu.post('/api/v1/docs', {**TEL, 'days': 0}, format='json').json()['doc']
    Doc.objects.filter(no=d['no']).update(data={**Doc.objects.get(no=d['no']).data, 'expOff': Doc.objects.get(no=d['no']).data['expOff'] - 1})
    r = sell(lan, bill('e1', [keo(1, 20000, bq=d['no'], bqi=0)], 20000, {'cash': 20000}))
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'  # hết hạn: giá dưới sàn phải duyệt lại
    q = chu.post('/api/v1/docs', {'kind': 'quote', 'cid': 'c1', 'lines': [KEO]}, format='json').json()['doc']
    assert act(chu, q['no'], a='void').status_code == 400  # chỉ BG ĐT
    t = chu.post('/api/v1/docs', {**TEL, 'uid': 'v2'}, format='json').json()['doc']
    assert act(lan, t['no'], a='price', p=[27000]).status_code == 200
    o = act(lan, t['no'], a='price', p=[27000]).json()
    assert o['message'] == 'Chưa đổi giá dòng nào'
    t2 = Doc.objects.get(no=t['no']).data
    assert t2['ver'] == 2 and t2['lines'][0]['price'] == 27000 and 'Sửa giá (v2)' in t2['follow'][-1]['t']
    o = act(lan, t['no'], a='void', why='Báo nhầm giá').json()['doc']
    assert o['status'] == 'Đã huỷ' and act(lan, t['no'], a='price', p=[28000]).status_code == 400


def test_bgl_setting_owner_only(shop):  # noqa: F811
    chu, lan = shop
    s = chu.get('/api/v1/catalog').json()['shop']
    assert lan.put('/api/v1/catalog/settings/shop', {**s, 'bg': {'tel': 1, 'le': 3, 'quen': 7, 'off': 3}}, format='json').status_code == 403
    assert chu.put('/api/v1/catalog/settings/shop', {**s, 'bg': {'tel': 5}}, format='json').status_code == 400
    assert chu.put('/api/v1/catalog/settings/shop', {**s, 'bg': {'tel': 0, 'le': 3, 'quen': 10, 'off': 2}}, format='json').status_code == 200


def test_gmh_prices_by_buyer(shop):  # noqa: F811
    chu, lan = shop
    assert chu.post('/api/v1/sales/customers', HUNG, format='json').status_code == 201
    assert sell(chu, bill('g1', [keo(2, 48000)], 48000, {'cash': 48000}, buyer='c2')).status_code == 201  # Hùng mua hộ Tùng 24.000
    assert sell(chu, bill('g2', [keo(1, 26000)], 26000, {'cash': 26000}, cid='c2', group='Lẻ')).status_code == 201  # Hùng tự mua 26.000
    cs = {x['id']: x for x in chu.get('/api/v1/sales/customers').json()}
    t, h = cs['c1']['pm'], cs['c2']['pm']
    assert t['keo||lon'][0]['p'] == 24000 and t['keo||lon'][0]['b'] == 'c2'  # Tùng: lần Hùng mua hộ (ưu tiên cặp)
    assert h['keo||lon'][0]['p'] == 26000 and 'b' not in h['keo||lon'][0]  # Hùng tự mua
    assert h['h|keo||lon'][0]['p'] == 24000 and h['h|keo||lon'][0]['cho'] == 'Anh Tùng' and h['h|keo||lon'][0]['ch'] == 'c1'


def test_bgl2_tel_hist(shop):  # noqa: F811
    """BGL-2 (wireframe bgl-2.html): lịch sử số gọi đến — mua / không mua / đang chờ; BG gắn khách vẫn đếm; số gọi đến của BG đã gắn khách (tph) không gửi ra."""
    chu, lan = shop
    ok = {**TEL, 'lines': [{**KEO, 'qty': 20, 'price': 26000}]}
    a = chu.post('/api/v1/docs', {**ok, 'uid': 'a'}, format='json').json()['doc']
    v = chu.post('/api/v1/docs', {**ok, 'uid': 'v'}, format='json').json()['doc']
    act(chu, v['no'], a='void', why='Báo nhầm')
    chu.post('/api/v1/docs', {**ok, 'uid': 'c', 'cid': 'c1', 'tel': {'ph': '0909123123'}}, format='json')  # gắn khách → tph
    chu.post('/api/v1/docs', {**ok, 'uid': 'o', 'tel': {'ph': '0911000111'}}, format='json')  # số khác
    assert sell(lan, bill('b1', [keo(5, 130000, bq=a['no'], bqi=0)], 130000, {'cash': 130000})).status_code == 201
    assert lan.get('/api/v1/docs/tel?ph=0909').status_code == 400
    h = lan.get('/api/v1/docs/tel?ph=0909 123 123').json()
    assert (h['n'], h['b'], h['x'], h['w']) == (3, 1, 1, 1), h
    assert [r['st'] for r in h['rows']] == ['Đã gửi', 'Đã huỷ', 'Chốt một phần'] and h['rows'][2]['bill'] and h['rows'][0]['off'] == 0
    assert h['rows'][0]['items'] and '?' not in h['rows'][0]['items'] and h['rows'][0]['total'] == 520000
    ds = lan.get('/api/v1/docs').json()
    assert all('tph' not in x for x in ds)
    t = next(x for x in ds if x['no'] == a['no'])['tel']
    assert (t['n'], t['nb']) == (3, 1)  # hộp hỏi khi khách đến: số lần của số này
    assert 'n' not in next(x for x in ds if x.get('tel') and x['tel']['p3'] == '111')['tel']  # mới 1 lần → không ghi


def test_bgl4_walk_history(shop):  # noqa: F811
    """BGL-4: gõ SĐT khách chưa lưu → báo giá + hoá đơn khách mua nhanh cùng số (số lưu có dấu cách / +84 vẫn khớp) + tên lần gần nhất; HĐ khách có hồ sơ, số khác không tính."""
    chu, lan = shop
    ok = {**TEL, 'lines': [{**KEO, 'qty': 2, 'price': 26000}]}
    chu.post('/api/v1/docs', {**ok, 'uid': 'a'}, format='json')
    w = lambda u, name, phone, **kw: sell(chu, bill(u, [keo(1, 26000)], 26000, {'cash': 26000}, cid='walk', group='Lẻ', walk={'name': name, 'phone': phone}, **kw))  # noqa: E731
    r1, r2 = w('w1', 'Sáu cũ', '0909 12 31 23'), w('w2', 'Anh Sáu mới', '+84 909.123.123')
    assert (r1.status_code, r2.status_code, w('w3', 'Khác', '0911 000 111').status_code) == (201, 201, 201), r1.json()
    assert sell(chu, bill('c1', [keo(1, 26000)], 26000, {'cash': 26000})).status_code == 201  # khách có hồ sơ
    h = lan.get('/api/v1/docs/tel?ph=0909123123').json()
    assert (h['n'], h['w'], h['hd']['n'], h['name']) == (1, 1, 2, 'Anh Sáu mới'), h
    x = h['hd']['rows'][0]
    assert x['no'] and x['off'] == 0 and x['total'] == 26000 and x['items'] and x['ret'] is False and 'cost' not in str(h)
    z = lan.get('/api/v1/docs/tel?ph=0988777666').json()
    assert (z['n'], z['hd']['n'], z['name']) == (0, 0, '')
