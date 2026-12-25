"""BH-5 ("đồng ý" 2026-11-29, wireframe bh-5.html): phí xe gửi NCC đặt sẵn ở hàng / nhóm (NCC đổi / NCC sửa) chốt vào dòng HĐ lúc bán ·
model / serial lúc bán + ghi sau bán (không đổi tiền / tồn) · tra bảo hành theo serial · tiếp nhận BH mang phí · NCC trả về → phí khách trả theo kết quả."""
from catalog.test_hh5 import P, bill, shop  # noqa: F401 (fixture)
from catalog.tests import CATS, KEO
from sales.models import Driver, InvoiceLine
from svc.models import ScItem
from svc.services import xe_due

S = '/api/v1/svc/sc'
BASE = {'name': 'Chị Mai', 'phone': '0912 555 777', 'hen': '2099-01-01'}
L = lambda **k: {'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'total': 48000, **k}  # noqa: E731


def test_bh5(shop):  # noqa: F811
    chu, lan = shop
    assert chu.put(f'{P}/keo', {**KEO, 'warranty': '6 tháng', 'warrantyOwn': True, 'xe': {'d': -1}}, format='json').status_code == 400
    chu.put(f'{P}/keo', {**KEO, 'warranty': '6 tháng', 'warrantyOwn': True, 'xe': {'d': 30000, 's': 50000}}, format='json')
    assert next(p for p in chu.get('/api/v1/catalog').json()['products'] if p['id'] == 'keo')['xe'] == {'d': 30000, 's': 50000}
    w = {'walk': {'name': 'Chị Mai', 'phone': '0912 555 777'}}
    hd = chu.post('/api/v1/sales/invoices', {**bill('b1', [L(bh={'m': 'PX-750', 'sn': ['SN2411A0071', ' ']})], 48000), **w}, format='json').json()['no']
    ln = InvoiceLine.objects.get(inv__no=hd)
    assert ln.bh == {'m': 'PX-750', 'sn': ['SN2411A0071'], 'xd': 30000, 'xs': 50000}  # chốt phí lúc bán
    chu.put(f'{P}/keo', {**KEO, 'warranty': '6 tháng', 'warrantyOwn': True, 'xe': {'d': 99000}}, format='json')  # đổi sau: HĐ giữ phí cũ
    # ghi serial sau bán: chỉ trường bh, có nhật ký
    r = lan.post(f'/api/v1/sales/invoices/{hd}/sn', {'i': 0, 'm': 'PX-750', 'sn': ['SN2411A0071', 'SN2411A0072']}, format='json').json()
    assert r['bh']['sn'] == ['SN2411A0071', 'SN2411A0072'] and r['bh']['xd'] == 30000 and r['bh']['log'][0]['by'] == 'Lan'
    assert ln.total == InvoiceLine.objects.get(pk=ln.pk).total
    assert lan.post(f'/api/v1/sales/invoices/{hd}/sn', {'i': 5}, format='json').status_code == 400
    h = next(x for x in chu.get('/api/v1/sales/invoices').json()['invoices'] if x['no'] == hd)
    assert h['lines'][0]['bh']['sn'][1] == 'SN2411A0072'
    # tra theo serial (chỉ dòng khớp) · phí xe theo HĐ
    f = lan.get('/api/v1/svc/look', {'q': 'sn2411a0072'}).json()
    assert len(f) == 1 and f[0]['hd'] == hd and f[0]['snHit'] and f[0]['xp'] == {'d': 30000, 's': 50000}
    # tiếp nhận BH → gửi hãng → hãng đổi mới: phí khách trả = phí NCC đổi; sửa tay được
    no = lan.post(S, {**BASE, 'items': [{'hd': hd, 'hdi': 0, 'kind': 'bh', 'tt': 'Móp'}, {'hd': hd, 'hdi': 0, 'kind': 'bh', 'tt': 'Trầy'}]}, format='json').json()['no']
    assert ScItem.objects.get(sc__no=no, i=0).xp == {'d': 30000, 's': 50000}
    tho = Driver.objects.create(name='Hãng X', kind='th')
    st = lambda i, a, **k: chu.post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    for i in (0, 1):
        st(i, 'kiem')
        assert st(i, 'gui', ref=f'x:{tho.id}', how='tay').status_code == 200
    assert st(0, 've', kq='doi', scan='q').json()['items'][0]['ext']['fx'] == 30000  # SN-1: phí xe thu khách một số (fx)
    assert st(1, 've', kq='kh', scan='q', xk=20000).json()['items'][1]['ext']['fx'] == 20000
    assert xe_due(ScItem.objects.get(sc__no=no, i=0)) == 30000


def test_bh5_nhom(shop):  # noqa: F811
    chu, _ = shop
    cats = [{**c, 'cfg': {**(c.get('cfg') or {}), 'xe': {'s': 40000}}} if c['id'] == KEO['cat'] else c for c in CATS]
    assert chu.put('/api/v1/catalog/cats', cats, format='json').status_code == 200
    chu.put(f'{P}/keo', {**KEO, 'warranty': '6 tháng', 'warrantyOwn': True}, format='json')
    hd = chu.post('/api/v1/sales/invoices', bill('b2', [L()], 48000), format='json').json()['no']
    assert InvoiceLine.objects.get(inv__no=hd).bh == {'xd': 0, 'xs': 40000}  # theo nhóm
    chu.put(f'{P}/keo', {**KEO, 'warranty': 'Không', 'warrantyOwn': True}, format='json')
    hd = chu.post('/api/v1/sales/invoices', bill('b3', [L()], 48000), format='json').json()['no']
    assert InvoiceLine.objects.get(inv__no=hd).bh is None  # không BH: không chốt
