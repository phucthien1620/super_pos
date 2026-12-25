"""Lát D (DUYỆT WIREFRAME Đối tác · SĐT & điều chỉnh nợ · Lát D; "đồng ý T-1…T-8"): NCC tối đa 3 SĐT (nhãn + tên người),
phiếu điều chỉnh nợ NCC (Chủ / Người nhà có PIN Chủ, nhân viên chặn; lý do; ngày; nợ không âm; giảm gạch nợ cũ trước), NCC mới kèm nợ đầu kỳ, Sổ chứng từ."""
from datetime import timedelta

from django.utils import timezone

from core.auth import appr_token
from core.models import User
from purchase.models import Adj, Pay, SupMove
from purchase.tests import KEO_L, draft, shop  # noqa: F401
from catalog.tests import user

A = '/api/v1/purchase/adjs'


def iso(n):
    return (timezone.localdate() + timedelta(days=n)).isoformat()


def test_ba_so_dien_thoai(shop):  # noqa: F811
    chu, lan, sid = shop
    s = next(x for x in chu.get('/api/v1/purchase').data['sup'] if x['id'] == sid)
    assert s['phones'] == [{'n': '0283000100', 'lb': 'Chính'}]  # hồ sơ chỉ có phone: một số chính
    ps = [{'n': '0283000100', 'lb': 'Chính'}, {'n': '0909000101', 'lb': 'Kế toán', 'nm': 'Chị Thảo'}, {'n': '0938000102', 'lb': '', 'nm': ''}]
    r = chu.put(f'/api/v1/purchase/suppliers/{sid}', {'name': 'Bình Minh đại lý', 'phones': ps, 'term': 30}, format='json')
    assert r.status_code == 200 and r.data['phones'][1] == {'n': '0909000101', 'lb': 'Kế toán', 'nm': 'Chị Thảo'}
    assert r.data['phones'][2]['lb'] == 'Số 3'
    assert r.data['phone'] == '0283000100'
    bad = chu.put(f'/api/v1/purchase/suppliers/{sid}', {'name': 'X', 'phones': ps + [{'n': '0911'}]}, format='json')
    assert bad.status_code == 400 and 'Tối đa 3' in bad.data['message']
    # kiểu cũ (chỉ phone): đổi số chính, giữ số 2, 3 và nhãn
    r = chu.put(f'/api/v1/purchase/suppliers/{sid}', {'name': 'Bình Minh đại lý', 'phone': '0283999999'}, format='json')
    assert [p['n'] for p in r.data['phones']] == ['0283999999', '0909000101', '0938000102']
    # nhân viên ngoài tạo NCC ở phiếu nhập: tên + SĐT được, nợ đầu kỳ thì không
    nw = {'name': 'NCC mới', 'phones': [{'n': '0911222333', 'lb': 'Chính', 'nm': 'Anh Hai'}]}
    assert lan.post('/api/v1/purchase/suppliers', nw, format='json').status_code == 201
    assert lan.post('/api/v1/purchase/suppliers', {'name': 'NCC 2', 'd0': 500000}, format='json').status_code == 403


def test_dieu_chinh_no_ncc(shop):  # noqa: F811
    chu, lan, sid = shop
    p1 = chu.post('/api/v1/purchase/receipts', draft('d1', sid, [KEO_L], invD=iso(-10)), format='json').data['no']
    chu.post('/api/v1/purchase/receipts', draft('d2', sid, [KEO_L], invD=iso(-5)), format='json')
    assert chu.post(A, {'sid': sid, 'amt': -100000, 'd': iso(-2)}, format='json').data['message'] == 'Điều chỉnh nợ: cần lý do'
    assert chu.post(A, {'sid': sid, 'amt': -100000, 'd': iso(1), 'why': 'x'}, format='json').status_code == 400  # ngày sau hôm nay
    r = chu.post(A, {'sid': sid, 'amt': -2000000, 'd': iso(-2), 'why': 'Lệch'}, format='json')
    assert r.status_code == 400 and 'không được âm' in r.data['message']  # nợ 960.000
    r = chu.post(A, {'sid': sid, 'amt': -500000, 'd': iso(-30), 'why': 'Lệch khi đối chiếu'}, format='json')  # Chủ lùi ngày: không hỏi
    assert r.status_code == 201, r.data
    a = Adj.objects.get(no=r.data['dc']['no'])
    assert a.no == 'DC000001' and a.alloc == [{'no': p1, 'amt': 480000}, {'no': 'PN000002', 'amt': 20000}]  # giảm: phiếu nhập cũ trước
    st = r.data['pur']
    assert next(x for x in st['rc'] if x['no'] == p1)['paid'] == 480000 and st['adj'][0]['d'] == -30
    assert not Pay.objects.exists()  # không phiếu chi, không đụng quỹ
    led = chu.get(f'/api/v1/purchase/suppliers/{sid}/ledger').data
    assert led['rows'][0]['k'] == 'dc' and led['rows'][0]['why'] == 'Lệch khi đối chiếu' and led['end'] == 460000
    # tăng + nợ đầu kỳ: vào nợ chung, trả nợ gạch phần chung trước
    assert chu.post(A, {'sid': sid, 'amt': 300000, 'dau': True, 'why': 'Nợ đầu kỳ'}, format='json').status_code == 201
    assert SupMove.objects.filter(kind='dc', d__isnull=True).count() == 1
    st = chu.get('/api/v1/purchase').data
    assert st['open'][sid] == 300000
    j = chu.post('/api/v1/purchase/pays', {'sid': sid, 'amt': 350000, 'm': 'Tiền mặt'}, format='json').data
    assert Pay.objects.get(no=j['pc']['no']).alloc == [{'no': '', 'amt': 300000}, {'no': 'PN000002', 'amt': 50000}]
    led = chu.get(f'/api/v1/purchase/suppliers/{sid}/ledger').data
    assert led['rows'][0]['ref'] == 'DC000002' and led['end'] == 410000  # nợ đầu kỳ (không ngày) đứng trước mọi chứng từ


def test_quyen_dieu_chinh(shop):  # noqa: F811
    chu, lan, sid = shop
    chu.post('/api/v1/purchase/receipts', draft('q1', sid, [KEO_L]), format='json')
    body = {'sid': sid, 'amt': -10000, 'd': iso(0), 'why': 'Lệch'}
    assert lan.post(A, body, format='json').status_code == 403  # nhân viên ngoài
    nha = user('Cô Hoa', 'nha')
    r = nha.post(A, body, format='json')
    assert r.status_code == 403 and r.data['code'] == 'need_approval'  # Người nhà: cần PIN Chủ
    hoa, chu_u = User.objects.get(name='Cô Hoa'), User.objects.get(name='Chủ')
    assert nha.post(A, {**body, 'appr': appr_token(hoa, hoa)}, format='json').status_code == 403  # mã Người nhà ký: không đủ
    r = nha.post(A, {**body, 'd': iso(-20), 'appr': appr_token(chu_u, hoa)}, format='json')  # có duyệt Chủ: lùi ngày không hỏi lại
    assert r.status_code == 201 and Adj.objects.get(no=r.data['dc']['no']).appr == {'by': 'Chủ'} and r.data['dc']['by'] == 'Cô Hoa'
    # NCC mới kèm nợ đầu kỳ (T-7): Người nhà cần mã Chủ
    assert nha.post('/api/v1/purchase/suppliers', {'name': 'NCC Hoa', 'd0': 700000}, format='json').status_code == 403
    r = nha.post('/api/v1/purchase/suppliers', {'name': 'NCC Hoa', 'd0': 700000, 'd0Appr': appr_token(chu_u, hoa)}, format='json')
    assert r.status_code == 201 and SupMove.objects.get(supplier_id=r.data['id']).amt == 700000
    # Sổ chứng từ: loại dc, nhân viên ngoài không thấy
    b = chu.get('/api/v1/books', {'types': 'dc'}).data
    assert {x['no'] for x in b['rows']} == {'DC000001', 'DC000002'} and next(x for x in b['rows'] if x['no'] == 'DC000002')['st'] == 'Tăng nợ NCC · đầu kỳ'
    assert lan.get('/api/v1/books', {'types': 'dc'}).data['rows'] == []


def test_bdh_c4_rename_supplier(shop):  # noqa: F811
    chu, lan, sid = shop
    assert lan.put(f'/api/v1/purchase/suppliers/{sid}', {'name': 'Tên mới'}, format='json').status_code == 403  # nhân viên ngoài không đổi tên NCC
    r = chu.put(f'/api/v1/purchase/suppliers/{sid}', {'name': 'Cty Bình Minh mới', 'alias': 'NCC cũ'}, format='json')
    assert r.status_code == 200 and r.data['alias'] == 'NCC cũ'
    h = chu.get(f'/api/v1/sales/names?k=ncc&id={sid}').json()
    assert h[0]['n'] == 'Cty Bình Minh mới' and h[0]['o'] != 'Cty Bình Minh mới'
