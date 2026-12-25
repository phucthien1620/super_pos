"""HH-5a hàng combo ("đồng ý HH-C5a"): tạo / chặn, Đóng / Rã bộ + vốn, bán (bán kèm trừ thành phần, đóng sẵn trừ bộ, POS hỏi đóng thêm / rã),
bản chụp thành phần, trả cả bộ / trả lẻ, nhập NCC dạng bộ / rã lẻ + trả NCC, chặn rã loại đang trong combo, kiểm kho, giữ hàng đơn đặt."""
from decimal import Decimal

import pytest

from catalog.models import CostLog, Product, StockMove, Variant
from catalog.tests import CATS, KEO, ONG, user
from sales.models import InvoiceLine
from stock.services import _prods

P = '/api/v1/catalog/products'
ITEMS = [{'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'q': 4}, {'pid': 'keo', 'vid': '', 'unit': 'lon', 'q': 1}]
B1 = {'id': 'b1', 'code': 'CB-1', 'name': 'Bộ ống Ø21', 'cat': 'son', 'base': 170000, 'units': [{'n': 'bộ', 'f': 1}], 'saleUnit': 'bộ', 'buyUnit': 'bộ',
      'cb': {'pack': False, 'items': ITEMS}}
B2 = {**B1, 'id': 'b2', 'code': 'CB-2', 'name': 'Bộ keo đóng sẵn', 'base': 80000,
      'cb': {'pack': True, 'items': [{'pid': 'keo', 'vid': '', 'unit': 'lon', 'q': 2}, {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'q': 1}]}}


def stock(pid, vid=None):
    return sum(m.qty for m in StockMove.objects.filter(product_id=pid, **({'variant__key': vid} if vid else {})))


@pytest.fixture
def shop(db):
    chu = user('Chủ', 'chu')
    assert chu.put('/api/v1/catalog/cats', CATS, format='json').status_code == 200
    for p in (KEO, ONG):
        assert chu.post(P, p, format='json').status_code == 201
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': 'keo', 'v': 50}, {'pid': 'ong', 'vid': '21-1.6', 'v': 60}]}, format='json')
    return chu, user('Lan', 'nv')


def bill(uid, lines, need):
    return {'uid': uid, 'cid': 'walk', 'group': 'Lẻ', 'lines': lines, 'need': need, 'pay': {'cash': need}, 'discount': {'type': 'vnd', 'val': 0}}


def test_tao_combo_chan(shop):
    chu, lan = shop
    assert lan.post(P, B1, format='json').status_code == 403  # nhân viên ngoài không tạo combo
    bad = lambda items: chu.post(P, {**B1, 'id': 'bx', 'code': 'CB-X', 'cb': {'items': items}}, format='json').json()['message']  # noqa: E731
    assert bad([ITEMS[1]]) == 'Combo cần ít nhất 2 món (hoặc 1 hàng SL > 1)'
    assert 'trùng' in bad([ITEMS[1], ITEMS[1]])
    assert 'chọn loại' in bad([{**ITEMS[0], 'vid': ''}, ITEMS[1]])
    assert 'đơn vị' in bad([{**ITEMS[1], 'unit': 'kg'}, ITEMS[0]])
    assert chu.post(P, B1, format='json').status_code == 201
    assert 'combo không chứa combo' in bad([{'pid': 'b1', 'vid': '', 'unit': 'bộ', 'q': 1}, ITEMS[1]])
    assert chu.put(f'{P}/keo', {**KEO, 'cb': {'items': ITEMS}}, format='json').json()['message'].startswith('Hàng đã có không đổi thành combo')
    assert chu.put(f'{P}/b1', {**B1, 'cb': None}, format='json').json()['message'].startswith('Combo không đổi về hàng thường')
    j = chu.put(f'{P}/b1', {k: v for k, v in B1.items() if k != 'cb'}, format='json')  # máy khách không gửi cb → giữ
    assert j.status_code == 200 and Product.objects.get(pk='b1').cb['items'][0]['q'] == 4
    c = next(p for p in lan.get('/api/v1/catalog').json()['products'] if p['id'] == 'b1')
    assert c['cb']['items'][1]['pid'] == 'keo' and 'costFix' not in c
    # rã loại đang trong combo → chặn
    r = chu.post(f'{P}/ong/split', {'keys': ['21-1.6'], 'news': {}}, format='json').json()
    assert r['code'] == 'in_combo' and 'Bộ ống Ø21' in r['message']


def test_dong_ra_bo_va_von(shop):
    chu, lan = shop
    assert chu.post(P, B2, format='json').status_code == 201
    assert lan.post(f'{P}/b2/pack', {'mode': 'd', 'n': 1}, format='json').status_code == 403
    j = chu.post(f'{P}/b2/pack', {'mode': 'd', 'n': 3}, format='json').json()
    assert j['no'] == 'ĐB-0001' and stock('b2') == 3 and stock('keo') == 44 and stock('ong', '21-1.6') == 57
    assert Product.objects.get(pk='b2').cost_fix == 2 * 17300 + 30600  # vốn bộ = tổng vốn thành phần
    assert {p['id'] for p in j['products']} == {'b2', 'keo', 'ong'}
    assert chu.post(f'{P}/b2/pack', {'mode': 'r', 'n': 4}, format='json').status_code == 409  # chỉ còn 3 bộ
    assert chu.post(f'{P}/b2/pack', {'mode': 'd', 'n': 100}, format='json').status_code == 409  # thiếu hàng lẻ
    Product.objects.filter(pk='b2').update(cost_fix=60000)  # bộ mua NCC rẻ hơn tổng vốn lẻ (65.200)
    chu.post(f'{P}/b2/pack', {'mode': 'r', 'n': 1}, format='json')
    assert stock('b2') == 2 and stock('keo') == 46
    # 60.000 chia theo tỉ lệ vốn: keo 2 × 17.300 / 65.200 → 31.840,49 cho 2 lon → 15.920,25 / lon; BQ với 44 lon 17.300
    k = Product.objects.get(pk='keo').cost_fix
    assert abs(k - (Decimal(17300) * 44 + Decimal('15920.25') * 2) / 46) < Decimal('0.02')
    assert CostLog.objects.filter(src='Rã bộ RB-0001').count() == 2
    m = StockMove.objects.filter(doc__no='RB-0001', product_id='keo').get()
    assert m.note == 'rã bộ Bộ keo đóng sẵn'
    card = chu.get('/api/v1/stock/card', {'pid': 'keo'}).json()
    assert any('rã bộ Bộ keo đóng sẵn' in r['why'] for r in card['rows'])
    chu.put(f'{P}/b2', {**B2, 'cb': {**B2['cb'], 'pack': False}}, format='json')
    assert Product.objects.get(pk='b2').cb['pack'] is True  # còn bộ: không tắt được
    assert 'rã hết mới tắt' in chu.put(f'{P}/b2', {**B2, 'cb': {**B2['cb'], 'pack': False}}, format='json').json()['message']


def test_ban_tra_combo(shop):
    chu, lan = shop
    chu.post(P, B1, format='json')
    chu.post(P, B2, format='json')
    chu.post(f'{P}/b2/pack', {'mode': 'd', 'n': 1}, format='json')  # keo 48, ống 59, bộ 1
    ln = [{'pid': 'b1', 'vid': None, 'unit': 'bộ', 'qty': 2, 'total': 340000},
          {'pid': 'b2', 'vid': None, 'unit': 'bộ', 'qty': 2, 'total': 160000, 'mk': 1},  # hết bộ: POS hỏi đóng thêm 1
          {'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000}]
    r = lan.post('/api/v1/sales/invoices', bill('c1', ln, 524000), format='json')
    assert r.status_code == 201, r.json()
    # bán kèm: −8 ống −2 keo · đóng thêm 1 bộ: −2 keo −1 ống · bán 2 bộ · 1 keo lẻ
    assert stock('ong', '21-1.6') == 59 - 8 - 1 and stock('keo') == 48 - 2 - 2 - 1 and stock('b1') == 0 and stock('b2') == 0
    l0 = InvoiceLine.objects.get(inv__no='HD000001', product_id='b1')
    assert l0.cost == 4 * 30600 + 17300 and [k['base'] for k in l0.kids] == [4, 1] and l0.kids[0]['le'] == 4 * 38000
    assert StockMove.objects.filter(doc__no='HD000001', product_id='keo', note='trong combo Bộ ống Ø21').get().qty == -2
    assert 'kèm HD000001' in StockMove.objects.filter(doc__no='ĐB-0002').first().doc.why
    # đổi combo sau khi bán: HĐ cũ giữ bản chụp
    chu.put(f'{P}/b1', {**B1, 'cb': {'items': [{**ITEMS[0], 'q': 5}, ITEMS[1]]}}, format='json')
    # trả lẻ 1 lon keo của dòng bộ bán kèm: hoàn tối đa 170.000 × 24.000 / 176.000 = 23.182
    rt = '/api/v1/sales/returns'
    ret = lambda rows, **k: lan.post(rt, {'hd': 'HD000001', 'rows': rows, 'how': 'Tiền mặt', **k}, format='json')  # noqa: E731
    assert ret([{'i': 0, 'k': 1, 'qty': 1, 'refund': 24000}]).json()['code'] == 'mismatch'
    assert ret([{'i': 0, 'k': 1, 'qty': 3, 'refund': 1}]).status_code == 400
    j = ret([{'i': 0, 'k': 1, 'qty': 1, 'refund': 23182}], back='kho')
    assert j.status_code == 201 and stock('keo') == 44
    # còn 1 bộ nguyên (bộ kia đã vỡ) → trả 2 bộ bị chặn, trả 1 bộ theo bản chụp (4 ống, không phải 5)
    assert 'trả tối đa 1' in ret([{'i': 0, 'qty': 2, 'refund': 1}]).json()['message']
    ret([{'i': 0, 'qty': 1, 'refund': 170000}, {'i': 1, 'qty': 1, 'refund': 80000}], back='kho')
    assert stock('ong', '21-1.6') == 50 + 4 and stock('keo') == 45 and stock('b2') == 1  # bộ đóng sẵn về kho dạng bộ
    # POS hỏi rã: bán 1 ống lẻ kèm rã 1 bộ
    rb = {'id': 'b2', 'n': 1}
    r = lan.post('/api/v1/sales/invoices', bill('c2', [{'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'qty': 1, 'total': 38000, 'rb': rb}], 38000),
                 format='json')
    assert r.status_code == 201 and stock('b2') == 0 and stock('keo') == 47 and stock('ong', '21-1.6') == 54
    r = lan.post('/api/v1/sales/invoices', bill('c3', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000, 'rb': rb}], 24000), format='json')
    assert r.status_code == 409  # máy khác vừa bán hết bộ


def test_nhap_ncc_combo(shop):
    chu, _ = shop
    chu.post(P, B1, format='json')
    chu.post(P, B2, format='json')
    sid = chu.post('/api/v1/purchase/suppliers', {'name': 'NCC bộ', 'phone': '0283000111', 'term': 30}, format='json').data['id']
    line = lambda pid, qty, price, **k: {'pid': pid, 'vid': None, 'unit': 'bộ', 'qty': qty, 'price': price, 'dT': '%', 'dV': 0, 'upd': True, **k}  # noqa: E731
    d = {'uid': 'n1', 'sid': sid, 'lines': [line('b2', 5, 60000), line('b1', 2, 130000)], 'dT': '%', 'dV': 0, 'fee': 0, 'feeTo': 'other', 'feeBy': 'value',
         'pay': 0, 'payM': 'Tiền mặt'}
    r = chu.post('/api/v1/purchase/receipts', d, format='json')
    assert r.status_code == 201, r.json()
    assert stock('b2') == 5 and Product.objects.get(pk='b2').cost_fix == 60000  # dạng bộ
    assert stock('b1') == 0 and stock('ong', '21-1.6') == 68 and stock('keo') == 52  # bán kèm: luôn rã lẻ
    assert Variant.objects.get(product_id='ong', key='21-1.6').cost != 30600
    j = chu.post('/api/v1/purchase/receipts', {**d, 'uid': 'n2', 'lines': [line('b2', 1, 60000, ra=True)]}, format='json')
    assert j.status_code == 201 and stock('b2') == 5 and stock('keo') == 54
    # trả NCC dòng đã rã: trả thành phần
    chu.post('/api/v1/purchase/returns', {'no': 'PN000001', 'qtys': [0, 1], 'how': 'debt', 'why': 'Lỗi'}, format='json')
    assert stock('ong', '21-1.6') == 65 and stock('keo') == 53


def test_nhap_ra_le_ten_bo_dai(shop):
    """lỗi 2026-12-06: nhập NCC rã lẻ bộ tên dài → nhật ký vốn "Phiếu nhập … (rã <tên>)" > 40 ký tự → lỗi 500."""
    chu, _ = shop
    chu.post(P, {**B1, 'name': 'Bộ ống nhựa PVC Bình Minh Ø21 dày 1.6 kèm keo dán'}, format='json')
    sid = chu.post('/api/v1/purchase/suppliers', {'name': 'NCC bộ', 'phone': '0283000111', 'term': 30}, format='json').data['id']
    d = {'uid': 'n1', 'sid': sid, 'lines': [{'pid': 'b1', 'vid': None, 'unit': 'bộ', 'qty': 2, 'price': 130000, 'dT': '%', 'dV': 0, 'upd': True}],
         'dT': '%', 'dV': 0, 'fee': 0, 'feeTo': 'other', 'feeBy': 'value', 'pay': 0, 'payM': 'Tiền mặt'}
    r = chu.post('/api/v1/purchase/receipts', d, format='json')
    assert r.status_code == 201, r.json()
    s = CostLog.objects.filter(src__startswith='Phiếu nhập').values_list('src', flat=True)
    assert s and all(len(x) <= 40 for x in s) and 'Phiếu nhập PN000001 (rã Bộ ống' in s[0]


def test_kiem_kho_va_giu_hang(shop):
    chu, _ = shop
    chu.post(P, B1, format='json')
    chu.post(P, B2, format='json')
    ids = set(_prods())
    assert 'b2' in ids and 'b1' not in ids  # bộ bán kèm không có tồn riêng
    from quotes.services import OPEN, _avail, reserved
    from quotes.models import Doc
    from core.models import User
    from sales.models import Customer
    c = Customer.objects.create(id='c9', name='Anh Ba', type='than')
    Doc.objects.create(no='DH000001', kind='order', customer=c, by=User.objects.get(name='Chủ'),
                       data={'hold': True, 'status': OPEN[0], 'lines': [{'pid': 'b1', 'vid': None, 'unit': 'bộ', 'qty': 3}]})
    assert reserved('ong', '21-1.6') == 12 and reserved('keo', None) == 3
    assert _avail({'pid': 'b1', 'vid': None}, 'DH000001') == 15  # (60 − 0) / 4 = 15 bộ, keo 50 → không giới hạn


def test_nhap_ra_le_xoa_can_mua_thanh_phan(shop):
    """người dùng 2026-12-08: nhập bộ rã lẻ → dòng Cần mua của món thành phần cũng hết (máy chủ); phiếu trả cờ ra cho gợi ý "đã nhập rã từ …"."""
    chu, _ = shop
    chu.post(P, B1, format='json')
    sid = chu.post('/api/v1/purchase/suppliers', {'name': 'NCC bộ', 'phone': '0283000112', 'term': 30}, format='json').data['id']
    old = chu.put('/api/v1/purchase/board/need', [{'pid': 'keo', 'vid': None, 'qty': 5, 'src': 'Hết hàng', 'asks': 0, 'by': 'Chủ'}], format='json').json()
    d = {'uid': 'n2', 'sid': sid, 'lines': [{'pid': 'b1', 'vid': None, 'unit': 'bộ', 'qty': 2, 'price': 130000, 'dT': '%', 'dV': 0, 'upd': True}],
         'dT': '%', 'dV': 0, 'fee': 0, 'feeTo': 'other', 'feeBy': 'value', 'pay': 0, 'payM': 'Tiền mặt'}
    r = chu.post('/api/v1/purchase/receipts', d, format='json')
    assert r.status_code == 201 and r.data['pur']['need'] == [] and r.data['pur']['rc'][0]['lines'][0]['ra'] is True
    assert chu.put('/api/v1/purchase/board/need', old, format='json').json() == []  # máy cũ gửi lại → bỏ (thành phần đã nhập)
