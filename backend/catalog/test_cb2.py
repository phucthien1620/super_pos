"""CB-2 ("đồng ý" 2026-12-09, wireframe cb-2.html): công thức làm khi bán (PU = xăng + bóng, "1 bộ = 1 lít") làm nguồn chai PU sẵn ·
phiếu làm sẵn trừ thẳng xăng + bóng + vỏ · hàng bán "PU 1 lít" = chai sẵn + cứng (Bí mật) · hết chai → làm tại chỗ kèm HĐ · nhân viên không thấy công thức."""
from decimal import Decimal

from catalog.models import Product
from catalog.services import stock_map
from catalog.test_hh5 import bill, shop  # noqa: F401
from catalog.test_rl1 import prod
from core.models import User
from sales.models import InvoiceLine

J = '/api/v1/catalog/rl-jobs'
L = [{'n': 'lít', 'f': 1}]


def setup(chu):
    prod(chu, 'xang', L, costFix=40000, costMode='cd')
    prod(chu, 'bong', L, costFix=120000, costMode='cd')
    prod(chu, 'cung', L, costFix=90000, costMode='cd')
    prod(chu, 'vo', [{'n': 'cái', 'f': 1}], nopos=True, costFix=3000, costMode='cd')
    r = prod(chu, 'pu', [{'n': 'bộ', 'f': 1}], {'pack': False, 'show': 'an', 'lit': 1, 'lu': 'lít',
                                                 'items': [{'pid': 'xang', 'vid': '', 'unit': 'lít', 'q': 0.5}, {'pid': 'bong', 'vid': '', 'unit': 'lít', 'q': 0.5}]}, base=110000)
    assert r.status_code == 201, r.json()
    r = prod(chu, 'puc', [{'n': 'chai', 'f': 1}], {'pack': True, 'rl': 0, 'rln': 'chai 1 lít',
                                                   'items': [{'pid': 'pu', 'vid': '', 'unit': 'bộ', 'q': 1}, {'pid': 'vo', 'vid': '', 'unit': 'cái', 'q': 1}]}, nopos=True, base=0)
    assert r.status_code == 201, r.json()
    r = prod(chu, 'pu1', [{'n': 'chai', 'f': 1}], {'pack': False, 'show': 'an',
                                                   'items': [{'pid': 'puc', 'vid': '', 'unit': 'chai', 'q': 1}, {'pid': 'cung', 'vid': '', 'unit': 'lít', 'q': 0.5}]}, base=165000)
    assert r.status_code == 201, r.json()
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': p, 'v': 40} for p in ('xang', 'bong', 'cung', 'vo')]}, format='json')


def test_cb2_tao_va_luu(shop):  # noqa: F811
    chu, _ = shop
    setup(chu)
    assert Product.objects.get(pk='pu').cb['lit'] == 1 and Product.objects.get(pk='puc').cb['rls'] == 'pu'
    # PU là nguồn chai sẵn: sửa PU (làm khi bán) vẫn lưu được (không bị "đang nằm trong combo khác")
    p = next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'pu')
    r = chu.put('/api/v1/catalog/products/pu', {**p, 'base': 115000}, format='json')
    assert r.status_code == 200, r.json()
    # không có "1 bộ = … lít" → không làm nguồn được
    prod(chu, 'pux', [{'n': 'bộ', 'f': 1}], {'pack': False, 'items': [{'pid': 'xang', 'vid': '', 'unit': 'lít', 'q': 0.5}, {'pid': 'bong', 'vid': '', 'unit': 'lít', 'q': 0.5}]})
    r = prod(chu, 'pux1', [{'n': 'chai', 'f': 1}], {'pack': True, 'rl': 0, 'items': [{'pid': 'pux', 'vid': '', 'unit': 'bộ', 'q': 1}]})
    assert r.status_code == 400


def test_cb2_phieu_va_ban(shop):  # noqa: F811
    chu, lan = shop
    setup(chu)
    u = User.objects.get(name='Lan')
    u.perms = ['sx']
    u.save()
    lan.force_authenticate(u)
    r = lan.post(J, {'lines': [{'pid': 'puc', 'n': 10}]}, format='json')
    assert r.status_code == 201, r.json()
    no = r.json()['no']
    assert {x['pid'] for x in r.json()['need']} == {'vo'}  # nhân viên: không thấy xăng / bóng (Bí mật)
    assert {x['pid'] for x in lan.get(J).json()['jobs'][0]['need']} == {'vo'}
    assert {x['pid'] for x in chu.get(J).json()['jobs'][0]['need']} == {'xang', 'bong', 'vo'}
    assert chu.get(J).json()['hold']['xang|'] == 5  # POS không bán lẹm xăng đang giữ
    r = lan.post(f'{J}/{no}/done', {'made': {'puc': 10}}, format='json')
    assert r.status_code == 200, r.json()
    assert r.json()['hao'] == {}
    sm = stock_map()
    assert sm[('xang', '')] == 35 and sm[('bong', '')] == 35 and sm[('vo', '')] == 30 and sm[('puc', '')] == 10
    assert abs(Product.objects.get(pk='puc').cost_fix - Decimal(80000 + 3000)) < 1  # 0,5 × 40k + 0,5 × 120k + vỏ
    # bán "PU 1 lít" × 2 khi còn chai: −2 chai, −1 lít cứng; vốn dòng = chai + cứng
    ln = {'pid': 'pu1', 'vid': None, 'unit': 'chai', 'qty': 2, 'total': 330000}
    r = lan.post('/api/v1/sales/invoices', bill('c1', [ln], 330000), format='json')
    assert r.status_code == 201, r.json()
    sm = stock_map()
    assert sm[('puc', '')] == 8 and sm[('cung', '')] == 39
    assert InvoiceLine.objects.get(product_id='pu1').cost == Decimal(83000 + 45000)
    # hết chai → làm tại chỗ kèm HĐ (mkk): trừ xăng + bóng + vỏ
    r = lan.post('/api/v1/sales/invoices', bill('c2', [{**ln, 'qty': 10, 'total': 1650000, 'mkk': {'id': 'puc', 'n': 2}}], 1650000), format='json')
    assert r.status_code == 201, r.json()
    sm = stock_map()
    assert sm[('puc', '')] == 0 and sm[('xang', '')] == 34 and sm[('bong', '')] == 34 and sm[('vo', '')] == 28 and sm[('cung', '')] == 34
    # nhân viên: catalog không có thành phần của PU / PU 1 lít (Bí mật)
    ps = {x['id']: x for x in lan.get('/api/v1/catalog').json()['products']}
    assert all(k['pid'] not in ('xang', 'bong') for k in ps['pu']['cb']['items']) and all(k['pid'] != 'cung' for k in ps['pu1']['cb']['items'])
