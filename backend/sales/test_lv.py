"""LV ("DUYỆT WIREFRAME LV-1" + "đồng ý" 2026-11-19): Hàng gõ tay: tên + giá gõ trên bill, không trừ kho, không tạo hàng ·
vốn = % giá bán (Thiết lập, mặc định 70, chỉ Chủ đổi, chốt lúc bán) · dòng > 500.000đ cần Chủ / Người nhà duyệt · trả hàng không cộng kho ·
báo cáo gom theo tên (không phân biệt hoa thường) · nhân viên ngoài không thấy vốn / %."""
from catalog.models import Product, StockMove
from catalog.services import GO
from catalog.test_hh5 import bill, shop  # noqa: F401 (fixture)
from core.models import User
from sales.models import InvoiceLine

S, R = '/api/v1/sales/invoices', '/api/v1/reports/go'


def go(note, total, qty=1, unit='cái', **k):
    return {'pid': GO, 'vid': None, 'unit': unit, 'qty': qty, 'total': total, 'note': note, **k}


def test_go_ban_von_duyet_tra_bao_cao(shop):  # noqa: F811
    chu, lan = shop
    n0 = StockMove.objects.count()
    h1 = chu.post(S, bill('g1', [go('Dây rút nhỏ', 6000, 3)], 6000), format='json')
    assert h1.status_code == 201, h1.json()
    h1 = h1.json()['no']
    ln = InvoiceLine.objects.get(inv__no=h1)
    assert ln.note == 'Dây rút nhỏ' and ln.unit == 'cái' and ln.cost == 1400 and ln.base == 3  # vốn 70% / cái
    assert StockMove.objects.count() == n0 and not Product.objects.filter(name='Dây rút nhỏ').exists()  # không kho, không tạo hàng
    assert Product.objects.get(pk=GO).st == 'luu'  # ẩn khỏi danh sách hàng
    # % vốn: chỉ Chủ đổi, 0–100, chốt lúc bán (bill cũ giữ vốn)
    shop_cfg = chu.get('/api/v1/catalog').json()['shop']
    assert lan.put('/api/v1/catalog/settings/shop', {**shop_cfg, 'gopct': 50}, format='json').status_code == 403
    assert chu.put('/api/v1/catalog/settings/shop', {**shop_cfg, 'gopct': 101}, format='json').status_code == 400
    assert chu.put('/api/v1/catalog/settings/shop', {**shop_cfg, 'gopct': 50}, format='json').status_code == 200
    assert 'gopct' not in lan.get('/api/v1/catalog').json()['shop']
    h2 = lan.post(S, bill('g2', [go('  dây rút   NHỎ ', 2000, 1, 'bịch')], 2000), format='json').json()['no']
    assert InvoiceLine.objects.get(inv__no=h2).cost == 1000 and InvoiceLine.objects.get(inv__no=h2).unit == 'bịch'
    assert InvoiceLine.objects.get(inv__no=h1).cost == 1400
    # trên 500.000đ: nhân viên cần mã duyệt; Chủ làm thẳng
    big = bill('g3', [go('Máy bơm cũ', 600000)], 600000)
    r = lan.post(S, big, format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'
    tok = lan.post('/api/v1/auth/approve', {'user': User.objects.get(name='Chủ').id, 'pin': '204816', 'why': 'x'}, format='json').json()['tok']
    big['lines'][0]['appr'] = tok
    assert lan.post(S, big, format='json').status_code == 201
    assert chu.post(S, bill('g4', [go('', 15000)], 15000), format='json').status_code == 201  # trống tên được
    assert chu.post(S, bill('g5', [go('Không giá', 0)], 0), format='json').status_code == 400
    # trả hàng: tiền theo giá đã bán, không cộng kho
    n1 = StockMove.objects.count()
    rt = {'hd': h1, 'rows': [{'i': 0, 'qty': 1, 'refund': 2000}], 'how': 'Tiền mặt', 'back': 'kho', 'reason': 'Dư'}
    assert chu.post('/api/v1/sales/returns', rt, format='json').status_code == 201
    assert StockMove.objects.count() == n1
    # báo cáo: gom theo tên (hoa thường, khoảng trắng), trống tên một dòng; chỉ Chủ / Người nhà
    assert lan.get(R).status_code == 403
    rows = {x['name']: x for x in chu.get(R).json()['rows']}
    d = rows['Dây rút nhỏ']
    assert d['n'] == 2 and d['q'] == 3 and d['dt'] == 6000 and d['von'] == 1400 * 2 + 1000 and d['pr'] == 2000 and len(d['nos']) == 2
    assert rows['']['n'] == 1 and rows['Máy bơm cũ']['dt'] == 600000
