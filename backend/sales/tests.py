"""Bước 7a: bán hàng lưu máy chủ — trừ tồn, sổ nợ / điểm, S1 (giá sàn + hạn mức cần mã duyệt dùng một lần, tổng tiền khớp), đổi / trả, thu nợ, quyền."""
from datetime import timedelta

import pytest
from rest_framework.test import APIClient

from catalog.models import StockMove
from catalog.tests import CATS, KEO, ONG, user
from core.models import User
from sales.models import CustMove, Invoice

TUNG = {'id': 'c1', 'name': 'Anh Tùng', 'type': 'than', 'member': True, 'group': 'Thợ', 'phone': '0903000412', 'limit': 100000}
SON = {'id': 'son5', 'code': 'SON-5', 'name': 'Sơn Dulux', 'cat': 'son', 'units': [{'n': 'lon', 'f': 1}], 'saleUnit': 'lon', 'buyUnit': 'lon',
       'variants': {'attrs': [{'key': 'co', 'label': 'Cỡ', 'values': ['5L']}], 'price': {'5L': 500000}, 'cost': {'5L': 400000}},
       'pour': {'key': 'co', 'size': {'5L': 5}, 'on': ['5L']}}


@pytest.fixture
def shop(db):
    chu = user('Chủ', 'chu')
    assert chu.put('/api/v1/catalog/cats', CATS, format='json').status_code == 200
    for p in (KEO, ONG, SON):
        assert chu.post('/api/v1/catalog/products', p, format='json').status_code == 201
    assert chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': 'keo', 'v': 50}, {'pid': 'son5', 'vid': '5L', 'v': 2}]}, format='json').status_code == 200
    assert chu.post('/api/v1/sales/customers', TUNG, format='json').status_code == 201
    return chu, user('Lan', 'nv', ['km'])  # KM-1: Giảm giá bill vượt bớt lẻ cần quyền KM; bài ở đây không kiểm quyền đó (xem test_km1)


def bill(uid, lines, need, pay, **kw):
    return {'uid': uid, 'cid': 'c1', 'group': 'Thợ', 'lines': lines, 'need': need, 'pay': pay, 'discount': {'type': 'vnd', 'val': 0}, **kw}


def keo(qty, total, **kw):
    return {'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': qty, 'total': total, **kw}


def stock(pid):
    return sum(m.qty for m in StockMove.objects.filter(product_id=pid))


def cust(c):
    return next(x for x in c.get('/api/v1/sales/customers').json() if x['id'] == 'c1')


def test_sell_stock_debt_points_idempotent(shop):
    chu, lan = shop
    b = bill('u1', [keo(2, 48000)], 48000, {'cash': 20000, 'debt': 28000})
    r = lan.post('/api/v1/sales/invoices', b, format='json')
    assert r.status_code == 201, r.json()
    j = r.json()
    assert j['no'] == 'HD000001' and j['stock'] == [{'pid': 'keo', 'vid': None, 'v': 48}]
    assert j['cust']['debt'] == 28000 and j['cust']['points'] == 2  # thành viên: 20.000 thực thu → 2 điểm
    assert lan.post('/api/v1/sales/invoices', b, format='json').json()['no'] == 'HD000001'  # gửi lại (mạng chập chờn): không tạo lần hai
    assert Invoice.objects.count() == 1 and stock('keo') == 48
    h = lan.get('/api/v1/sales/invoices').json()['invoices'][0]
    assert h['pay'] == 'Tiền mặt 20.000 · Ghi nợ 28.000' and h['lines'][0]['total'] == 48000 and h['day'] == 0
    pm = cust(lan)['pm']['keo||lon'][0]
    assert pm['p'] == 24000 and 'c' not in pm  # nhân viên ngoài không nhận vốn
    assert cust(chu)['pm']['keo||lon'][0]['c'] == 17300


def test_floor_and_limit_need_one_time_approval(shop):
    chu, lan = shop
    low = bill('u2', [keo(1, 20000)], 20000, {'cash': 20000})  # sàn 22.000
    r = lan.post('/api/v1/sales/invoices', low, format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval' and Invoice.objects.count() == 0
    boss = User.objects.get(name='Chủ')
    ap = lambda lv: lan.post('/api/v1/auth/approve', {'user': boss.id, 'pin': '204816', 'why': 'Dưới giá sàn', 'lv': lv}, format='json').json()['tok']  # noqa: E731
    # T5 · POS-10: mã duyệt gắn mức; mức 21.000 không bán được 20.000, mã không có mức cũng không
    for t in (ap({'keo||lon': 21000}), ap({}), ap({'bang||cuộn': 1000})):
        low['lines'][0]['appr'] = t
        r = lan.post('/api/v1/sales/invoices', low, format='json')
        assert r.status_code == 403 and 'duyệt lại' in r.json()['message'], r.json()
    tok = ap({'keo||lon': 20000})
    low['lines'][0]['appr'] = tok
    assert lan.post('/api/v1/sales/invoices', low, format='json').status_code == 201
    up = bill('u2a', [keo(1, 21000)], 21000, {'cash': 21000})
    up['lines'][0]['appr'] = ap({'keo||lon': 20000})
    assert lan.post('/api/v1/sales/invoices', up, format='json').status_code == 201  # sửa lên (vẫn dưới sàn) ≥ mức đã duyệt: được
    two = bill('u2b', [keo(1, 20000), keo(1, 21000)], 41000, {'cash': 41000})  # một lần duyệt cho cả lượt: một mã cho nhiều dòng cùng bill
    tok2 = ap({'keo||lon': 20000})
    for ln in two['lines']:
        ln['appr'] = tok2
    assert lan.post('/api/v1/sales/invoices', two, format='json').status_code == 201
    again = {**low, 'uid': 'u3'}
    assert lan.post('/api/v1/sales/invoices', again, format='json').json()['message'].endswith('mã duyệt đã dùng, duyệt lại')
    assert chu.post('/api/v1/sales/invoices', {**again, 'uid': 'u4', 'lines': [keo(1, 20000)]}, format='json').status_code == 201  # Chủ tự bán: không cần mã
    over = bill('u5', [keo(5, 120000)], 120000, {'debt': 120000})  # hạn mức 100.000
    assert lan.post('/api/v1/sales/invoices', over, format='json').json()['code'] == 'need_approval'
    tok = lan.post('/api/v1/auth/approve', {'user': boss.id, 'pin': '204816', 'why': 'Vượt hạn mức'}, format='json').json()['tok']
    assert lan.post('/api/v1/sales/invoices', {**over, 'debtAppr': tok}, format='json').status_code == 201
    assert cust(chu)['debt'] == 120000


def test_totals_must_match(shop):
    _, lan = shop
    r = lan.post('/api/v1/sales/invoices', bill('u6', [keo(2, 48000)], 40000, {'cash': 40000}), format='json')
    assert r.status_code == 400 and r.json()['code'] == 'mismatch'
    r = lan.post('/api/v1/sales/invoices', bill('u7', [keo(2, 48000)], 48000, {'cash': 30000}), format='json')
    assert r.json()['code'] == 'mismatch'
    ok = bill('u8', [keo(2, 48000)], 43000, {'cash': 50000}, discount={'type': 'vnd', 'val': 5000})
    assert lan.post('/api/v1/sales/invoices', ok, format='json').status_code == 201  # giảm 5.000, khách đưa 50.000 thối 7.000
    walk = {**bill('u9', [keo(1, 24000)], 24000, {'debt': 24000}), 'cid': 'walk'}
    assert lan.post('/api/v1/sales/invoices', walk, format='json').json()['message'] == 'Khách mua nhanh không ghi nợ (lưu thành khách thân thiết trước)'


def test_pour_opens_cans(shop):
    chu, _ = shop
    line = {'pid': 'son5', 'vid': '5L', 'unit': 'lít', 'qty': 3, 'total': 330000, 'pour': {'size': 5}}
    j = chu.post('/api/v1/sales/invoices', {**bill('p1', [line], 330000, {'cash': 330000}), 'cid': 'walk'}, format='json').json()
    assert j['stock'] == [{'pid': 'son5', 'vid': '5L', 'v': 1}] and j['open']['son5'] == {'5L': 2.0}
    line['qty'], line['total'] = 2.5, 275000
    j = chu.post('/api/v1/sales/invoices', {**bill('p2', [line], 275000, {'cash': 275000}), 'cid': 'walk'}, format='json').json()
    assert j['stock'][0]['v'] == 0 and j['open']['son5'] == {'5L': 4.5}
    chu.put('/api/v1/catalog/products/son5', {**SON, 'name': 'Sơn Dulux 5L'}, format='json')
    assert chu.get('/api/v1/catalog').json()['products'][2]['pour']['open'] == {'5L': 4.5}  # sửa hồ sơ không xoá lít đang khui


def test_return_exchange_collect(shop):
    chu, lan = shop
    lan.post('/api/v1/sales/invoices', bill('r1', [keo(4, 96000)], 96000, {'debt': 96000}), format='json')
    assert lan.post('/api/v1/sales/returns', {'hd': 'HD000001', 'rows': [{'i': 0, 'qty': 5, 'refund': 1}], 'how': 'Tiền mặt'}, format='json').json()['message'] == 'Keo dán ống: trả tối đa 4'
    assert lan.post('/api/v1/sales/returns', {'hd': 'HD000001', 'rows': [{'i': 0, 'qty': 1, 'refund': 30000}]}, format='json').json()['code'] == 'mismatch'
    j = lan.post('/api/v1/sales/returns', {'hd': 'HD000001', 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'how': 'Trừ nợ', 'back': 'kho', 'reason': 'Dư'}, format='json').json()
    assert j['no'] == 'TH000001' and j['cust']['debt'] == 72000 and stock('keo') == 47
    lan.post('/api/v1/sales/returns', {'hd': 'HD000001', 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'how': 'Tiền mặt', 'back': 'loi', 'reason': 'Hỏng'}, format='json')
    assert stock('keo') == 47  # hàng lỗi: không về kho bán
    # đổi hàng: trả 1 lon (24.000) lấy 2 lon (48.000) → khách bù 24.000
    ex = bill('r2', [keo(2, 48000)], 24000, {'cash': 24000}, ret={'hd': 'HD000001', 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'back': 'kho', 'reason': 'Đổi'})
    j = lan.post('/api/v1/sales/invoices', ex, format='json').json()
    assert j['no'] == 'HD000002' and j['ret'] == 'TH000003' and stock('keo') == 46
    h = lan.get('/api/v1/sales/invoices').json()
    assert h['invoices'][1]['ret'] == 'HD000001' and len([r for r in h['rets'] if r['hd'] == 'HD000001']) == 3
    # thu nợ: còn 72.000 trên HD000001
    c1 = cust(lan)
    assert c1['debt'] == 72000 and c1['debtInv'] == 1 and c1['debtAge'] == 0
    rc = '/api/v1/sales/receipts'
    assert lan.post(rc, {'cid': 'c1', 'pay': {'cash': 10000}, 'alloc': [{'no': 'HD000001', 'amt': 20000}]}, format='json').json()['message'] == 'Số gạch nợ lớn hơn tiền khách trả'
    assert lan.post(rc, {'cid': 'c1', 'pay': {'cash': 10000}, 'disc': 5000}, format='json').json()['code'] == 'need_approval'  # giảm / xoá nợ cần duyệt
    assert lan.post(rc, {'cid': 'c1', 'pay': {'salary': 10000}}, format='json').json()['message'] == 'Cấn trừ lương chỉ cho nhân viên'
    j = lan.post(rc, {'cid': 'c1', 'pay': {'cash': 30000, 'ck': 20000}}, format='json').json()
    assert j['no'] == 'PT000001' and j['alloc'] == [{'no': 'HD000001', 'amt': 50000, 'left': 22000}] and j['cust']['debt'] == 22000 and j['owed'][0]['left'] == 22000
    assert j['how'] == 'Tiền mặt 30.000 · CK 20.000' and j['pts'] == 5  # thành viên: điểm trên tiền thực trả
    j = lan.post(rc, {'cid': 'c1', 'pay': {'cash': 30000}, 'over': 'credit'}, format='json').json()
    assert j['rest'] == 8000 and j['cust']['debt'] == -8000 and j['owed'] == []  # tiền thừa ghi trả trước (nợ âm)
    assert sum(m.amt for m in CustMove.objects.all()) == -8000
    Invoice.objects.filter(no='HD000001').update(at=Invoice.objects.get(no='HD000001').at - timedelta(days=10))  # quá hạn đổi / trả 7 ngày
    late = {'hd': 'HD000001', 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'how': 'Tiền mặt'}
    assert lan.post('/api/v1/sales/returns', late, format='json').json()['code'] == 'need_approval'
    assert chu.post('/api/v1/sales/returns', late, format='json').status_code == 201
    with pytest.raises(ValueError):
        CustMove.objects.first().delete()  # sổ khách chỉ ghi thêm


def test_customer_permissions(shop):
    chu, lan = shop
    assert lan.post('/api/v1/sales/customers', {'name': 'Thợ mới', 'type': 'than', 'limit': 500000}, format='json').status_code == 403
    assert lan.post('/api/v1/sales/customers', {'name': 'Thợ mới', 'type': 'than', 'phone': '0911'}, format='json').json()['group'] == 'Lẻ'
    r = lan.post('/api/v1/sales/customers', {'name': 'Chị Hoa', 'type': 'than', 'phone': '0909111222'}, format='json')
    assert r.status_code == 201 and r.json()['debt'] == 0
    assert lan.put('/api/v1/sales/customers/c1', {**TUNG, 'limit': 9000000}, format='json').status_code == 403
    assert lan.put('/api/v1/sales/customers/c1', {**TUNG, 'addrs': [{'addr': '12 Lê Lợi'}]}, format='json').json()['addrs'] == [{'addr': '12 Lê Lợi'}]
    assert chu.put('/api/v1/sales/customers/c1', {**TUNG, 'limit': 9000000}, format='json').json()['limit'] == 9000000
    assert APIClient().get('/api/v1/sales/customers').status_code == 401


def test_bot_le_moi_hinh_thuc_va_tai_khoan_qr(shop):
    """Bớt lẻ + QR: máy chủ tự bớt số lẻ dưới mức cửa hàng (mặc định 1.000đ) cho MỌI hình thức trả, POS gửi khác thì từ chối;
    tài khoản nhận chuyển khoản chỉ Chủ sửa, kiểm ngân hàng / STK / tên / một mặc định; mức bớt chỉ 0 / 500 / 1.000."""
    chu, lan = shop
    lines = [keo(1, 24000)]
    disc = {'type': 'vnd', 'val': 400}  # 23.600 → cần thu 23.000
    r = lan.post('/api/v1/sales/invoices', bill('b1', lines, 23600, {'ck': 23600}, discount=disc), format='json')
    assert r.status_code == 400 and r.json()['code'] == 'mismatch' and r.json()['details']['grand'] == 23000
    r = lan.post('/api/v1/sales/invoices', bill('b2', lines, 23000, {'ck': 23000}, discount=disc), format='json')
    assert r.status_code == 201 and Invoice.objects.get(no=r.json()['no']).info['bot'] == 600  # chuyển khoản cũng bớt lẻ
    shop_ = chu.get('/api/v1/catalog').json()['shop']
    assert chu.put('/api/v1/catalog/settings/shop', {**shop_, 'bot': 700}, format='json').json()['details']['field'] == 'bot'
    assert chu.put('/api/v1/catalog/settings/shop', {**shop_, 'bot': 0}, format='json').status_code == 200
    r = lan.post('/api/v1/sales/invoices', bill('b3', lines, 23600, {'cash': 23600}, discount=disc), format='json')
    assert r.status_code == 201  # "Không bớt": thu đủ số lẻ
    st = {'name': 'Ngũ kim Minh Phát', 'banks': [{'bank': 'Vietcombank', 'no': '0071 0012 34567', 'name': 'NGUYEN VAN MINH', 'def': True}]}
    nha = user('Cô Hoa', 'nha')
    assert nha.put('/api/v1/catalog/settings/shop', {**shop_, 'store': st}, format='json').status_code == 403  # chỉ Chủ
    bad = [{**st['banks'][0], 'no': '12ab'}], [{**st['banks'][0], 'bank': 'Ngân hàng lạ'}], [{**st['banks'][0], 'name': ' '}], [{**st['banks'][0], 'def': False}]
    for b in bad:
        assert chu.put('/api/v1/catalog/settings/shop', {**shop_, 'store': {**st, 'banks': b}}, format='json').json()['details']['field'] == 'banks'
    assert chu.put('/api/v1/catalog/settings/shop', {**shop_, 'store': st}, format='json').status_code == 200
    assert lan.get('/api/v1/catalog').json()['shop']['store']['banks'][0]['no'] == '0071 0012 34567'  # nhân viên cần tài khoản để hiện QR


def test_in8_in7_invoice_pays_and_printed(shop):
    """IN-8C2: Sổ HĐ gửi tiền từng cách trả (cash = khách đưa) để in lại như bill gốc · IN-7C4: pr = HĐ đã gửi in bill lần nào chưa."""
    chu, lan = shop
    b = bill('u8', [keo(2, 48000)], 48000, {'cash': 50000}, cid='walk', walk={'name': 'Anh Hải', 'phone': '0912 345 678'}, change=2000,
             given={'cash': 50000, 'notes': {}, 'change': 2000})
    no = lan.post('/api/v1/sales/invoices', b, format='json').json()['no']
    h = lan.get('/api/v1/sales/invoices').json()['invoices'][-1]
    assert h['no'] == no and h['pays'] == {'cash': 50000} and h['given']['change'] == 2000 and h['pr'] is False
    assert h['wph'] == '0912 345 678' and h['wnm'] == 'Anh Hải'  # KN-1: SĐT khách mua nhanh
    assert lan.post('/api/v1/print/jobs', {'dev': 'k80', 'html': '<p>x</p>', 'title': 'Bill khách ' + no, 'ref': no}, format='json').status_code == 201
    assert lan.get('/api/v1/sales/invoices').json()['invoices'][-1]['pr'] is True
