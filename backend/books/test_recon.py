"""Lát E ("đồng ý T-1…T-6"): chốt đối chiếu công nợ NCC + khách (máy chủ tự tính, số bên kia phải khớp, Người nhà cần PIN Chủ, nhân viên chặn),
kỳ nối tiếp, khoá kỳ đã chốt khi ghi sổ nợ (Chủ: X-Rcn-Ok, Người nhà: X-Rcn-Appr mã PIN Chủ), ảnh sổ in lại, chứng từ ghi sau chốt vào kỳ sau,
sổ nợ khách theo ngày, Sổ chứng từ có biên bản. NCC, khách là ví dụ."""
from core.auth import appr_token
from core.models import User
from catalog.tests import user
from purchase.test_latd import iso
from purchase.tests import KEO_L, draft, shop  # noqa: F401

R = '/api/v1/books/recons'


def test_chot_ncc_khoa_ky_noi_tiep(shop):  # noqa: F811
    chu, lan, sid = shop
    chu.post('/api/v1/purchase/receipts', draft('e1', sid, [KEO_L], invD=iso(-10)), format='json')
    st = chu.get(f'{R}/ncc/{sid}').json()
    end = sum(r['inc'] - r['dec'] for r in st['rows'])
    assert st['list'] == [] and end > 0
    assert lan.get(f'{R}/ncc/{sid}').status_code == 403  # nhân viên ngoài không xem / chốt
    body = {'kind': 'ncc', 'id': sid, 'to': iso(-1), 'amt': end + 1000, 'who': 'Chị Thảo'}
    bad = chu.post(R, body, format='json')
    assert bad.status_code == 400 and bad.json()['code'] == 'mismatch' and bad.json()['details']['diff'] == 1000  # số lệch sổ: không chốt
    assert chu.post(R, {**body, 'amt': end, 'who': ''}, format='json').status_code == 400  # cần người xác nhận
    nha = user('Cô Hoa', 'nha')
    assert nha.post(R, {**body, 'amt': end}, format='json').json()['code'] == 'need_approval'  # Người nhà: cần PIN Chủ
    j = chu.post(R, {**body, 'amt': end}, format='json').json()
    assert j['no'] == 'BB000001' and j['from'] is None and j['doc']['end'] == end and j['amt'] == end
    assert chu.post(R, {**body, 'amt': end}, format='json').json()['message'].startswith('Đã chốt đến')  # không chốt lại ngày đã chốt
    # E-4 khoá kỳ: trả nợ ngày trong kỳ đã chốt
    pay = {'sid': sid, 'amt': 10000, 'm': 'Tiền mặt', 'd': iso(-3)}
    r = chu.post('/api/v1/purchase/pays', pay, format='json')
    assert r.status_code == 409 and r.json()['code'] == 'rcn_locked' and r.json()['details']['no'] == 'BB000001', r.json()
    assert chu.post('/api/v1/purchase/pays', {**pay, 'd': iso(0)}, format='json').status_code == 201  # sau ngày chốt: không hỏi
    assert chu.post('/api/v1/purchase/pays', pay, format='json', HTTP_X_RCN_OK='1').status_code == 201  # Chủ xác nhận
    hoa, chu_u = User.objects.get(name='Cô Hoa'), User.objects.get(name='Chủ')
    assert nha.post('/api/v1/purchase/pays', pay, format='json', HTTP_X_RCN_OK='1').status_code == 409  # Người nhà: xác nhận không đủ
    assert nha.post('/api/v1/purchase/pays', pay, format='json', HTTP_X_RCN_APPR=appr_token(hoa, hoa)).status_code == 403  # mã Người nhà ký: không đủ
    assert nha.post('/api/v1/purchase/pays', pay, format='json', HTTP_X_RCN_APPR=appr_token(chu_u, hoa)).status_code == 201
    # E-2 kỳ sau tự từ ngày sau ngày chốt; E-3 hai phiếu ghi sau chốt (ngày trong kỳ cũ) vào đầu kỳ này
    st = chu.get(f'{R}/ncc/{sid}').json()
    end2 = sum(r['inc'] - r['dec'] for r in st['rows'])
    j2 = chu.post(R, {'kind': 'ncc', 'id': sid, 'to': iso(0), 'amt': end2, 'who': 'Chị Thảo'}, format='json').json()
    assert j2['from'] == iso(0) and j2['prev'].startswith('BB000001') and j2['doc']['head'] == end
    late = [r for r in j2['doc']['rows'] if r['k'] == 'late']
    assert len(late) == 2 and sum(r['dec'] for r in late) == 20000 and j2['doc']['end'] == end2
    # Sổ chứng từ: biên bản (Chủ / Người nhà)
    bk = chu.get('/api/v1/books?types=bb').json()
    assert [x['no'] for x in bk['rows']] == ['BB000002', 'BB000001'] and bk['rows'][0]['ncc'] == 1
    assert 'bb' not in lan.get('/api/v1/books').json()['types']

