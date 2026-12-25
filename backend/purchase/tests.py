"""Bước 7b: mua hàng lưu máy chủ — máy chủ tự tính giá nhập thực + vốn BQ / CĐ (M1), nhân viên chỉ gửi SL (M2), sổ nợ NCC, trả nợ, trả NCC, đơn mua."""
import pytest

from catalog.models import CostLog, Product, StockMove, Variant
from catalog.tests import CATS, KEO, ONG, user
from core.models import User
from purchase.models import Pay, Pn, SupMove
from purchase.services import debts


@pytest.fixture
def shop(db):
    chu = user('Chủ', 'chu')
    assert chu.put('/api/v1/catalog/cats', CATS, format='json').status_code == 200
    for p in (KEO, ONG):
        assert chu.post('/api/v1/catalog/products', p, format='json').status_code == 201
    assert chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': 'ong', 'vid': '21-1.6', 'v': 60}]}, format='json').status_code == 200
    r = chu.post('/api/v1/purchase/suppliers', {'name': 'Bình Minh đại lý', 'phone': '0283000100', 'bank': 'VCB 0071', 'term': 30, 'lim': 5000000}, format='json')
    assert r.status_code == 201
    return chu, user('Lan', 'nv'), r.data['id']


def stock(pid, vid=None):
    return sum(m.qty for m in StockMove.objects.filter(product_id=pid, **({'variant__key': vid} if vid else {})))


def draft(uid, sid, lines, **kw):
    return {'uid': uid, 'sid': sid, 'lines': lines, 'dT': '%', 'dV': 0, 'fee': 0, 'feeTo': 'other', 'feeBy': 'value', 'pay': 0, 'payM': 'Tiền mặt', **kw}


KEO_L = {'pid': 'keo', 'vid': None, 'unit': 'thùng', 'qty': 1, 'price': 480000, 'dT': '%', 'dV': 0, 'upd': True}
ONG_L = {'pid': 'ong', 'vid': '21-1.6', 'unit': 'thùng', 'qty': 2, 'price': 1800000, 'dT': '%', 'dV': 3, 'upd': True}


def test_receive_cost_stock_debt(shop):
    chu, _, sid = shop
    r = chu.post('/api/v1/purchase/receipts', draft('u1', sid, [KEO_L, ONG_L], dT='đ', dV=72000, fee=60000, pay=1000000, costFix=1), format='json')
    assert r.status_code == 201, r.data
    no = r.data['no']
    assert no == 'PN000001'
    # CK tổng 72.000 + phí xe ngoài 60.000 chia theo giá trị → giá nhập thực; keo nhóm Sơn = CĐ (ghi đè), ống = BQ với tồn 60 cây vốn 30.600
    assert Product.objects.get(pk='keo').cost_fix == 19940
    assert Variant.objects.get(product_id='ong', key='21-1.6').cost == 29541
    assert stock('keo') == 24 and stock('ong', '21-1.6') == 180
    assert CostLog.objects.filter(src='Phiếu nhập ' + no).count() == 2
    rc = r.data['pur']['rc'][0]
    assert rc['payable'] == 3900000 and rc['paid'] == 1000000 and rc['dueOff'] == 30 and rc['lines'][1]['net'] == 1746000
    assert debts()[sid] == 2900000
    assert sorted(p.why for p in Pay.objects.all()) == ['Phí vận chuyển nhập · PN000001', 'Trả NCC · PN000001']
    assert {p['id'] for p in r.data['prods']} == {'keo', 'ong'}
    assert r.data['pur']['lastBuy']['keo|']['ncc'] == 'Bình Minh đại lý'
    # gửi lại cùng uid (mạng chập chờn): không nhập lần hai
    assert chu.post('/api/v1/purchase/receipts', draft('u1', sid, [KEO_L]), format='json').data['no'] == no
    assert stock('keo') == 24


def test_staff_submit_then_confirm(shop):
    chu, lan, sid = shop
    r = lan.post('/api/v1/purchase/receipts', draft('u2', sid, [{**KEO_L, 'price': 999}]), format='json')
    assert r.status_code == 201 and r.data['pur']['rc'][0]['st'] == 'Chờ nhập giá'
    assert stock('keo') == 0 and Pn.objects.get().lines[0]['price'] == 0
    s = lan.get('/api/v1/purchase').data  # M2: không tài khoản NCC, nợ, phiếu chi, giá nhập gần nhất
    assert s['sup'][0]['bank'] == '' and 'lim' not in s['sup'][0] and not s['pc'] and not s['open'] and not s['lastBuy']
    assert r.data['prods'] == []
    for path, body in (('pays', {'sid': sid, 'amt': 1}), ('returns', {'no': 'PN000001', 'qtys': [1]}), ('orders', {'orders': []})):
        assert lan.post('/api/v1/purchase/' + path, body, format='json').status_code == 403
    assert lan.put('/api/v1/purchase/suppliers/' + sid, {'name': 'X'}, format='json').status_code == 403
    r = chu.post('/api/v1/purchase/receipts', draft('u3', sid, [KEO_L], no='PN000001'), format='json')
    assert r.status_code == 201 and r.data['no'] == 'PN000001' and stock('keo') == 24
    assert chu.post('/api/v1/purchase/receipts', draft('u4', sid, [KEO_L], no='PN000001'), format='json').status_code == 400  # không xác nhận hai lần


def test_pay_debt_oldest_first(shop):
    chu, _, sid = shop
    SupMove.objects.create(supplier_id=sid, kind='dau', ref='NĐ-0001', amt=500000, by=User.objects.get(name='Chủ'))
    chu.post('/api/v1/purchase/receipts', draft('u5', sid, [KEO_L]), format='json')
    chu.post('/api/v1/purchase/receipts', draft('u6', sid, [KEO_L]), format='json')
    assert debts()[sid] == 500000 + 2 * 480000
    assert chu.post('/api/v1/purchase/pays', {'sid': sid, 'amt': 2000000}, format='json').status_code == 400  # quá số nợ
    r = chu.post('/api/v1/purchase/pays', {'sid': sid, 'amt': 700000, 'm': 'Chuyển khoản'}, format='json')
    assert r.status_code == 201
    assert Pay.objects.get(no=r.data['pc']['no']).alloc == [{'no': '', 'amt': 500000}, {'no': 'PN000001', 'amt': 200000}]
    s = r.data['pur']
    assert s['open'][sid] == 0 and [x['paid'] for x in s['rc']] == [0, 200000]
    assert debts()[sid] == 760000


def test_pay_by_receipt(shop):
    """TN-1: trả nợ theo phiếu nhập — gạch đúng phiếu chọn, trả một phần được, không quá còn nợ, sai NCC / trùng / chờ giá thì chặn."""
    chu, lan, sid = shop
    SupMove.objects.create(supplier_id=sid, kind='dau', ref='NĐ-0001', amt=500000, by=User.objects.get(name='Chủ'))
    chu.post('/api/v1/purchase/receipts', draft('p1', sid, [KEO_L]), format='json')  # PN000001
    chu.post('/api/v1/purchase/receipts', draft('p2', sid, [KEO_L]), format='json')  # PN000002
    lan.post('/api/v1/purchase/receipts', draft('p3', sid, [KEO_L]), format='json')  # chờ nhập giá
    pend = Pn.objects.exclude(st='nhap').get().no
    sid2 = chu.post('/api/v1/purchase/suppliers', {'name': 'NCC khác', 'phone': '0283999000', 'term': 15}, format='json').data['id']
    chu.post('/api/v1/purchase/receipts', draft('p4', sid2, [KEO_L]), format='json')
    other = Pn.objects.filter(supplier_id=sid2).get().no
    url = '/api/v1/purchase/pays'
    bad = [[], [{'no': 'PN000002', 'amt': 480001}], [{'no': 'PN000002', 'amt': 0}], [{'no': other, 'amt': 1000}], [{'no': pend, 'amt': 1000}],
           [{'no': 'PN000002', 'amt': 1000}, {'no': 'PN000002', 'amt': 1000}], [{'no': '', 'amt': 500001}], 'x']
    for docs in bad:
        r = chu.post(url, {'sid': sid, 'docs': docs}, format='json')
        assert r.status_code == 400, docs
    assert not Pay.objects.filter(why__startswith='Trả nợ NCC').exists()  # không ghi gì khi lỗi
    r = chu.post(url, {'sid': sid, 'docs': [{'no': 'PN000002', 'amt': 480000}, {'no': '', 'amt': 100000}], 'm': 'Chuyển khoản'}, format='json')
    assert r.status_code == 201, r.data
    pc = Pay.objects.get(no=r.data['pc']['no'])
    assert pc.amt == 580000 and pc.alloc == [{'no': 'PN000002', 'amt': 480000}, {'no': '', 'amt': 100000}] and 'PN000002' in pc.why
    s = r.data['pur']
    paid = {x['no']: x['paid'] for x in s['rc']}
    assert paid['PN000001'] == 0 and paid['PN000002'] == 480000 and s['open'][sid] == 400000  # phiếu cũ hơn không bị gạch
    assert debts()[sid] == 500000 + 2 * 480000 - 580000
    assert r.data['pc']['al'] == pc.alloc and next(x for x in s['pc'] if x['no'] == pc.no)['al'] == pc.alloc
    r = chu.post(url, {'sid': sid, 'docs': [{'no': 'PN000001', 'amt': 80000}]}, format='json')  # P-1 trả một phần
    assert r.status_code == 201 and {x['no']: x['paid'] for x in r.data['pur']['rc']}['PN000001'] == 80000
    assert chu.post(url, {'sid': sid, 'docs': [{'no': 'PN000002', 'amt': 1}]}, format='json').status_code == 400  # đã trả đủ
    assert lan.post(url, {'sid': sid, 'docs': [{'no': 'PN000001', 'amt': 1}]}, format='json').status_code == 403


def test_return_to_supplier(shop):
    chu, _, sid = shop
    chu.post('/api/v1/purchase/receipts', draft('u7', sid, [KEO_L]), format='json')
    assert chu.post('/api/v1/purchase/returns', {'no': 'PN000001', 'qtys': [2]}, format='json').status_code == 400  # quá SL đã nhập
    r = chu.post('/api/v1/purchase/returns', {'no': 'PN000001', 'qtys': [1], 'how': 'debt', 'why': 'Hàng lỗi'}, format='json')
    assert r.status_code == 201 and r.data['tn']['val'] == 480000
    assert stock('keo') == 0 and debts()[sid] == 0
    s = r.data['pur']
    assert s['credit'][sid] == 480000 and s['rc'][0]['lines'][0]['ret'] == 1
    # mua lẻ: không có nợ để trừ → NCC hoàn tiền, không ghi sổ nợ; gán NCC sau chỉ đổi NCC
    r = chu.post('/api/v1/purchase/receipts', draft('u8', None, [KEO_L], noSup=True, place='Chợ Kim Biên'), format='json')
    assert r.data['pur']['rc'][0]['paid'] == 480000
    t = chu.post('/api/v1/purchase/returns', {'no': r.data['no'], 'qtys': [1], 'how': 'debt'}, format='json')
    assert t.data['tn']['how'] == 'cash' and debts()[sid] == 0
    assert chu.put(f'/api/v1/purchase/receipts/{r.data["no"]}/sup', {'sid': sid}, format='json').status_code == 200
    assert Pn.objects.get(no=r.data['no']).supplier_id == sid and debts()[sid] == 0


def test_order_partial_receive(shop):
    chu, _, sid = shop
    chu.put('/api/v1/purchase/board/need', [{'pid': 'keo', 'vid': None, 'qty': 30, 'src': 'Sắp hết', 'asks': 0, 'by': 'Lan'}], format='json')
    r = chu.post('/api/v1/purchase/orders', {'orders': [{'sid': sid, 'expOff': 2, 'lines': [{**KEO_L, 'qty': 2, 'price': 470000}]}], 'need': []}, format='json')
    assert r.status_code == 201 and r.data['nos'] == ['DM000001'] and r.data['pur']['need'] == []
    po = r.data['pur']['po'][0]
    assert po['st'] == 'Đã gửi' and po['expOff'] == 2
    r = chu.post('/api/v1/purchase/receipts', draft('u9', sid, [{**KEO_L, 'ord': 2}], **{'from': 'DM000001', 'short': 'open'}), format='json')
    po = r.data['pur']['po'][0]
    assert po['st'] == 'Nhận một phần' and po['lines'][0]['rec'] == 1 and po['recs'] == [r.data['no']]
    assert chu.put('/api/v1/purchase/orders/DM000001', {'st': 'Đã huỷ'}, format='json').status_code == 400  # đã nhận một phần
    r = chu.post('/api/v1/purchase/receipts', draft('u10', sid, [KEO_L], **{'from': 'DM000001'}), format='json')
    assert r.data['pur']['po'][0]['st'] == 'Hoàn tất'
    # báo giá NCC lưu ngày tuyệt đối, trả về số ngày lệch
    q = chu.put('/api/v1/purchase/board/quotes', [{'sid': sid, 'pid': 'keo', 'vid': None, 'unit': 'thùng', 'price': 460000, 'off': 0, 'exp': 7}], format='json')
    assert q.status_code == 200 and chu.get('/api/v1/purchase').data['quotes'][0]['exp'] == 7


def test_can_mua_moc_ton_mh4(db):
    """MH-4 ("đồng ý MH-C4"): dòng Cần mua lưu mốc tồn đã gõ {v, at} (máy khác thấy tồn đổi sau lúc gõ); sai dạng thì bỏ."""
    from purchase.services import board, put_board
    u = User.objects.create(name='Chủ test', role='chu')
    put_board('need', [{'pid': 'keo', 'qty': 5, 'src': 'x', 'asks': 0, 'by': 'Chủ', 'typed': {'v': 12, 'at': '2026-11-01T10:05', 'by': 'Chủ', 'x': 1}},
                       {'pid': 'ong', 'qty': 1, 'src': 'x', 'asks': 0, 'by': 'Chủ', 'typed': {'v': 'abc', 'at': 'x'}}], u, None)
    b = board('need')
    assert b[0]['typed'] == {'v': 12, 'at': '2026-11-01T10:05', 'by': 'Chủ'} and 'typed' not in b[1]  # CM-3: giữ người đếm, bỏ khoá lạ


def test_mh8_sug_board_mgr_only(shop):
    """MH-8C3: gợi ý giá bán để sau lưu máy chủ (có vốn) — Chủ / Người nhà lưu + đọc, nhân viên ngoài bị chặn và không nhận."""
    chu, nv, _ = shop
    row = {'k': 'keo', 'pid': 'keo', 'vid': None, 'nm': 'Keo', 'oc': 20000, 'nc': 23000, 'ob': 28000, 'nb': 33000, 'nbm': True,
           'gs': {'Thợ': 31000}, 'st': 'sau', 'no': 'PN000001', 'xx': 'bỏ'}
    r = chu.put('/api/v1/purchase/board/sug', [row, {'nm': 'thiếu pid'}], format='json')
    assert r.status_code == 200 and len(r.data) == 1 and 'xx' not in r.data[0] and r.data[0]['gs'] == {'Thợ': 31000}
    assert chu.get('/api/v1/purchase').data['sug'][0]['nb'] == 33000
    assert nv.put('/api/v1/purchase/board/sug', [row], format='json').status_code == 403
    assert 'sug' not in nv.get('/api/v1/purchase').data
