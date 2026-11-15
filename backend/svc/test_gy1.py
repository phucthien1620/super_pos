"""GY-C3 ("đồng ý GY-C1…C4"): bảo hành riêng dòng giỏ (chỉ HĐ này) chốt vào dòng HĐ, tra bảo hành theo số dòng · sai dạng bị chặn ·
thiếu = bảo hành của hàng · đặt mặc định = sửa hàng (nhân viên ngoài bị chặn ở máy chủ)."""
from catalog.test_hh5 import P, bill, shop  # noqa: F401 (fixture)
from catalog.tests import KEO
from sales.models import InvoiceLine


def test_bao_hanh_dong(shop):  # noqa: F811
    chu, lan = shop
    chu.put(f'{P}/keo', {**KEO, 'warranty': '6 tháng', 'warrantyOwn': True}, format='json')
    ln = {'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000}
    b = {**bill('gy1', [{**ln, 'wty': '18 tháng'}, ln, {**ln, 'wty': 'Không'}], 72000), 'walk': {'name': 'Chị Mai', 'phone': '0912 555 888'}}
    hd = lan.post('/api/v1/sales/invoices', b, format='json').json()['no']  # nhân viên đổi bảo hành lần này được
    assert [x.wty for x in InvoiceLine.objects.filter(inv__no=hd).order_by('id')] == ['18 tháng', '6 tháng', 'Không']
    r = lan.get('/api/v1/svc/look', {'q': hd}).json()
    assert [(x['wty'], x['ok']) for x in r if x['hd'] == hd][:2] == [('18 tháng', True), ('6 tháng', True)]
    for bad in ('18', '200 tháng', '400 ngày', '0 tháng', '1 năm'):
        e = chu.post('/api/v1/sales/invoices', bill('gy1-' + bad, [{**ln, 'wty': bad}], 24000), format='json')
        assert e.status_code == 400 and e.json()['details']['field'] == 'wty', bad
    # đặt mặc định = sửa hàng: nhân viên ngoài bị chặn, Chủ được
    assert lan.put(f'{P}/keo', {**KEO, 'warranty': '12 tháng', 'warrantyOwn': True}, format='json').status_code == 403
    assert chu.put(f'{P}/keo', {**KEO, 'warranty': '12 tháng', 'warrantyOwn': True}, format='json').status_code == 200
