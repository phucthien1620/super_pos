"""BHI-1 ("đồng ý" 2026-12-01, wireframe phieu-bh.html): ghi chú BH từng dòng lưu lúc bán (≤ 200, chỉ hàng có BH) ·
ghi serial sau bán giữ ghi chú · sổ HĐ gửi ngày bán (d) để in từ ngày → đến ngày."""
from django.utils import timezone

from catalog.test_hh5 import P, bill, shop  # noqa: F401 (fixture)
from catalog.tests import KEO
from sales.models import InvoiceLine

L = lambda **k: {'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'total': 48000, **k}  # noqa: E731


def test_bhi1(shop):  # noqa: F811
    chu, lan = shop
    chu.put(f'{P}/keo', {**KEO, 'warranty': '12 tháng', 'warrantyOwn': True}, format='json')
    assert chu.post('/api/v1/sales/invoices', bill('b1', [L(bhn='x' * 201)], 48000), format='json').status_code == 400
    hd = chu.post('/api/v1/sales/invoices', bill('b2', [L(bhn='  Bảo hành tại nhà khách ')], 48000), format='json').json()['no']
    assert InvoiceLine.objects.get(inv__no=hd).bh['n'] == 'Bảo hành tại nhà khách'
    lan.post(f'/api/v1/sales/invoices/{hd}/sn', {'i': 0, 'sn': ['SN1']}, format='json')
    h = next(x for x in chu.get('/api/v1/sales/invoices').json()['invoices'] if x['no'] == hd)
    assert h['lines'][0]['bh']['n'] == 'Bảo hành tại nhà khách' and h['lines'][0]['bh']['sn'] == ['SN1']
    assert h['d'] == timezone.localdate().isoformat() and h['lines'][0]['wty'] == '12 tháng' and 'pg' not in h
    chu.put(f'{P}/keo', {**KEO, 'warranty': 'Không', 'warrantyOwn': True}, format='json')
    hd = chu.post('/api/v1/sales/invoices', bill('b3', [L(bhn='bỏ')], 48000), format='json').json()['no']
    assert InvoiceLine.objects.get(inv__no=hd).bh is None  # không BH: không lưu ghi chú
