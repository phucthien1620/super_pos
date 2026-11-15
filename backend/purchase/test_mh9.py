"""MH-9 ("đồng ý MH-9" 2026-11-14, wireframe mh-9.html): C1 mã số NCC máy cấp + tên gợi nhớ · C2 tài khoản 3 ô · C3 không tính hạn ·
C4 VAT cả HĐ / từng dòng vào giá nhập thực + phải trả · C5 nhớ VAT + CK phiếu theo NCC · C6 phiếu điều chỉnh ĐCN (tồn, vốn, nợ, quá tồn, PIN)."""
from catalog.models import Product, Variant
from core.auth import appr_token
from core.models import User
from purchase.models import Pn, Supplier, SupMove
from purchase.services import debts
from purchase.tests import KEO_L, ONG_L, draft, shop, stock  # noqa: F401

S, R = '/api/v1/purchase/suppliers', '/api/v1/purchase/receipts'


def test_ma_so_tk_khong_han(shop):  # noqa: F811
    chu, lan, sid = shop
    assert Supplier.objects.get(pk=sid).code == 'NCC001'
    b = chu.post(S, {'name': 'Cửa hàng Bảy', 'alias': 'Chú Bảy ống nước'}, format='json').json()
    assert b['code'] == 'NCC002' and b['alias'] == 'Chú Bảy ống nước'
    r = chu.put(f'{S}/{b["id"]}', {**b, 'code': 'ncc001'}, format='json')
    assert r.status_code == 400 and 'NCC001 đã có' in r.json()['message']
    # C2: tài khoản mới thiếu tên / ngân hàng → báo; đủ → lưu, chữ hiển thị cũ ghép lại
    r = chu.put(f'{S}/{b["id"]}', {**b, 'banks': [{'n': '0123456789', 't': '', 'b': 'ACB'}]}, format='json')
    assert r.status_code == 400 and 'cần Tên tài khoản và Ngân hàng' in r.json()['message']
    j = chu.put(f'{S}/{b["id"]}', {**b, 'banks': [{'n': '0123456789', 't': 'nguyen van bay', 'b': 'ACB'}], 'nodue': True}, format='json').json()
    assert j['banks'] == [{'n': '0123456789', 't': 'NGUYEN VAN BAY', 'b': 'ACB'}] and j['bank'] == 'ACB 0123456789 · NGUYEN VAN BAY' and j['nodue']
    # tài khoản cũ (chỉ có số, từ trước MH-9) lưu lại không bị bắt điền
    s = Supplier.objects.get(pk=sid)
    s.banks = [{'n': 'VCB 0071', 't': '', 'b': ''}]
    s.save()
    assert chu.put(f'{S}/{sid}', {'id': sid, 'name': s.name, 'banks': s.banks}, format='json').status_code == 200
    # nhân viên: thấy mã số + tên gợi nhớ, không thấy tài khoản
    x = next(y for y in lan.get('/api/v1/purchase').json()['sup'] if y['id'] == b['id'])
    assert x['code'] == 'NCC002' and x['alias'] and 'banks' not in x and not x['bank']
    # C3: không tính hạn → phiếu không có hạn, vẫn ghi nợ
    r = chu.post(R, draft('k0', b['id'], [KEO_L]), format='json')
    assert r.status_code == 201, r.data
    pn = Pn.objects.get(no=r.data['no'])
    assert 'due' not in pn.data and debts()[b['id']] == 480000
    assert 'dueOff' not in next(y for y in r.data['pur']['rc'] if y['no'] == pn.no)


def test_vat_nho_ncc(shop):  # noqa: F811
    chu, lan, sid = shop
    # C4 VAT 8% cả HĐ sau CK phiếu 10%: 480.000 − 48.000 = 432.000 · VAT 34.560 → phải trả 466.560; keo CĐ 466.560 / 24 lon
    r = chu.post(R, draft('v1', sid, [KEO_L], dV=10, vat={'m': 'hd', 'r': 8}), format='json')
    assert r.status_code == 201, r.data
    pn = Pn.objects.get(no=r.data['no'])
    assert pn.data['payable'] == 466560 and pn.data['vat'] == {'m': 'hd', 'r': 8, 'amt': 34560}
    assert Product.objects.get(pk='keo').cost_fix == 19440 and debts()[sid] == 466560
    # C5 nhớ theo NCC: VAT + CK phiếu
    s = next(y for y in r.data['pur']['sup'] if y['id'] == sid)
    assert s['mem'] == {'vat': {'m': 'hd', 'r': 8}, 'dT': '%', 'dV': 10}
    assert 'mem' not in next(y for y in lan.get('/api/v1/purchase').json()['sup'] if y['id'] == sid)
    # VAT từng dòng: ống 10%, keo không VAT → VAT = 2 × 1.746.000 × 10% = 349.200
    r = chu.post(R, draft('v2', sid, [{**KEO_L, 'vr': 0}, {**ONG_L, 'vr': 10}], vat={'m': 'dong'}), format='json')
    assert r.status_code == 201, r.data
    pn = Pn.objects.get(no=r.data['no'])
    assert pn.data['vat']['amt'] == 349200 and pn.data['payable'] == 480000 + 3492000 + 349200 and pn.lines[1]['vr'] == 10
    assert next(y for y in r.data['pur']['rc'] if y['no'] == pn.no)['lines'][1]['vr'] == 10
    assert chu.post(R, draft('v3', sid, [{**KEO_L, 'vr': 101}], vat={'m': 'dong'}), format='json').status_code == 400
    # bỏ VAT lần sau → nhớ "không VAT"
    r = chu.post(R, draft('v4', sid, [KEO_L]), format='json')
    assert next(y for y in r.data['pur']['sup'] if y['id'] == sid)['mem']['vat'] is None


def test_dcn(shop):  # noqa: F811
    chu, lan, sid = shop
    r = chu.post(R, draft('d1', sid, [{**KEO_L, 'qty': 3}, {**ONG_L, 'qty': 1, 'dV': 0}]), format='json')
    no = r.data['no']
    D = f'{R}/{no}/dcn'
    assert stock('keo') == 72 and Variant.objects.get(product_id='ong', key='21-1.6').cost == 30300  # BQ (60 × 30.600 + 60 × 30.000) / 120
    assert lan.post(D, {'why': 'x', 'lines': [{'i': 0, 'qty': 2}]}, format='json').status_code == 403
    assert chu.post(D, {'why': ' ', 'lines': [{'i': 0, 'qty': 2}]}, format='json').json()['message'] == 'Điều chỉnh phiếu nhập: cần lý do'
    assert chu.post(D, {'why': 'x', 'lines': [{'i': 0, 'qty': 3}]}, format='json').json()['message'] == 'Không có dòng nào thay đổi'
    # giảm quá tồn hiện có
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': 'keo', 'v': 30}]}, format='json')
    j = chu.post(D, {'why': 'NCC giao thiếu', 'lines': [{'i': 0, 'qty': 1}]}, format='json').json()
    assert 'quá tồn hiện có (30)' in j['message']
    # Chủ: keo 3 → 2 thùng (−24 lon, −480.000 nợ) · ống giá 1.800.000 → 1.500.000 (BQ: (30.300 × 120 − 300.000) / 120 = 27.800)
    d0 = debts()[sid]
    r = chu.post(D, {'why': 'NCC giao thiếu 1 thùng, gõ nhầm giá ống', 'lines': [{'i': 0, 'qty': 2}, {'i': 1, 'price': 1500000}]}, format='json')
    assert r.status_code == 201, r.data
    a = r.data['no']
    assert a.startswith('ĐCN') and r.data['dn'] == -780000 and debts()[sid] == d0 - 780000
    assert stock('keo') == 6 and Variant.objects.get(product_id='ong', key='21-1.6').cost == 27800
    pn = Pn.objects.get(no=no)
    assert pn.data['org'][0]['qty'] == 3 and pn.lines[0]['qty'] == 2 and pn.lines[1]['price'] == 1500000 and pn.data['payable'] == 960000 + 1500000
    assert SupMove.objects.get(ref=a).kind == 'dn'
    f = next(y for y in r.data['pur']['rc'] if y['no'] == no)
    assert f['dcn'][0]['no'] == a and f['payable'] == 2460000
    led = chu.get(f'{S}/{sid}/ledger').json()['rows']
    assert any(x['k'] == 'dn' and x['ref'] == a and no in x['why'] and x['dec'] == 780000 for x in led)
    # Người nhà cần PIN Chủ
    nha = User.objects.create(name='Cô Hoa', role='nha')
    from rest_framework.test import APIClient
    c = APIClient()
    c.force_authenticate(nha)
    body = {'why': 'gõ nhầm giá', 'lines': [{'i': 1, 'price': 1600000}]}
    assert c.post(D, body, format='json').status_code == 403
    r = c.post(D, {**body, 'appr': appr_token(User.objects.get(role='chu'), nha)}, format='json')
    assert r.status_code == 201 and Pn.objects.get(no=no).data['adj'][1]['appr'] == 'Chủ'
