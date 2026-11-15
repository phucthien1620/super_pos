"""Lát C · B8 Sổ chứng từ: gộp các sổ có sẵn, lọc ngày / loại / từ tìm không dấu, chia trang, tổng, quyền nhân viên ngoài, Excel."""
from datetime import timedelta
from io import BytesIO

from django.utils import timezone
from openpyxl import load_workbook

from books import services as sv
from catalog.tests import user
from purchase.tests import KEO_L, draft
from sales.tests import TUNG, bill, keo, shop  # noqa: F401


def test_so_chung_tu(shop):  # noqa: F811
    chu, lan = shop
    assert lan.post('/api/v1/sales/invoices', bill('s1', [keo(2, 48000)], 48000, {'cash': 20000, 'debt': 28000}), format='json').status_code == 201
    sid = chu.post('/api/v1/purchase/suppliers', {'name': 'Bình Minh đại lý', 'phone': '0283000100', 'term': 30}, format='json').data['id']
    assert chu.post('/api/v1/purchase/receipts', draft('p1', sid, [KEO_L], inv='0001234', pay=100000), format='json').status_code == 201
    j = chu.get('/api/v1/books').json()
    ks = {r['k'] for r in j['rows']}
    assert {'ban', 'pn', 'tc', 'kho'} <= ks  # kho: phiếu kiểm kê của fixture; tc: phiếu chi trả NCC lúc nhập
    hd = next(r for r in j['rows'] if r['k'] == 'ban')
    assert hd['who'] == TUNG['name']
    assert hd['st'] == 'Còn nợ 28.000' and hd['lines'][0]['name'].startswith('Keo')
    pn = next(r for r in j['rows'] if r['k'] == 'pn')
    assert 'HĐ NCC 0001234' in pn['sub'] and pn['amt'] == 480000 and pn['lines'][0]['name'].startswith('Keo')
    assert j['sum']['ban'] == 48000 and j['sum']['nhap'] == 480000 and j['sum']['chi'] == 100000
    # tìm không dấu theo tên hàng · theo NCC · loại
    assert {r['k'] for r in chu.get('/api/v1/books', {'q': 'binh minh'}).json()['rows']} == {'pn', 'tc'}
    assert {r['k'] for r in chu.get('/api/v1/books', {'types': 'ban'}).json()['rows']} == {'ban'}
    assert chu.get('/api/v1/books', {'q': 'keo', 'types': 'ban,pn'}).json()['n'] == 2
    # ngày: hôm qua trở về trước → không có; from năm trước, to trống = hôm nay → có
    y = (timezone.localdate() - timedelta(days=1)).isoformat()
    assert chu.get('/api/v1/books', {'to': y}).json()['n'] == 0
    assert chu.get('/api/v1/books', {'from': (timezone.localdate() - timedelta(days=400)).isoformat()}).json()['n'] == j['n']
    assert chu.get('/api/v1/books', {'from': 'x'}).status_code == 400
    # nhân viên ngoài: không phiếu nhập / trả NCC / thu-chi, tổng không có nhập / thu / chi
    jn = lan.get('/api/v1/books').json()
    assert not {r['k'] for r in jn['rows']} & {'pn', 'tn', 'tc'} and set(jn['sum']) == {'ban'} and 'pn' not in jn['types']
    # Excel đúng bộ lọc
    r = chu.get('/api/v1/books.xlsx', {'types': 'ban'})
    ws = load_workbook(BytesIO(b''.join(r.streaming_content) if r.streaming else r.content)).active
    assert ws['C2'].value == hd['no'] and ws.max_row == 2


def test_chia_trang(shop):  # noqa: F811
    chu, _ = shop
    for i in range(sv.PAGE + 3):
        assert chu.post('/api/v1/sales/invoices', bill(f'x{i}', [keo(1, 24000)], 24000, {'cash': 24000}), format='json').status_code == 201
    j = chu.get('/api/v1/books', {'types': 'ban'}).json()
    assert j['n'] == sv.PAGE + 3 and j['pages'] == 2 and len(j['rows']) == sv.PAGE
    assert len(chu.get('/api/v1/books', {'types': 'ban', 'page': 2}).json()['rows']) == 3
    assert user('Cô Hoa', 'nha').get('/api/v1/books').status_code == 200
