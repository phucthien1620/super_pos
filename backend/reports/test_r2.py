"""R2 báo cáo theo thương hiệu ("đồng ý R2-C1…C3", wireframe bao-cao-2.html · t121): Doanh thu chia theo thương hiệu (Cộng = thẻ,
"Chưa có thương hiệu" cuối) · Bán chạy / chậm lọc thương hiệu (+ nhóm) · Mua hàng chia theo thương hiệu · Excel có cột thương hiệu · nhân viên 403."""
import io

from openpyxl import load_workbook

from catalog.models import Product
from purchase.tests import KEO_L, ONG_L, draft, shop  # noqa: F401
from reports.test_r1 import inv

R = '/api/v1/reports/'


def test_r2_thuong_hieu(shop):  # noqa: F811
    chu, lan, sid = shop
    Product.objects.filter(pk='keo').update(brand='Apollo')  # ống để trống → "Chưa có thương hiệu"
    assert chu.post('/api/v1/purchase/receipts', draft('b1', sid, [KEO_L, ONG_L]), format='json').status_code == 201
    inv(chu, 'r2a', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'total': 48000}], 48000, {'cash': 48000})
    inv(chu, 'r2b', [{'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'qty': 3, 'total': 114000}], 114000, {'cash': 114000})
    s = chu.get(R + 'sales', {'by': 'th'}).json()
    assert [r['k'] for r in s['rows']] == ['Apollo', 'Chưa có thương hiệu']  # ống doanh thu cao hơn nhưng vẫn cuối
    assert sum(r['dt'] for r in s['rows']) == s['cards']['dt'] == 162000 and s['rows'][0]['hd'] == 1
    it = chu.get(R + 'items', {'brand': 'Apollo'}).json()
    assert [x['pid'] for x in it['rows']] == ['keo'] and it['rows'][0]['br'] == 'Apollo' and it['brands'] == ['Apollo', 'Chưa có thương hiệu']
    assert [x['pid'] for x in chu.get(R + 'items', {'brand': 'Chưa có thương hiệu'}).json()['rows']] == ['ong']
    assert chu.get(R + 'items', {'brand': 'Apollo', 'cat': 'Điện nước'}).json()['rows'] == []  # lọc kết hợp nhóm + thương hiệu
    sl = chu.get(R + 'slow', {'days': 0, 'brand': 'Apollo'}).json()
    assert [x['pid'] for x in sl['rows']] == ['keo'] and sl['rows'][0]['br'] == 'Apollo'
    assert chu.get(R + 'slow', {'days': 0, 'brand': 'Apollo', 'cat': 'Điện nước'}).json()['rows'] == []
    b = chu.get(R + 'buy', {'by': 'th'}).json()
    assert b['by'] == 'th' and [x['k'] for x in b['rows']] == ['Apollo', 'Chưa có thương hiệu']
    assert round(sum(x['mua'] for x in b['rows'])) == b['cards']['mua'] and 'no' not in b['rows'][0]
    x = chu.post(R + 'xlsx', {'tab': 'buy', 'by': 'th'}, format='json')
    ws = load_workbook(io.BytesIO(x.content)).active
    assert ws['A1'].value == 'Thương hiệu' and ws['A2'].value == 'Apollo'
    ws = load_workbook(io.BytesIO(chu.post(R + 'xlsx', {'tab': 'items', 'brand': 'Apollo'}, format='json').content)).active
    assert ws['C1'].value == 'Thương hiệu' and ws['C2'].value == 'Apollo' and ws['A3'].value is None
    assert ws.parent.worksheets[0]['A1'].value == 'Hàng'
    assert load_workbook(io.BytesIO(chu.post(R + 'xlsx', {'tab': 'sales', 'by': 'th'}, format='json').content)).active['A1'].value == 'Thương hiệu'
    assert all(lan.get(R + p, {'by': 'th'}).status_code == 403 for p in ('sales', 'items', 'slow', 'buy'))
