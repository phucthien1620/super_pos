"""RL-1 Ra lẻ ("đồng ý" 2026-12-01, wireframe ra-le.html): cỡ ra lẻ = hàng chia gói có tồn riêng, cb.rl = vị trí thành phần nguồn.
Nguồn phải đo được (kg / lít), không đong lẻ sơn / cắt lẻ / cỡ khác · chai 1kg = đúng 1 kg nguồn được · chia từ hàng trộn sẵn (2 tầng) · không Hồi về."""
from decimal import Decimal

from catalog.models import Product
from catalog.test_hh5 import shop  # noqa: F401 (fixture)

PP = '/api/v1/catalog/products'


def prod(c, id, units, cb=None, **kw):
    return c.post(PP, {'id': id, 'code': id.upper(), 'name': id, 'alias': '', 'spec': '', 'brand': '', 'barcode': '', 'cat': 'son', 'base': kw.pop('base', 10000), 'floor': 0,
                       'units': units, 'saleUnit': units[0]['n'], 'buyUnit': units[0]['n'], 'warranty': 'Không', 'gp': {}, **({'cb': cb} if cb else {}), **kw}, format='json')


def cb(src, q, vo=None, **kw):
    return {'pack': True, 'rl': 0, 'rln': 'chai 1kg', 'items': [{'pid': src, 'vid': '', 'unit': 'kg', 'q': q}] + ([{'pid': vo, 'vid': '', 'unit': 'cái', 'q': 1}] if vo else []), **kw}


def test_rl_clean(shop):  # noqa: F811
    chu, _ = shop
    assert prod(chu, 'pu', [{'n': 'kg', 'f': 1}, {'n': 'can', 'f': 30}]).status_code == 201
    assert prod(chu, 'vo', [{'n': 'cái', 'f': 1}], nopos=True).status_code == 201
    r = prod(chu, 'pu1', [{'n': 'chai', 'f': 1}], cb('pu', 1))
    assert r.status_code == 201, r.json()
    x = Product.objects.get(id='pu1').cb
    assert x['job'] == 'chia' and x['back'] is False and x['rl'] == 0 and x['rls'] == 'pu' and x['rln'] == 'chai 1kg'
    assert prod(chu, 'pu6', [{'n': 'chai', 'f': 1}], cb('pu', 0.6, 'vo')).status_code == 201
    # nguồn không đo được (đơn vị gốc "cái") → chặn
    r = prod(chu, 'bad1', [{'n': 'chai', 'f': 1}], {**cb('vo', 0.5), 'items': [{'pid': 'vo', 'vid': '', 'unit': 'cái', 'q': 0.5}]})
    assert r.status_code == 400 and 'kg / lít' in r.json()['message']
    # cỡ từ cỡ khác → chặn · rl sai vị trí → chặn
    r = prod(chu, 'bad2', [{'n': 'chai', 'f': 1}], {**cb('pu', 1), 'items': [{'pid': 'pu1', 'vid': '', 'unit': 'chai', 'q': 0.5}]})
    assert r.status_code == 400
    assert prod(chu, 'bad3', [{'n': 'chai', 'f': 1}], {**cb('pu', 1), 'rl': 3}).status_code == 400
    # chia từ hàng trộn sẵn (PU không C 200L, có tồn riêng, không rã) → được
    assert prod(chu, 'dl', [{'n': 'lít', 'f': 1}]).status_code == 201
    assert prod(chu, 'puc', [{'n': 'lít', 'f': 1}], {'pack': True, 'job': 'tron', 'back': False, 'items': [{'pid': 'pu', 'vid': '', 'unit': 'kg', 'q': 0.5}, {'pid': 'dl', 'vid': '', 'unit': 'lít', 'q': 0.5}]}).status_code == 201
    r = prod(chu, 'puc1', [{'n': 'chai', 'f': 1}], {'pack': True, 'rl': 0, 'rln': 'chai 1L', 'items': [{'pid': 'puc', 'vid': '', 'unit': 'lít', 'q': 1}]})
    assert r.status_code == 201, r.json()


def test_rl_phieu(shop):  # noqa: F811
    """W6 / W7: giao việc giữ nguồn + vỏ (thiếu → 409) · nhận kết quả: trừ nguồn dùng thật, vỏ theo số làm, cộng cỡ vốn = nguồn thật theo định mức + vỏ + công,
    sổ công cho người làm · hao > 3% → Người nhà cần mã duyệt Chủ · nhân viên chưa có quyền sx không giao được · huỷ phiếu nhả giữ."""
    from catalog.services import stock_map
    from catalog.tests import user
    from core.models import User
    from sales.models import Work
    chu, lan = shop
    prod(chu, 'pu', [{'n': 'kg', 'f': 1}, {'n': 'can', 'f': 30}], costFix=80000, costMode='cd')
    prod(chu, 'vo', [{'n': 'cái', 'f': 1}], nopos=True, costFix=3000, costMode='cd')
    prod(chu, 'pu1', [{'n': 'chai', 'f': 1}], cb('pu', 1, 'vo'))
    prod(chu, 'pu6', [{'n': 'chai', 'f': 1}], cb('pu', 0.6, 'vo'))
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': 'pu', 'v': 30}, {'pid': 'vo', 'v': 40}]}, format='json')
    J = '/api/v1/catalog/rl-jobs'
    body = {'lines': [{'pid': 'pu1', 'n': 12}, {'pid': 'pu6', 'n': 10}], 'who': 'x:d2', 'whoN': 'Anh Tư', 'cong': {'k': 'moi', 'x': 1500}}
    assert lan.post(J, body, format='json').status_code == 403
    r = chu.post(J, body, format='json')
    assert r.status_code == 201, r.json()
    no = r.json()['no']
    g = chu.get(J).json()
    assert g['hold']['pu|'] == 18 and g['hold']['vo|'] == 22 and g['jobs'][0]['no'] == no
    assert lan.get(J).json()['jobs'][0]['cong'] is None  # nhân viên không thấy tiền công
    assert chu.post(J, {**body, 'lines': [{'pid': 'pu1', 'n': 15}]}, format='json').status_code == 409  # 30 − 18 đang giữ < 15
    r = chu.post(f'{J}/{no}/done', {'made': {'pu1': 12, 'pu6': 10}, 'used': {'pu|': 18.3}}, format='json')
    assert r.status_code == 200, r.json()
    assert r.json()['hao'] == {'pu|': 0.3}
    sm = stock_map()
    assert sm[('pu', '')] == Decimal('11.7') and sm[('vo', '')] == 18 and sm[('pu1', '')] == 12 and sm[('pu6', '')] == 10
    c1 = Product.objects.get(id='pu1').cost_fix  # 1 kg × 18,3 / 18 × 80.000 + vỏ 3.000 + công 1.500
    assert abs(c1 - Decimal('85833.33')) < 1
    w = Work.objects.get(ref=no)
    assert w.src == 'rl' and w.who == 'x:d2' and w.pay == 33000 and w.inv is None
    assert chu.get(J).json()['jobs'] == []
    # hao 9% → Người nhà cần mã duyệt Chủ
    nha = user('Mai', 'nha')
    no2 = nha.post(J, {'lines': [{'pid': 'pu1', 'n': 5}]}, format='json').json()['no']
    assert nha.post(f'{J}/{no2}/done', {'used': {'pu|': 5.5}}, format='json').json()['code'] == 'need_approval'
    tok = nha.post('/api/v1/auth/approve', {'user': User.objects.get(name='Chủ').id, 'pin': '204816', 'why': 'RL'}, format='json').json()['tok']
    r = nha.post(f'{J}/{no2}/done', {'used': {'pu|': 5.5}, 'appr': tok}, format='json')
    assert r.status_code == 200 and r.json()['by'] == 'Chủ'
    # huỷ phiếu → nhả giữ
    no3 = chu.post(J, {'lines': [{'pid': 'pu6', 'n': 2}]}, format='json').json()['no']
    assert chu.get(J).json()['hold']['pu|'] == 1.2
    assert chu.post(f'{J}/{no3}/cancel', {}, format='json').status_code == 200
    assert 'pu|' not in chu.get(J).json()['hold']


def test_rl_ban_nguyen(shop):  # noqa: F811
    """RLN-1: cỡ ra lẻ chỉ bán nguyên (0,5 chai 1 lít rẻ hơn 0,5 lít nguồn) · nguồn vẫn bán lẻ được."""
    from sales.tests import bill
    chu, _ = shop
    prod(chu, 'pu', [{'n': 'kg', 'f': 1}])
    prod(chu, 'pu1', [{'n': 'chai', 'f': 1}], cb('pu', 1))
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': 'pu', 'v': 30}, {'pid': 'pu1', 'v': 5}]}, format='json')
    post = lambda no, pid, un, q, t: chu.post('/api/v1/sales/invoices', {**bill(no, [{'pid': pid, 'vid': '', 'unit': un, 'qty': q, 'total': t}], t, {'cash': t}), 'cid': 'walk'}, format='json')  # noqa: E731
    r = post('b1', 'pu1', 'chai', 0.5, 5000)
    assert r.status_code == 400 and 'bán nguyên' in r.json()['message']
    assert post('b2', 'pu1', 'chai', 2, 20000).status_code == 201
    assert post('b3', 'pu', 'kg', 0.5, 5000).status_code == 201
