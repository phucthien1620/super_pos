"""R3 đợt 2 ("làm đợt 2 R3" 2026-11-29, r3.html W6): Bán chạy tìm theo tên (không dấu) + Xem thêm (n) · chi tiết một hàng (Hàng · HĐ · khách mua)
· Mua hàng chi tiết một nhóm hàng / thương hiệu (phiếu nhập, chia tiền phiếu như reports/buy) · nhân viên 403."""
from catalog.models import Product
from purchase.tests import KEO_L, ONG_L, draft, shop  # noqa: F401
from reports.test_r1 import inv

R = '/api/v1/reports/'


def test_r3_dot2(shop):  # noqa: F811
    chu, lan, sid = shop
    Product.objects.filter(pk='keo').update(brand='Apollo')
    assert chu.post('/api/v1/purchase/receipts', draft('b1', sid, [KEO_L, ONG_L]), format='json').status_code == 201
    inv(chu, 'd2a', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'total': 48000}], 48000, {'cash': 48000})
    inv(chu, 'd2b', [{'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'qty': 3, 'total': 114000}], 114000, {'cash': 114000})
    assert [x['pid'] for x in chu.get(R + 'items', {'q': 'keo dan'}).json()['rows']] == ['keo']  # không dấu, đủ từ
    it = chu.get(R + 'items', {'n': 50}).json()
    assert it['n'] == 2 and len(it['rows']) == 2
    d = chu.get(R + 'detail', {'kind': 'hang', 'k': 'ong'}).json()
    assert d['sum']['dt'] == 114000 and d['items'][0]['vid'] == '21-1.6' and d['custs'] == [{'cid': '', 'name': 'Khách mua nhanh', 'n': 1, 'dt': 114000}]
    b = chu.get(R + 'buy', {'by': 'th'}).json()
    ap = next(x for x in b['rows'] if x['k'] == 'Apollo')
    bd = chu.get(R + 'bdetail', {'by': 'th', 'k': 'Apollo'}).json()
    assert round(bd['sum']['dt']) == round(ap['mua']) and [x['pid'] for x in bd['items']] == ['keo'] and bd['invs'][0]['who'] and bd['sum']['hd'] == 1
    assert chu.get(R + 'bdetail', {'by': 'nhom', 'k': 'Không có'}).json()['invs'] == []
    assert lan.get(R + 'bdetail', {'by': 'th', 'k': 'Apollo'}).status_code == 403
