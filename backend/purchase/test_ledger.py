"""Lát C · B7: nợ NCC theo ngày chứng từ (phiếu nhập = ngày HĐ của NCC). C-1 hạn trả từ ngày HĐ; C-2 ngày không sau hôm nay,
lùi quá 7 ngày cần Chủ (Người nhà phải có mã duyệt PIN Chủ); sổ nợ theo kỳ (nợ đầu kỳ / cuối kỳ)."""
from datetime import timedelta

from django.utils import timezone

from core.auth import appr_token
from core.models import User
from purchase.models import Pn, SupMove
from purchase.tests import KEO_L, draft, shop  # noqa: F401
from catalog.tests import user

T = timezone.localdate


def iso(n):
    return (T() + timedelta(days=n)).isoformat()


def test_ngay_hd_no_cu_han_tra(shop):  # noqa: F811
    chu, _, sid = shop
    assert chu.post('/api/v1/purchase/receipts', draft('a1', sid, [KEO_L], invD=iso(-5)), format='json').status_code == 201
    r = chu.post('/api/v1/purchase/receipts', draft('a2', sid, [KEO_L], invD=iso(-20), pay=100000), format='json')
    assert r.status_code == 201, r.data
    pn = Pn.objects.get(no=r.data['no'])
    assert pn.inv_date == iso(-20) and pn.data['due'] == iso(-20 + 30)  # C-1
    assert SupMove.objects.get(ref=pn.no).d.isoformat() == iso(-20)
    led = chu.get(f'/api/v1/purchase/suppliers/{sid}/ledger').data
    assert [x['ref'] for x in led['rows']][:1] == [pn.no]  # HĐ cũ hơn đứng trước dù nhập máy sau
    assert led['rows'][0]['inD'] == T().isoformat() and led['end'] == led['rows'][-1]['bal']
    # nợ cũ trước ngày HĐ của phiếu thứ nhất = chỉ phiếu HĐ -20
    old = chu.get(f'/api/v1/purchase/suppliers/{sid}/ledger', {'to': iso(-6)}).data
    assert old['end'] == 480000 and [x['ref'] for x in old['rows']] == [pn.no]
    # kỳ: từ -10 → nợ đầu kỳ = 480000 (chưa trừ phiếu chi hôm nay), trong kỳ: phiếu -5 + phiếu chi hôm nay
    k = chu.get(f'/api/v1/purchase/suppliers/{sid}/ledger', {'from': iso(-10)}).data
    assert k['head'] == 480000 and [x['k'] for x in k['rows']] == ['pn', 'tt'] and k['end'] == 480000 * 2 - 100000
    st = chu.get('/api/v1/purchase').data
    assert next(x for x in st['rc'] if x['no'] == pn.no)['invD'] == iso(-20)


def test_ngay_chung_tu_c2(shop):  # noqa: F811
    chu, _, sid = shop
    r = chu.post('/api/v1/purchase/receipts', draft('b1', sid, [KEO_L], invD=iso(1)), format='json')
    assert r.status_code == 400 and 'sau hôm nay' in r.data['message']
    assert chu.post('/api/v1/purchase/receipts', draft('b2', sid, [KEO_L], invD=iso(-30)), format='json').status_code == 201  # Chủ tự lập: không hỏi
    nha = user('Cô Hoa', 'nha')
    r = nha.post('/api/v1/purchase/receipts', draft('b3', sid, [KEO_L], invD=iso(-8)), format='json')
    assert r.status_code == 403 and r.data['code'] == 'need_approval'
    assert nha.post('/api/v1/purchase/receipts', draft('b4', sid, [KEO_L], invD=iso(-7)), format='json').status_code == 201  # 7 ngày: được
    hoa, chu_u = User.objects.get(name='Cô Hoa'), User.objects.get(name='Chủ')
    bad = appr_token(hoa, hoa)  # mã do Người nhà ký: không đủ (cần Chủ)
    assert nha.post('/api/v1/purchase/receipts', draft('b5', sid, [KEO_L], invD=iso(-9), dAppr=bad), format='json').status_code == 403
    ok = appr_token(chu_u, hoa)
    assert nha.post('/api/v1/purchase/receipts', draft('b6', sid, [KEO_L], invD=iso(-9), dAppr=ok), format='json').status_code == 201
    # trả nợ: ngày trên phiếu
    r = chu.post('/api/v1/purchase/pays', {'sid': sid, 'amt': 100000, 'm': 'Tiền mặt', 'd': iso(-2)}, format='json')
    assert r.status_code == 201 and r.data['pc']['d'] == -2
    assert SupMove.objects.get(ref=r.data['pc']['no']).d.isoformat() == iso(-2)
    assert chu.post('/api/v1/purchase/pays', {'sid': sid, 'amt': 1000, 'm': 'Tiền mặt', 'd': iso(3)}, format='json').status_code == 400


def test_so_no_quyen(shop):  # noqa: F811
    _, lan, sid = shop
    assert lan.get(f'/api/v1/purchase/suppliers/{sid}/ledger').status_code == 403  # nhân viên ngoài không xem nợ NCC


def test_ho_so_ncc(shop):  # noqa: F811
    chu, lan, sid = shop
    body = {'name': 'Bình Minh đại lý', 'phone': '0283000100', 'bank': 'VCB 0071', 'term': 30, 'lim': 5000000,
            'contact': 'Chị Thảo', 'addr': '12 Hậu Giang', 'mst': '0301234567', 'bank2': 'ACB 1', 'bank3': 'MB 2', 'ck': 3, 'note': 'Giao thứ 3'}
    r = chu.put(f'/api/v1/purchase/suppliers/{sid}', body, format='json')
    assert r.status_code == 200 and r.data['note'] == 'Giao thứ 3'
    assert (r.data['contact'], r.data['mst'], r.data['bank2'], r.data['bank3'], r.data['ck']) == ('Chị Thảo', '0301234567', 'ACB 1', 'MB 2', 3)
    assert lan.put(f'/api/v1/purchase/suppliers/{sid}', {'name': 'X'}, format='json').status_code == 403
    s = next(x for x in lan.get('/api/v1/purchase').data['sup'] if x['id'] == sid)
    assert 'bank2' not in s and 'mst' not in s  # nhân viên ngoài không nhận tài khoản / hồ sơ thanh toán
