"""HH-5b Dịch vụ · công thợ ("đồng ý HH-C5b"): kiểu Dịch vụ (không tồn, không đổi kiểu, chỉ combo bán kèm), dịch vụ gõ giá có sẵn,
bán dòng công + người làm (sổ công, vốn theo người làm), đối tác ngoài + trả công (PC / trừ nợ DCK), nhân viên ngoài không thấy tiền trả,
trả dòng công (chưa làm), giao hàng 2 ô thu khách / trả xe."""
from decimal import Decimal

from django.test import override_settings

from cash.models import Cash
from catalog.models import Product, StockMove
from catalog.test_hh5 import ITEMS, P, bill, shop, stock  # noqa: F401 (fixture)
from catalog.tests import KEO, user
from sales.models import Driver, InvoiceLine, Ship, Work

CL = {'id': 'cl', 'code': 'DV-CL', 'name': 'Công ráp / sửa', 'cat': 'son', 'base': 70000, 'units': [{'n': 'lần', 'f': 1}], 'saleUnit': 'lần',
      'buyUnit': 'lần', 'costFix': 50000, 'svc': True}
W = '/api/v1/sales/work'


def test_dich_vu_tao_chan(shop):  # noqa: F811
    chu, lan = shop
    assert chu.post(P, CL, format='json').status_code == 201
    p = Product.objects.get(pk='cl')
    assert p.svc and p.cost_fix == 50000
    v = {'attrs': [{'key': 'a', 'label': 'A', 'values': ['1']}], 'price': {'1': 1}}
    bad = chu.post(P, {**CL, 'id': 'cx', 'code': 'DV-X', 'variants': v}, format='json')
    assert 'một loại' in bad.json()['message']
    assert 'Không đổi kiểu' in chu.put(f'{P}/keo', {**KEO, 'svc': True}, format='json').json()['message']
    assert 'phải là hàng kiểu Dịch vụ' in chu.put(f'{P}/keo', {**KEO, 'sug': 'ong'}, format='json').json()['message']
    assert chu.put(f'{P}/keo', {**KEO, 'sug': 'cl'}, format='json').status_code == 200
    j = next(x for x in lan.get('/api/v1/catalog').json()['products'] if x['id'] == 'cl')
    assert j['svc'] and 'costFix' not in j  # nhân viên ngoài không thấy tiền trả thợ
    assert next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'keo')['sug'] == 'cl'
    # combo đóng sẵn không chứa công; bán kèm được
    pack = {'id': 'bp', 'code': 'CB-P', 'name': 'Bộ đóng sẵn có công', 'cat': 'son', 'base': 1, 'units': [{'n': 'bộ', 'f': 1}], 'saleUnit': 'bộ',
            'buyUnit': 'bộ', 'cb': {'pack': True, 'items': [ITEMS[1], {'pid': 'cl', 'vid': '', 'unit': 'lần', 'q': 1}]}}
    assert 'chỉ combo bán kèm' in chu.post(P, pack, format='json').json()['message']
    assert chu.post(P, {**pack, 'cb': {**pack['cb'], 'pack': False}}, format='json').status_code == 201
    # không tồn: sửa tồn bỏ qua, không vào kiểm kho, không nhập NCC
    chu.post('/api/v1/inventory/adjust', {'why': 'x', 'lines': [{'pid': 'cl', 'v': 5}]}, format='json')
    assert stock('cl') == 0
    with override_settings(SEED_SVC=True):  # b1: dịch vụ gõ giá có sẵn
        chu.get('/api/v1/catalog')
    assert Product.objects.get(pk='dv-khac').svc and Product.objects.get(pk='dv-khac').base == 0


def test_ban_cong_tra_cong(shop):  # noqa: F811
    chu, lan = shop
    mai = user('Mai', 'nha')
    chu.post(P, CL, format='json')
    chu.post(P, {'id': 'b9', 'code': 'CB-9', 'name': 'Keo + công', 'cat': 'son', 'base': 90000, 'units': [{'n': 'bộ', 'f': 1}], 'saleUnit': 'bộ',
                 'buyUnit': 'bộ', 'cb': {'pack': False, 'items': [ITEMS[1], {'pid': 'cl', 'vid': '', 'unit': 'lần', 'q': 1}]}}, format='json')
    c = chu.post('/api/v1/sales/customers', {'name': 'Anh Tùng thợ điện', 'group': 'Thợ', 'phone': '0903000412'}, format='json').json()
    chu.post('/api/v1/sales/adjs', {'cid': c['id'], 'amt': 410000, 'dau': True, 'why': 'Nợ đầu kỳ'}, format='json')
    pj = lan.get('/api/v1/sales/partners').json()
    assert [t['name'] for t in pj['tho']] == ['Anh Tùng thợ điện'] and pj['tho'][0]['debt'] == 0  # nhân viên ngoài không thấy nợ
    x = lan.post('/api/v1/sales/partners', {'cid': c['id']}, format='json').json()['id']  # chọn khách nhóm Thợ → đối tác gắn khách
    assert Driver.objects.get(pk=x[2:]).kind == 'th' and not lan.get('/api/v1/sales/partners').json()['tho']
    me = 'u:%d' % lan.get('/api/v1/auth/me').json()['id']
    lines = [{'pid': 'cl', 'unit': 'lần', 'qty': 2, 'total': 140000, 'note': 'lắp máy bơm tầng 3', 'who': {'': {'w': x, 'pay': 99000}}},
             {'pid': 'b9', 'unit': 'bộ', 'qty': 1, 'total': 90000, 'who': {'cl': {'w': me}}}]
    no = lan.post('/api/v1/sales/invoices', bill('u1', lines, 230000), format='json').json()['no']
    assert stock('cl') == 0 and stock('keo') == 49 and not StockMove.objects.filter(product_id='cl').exists()
    ls = list(InvoiceLine.objects.filter(inv__no=no).order_by('id'))
    assert ls[0].cost == 50000  # nhân viên ngoài không sửa được tiền trả: theo mặc định
    assert ls[1].cost == 17300  # combo: keo + công nhân viên làm (0)
    ws = list(Work.objects.order_by('id'))
    assert [(w.who, w.pay, w.thu, w.k) for w in ws] == [(x, 100000, 140000, ''), (me, 50000, 67021, 'cl')]  # công trong combo: 90.000 × 70/94
    assert ws[0].name == 'Công ráp / sửa · lắp máy bơm tầng 3'
    assert 'pay' not in lan.get(W).json()['rows'][0]  # nhân viên ngoài không nhận tiền trả
    # để sau → giao thợ sau (Việc cần làm)
    no2 = chu.post('/api/v1/sales/invoices', bill('u2', [{'pid': 'cl', 'unit': 'lần', 'qty': 1, 'total': 70000}], 70000), format='json').json()['no']
    w2 = Work.objects.get(inv__no=no2)
    assert w2.who == '' and any(r['id'] == w2.id and r['who'] == '' for r in chu.get(W).json()['rows'])
    assert lan.post(f'{W}/{w2.id}', {'who': x, 'pay': 1}, format='json').status_code == 200
    w2.refresh_from_db()
    assert w2.who == x and w2.pay == 70000 - 70000 + 50000  # nhân viên ngoài: pay gửi lên bỏ qua
    # trả công: lan không được · quá số còn · tiền mặt → PC · trừ nợ: Người nhà cần PIN Chủ, Chủ trừ được
    assert lan.post(f'{W}/pay', {'drv': x, 'amt': 1, 'how': 'tm'}, format='json').status_code == 403
    assert chu.post(f'{W}/pay', {'drv': x, 'amt': 160000, 'how': 'tm'}, format='json').json()['code'] == 'invalid'
    j = chu.post(f'{W}/pay', {'drv': x, 'amt': 30000, 'how': 'tm'}, format='json').json()
    assert j['no'].startswith('PC') and Cash.objects.get(no=j['no']).amt == -30000 and Cash.objects.get(no=j['no']).src == 'cong'
    assert Work.objects.get(pk=ws[0].pk).paid == 30000  # việc cũ trước
    bk = chu.get('/api/v1/cash/book', {'src': 'gh,cong'}).json()  # Sổ quỹ lọc nguồn Giao nhận + Trả công thợ
    assert [x['no'] for x in bk['rows']] == [j['no']]
    assert mai.post(f'{W}/pay', {'drv': x, 'amt': 100000, 'how': 'no'}, format='json').json()['code'] == 'need_approval'
    j = chu.post(f'{W}/pay', {'drv': x, 'amt': 100000, 'how': 'no'}, format='json').json()
    assert j['no'].startswith('DCK') and chu.get('/api/v1/sales/customers').json()[0]['debt'] == 310000
    assert sum(w.pay - w.paid for w in Work.objects.filter(who=x)) == 20000
    # đổi người làm khi đã trả công: chặn
    assert 'đã trả công' in chu.post(f'{W}/{ws[0].id}', {'who': me}, format='json').json()['message']
    # trả dòng công 1 / 2 lần = chưa làm: bớt thu + phải trả; đã trả nhiều hơn → âm (trừ lần sau)
    chu.post('/api/v1/sales/returns', {'hd': no, 'rows': [{'i': 0, 'qty': 1, 'refund': 70000}], 'how': 'Tiền mặt'}, format='json')
    w = Work.objects.get(pk=ws[0].pk)
    assert (w.thu, w.pay, w.paid, w.back) == (70000, 50000, 100000, False) and stock('cl') == 0
    chu.post('/api/v1/sales/returns', {'hd': no, 'rows': [{'i': 1, 'k': 1, 'qty': 1, 'refund': 0}], 'how': 'Tiền mặt'}, format='json')
    assert Work.objects.get(pk=ws[1].pk).back and stock('keo') == 49  # trả công trong combo: không về kho


def test_giao_thu_khach_tra_xe(shop):  # noqa: F811
    chu, lan = shop
    x = chu.post('/api/v1/sales/drivers', {'name': 'Xe ba gác anh Toàn'}, format='json').json()['id']
    chu.post('/api/v1/sales/partners', {'name': 'Chú Bảy thợ nước'}, format='json')
    assert [d['name'] for d in chu.get('/api/v1/sales/ships').json()['drivers'] if d['id'].startswith('x:')] == ['Xe ba gác anh Toàn']  # thợ không giao hàng
    dl = {'on': True, 'name': 'A', 'phone': '0909', 'addr': 'Q1', 'fee': 30000, 'feeBy': 'Khách', 'driver': x, 'xfee': 50000}
    b = {**bill('g1', [{'pid': 'keo', 'unit': 'lon', 'qty': 1, 'total': 24000}], 54000), 'delivery': dl}
    assert chu.post('/api/v1/sales/invoices', b, format='json').status_code == 201
    s = Ship.objects.get()
    assert s.xfee == 50000 and s.fee == 30000
    r = next(r for r in chu.get(W).json()['rows'] if r['src'] == 'giao')
    assert (r['thu'], r['pay'], r['paid'], r['ro']) == (30000, 50000, 0, True)  # hỗ trợ phí giao 20.000; trả ở Giao nhận › Nộp tiền
    b2 = {**bill('g2', [{'pid': 'keo', 'unit': 'lon', 'qty': 1, 'total': 24000}], 54000), 'delivery': {**dl, 'xfee': None}}
    chu.post('/api/v1/sales/invoices', b2, format='json')
    assert Ship.objects.order_by('-id')[0].xfee == Decimal(30000)  # không gửi trả xe: = thu khách


def test_combo_ban_kem_ghi_no(shop):  # noqa: F811
    """Sửa lỗi HH-5a: vòng trừ kho thành phần đè biến khách → HĐ combo bán kèm ghi nợ khách lỗi / ghi quỹ sai tên."""
    chu, _ = shop
    chu.post(P, {'id': 'b1', 'code': 'CB-1', 'name': 'Bộ ống', 'cat': 'son', 'base': 170000, 'units': [{'n': 'bộ', 'f': 1}], 'saleUnit': 'bộ',
                 'buyUnit': 'bộ', 'cb': {'pack': False, 'items': ITEMS}}, format='json')
    c = chu.post('/api/v1/sales/customers', {'name': 'Chú Ba', 'limit': 1000000}, format='json').json()
    b = {**bill('d1', [{'pid': 'b1', 'unit': 'bộ', 'qty': 1, 'total': 170000}], 170000), 'cid': c['id'], 'pay': {'debt': 170000}}
    r = chu.post('/api/v1/sales/invoices', b, format='json')
    assert r.status_code == 201 and r.json()['cust']['debt'] == 170000
