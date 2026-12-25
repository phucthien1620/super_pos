"""SX-1 đợt 1 ("đồng ý", wireframe sx-1.html W1–W3, W5): combo bán kèm chứa hàng trộn sẵn (một tầng) · chia gói 1 thành phần SL < 1 ·
tên việc / không hồi về · trộn số lẻ + quyền "Trộn / chia gói" · POS trộn thêm kèm HĐ (mkk) · sửa SL thành phần (kq) · hiện thành phần (Ẩn với nhân viên)."""
from decimal import Decimal

from catalog.models import Product, StockDoc
from catalog.test_hh5 import P, bill, shop, stock  # noqa: F401
from catalog.tests import user
from core.models import User
from sales.models import InvoiceLine

U = {'cat': 'son', 'units': [{'n': 'kg', 'f': 1}], 'saleUnit': 'kg', 'buyUnit': 'kg'}
HBC = {**U, 'id': 'hbc', 'code': 'HBC', 'name': 'Hỗn hợp BC', 'base': 50000,
       'cb': {'pack': True, 'job': 'tron', 'back': False,
              'items': [{'pid': 'keo', 'vid': '', 'unit': 'lon', 'q': 0.5}, {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'q': 0.5}]}}
XG = {**U, 'id': 'xg', 'code': 'XG', 'name': 'Keo gói nhỏ', 'base': 5000,
      'cb': {'pack': True, 'job': 'chia', 'items': [{'pid': 'keo', 'vid': '', 'unit': 'lon', 'q': 0.1}]}}
MA = {**U, 'id': 'ma', 'code': 'MA', 'name': 'Món A', 'base': 85000, 'units': [{'n': 'bộ', 'f': 1}], 'saleUnit': 'bộ', 'buyUnit': 'bộ',
      'cb': {'pack': False, 'items': [{'pid': 'hbc', 'vid': '', 'unit': 'kg', 'q': 1}, {'pid': 'keo', 'vid': '', 'unit': 'lon', 'q': 0.2}]}}


def test_quy_tac_combo(shop):  # noqa: F811
    chu, _ = shop
    for x in (HBC, XG, MA):
        r = chu.post(P, x, format='json')
        assert r.status_code == 201, r.json()
    assert Product.objects.get(pk='xg').cb == {**XG['cb'], 'items': [{**XG['cb']['items'][0], 'q': 0.1}], 'back': True, 'show': 'noi'}
    assert Product.objects.get(pk='ma').cb['show'] == 'noi'  # món mới mặc định Chỉ nội bộ
    m = lambda b: chu.post(P, b, format='json').json()['message']  # noqa: E731
    assert m({**XG, 'id': 'x2', 'code': 'X2', 'cb': {**XG['cb'], 'items': [{**XG['cb']['items'][0], 'q': 1}]}}) == 'Combo có tồn riêng 1 thành phần: SL khác 1'
    k1 = MA['cb']['items'][1]
    assert 'combo không chứa combo' in m({**MA, 'id': 'm2', 'code': 'M2', 'cb': {'pack': False, 'items': [{'pid': 'ma', 'vid': '', 'unit': 'bộ', 'q': 1}, k1]}})
    h1 = {'pid': 'hbc', 'vid': '', 'unit': 'kg', 'q': 1}
    assert 'combo không chứa combo' in m({**HBC, 'id': 'h2', 'code': 'H2', 'cb': {'pack': True, 'items': [h1, k1]}})
    assert 'đang nằm trong combo' in chu.put(f'{P}/hbc', {**HBC, 'cb': {**HBC['cb'], 'pack': False}}, format='json').json()['message']
    # Hiện thành phần: chỉ Chủ đổi; combo cũ chưa có show = Hiện
    nha = user('Hoa', 'nha')
    assert nha.put(f'{P}/ma', {**MA, 'cb': {**MA['cb'], 'show': 'an'}}, format='json').status_code == 403
    assert nha.put(f'{P}/ma', MA, format='json').status_code == 200 and Product.objects.get(pk='ma').cb['show'] == 'noi'  # không gửi show → giữ
    assert chu.put(f'{P}/ma', {**MA, 'cb': {**MA['cb'], 'show': 'an'}}, format='json').status_code == 200
    Product.objects.filter(pk='xg').update(cb={'pack': True, 'items': XG['cb']['items']})  # combo cũ
    assert nha.put(f'{P}/xg', {**XG, 'cb': {'pack': True, 'items': XG['cb']['items']}}, format='json').status_code == 200
    assert Product.objects.get(pk='xg').cb['show'] == 'hien'


def test_tron_ban_sua_sl(shop):  # noqa: F811
    chu, lan = shop
    for x in (HBC, MA):
        assert chu.post(P, x, format='json').status_code == 201
    j = chu.post(f'{P}/hbc/pack', {'mode': 'd', 'n': 2.5}, format='json').json()
    assert stock('hbc') == Decimal('2.5') and stock('keo') == Decimal('48.75') and StockDoc.objects.get(no=j['no']).why == 'Trộn 2.5 kg Hỗn hợp BC'
    assert 'không hồi về' in chu.post(f'{P}/hbc/pack', {'mode': 'r', 'n': 1}, format='json').json()['message']
    assert lan.post(f'{P}/hbc/pack', {'mode': 'd', 'n': 1}, format='json').status_code == 403
    u = User.objects.get(name='Lan')
    u.perms = ['sx']
    u.save()
    lan.force_authenticate(u)
    assert lan.post(f'{P}/hbc/pack', {'mode': 'd', 'n': 1}, format='json').status_code == 200  # quyền Trộn / chia gói
    assert lan.post(f'{P}/hbc/pack', {'mode': 'r', 'n': 1}, format='json').status_code == 403  # hồi về: Chủ / Người nhà
    # W5 Ẩn: nhân viên không nhận thành phần, chỉ số bộ làm được
    chu.put(f'{P}/ma', {**MA, 'cb': {**MA['cb'], 'show': 'an'}}, format='json')
    c = next(p for p in lan.get('/api/v1/catalog').json()['products'] if p['id'] == 'ma')
    # góp ý 2026-11-21: hàng trộn sẵn gửi kèm (nhân viên trộn thêm tại POS); số bộ làm được tính cả phần hỗn hợp còn trộn được
    # (hỗn hợp 3,5 + keo 48,25 / 0,5 = 96,5 → 100 bộ; keo dùng chung hai nơi: số ước, máy chủ kiểm lại khi lưu HĐ)
    assert c['cb']['items'] == [{**MA['cb']['items'][0], 'j': 0}] and c['cb']['n'] == 100 and c['cb']['show'] == 'an'
    assert next(p for p in chu.get('/api/v1/catalog').json()['products'] if p['id'] == 'ma')['cb']['items']
    # bán 4 Món A: hỗn hợp còn 3,5 → trộn thêm 1 kèm HĐ; sửa SL: 1,2 kg hỗn hợp + 0 keo mỗi bộ
    ln0 = {'pid': 'ma', 'vid': None, 'unit': 'bộ', 'qty': 4, 'total': 340000, 'mkk': {'id': 'hbc', 'n': 1.3}, 'kq': [1.2, 0]}
    r = lan.post('/api/v1/sales/invoices', bill('s1', [ln0], 340000), format='json')
    assert r.status_code == 201, r.json()
    assert stock('hbc') == Decimal('3.5') + Decimal('1.3') - Decimal('4.8')
    ln = InvoiceLine.objects.get(inv__uid='s1')
    assert ln.kids[0]['q'] == 1.2 and ln.kids[0]['ed'] == 1 and ln.kids[1]['q'] == 0
    kc = Product.objects.get(pk='hbc').cost_fix
    assert ln.cost == (kc * Decimal('1.2')).quantize(Decimal('0.01')) or abs(ln.cost - kc * Decimal('1.2')) < 1
    inv = next(x for x in lan.get('/api/v1/sales/invoices').json()['invoices'] if x['no'] == ln.inv.no)
    assert 'kids' not in inv['lines'][0]  # Ẩn: sổ HĐ của nhân viên không có thành phần
    assert 'kids' in next(x for x in chu.get('/api/v1/sales/invoices').json()['invoices'] if x['no'] == ln.inv.no)['lines'][0]
    # trả 1 bộ: hỗn hợp về theo SL đã sửa
    b = stock('hbc')
    rb = {'hd': ln.inv.no, 'reason': 'thừa', 'back': 'kho', 'how': 'Tiền mặt', 'rows': [{'i': 0, 'qty': 1, 'refund': 85000}]}
    assert chu.post('/api/v1/sales/returns', rb, format='json').status_code in (200, 201)
    assert stock('hbc') - b == Decimal('1.2')
    bad = bill('s2', [{'pid': 'ma', 'vid': None, 'unit': 'bộ', 'qty': 1, 'total': 85000, 'kq': [1]}], 85000)
    assert 'không khớp' in lan.post('/api/v1/sales/invoices', bad, format='json').json()['message']


def test_tron_san_chua_von_gia(shop):  # noqa: F811
    """Góp ý 2026-11-21: hàng trung gian B+C chưa trộn lần nào (chưa vốn) / không giá → combo A = (B+C) + D lấy vốn, giá lẻ theo thành phần."""
    from catalog.combo import cost_of, make_cost, price_of
    chu, _ = shop
    for x in ({**HBC, 'base': 0, 'nopos': True}, MA):
        assert chu.post(P, x, format='json').status_code == 201
    h, m = Product.objects.get(pk='hbc'), Product.objects.get(pk='ma')
    assert h.cost_fix is None and cost_of(h, None) == make_cost(h) > 0
    k = Product.objects.get(pk='keo')
    assert price_of(h, None) == k.base * Decimal('0.5') + Product.objects.get(pk='ong').vars.get(key='21-1.6').price * Decimal('0.5')
    assert make_cost(m) == make_cost(h) + cost_of(k, None) * Decimal('0.2')  # vốn Món A = vốn hỗn hợp (theo thành phần) + keo


def test_ban_tron_san_chua_von_lay_von_thanh_phan(shop):  # noqa: F811
    """Góp ý 2026-12-08: hàng trộn sẵn chưa có vốn riêng → dòng HĐ lấy vốn = tổng vốn thành phần (trước: None → báo chưa có vốn)."""
    from catalog.combo import make_cost
    chu, _ = shop
    assert chu.post(P, HBC, format='json').status_code == 201
    assert chu.post(f'{P}/hbc/pack', {'mode': 'd', 'n': 2}, format='json').status_code == 200
    Product.objects.filter(pk='hbc').update(cost_fix=None)
    r = chu.post('/api/v1/sales/invoices', bill('s9', [{'pid': 'hbc', 'vid': None, 'unit': 'kg', 'qty': 1, 'total': 50000}], 50000), format='json')
    assert r.status_code == 201, r.json()
    assert InvoiceLine.objects.get(product_id='hbc').cost == make_cost(Product.objects.get(pk='hbc')) > 0
