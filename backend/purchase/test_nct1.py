"""NCT-1 ("đồng ý" 2026-12-05, wireframe nct-1.html): 9a ô Tặng (tồn SL + tặng, tiền HĐ chỉ SL mua, vốn chia cho cả phần tặng) ·
tặng đến sau (phiếu 0đ, vốn tồn chia lại) · 8a NCC giảm giá HĐ (chia theo tiền dòng vào vốn, gạch HĐ trước, dư → NCC nợ cửa hàng) ·
7a thu tiền NCC (tối đa số NCC nợ, phiếu thu vào sổ quỹ, sổ nợ). Hàng, tiền là ví dụ."""
from cash.models import Cash
from catalog.models import CostLog, Product, Variant
from purchase.models import SupMove
from purchase.tests import KEO_L, draft, shop, stock  # noqa: F401

R = '/api/v1/purchase/receipts'
ONG1 = {'pid': 'ong', 'vid': '21-1.6', 'unit': 'thùng', 'qty': 1, 'price': 1800000, 'dT': '%', 'dV': 0, 'upd': True}
ong = lambda: Variant.objects.get(product_id='ong', key='21-1.6').cost  # noqa: E731


def test_tang_va_tang_den_sau(shop):  # noqa: F811
    chu, lan, sid = shop
    r = chu.post(R, draft('t1', sid, [{**ONG1, 'tg': 1, 'km': 'Mua 10 tặng 1'}, {**KEO_L, 'tg': 1}]), format='json')
    assert r.status_code == 201, r.data
    pn = next(x for x in r.data['pur']['rc'] if x['no'] == r.data['no'])
    assert pn['payable'] == 2280000 and pn['lines'][0]['tg'] == 1 and pn['lines'][0]['km'] == 'Mua 10 tặng 1'
    assert stock('ong', '21-1.6') == 180 and stock('keo') == 48  # tồn + SL + tặng
    assert ong() == 20200  # (30.600 × 60 + 1.800.000) / 180
    assert Product.objects.get(pk='keo').cost_fix == 10000  # vốn cố định: 480.000 / 48 lon
    assert chu.post(R, draft('t2', sid, [{**ONG1, 'tg': -1}]), format='json').status_code == 400
    # phiếu 0đ thường (không đánh dấu tặng đến sau): vốn giữ như cũ
    assert chu.post(R, draft('t3', sid, [{**ONG1, 'price': 0}]), format='json').status_code == 201
    assert ong() == 20200 and stock('ong', '21-1.6') == 240
    # tặng đến sau: vốn tồn hiện có chia lại
    r = chu.post(R, draft('t4', sid, [{**ONG1, 'price': 0, 'km': 'Mua 10 tặng 1'}], late=1, km='Mua 10 tặng 1 quý 4'), format='json')
    assert r.status_code == 201, r.data
    assert ong() == 16160  # 20.200 × 240 / 300
    assert next(x for x in r.data['pur']['rc'] if x['no'] == r.data['no'])['late'] == 'Mua 10 tặng 1 quý 4'
    assert chu.post(R, draft('t5', sid, [ONG1], late=1), format='json').status_code == 400  # tặng đến sau phải 0đ
    # nhân viên nhận hàng ghi được ô Tặng (phiếu chờ nhập giá)
    r = lan.post(R, draft('t6', sid, [{**ONG1, 'tg': 2}]), format='json')
    assert r.status_code == 201 and r.data['pur']['rc'][0]['lines'][0]['tg'] == 2


def test_giam_gia_hd_va_thu_tien_ncc(shop):  # noqa: F811
    chu, lan, sid = shop
    no = chu.post(R, draft('g1', sid, [KEO_L, ONG1], invD=None), format='json').data['no']
    assert Product.objects.get(pk='keo').cost_fix == 20000 and ong() == 30300
    G = f'{R}/{no}/gh'
    assert chu.post(G, {'t': '%', 'v': 10}, format='json').data['message'] == 'Giảm giá HĐ: cần lý do'
    assert lan.post(G, {'t': '%', 'v': 10, 'why': 'x'}, format='json').status_code == 403
    assert chu.post(G, {'t': 'đ', 'v': 2280001, 'why': 'x'}, format='json').status_code == 400
    r = chu.post(G, {'t': '%', 'v': 10, 'why': 'NCC giảm cuối tháng'}, format='json')
    assert r.status_code == 201, r.data
    assert r.data['no'] == 'GH000001' and r.data['amt'] == 228000 and r.data['hd'] == 228000 and r.data['debt'] == 2052000
    assert Product.objects.get(pk='keo').cost_fix == 18000  # CĐ: 20.000 − 48.000 / 24
    assert ong() == 28800  # BQ: tồn 120 (60 cũ + 60 của phiếu): 30.300 − 180.000 / 120
    assert CostLog.objects.filter(src__startswith='GH000001').count() == 2
    st = r.data['pur']
    p = next(x for x in st['rc'] if x['no'] == no)
    assert p['paid'] == 228000 and p['gh'][0]['no'] == 'GH000001' and p['gh'][0]['amt'] == 228000
    assert not Cash.objects.exists()  # không thu / chi tiền
    # trả hết nợ, NCC giảm tiếp → NCC nợ cửa hàng; hàng ống đã bán hết → không đổi vốn
    assert chu.post('/api/v1/purchase/pays', {'sid': sid, 'amt': 2052000, 'm': 'Tiền mặt'}, format='json').status_code == 201
    assert chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': 'ong', 'vid': '21-1.6', 'v': 0}]}, format='json').status_code == 200
    r = chu.post(G, {'t': 'đ', 'v': 100000, 'why': 'Bù hàng lỗi'}, format='json')
    assert r.status_code == 201 and r.data['hd'] == 0 and r.data['debt'] == -100000
    assert next(x for x in r.data['ls'] if x['i'] == 1)['x'] == 'đã bán hết' and ong() == 28800
    assert r.data['pur']['debt'][sid] == -100000
    # thu tiền NCC: tối đa số NCC nợ, nhân viên bị chặn
    C = '/api/v1/purchase/collect'
    assert lan.post(C, {'sid': sid, 'amt': 50000}, format='json').status_code == 403
    assert chu.post(C, {'sid': sid, 'amt': 150000}, format='json').status_code == 400
    r = chu.post(C, {'sid': sid, 'amt': 60000, 'm': 'Chuyển khoản', 'note': 'NCC chuyển khoản'}, format='json')
    assert r.status_code == 201, r.data
    pt = r.data['pt']
    assert pt['no'].startswith('PT') and pt['left'] == 40000 and r.data['pur']['debt'][sid] == -40000
    c = Cash.objects.get(no=pt['no'])
    assert c.acc == 'nh' and c.amt == 60000 and c.cat == 'Thu NCC trả tiền'
    assert SupMove.objects.get(ref=pt['no']).kind == 'thu'
    led = chu.get(f'/api/v1/purchase/suppliers/{sid}/ledger').data
    ks = {x['k']: x for x in led['rows'][::-1]}  # dòng đầu mỗi loại
    assert ks['gh']['dec'] == 228000 and 'NCC giảm giá HĐ ' + no in ks['gh']['why']
    assert ks['thu']['inc'] == 60000 and 'Thu NCC trả tiền' in ks['thu']['why'] and led['end'] == -40000
    # hết nợ → không thu được nữa
    assert chu.post(C, {'sid': sid, 'amt': 40000}, format='json').status_code == 201
    assert 'không nợ' in chu.post(C, {'sid': sid, 'amt': 1}, format='json').data['message']
