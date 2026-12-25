"""Bước 7c: báo giá · đơn đặt lưu máy chủ — V1 cọc / đợt giao / SL chốt qua thao tác có kiểm, V2 duyệt giá dưới sàn một lần,
V3 huỷ còn cọc (hoàn / trả trước, nhân viên cần mã duyệt), V4 thiếu tồn → Cần mua; bill từ phiếu cập nhật phiếu cùng lần ghi."""
from cash.models import Cash
from core.models import User
from purchase.services import board
from quotes.models import Dep
from sales.models import Invoice
from sales.services import balances
from sales.tests import bill, keo, shop, stock  # noqa: F401 — fixture shop

KEO = {'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 10, 'price': 24000}


def tok(c, why='Dưới giá sàn', lv=None):
    lv = lv if lv is not None else ({'keo||lon': 20000} if why == 'Dưới giá sàn' else {})  # T5: mức duyệt theo dòng
    return c.post('/api/v1/auth/approve', {'user': User.objects.get(name='Chủ').id, 'pin': '204816', 'why': why, 'lv': lv}, format='json').json()['tok']


def act(c, no, **b):
    return c.post(f'/api/v1/docs/{no}/act', b, format='json')


def test_quote_send_version_result(shop):  # noqa: F811
    chu, lan = shop
    low = {'uid': 'q1', 'kind': 'quote', 'cid': 'c1', 'lines': [KEO, {**KEO, 'qty': 2, 'price': 20000}], 'free': [{'name': 'Máy bơm (mua hộ)', 'qty': 1, 'price': 2450000}],
           'disc': {'type': 'pct', 'val': 5}, 'recv': {'mode': 'ship', 'phone': '0903', 'addr': '12 Lê Lợi', 'fee': 30000}, 'days': 7}
    r = lan.post('/api/v1/docs', low, format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'  # V2: dưới sàn 22.000
    d = lan.post('/api/v1/docs', {**low, 'appr': tok(lan)}, format='json').json()['doc']
    assert d['no'] == 'BG000001' and d['status'] == 'Chưa gửi' and d['madeOff'] == 0 and d['expOff'] == 7 and d['lines'][1]['ok']
    assert lan.post('/api/v1/docs', {**low, 'appr': tok(lan)}, format='json').json()['doc']['no'] == 'BG000001'  # uid: không lập 2 lần
    # T5: mã duyệt mức 21.000 không dùng được cho dòng 20.000; mã không ghi mức cũng không
    for t in (tok(lan, lv={'keo||lon': 21000}), tok(lan, lv={})):
        r = lan.post('/api/v1/docs', {**low, 'uid': 'q1b', 'appr': t}, format='json')
        assert r.status_code == 403 and 'duyệt lại' in r.json()['message']
    d = act(lan, 'BG000001', a='sent', ch='zalo', call=2).json()['doc']
    assert d['status'] == 'Đã gửi' and d['callOff'] == 2 and d['sent']['ch'] == 'zalo'
    d = act(lan, 'BG000001', a='sent', ch='zalo', call=2).json()['doc']
    assert [f.get('n') for f in d['follow']] == [2]  # C5: gửi lại chỉ đếm thêm
    d = lan.post('/api/v1/docs/BG000001/version', {'lines': [KEO], 'days': 3, 'why': 'Khách bớt hàng'}, format='json').json()['doc']
    assert d['ver'] == 2 and d['status'] == 'Chưa gửi' and d['versions'][-1]['note'] == 'Khách bớt hàng' and not d['free']
    assert act(lan, 'BG000001', a='result', cq=[0]).status_code == 400  # không chốt phải có lý do
    d = act(lan, 'BG000001', a='result', cq=[0], why='Không có hàng').json()['doc']
    assert d['status'] == 'Không chốt' and any(x['pid'] == 'keo' and x['qty'] == 10 for x in board('need'))


def test_order_deposit_batches_bill(shop):  # noqa: F811
    chu, lan = shop
    q = lan.post('/api/v1/docs', {'kind': 'quote', 'cid': 'c1', 'lines': [KEO]}, format='json').json()['doc']
    r = lan.post('/api/v1/docs', {'kind': 'order', 'cid': 'c1', 'from': q['no'], 'lines': [{**KEO, 'qty': 60}], 'dep': 200000, 'depM': 'Chuyển khoản', 'b1': 'now'}, format='json').json()
    d = r['doc']
    assert d['no'] == 'DH000001' and d['dep'] == 200000 and d['depM'] == 'Chuyển khoản' and r['quote']['status'] == 'Chốt toàn phần' and r['quote']['toOrder'] == 'DH000001'
    assert Dep.objects.get(kind='thu').no == 'TC000001'
    assert d['batches'][0]['lines'] == [{'i': 0, 'qty': 50}]  # đợt 1 lấy ngay phần có sẵn (tồn 50)
    assert next(x for x in board('need') if x['pid'] == 'keo')['qty'] == 10  # V4: thiếu 10 lon → Cần mua
    # bill đợt 1 trừ cọc: cọc vượt cọc còn bị chặn
    body = bill('b1', [keo(50, 1200000, di=0)], 1000000, {'cash': 1000000}, dep=200000, src={'no': 'DH000001', 'batch': 1})
    assert lan.post('/api/v1/sales/invoices', {**body, 'dep': 300000, 'need': 900000, 'pay': {'cash': 900000}}, format='json').json()['code'] == 'mismatch'
    s = lan.post('/api/v1/sales/invoices', body, format='json').json()
    d = s['doc']
    assert d['lines'][0]['dq'] == 50 and d['batches'][0]['st'] == 'Đã giao' and d['batches'][0]['bill'] == s['no'] and d['depUsed'] == 200000
    assert d['status'] == 'Giao một phần' and stock('keo') == 0
    # đợt 2 + thu thêm cọc; huỷ đợt; khách sửa đơn không giảm dưới SL đã giao
    r = act(lan, 'DH000001', a='batch', q=[10], dep=50000, r={'mode': 'pickup', 'when': '2026-12-01'}).json()
    assert r['n'] == 2 and r['doc']['dep'] == 250000 and r['doc']['batches'][1]['due'] == '2026-12-01'
    assert act(lan, 'DH000001', a='batch', q=[11]).status_code == 400
    e = lan.post('/api/v1/docs/DH000001/edit', {'lines': [{**KEO, 'qty': 40, 'oi': 0}], 'why': 'bớt'}, format='json')
    assert e.status_code == 400 and 'SL đã giao' in e.json()['message']
    e = lan.post('/api/v1/docs/DH000001/edit', {'lines': [{**KEO, 'qty': 55, 'oi': 0}], 'why': 'Khách lấy 55'}, format='json').json()
    assert e['message'] == 'Chưa lưu được: Lần 2: Keo dán ống cần 10, còn 5'  # đợt đang chờ
    d = lan.post('/api/v1/docs/DH000001/edit', {'lines': [{**KEO, 'qty': 65, 'oi': 0}], 'why': 'Khách lấy 65'}, format='json').json()['doc']
    assert d['ver'] == 2 and d['lines'][0]['dq'] == 50 and d['batches'][1]['lines'][0]['i'] == 0
    # V3: huỷ khi còn cọc — nhân viên cần mã duyệt; chuyển thành tiền trả trước
    assert act(lan, 'DH000001', a='close', dep='tt').status_code == 403
    r = act(lan, 'DH000001', a='close', dep='tt', why='công trình dừng', appr=tok(lan, 'Huỷ còn cọc')).json()
    assert r['doc']['status'] == 'Đã chốt thiếu' and r['cust']['debt'] == -50000 and balances(['c1'])['c1'][0] == -50000
    assert act(lan, 'DH000001', a='dep', v=1000).status_code == 400  # đơn đã đóng


def test_approved_doc_price_skips_second_pin(shop):  # noqa: F811
    chu, lan = shop
    d = chu.post('/api/v1/docs', {'kind': 'order', 'cid': 'c1', 'lines': [{**KEO, 'qty': 2, 'price': 20000}]}, format='json').json()['doc']
    assert d['lines'][0]['ok']
    body = bill('b2', [keo(2, 40000, di=0)], 40000, {'cash': 40000}, src={'no': d['no']})
    assert lan.post('/api/v1/sales/invoices', body, format='json').status_code == 201  # V2: đúng giá đã duyệt → không hỏi PIN lần hai
    assert Invoice.objects.count() == 1
    assert Invoice.objects.get().lines.get().kh == {'t': 'bg', 'g': 'Thợ', 'no': d['no']}  # Hỗ trợ giá v2: khung = giá theo phiếu
    low = bill('b3', [keo(1, 20000)], 20000, {'cash': 20000})
    assert lan.post('/api/v1/sales/invoices', low, format='json').status_code == 403  # không từ phiếu: vẫn cần duyệt
    docs = lan.get('/api/v1/docs').json()
    assert docs[0]['status'] == 'Hoàn tất'


def test_order_from_approved_quote_keeps_price(shop):  # noqa: F811
    chu, lan = shop
    low = {**KEO, 'qty': 2, 'price': 20000}
    q = lan.post('/api/v1/docs', {'kind': 'quote', 'cid': 'c1', 'lines': [low], 'appr': tok(lan)}, format='json').json()['doc']
    r = lan.post('/api/v1/docs', {'kind': 'order', 'cid': 'c1', 'from': q['no'], 'lines': [low]}, format='json')
    assert r.status_code == 201 and r.json()['doc']['lines'][0]['ok']  # V2: giá đã duyệt ở báo giá còn hạn → đơn không hỏi lại
    assert lan.post('/api/v1/docs', {'kind': 'order', 'cid': 'c1', 'lines': [low]}, format='json').status_code == 403  # đơn mới không từ báo giá: cần duyệt


def test_close_forfeit_deposit(shop):  # noqa: F811
    chu, lan = shop  # V3 · người dùng giữ lựa chọn "khách mất cọc" (2026-10-12): tiệm giữ cọc, nợ khách không đổi
    d = chu.post('/api/v1/docs', {'kind': 'order', 'cid': 'c1', 'lines': [{**KEO, 'qty': 2}], 'dep': 30000}, format='json').json()['doc']
    assert act(chu, d['no'], a='close', dep='xx').status_code == 400
    assert act(lan, d['no'], a='close', dep='mat').status_code == 403
    r = act(lan, d['no'], a='close', dep='mat', why='khách bỏ', appr=tok(lan, 'Huỷ còn cọc')).json()
    assert r['doc']['status'] == 'Đã huỷ' and r['doc']['depUsed'] == 30000 and 'khách mất cọc' in r['doc']['why'] and 'cust' not in r
    assert Dep.objects.get(kind='mat').amt == -30000 and balances(['c1']).get('c1', [0])[0] == 0
    assert [(x.no, x.amt) for x in Cash.objects.filter(src='coc')] == [('TC000001', 30000)]  # 7d: cọc thu vào két; mất cọc không ra két


def test_leftover_deposit_after_full_delivery(shop):  # noqa: F811
    """A7 (2026-10-17): đơn giao đủ (Hoàn tất) mà cọc còn dư → 'close' chỉ xử lý cọc dư (hoàn / trả trước / bỏ cọc), trạng thái giữ Hoàn tất."""
    chu, lan = shop
    d = chu.post('/api/v1/docs', {'kind': 'order', 'cid': 'c1', 'lines': [{**KEO, 'qty': 2}], 'dep': 100000}, format='json').json()['doc']
    s = lan.post('/api/v1/sales/invoices', bill('b4', [keo(2, 48000, di=0)], 0, {}, dep=48000, src={'no': d['no']}), format='json').json()
    assert s['doc']['status'] == 'Hoàn tất' and s['doc']['depUsed'] == 48000  # cọc còn 52.000
    assert act(lan, d['no'], a='dep', v=1000).status_code == 400  # đơn đã đóng: thao tác khác vẫn chặn
    assert act(lan, d['no'], a='close', dep='hoan').status_code == 403  # nhân viên ngoài cần mã duyệt
    r = act(lan, d['no'], a='close', dep='hoan', m='Tiền mặt', appr=tok(lan, 'Cọc dư')).json()
    assert r['doc']['status'] == 'Hoàn tất' and r['doc']['depUsed'] == 100000 and 'Xử lý cọc dư' in r['doc']['log'][-1]['t']
    assert Dep.objects.get(kind='hoan').amt == -52000
    assert act(chu, d['no'], a='close', dep='hoan').json()['code'] == 'invalid'  # hết cọc dư: không xử lý lần hai


def test_dd1_drop_short_after_pick(shop):  # noqa: F811
    """DD-1 W5: soạn thiếu → đợt giao có 'bỏ phần thiếu' → lập bill đợt đó: đơn tự chốt thiếu, bỏ giữ hàng; cọc dư → Xử lý cọc dư.
    PS-1: người soạn theo dòng lưu vào HĐ (nội bộ)."""
    chu, lan = shop
    d = chu.post('/api/v1/docs', {'kind': 'order', 'cid': 'c1', 'lines': [{**KEO, 'qty': 10}], 'dep': 100000}, format='json').json()['doc']
    r = act(lan, d['no'], a='batch', q=[3], drop=True, now=True).json()
    assert r['doc']['batches'][0]['drop'] is True and 'bỏ phần thiếu' in r['doc']['log'][-1]['t']
    s = lan.post('/api/v1/sales/invoices', bill('dd1', [keo(3, 72000, di=0)], 0, {}, dep=72000, src={'no': d['no'], 'batch': 1},
                                               soan={'who': [{'n': 'Tuấn', 'c': 1}, {'n': ' ', 'c': 2}], 'hist': ['Tú → Tuấn 10:05']}), format='json').json()
    o = s['doc']
    assert o['status'] == 'Đã chốt thiếu' and o['hold'] is False and 'Bỏ phần thiếu sau soạn' in o['why'] and o['lines'][0]['dq'] == 3
    assert Invoice.objects.get(no=s['no']).info['soan'] == {'who': [{'n': 'Tuấn', 'c': 1}], 'hist': ['Tú → Tuấn 10:05']}
    r = act(chu, d['no'], a='close', dep='hoan', m='Tiền mặt').json()  # cọc dư 28.000
    assert r['doc']['status'] == 'Đã chốt thiếu' and Dep.objects.get(kind='hoan').amt == -28000
    # không đánh dấu bỏ phần thiếu → đơn vẫn mở
    d2 = chu.post('/api/v1/docs', {'kind': 'order', 'cid': 'c1', 'lines': [{**KEO, 'qty': 4}]}, format='json').json()['doc']
    act(lan, d2['no'], a='batch', q=[1], now=True)
    o = lan.post('/api/v1/sales/invoices', bill('dd2', [keo(1, 24000, di=0)], 24000, {'cash': 24000}, src={'no': d2['no'], 'batch': 1}), format='json').json()['doc']
    assert o['status'] == 'Giao một phần'
