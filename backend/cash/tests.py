"""Bước 7d · sổ quỹ (G1–G3): bán / thu nợ / cọc / trả NCC ghi sổ; phiếu thu / chi ngoài bill dùng chung dãy PT / PC; CK chờ đối soát chỉ Chủ / Người nhà."""
from cash.models import Cash
from quotes.tests import tok
from sales.tests import bill, keo, shop  # noqa: F401 — fixture shop


def test_cash_book_shared_numbers_and_ck(shop):  # noqa: F811
    chu, lan = shop
    # bán: tiền mặt (trừ tiền thối) vào két, CK chưa thấy về vào quỹ chờ
    b = bill('c1', [keo(2, 48000)], 48000, {'cash': 50000, 'ck': 0})
    assert lan.post('/api/v1/sales/invoices', b, format='json').status_code == 201
    b = bill('c2', [keo(1, 24000)], 24000, {'ck': 24000}, ckWait=True)
    assert lan.post('/api/v1/sales/invoices', b, format='json').status_code == 201
    s = chu.get('/api/v1/cash').json()
    assert s['bal'] == {'tm': 48000, 'nh': 0} and s['ck'] == [{'no': 'HD000002', 'cid': 'c1', 'who': 'Anh Tùng', 'amt': 24000, 'at': s['ck'][0]['at']}]
    assert 'bal' not in lan.get('/api/v1/cash').json()  # G3: nhân viên ngoài không thấy số dư / CK chờ
    assert lan.post('/api/v1/cash/ck/HD000002', {'ok': True}, format='json').status_code == 403
    # thu nợ PT000001 → phiếu thu ngoài bill lấy PT000002 (G1 dùng chung dãy)
    assert chu.post('/api/v1/sales/invoices', bill('c3', [keo(1, 24000)], 24000, {'debt': 24000}), format='json').status_code == 201
    assert chu.post('/api/v1/sales/receipts', {'cid': 'c1', 'pay': {'cash': 10000}}, format='json').json()['no'] == 'PT000001'
    r = lan.post('/api/v1/cash', {'uid': 'x1', 'kind': 'thu', 'cat': 'Bán phế liệu', 'amt': 5000, 'how': 'Tiền mặt'}, format='json')
    assert r.status_code == 201 and r.json()['doc']['no'] == 'PT000002'
    assert lan.post('/api/v1/cash', {'uid': 'x1', 'kind': 'thu', 'cat': 'Bán phế liệu', 'amt': 5000}, format='json').json()['doc']['no'] == 'PT000002'  # gửi lại
    # phiếu chi: nhân viên cần mã duyệt; khoản ngoài danh mục bị chặn
    assert lan.post('/api/v1/cash', {'kind': 'chi', 'cat': 'Ăn uống', 'amt': 30000}, format='json').status_code == 403
    assert lan.post('/api/v1/cash', {'kind': 'chi', 'cat': 'Lương', 'amt': 30000}, format='json').status_code == 400
    r = lan.post('/api/v1/cash', {'kind': 'chi', 'cat': 'Ăn uống', 'amt': 30000, 'appr': tok(lan, 'Phiếu chi')}, format='json').json()
    assert r['doc']['no'] == 'PC000001' and [x['no'] for x in r['docs']] == ['PT000002', 'PC000001']
    # đối soát: CK về → ngân hàng; lần hai báo đã xử lý
    s = chu.post('/api/v1/cash/ck/HD000002', {'ok': True}, format='json').json()
    assert s['ck'] == [] and s['bal'] == {'tm': 48000 + 10000 + 5000 - 30000, 'nh': 24000}
    assert chu.post('/api/v1/cash/ck/HD000002', {'ok': False}, format='json').status_code == 400
    # CK không về → nợ khách
    assert lan.post('/api/v1/sales/invoices', bill('c4', [keo(1, 24000)], 24000, {'ck': 24000}, ckWait=True), format='json').status_code == 201
    debt0 = next(x for x in chu.get('/api/v1/sales/customers').json() if x['id'] == 'c1')['debt']
    s = chu.post('/api/v1/cash/ck/HD000004', {'ok': False}, format='json').json()
    assert s['cust']['debt'] == debt0 + 24000 and s['ck'] == [] and s['bal']['nh'] == 24000
    # trả NCC dùng tiếp dãy PC
    sp = chu.post('/api/v1/purchase/suppliers', {'name': 'NCC A'}, format='json').json()
    chu.post('/api/v1/purchase/receipts', {'uid': 'p1', 'sid': sp['id'], 'lines': [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'price': 17000}], 'pay': 10000}, format='json')
    assert Cash.objects.filter(src='ncc').first().no == 'PC000002'


def test_so_quy_f1(shop):  # noqa: F811
    """F1 Sổ quỹ ("đồng ý SQ-1…SQ-4"): sổ lọc ngày / quỹ / chiều / nguồn / tìm không dấu; đầu kỳ + thu − chi = cuối kỳ (Tất cả = tiền mặt + ngân hàng, CK chờ riêng);
    số dư chạy khi lọc một quỹ; chuyển quỹ CQ 2 dòng, chặn quá số dư; Số dư đầu kỳ chỉ Chủ; xuất Excel (Người nhà cần mã Chủ); nhân viên ngoài 403."""
    import io
    from datetime import timedelta

    from django.utils import timezone
    from openpyxl import load_workbook

    from catalog.tests import user
    chu, lan = shop
    assert lan.post('/api/v1/cash', {'kind': 'thu', 'cat': 'Số dư đầu kỳ', 'amt': 1000000}, format='json').status_code == 403
    assert chu.post('/api/v1/cash', {'kind': 'thu', 'cat': 'Số dư đầu kỳ', 'amt': 1000000, 'how': 'Tiền mặt'}, format='json').status_code == 201
    Cash.objects.update(at=timezone.now() - timedelta(days=3))  # khai từ 3 ngày trước → đầu kỳ hôm nay
    assert lan.post('/api/v1/sales/invoices', bill('c1', [keo(2, 48000)], 48000, {'cash': 50000, 'ck': 0}), format='json').status_code == 201
    assert lan.post('/api/v1/sales/invoices', bill('c2', [keo(1, 24000)], 24000, {'ck': 24000}, ckWait=True), format='json').status_code == 201
    assert chu.post('/api/v1/cash', {'kind': 'chi', 'cat': 'Ăn uống', 'amt': 30000, 'how': 'Tiền mặt', 'who': 'Cơm trưa Đông'}, format='json').status_code == 201
    b = chu.get('/api/v1/cash/book').json()
    assert b['full'] and b['b0'] == 1000000 and b['ti'] == 48000 and b['to'] == 30000 and b['b1'] == 1018000 == b['bal']['tm'] + b['bal']['nh']
    assert b['ck'] == 24000 and len(b['pend']) == 1 and b['n'] == 3  # dòng CK chờ có trong sổ, không tính vào thu
    assert chu.get('/api/v1/cash/book', {'q': 'com dong'}).json()['n'] == 1  # tìm không dấu
    assert chu.get('/api/v1/cash/book', {'dir': 'chi'}).json()['n'] == 1 and 'b0' not in chu.get('/api/v1/cash/book', {'dir': 'chi'}).json()
    assert chu.get('/api/v1/cash/book', {'src': 'hd'}).json()['n'] == 2
    t = timezone.localdate()
    w = chu.get('/api/v1/cash/book', {'acc': 'tm', 'from': (t - timedelta(days=6)).isoformat()}).json()
    assert w['b0'] == 0 and w['b1'] == 1018000 and w['rows'][0]['bal'] == 1018000 and w['rows'][-1]['bal'] == 1000000  # số dư chạy (mới → cũ)
    # chuyển quỹ
    assert chu.post('/api/v1/cash/move', {'from': 'tm', 'amt': 2000000}, format='json').status_code == 400  # quá số dư két
    r = chu.post('/api/v1/cash/move', {'from': 'tm', 'amt': 500000, 'note': 'Nộp tiền'}, format='json')
    assert r.status_code == 201 and r.json()['no'] == 'CQ000001' and r.json()['bal'] == {'tm': 518000, 'nh': 500000}
    assert Cash.objects.filter(no='CQ000001').count() == 2
    b = chu.get('/api/v1/cash/book').json()
    assert b['b1'] == 1018000 and b['ti'] == 48000 + 500000 and b['to'] == 30000 + 500000  # tổng tiền không đổi
    assert lan.get('/api/v1/cash/book').status_code == 403 and lan.post('/api/v1/cash/move', {'from': 'tm', 'amt': 1}, format='json').status_code == 403
    assert chu.get('/api/v1/cash/book', {'from': 'x'}).status_code == 400 and chu.get('/api/v1/cash/book', {'acc': 'zz'}).status_code == 400
    # Excel
    x = chu.post('/api/v1/cash/book/xlsx', {}, format='json')
    assert x.status_code == 200
    ws = load_workbook(io.BytesIO(x.content))['Sổ quỹ']
    vals = [[c.value for c in r] for r in ws.iter_rows()]
    assert vals[0][:2] == ['Ngày giờ', 'Chứng từ'] and ['Cuối kỳ', 1018000] == vals[-1][:2]
    nha = user('Cô Hoa', 'nha')
    assert nha.get('/api/v1/cash/book').status_code == 200 and nha.post('/api/v1/cash/book/xlsx', {}, format='json').status_code == 403  # cần mã Chủ
