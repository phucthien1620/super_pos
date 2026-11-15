"""HM-1C3 ("đồng ý HM-1C1…C3"): hàng mới tính BQ, gõ vốn đầu khi tạo (POS / Hàng hoá) → vốn hiện tại, kể cả tồn 0 → bán có lãi; nhật ký vốn 'Tạo hàng'.
Nhân viên ngoài gửi vốn đầu → bỏ qua. Lần sửa sau gửi lại costFix → giữ vốn."""
from catalog.models import CostLog, Product
from catalog.test_hh5 import P, bill, shop  # noqa: F401 (fixture)
from catalog.tests import KEO
from sales.models import InvoiceLine

N = {**{k: v for k, v in KEO.items() if k not in ('costFix', 'barcode', 'gp')},
     'id': 'hm1', 'code': 'HM-1', 'name': 'Băng keo HM1', 'costMode': 'bq', 'cost0': 15000, 'stock': 0}


def test_von_dau_bq_thanh_von_hien_tai(shop):  # noqa: F811
    chu, lan = shop
    j = chu.post(P, N, format='json')
    assert j.status_code == 201 and j.json()['costFix'] == 15000
    assert CostLog.objects.filter(product_id='hm1', src='Tạo hàng', v=15000).count() == 1
    r = lan.post('/api/v1/sales/invoices', bill('hm1', [{'pid': 'hm1', 'vid': '', 'unit': 'lon', 'qty': 1, 'total': 24000}], 24000), format='json')
    assert r.status_code == 201, r.json()
    assert InvoiceLine.objects.get(product_id='hm1').cost == 15000  # báo cáo có lãi (tồn 0 vẫn có vốn)
    assert chu.put(f'{P}/hm1', {**N, 'base': 25000, 'costFix': 15000}, format='json').status_code == 200
    assert Product.objects.get(pk='hm1').cost_fix == 15000 and CostLog.objects.filter(product_id='hm1').count() == 1
    j = chu.post(P, {**N, 'id': 'hm2', 'code': 'HM-2', 'name': 'Keo HM2', 'costFix': 9000}, format='json')
    assert j.json()['costFix'] == 9000  # CĐ / costFix có sẵn: dùng costFix
    lan.post(P, {**N, 'id': 'hm3', 'code': 'HM-3', 'name': 'Keo HM3'}, format='json')
    assert Product.objects.get(pk='hm3').cost_fix is None  # nhân viên ngoài: không nhận vốn
