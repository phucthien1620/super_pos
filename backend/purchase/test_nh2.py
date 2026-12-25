"""NH-2 ("đồng ý" 2026-11-28): phiếu điều chỉnh phiếu nhập (ĐCN) đổi sang hàng khác — nhân viên nhập nhầm mã.
Trừ kho món sai, cộng kho món đúng, nợ NCC không đổi (giá giữ), giá nhập gần nhất theo món đúng; món sai không đủ tồn → chặn; vốn món sai bỏ phần đã nhập."""
from catalog.models import Product, Variant
from purchase.services import debts
from purchase.tests import KEO_L, draft, shop, stock  # noqa: F401

R = '/api/v1/purchase/receipts'


def test_nh2_doi_hang(shop):  # noqa: F811
    chu, lan, sid = shop
    c0 = Product.objects.get(pk='keo').cost_fix
    no = chu.post(R, draft('d1', sid, [KEO_L]), format='json').data['no']  # nhầm: 1 thùng keo (24 lon), đúng ra 1 thùng ống Ø21 dày 1.6
    owe, k1, o1 = debts()[sid], stock('keo'), stock('ong', '21-1.6')
    to = {'pid': 'ong', 'vid': '21-1.6', 'unit': 'thùng'}
    assert lan.post(f'{R}/{no}/dcn', {'lines': [{'i': 0, 'to': to}], 'why': 'Nhầm mã'}, format='json').status_code == 403  # nhân viên ngoài
    assert 'lý do' in chu.post(f'{R}/{no}/dcn', {'lines': [{'i': 0, 'to': to}]}, format='json').json()['message']
    r = chu.post(f'{R}/{no}/dcn', {'lines': [{'i': 0, 'to': to}], 'why': 'Nhân viên nhập nhầm mã'}, format='json')
    assert r.status_code == 201, r.json()
    assert stock('keo') == k1 - 24 and stock('ong', '21-1.6') == o1 + 60
    assert debts()[sid] == owe  # giá giữ → nợ NCC không đổi
    assert Product.objects.get(pk='keo').cost_fix == c0  # vốn keo về như trước khi nhập
    rc = next(x for x in r.data['pur']['rc'] if x['no'] == no)
    assert rc['lines'][0]['pid'] == 'ong' and rc['lines'][0]['vid'] == '21-1.6'
    assert r.data['pur']['lastBuy'].get('ong|21-1.6'), r.data['pur']['lastBuy'].keys()
    assert Variant.objects.get(product_id='ong', key='21-1.6').cost > 0


def test_nh2_mon_sai_da_ban(shop):  # noqa: F811
    chu, _, sid = shop
    no = chu.post(R, draft('d2', sid, [KEO_L]), format='json').data['no']
    chu.post('/api/v1/inventory/adjust', {'why': 'Bán / xuất bớt', 'lines': [{'pid': 'keo', 'v': 10}]}, format='json')
    r = chu.post(f'{R}/{no}/dcn', {'lines': [{'i': 0, 'to': {'pid': 'ong', 'vid': '21-1.6', 'unit': 'thùng'}}], 'why': 'Nhầm mã'}, format='json')
    assert r.status_code == 400 and 'còn 10, cần trả 24' in r.json()['message'], r.json()
    assert stock('keo') == 10


def test_nh2b_bo_dong_nhap_thua(shop):  # noqa: F811
    """NH-2b (lỗi 2026-11-28): dòng nhân viên nhập thừa → SL 0 = bỏ dòng: trừ kho, bớt nợ NCC, dòng rời phiếu; bỏ hết → chặn."""
    chu, _, sid = shop
    ong = {'pid': 'ong', 'vid': '21-1.6', 'unit': 'thùng', 'qty': 1, 'price': 100000, 'dT': '%', 'dV': 0}
    no = chu.post(R, draft('d3', sid, [KEO_L, ong]), format='json').data['no']
    owe, k1 = debts()[sid], stock('keo')
    assert 'Trả NCC' in chu.post(f'{R}/{no}/dcn', {'lines': [{'i': 0, 'qty': 0}, {'i': 1, 'qty': 0}], 'why': 'x'}, format='json').json()['message']
    r = chu.post(f'{R}/{no}/dcn', {'lines': [{'i': 0, 'qty': 0}], 'why': 'Nhập thừa'}, format='json')
    assert r.status_code == 201, r.json()
    assert stock('keo') == k1 - 24 and debts()[sid] < owe
    rc = next(x for x in r.data['pur']['rc'] if x['no'] == no)
    assert [x['pid'] for x in rc['lines']] == ['ong']


def test_nh2c_thieu_vao_can_mua(shop):  # noqa: F811
    """Người dùng 2026-11-28: nhận theo đơn mua, NCC giao thiếu / không có → đóng đơn, phần thiếu (đơn vị nhỏ nhất) vào Cần mua nguồn 'ncc'."""
    chu, _, sid = shop
    ong = {'pid': 'ong', 'vid': '21-1.6', 'unit': 'thùng', 'qty': 1, 'price': 100000, 'dT': '%', 'dV': 0, 'upd': True}
    no = chu.post('/api/v1/purchase/orders', {'orders': [{'sid': sid, 'lines': [{**KEO_L, 'qty': 2}, ong]}], 'need': []}, format='json').data['nos'][0]
    r = chu.post(R, draft('d4', sid, [{**KEO_L, 'qty': 1, 'ord': 2}], **{'from': no, 'short': 'need'}), format='json')
    assert r.status_code == 201, r.json()
    po = next(x for x in r.data['pur']['po'] if x['no'] == no)
    assert po['st'] == 'Hoàn tất (thiếu)'
    need = {(x['pid'], x.get('vid')): x for x in r.data['pur']['need']}
    assert need[('keo', None)]['qty'] == 24 and need[('keo', None)]['src'] == 'ncc' and no in need[('keo', None)]['note']
    assert need[('ong', '21-1.6')]['qty'] > 0
