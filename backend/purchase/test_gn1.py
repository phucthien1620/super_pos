"""GN-1 ("duyệt và code thẳng" 2026-12-19): giá NCC (sau CK dòng) và giá có chi phí (− CK phiếu + phí + VAT, chia cả hàng tặng) theo đơn vị nhỏ nhất,
ở lastBuy và Tra nguồn; phiếu cũ chưa lưu nb vẫn tính được; nhân viên ngoài không nhận. Số là ví dụ."""
from purchase.models import Pn
from purchase.tests import KEO_L, draft, shop  # noqa: F401

R, S = '/api/v1/purchase/receipts', '/api/v1/purchase/src'


def _lb(c):
    return c.get('/api/v1/purchase').json()['lastBuy']['keo|']


def test_hai_gia(shop):  # noqa: F811
    chu, lan, sid = shop
    # không CK, không phí: một giá
    assert chu.post(R, draft('g0', sid, [KEO_L]), format='json').status_code == 201
    x = _lb(chu)
    assert x['v'] == 20000 and 'n' not in x and 'p' not in x
    # thùng 24 lon: 480.000 − CK 5% = 456.000 → 19.000/lon; + phí 24.000 → 20.000/lon
    no = chu.post(R, draft('g1', sid, [{**KEO_L, 'dV': 5}], fee=24000), format='json').data['no']
    x = _lb(chu)
    assert (x['v'], x['n'], x['p'], x['ck'], x['w']) == (20000, 19000, 20000, 5, 'phí vận chuyển')
    # phiếu cũ (chưa lưu nb) cho cùng kết quả
    pn = Pn.objects.get(no=no)
    old = [{k: v for k, v in ln.items() if k != 'nb'} for ln in pn.lines]
    Pn.objects.filter(no=no).update(lines=old)
    assert {k: v for k, v in _lb(chu).items()} == x
    # Tra nguồn: từng lần nhập; nhân viên không có giá
    rows = chu.get(S, {'pid': 'keo'}).json()['rows']
    assert rows[0]['g']['n'] == 19000 and rows[0]['g']['v'] == 20000 and rows[1]['g'] == {'v': 20000}
    assert all('g' not in r and 'price' not in r for r in lan.get(S, {'pid': 'keo'}).json()['rows'])
    assert not lan.get('/api/v1/purchase').json()['lastBuy']


def test_tang_vat_ck_phieu(shop):  # noqa: F811
    chu, _, sid = shop
    # 10 lon tặng 2: NCC 24.000/lon, có chi phí chia 12 lon = 20.000
    chu.post(R, draft('t1', sid, [{**KEO_L, 'unit': 'lon', 'qty': 10, 'price': 24000, 'tg': 2}]), format='json')
    x = _lb(chu)
    assert (x['n'], x['v'], x['w']) == (24000, 20000, 'hàng tặng')
    # CK phiếu 10% + VAT 10%: 20.000 → 18.000 → 19.800
    no = chu.post(R, draft('t2', sid, [{**KEO_L, 'unit': 'lon', 'qty': 10, 'price': 20000}], dV=10, vat={'m': 'hd', 'r': 10}), format='json').data['no']
    x = _lb(chu)
    assert (x['n'], x['v'], x['w']) == (20000, 19800, 'CK phiếu, VAT')
    # điều chỉnh phiếu: hai giá tính lại
    r = chu.post(f'{R}/{no}/dcn', {'uid': 'a1', 'why': 'Sai giá', 'lines': [{'i': 0, 'price': 10000}]}, format='json')
    assert r.status_code in (200, 201), r.data
    x = _lb(chu)
    assert (x['n'], x['v']) == (10000, 9900)
