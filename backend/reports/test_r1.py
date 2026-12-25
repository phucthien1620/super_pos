"""R1 Báo cáo ("đồng ý R-C1"): số đối chiếu tay trên 2 HĐ + 1 phiếu trả. Doanh thu thuần trừ hàng trả theo ngày trả, lãi theo vốn chốt lúc bán,
dòng chưa có vốn không tính lãi (liệt kê), chia theo nhóm / thanh toán cộng đúng thẻ, công nợ theo tuổi, quỹ không tính chuyển quỹ, tồn theo vốn,
bán chậm, Excel (Người nhà cần PIN Chủ), nhân viên ngoài bị chặn."""
from datetime import date

from catalog.models import Product
from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from catalog.tests import user
from sales.models import InvoiceLine

R = '/api/v1/reports/'


def inv(cl, uid, lines, need, pay, cid='walk'):
    return cl.post('/api/v1/sales/invoices', {'uid': uid, 'cid': cid, 'group': 'Lẻ', 'lines': lines, 'need': need, 'pay': pay,
                                              'discount': {'type': 'vnd', 'val': 0}}, format='json').json()['no']


def test_bao_cao(shop):  # noqa: F811
    chu, lan = shop
    nha = user('Hoa', 'nha')
    k = chu.post('/api/v1/sales/customers', {'name': 'Anh Tư', 'phones': [{'n': '0909111222', 'lb': 'Chính'}], 'limit': 1000000}, format='json').json()['id']
    h1 = inv(chu, 'r1', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'total': 48000}], 48000, {'cash': 48000})
    h2 = inv(chu, 'r2', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000},
                         {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'qty': 2, 'total': 76000}],
             100000, {'cash': 50000, 'debt': 50000}, cid=k)
    InvoiceLine.objects.filter(inv__no=h2, product_id='keo').update(cost=None)  # dòng chưa có vốn (hàng mới chưa nhập)
    chu.post('/api/v1/sales/returns', {'hd': h1, 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'how': 'Tiền mặt', 'back': 'kho', 'reason': 'Dư'},
             format='json')
    chu.post('/api/v1/cash/move', {'from': 'tm', 'amt': 10000}, format='json')  # chuyển quỹ: không phải thu / chi
    s = chu.get(R + 'sales').json()
    # 48.000 + 100.000 − 24.000 trả · lãi (48.000 − 2×17.300) + 0 (chưa có vốn) + (76.000 − 2×30.600) − (24.000 − 17.300)
    assert s['cards'].pop('per') == {'nd': 1, 'ns': 1, 'sdt': 124000, 'dt': 124000, 'lai': 21500, 'hd': 2}  # AVG-1: kỳ 1 ngày
    assert s['cards'] == {'dt': 124000, 'lai': 21500, 'hd': 2, 'avg': 62000, 'giam': 0, 'km': 0, 'no': 50000, 'ret': 24000}
    assert s['nMiss'] == 1 and s['miss'][0]['no'] == h2 and len(s['days']) == 1 and s['days'][0]['dt'] == 124000
    g = {r['k']: (r['dt'], r['lai']) for r in chu.get(R + 'sales', {'by': 'nhom'}).json()['rows']}
    assert g == {'Sơn': (48000, 6700), 'Điện nước': (76000, 14800)}
    t = chu.get(R + 'sales', {'by': 'tt'}).json()['rows']
    assert sum(r['dt'] for r in t) == 124000 and {r['k'] for r in t} == {'Tiền mặt', 'Ghi nợ', 'Hoàn trả hàng'}
    assert next(r for r in t if r['k'] == 'Ghi nợ')['dt'] == 50000
    w = chu.get(R + 'sales', {'from': '2026-01-01', 'to': date.today().isoformat()}).json()
    assert w['week'] and all(date.fromisoformat(x['d']).weekday() == 0 for x in w['days'])  # kỳ dài: gộp theo tuần (thứ Hai)
    it = chu.get(R + 'items').json()['rows']
    assert it[0]['pid'] == 'ong' and it[1].get('miss') and 'miss' not in it[0]  # doanh thu 76.000 > keo 48.000 · keo có dòng chưa có vốn
    # công nợ: 50.000 của HĐ hôm nay → nhóm 0–30 ngày
    d = chu.get(R + 'debts').json()
    assert d['kh']['total'] == 50000 and d['kh']['age'] == [50000, 0, 0, 0] and d['kh']['top'][0]['name'] == 'Anh Tư'
    # quỹ: thu 48.000 + 50.000, chi 24.000 hoàn trả (chuyển quỹ không tính) · tồn: keo 48 × 17.300 + ống 58 × 30.600
    Product.objects.filter(pk='keo').update(min=100)
    o = chu.get(R + 'overview').json()
    assert (o['thu'], o['chi'], o['stock'], o['low'], o['neg']) == (98000, 24000, 48 * 17300 + 58 * 30600, 1, 0)
    assert chu.get(R + 'slow', {'days': 30}).json()['rows'] == []  # vừa bán
    sl = chu.get(R + 'slow', {'days': 0}).json()
    assert {x['pid'] for x in sl['rows']} == {'keo', 'ong'} and sl['val'] == o['stock']
    # Excel: Chủ xuất thẳng, Người nhà cần PIN Chủ · nhân viên ngoài: mọi báo cáo 403
    x = chu.post(R + 'xlsx', {'tab': 'sales'}, format='json')
    assert x.status_code == 200 and x['Content-Type'].startswith('application/vnd.openxmlformats')
    assert nha.post(R + 'xlsx', {'tab': 'debts'}, format='json').json()['code'] == 'need_approval'
    assert nha.get(R + 'sales').status_code == 200
    assert all(lan.get(R + p).status_code == 403 for p in ('sales', 'items', 'slow', 'debts', 'overview'))
