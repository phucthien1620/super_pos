"""POS-5b ("đồng ý POS-5bC1…C7", 2026-11-09): áp giá gói / bán theo đơn vị "Cân" — Chủ / Người nhà / nhân viên có quyền "Được áp giá gói" làm ngay,
nhân viên chưa có quyền cần mã duyệt PIN của dòng (pka) · hàng cắt lẻ bán theo kg: kho trừ số mét đã cắt (wm), tiền theo kg cân."""
from quotes.tests import tok
from sales.models import Invoice
from sales.test_cut import DAY, cut
from sales.tests import shop  # noqa: F401 — fixture shop

P = {**DAY, 'units': [{'n': 'm', 'f': 1}, {'n': 'kg', 'f': 5, 'fixed': 95000, 'w': True}, {'n': 'cuộn', 'f': 100, 'fixed': 1900000}]}


def body(uid, ln, total):
    return {'uid': uid, 'cid': 'walk', 'group': 'Lẻ', 'lines': [{'pid': 'day', 'vid': None, **ln, 'total': total}],
            'need': total, 'pay': {'cash': total}, 'discount': {'type': 'vnd', 'val': 0}}


def test_pos5b(shop):  # noqa: F811
    chu, lan = shop
    assert chu.post('/api/v1/catalog/products', P, format='json').status_code == 201
    chu.post('/api/v1/inventory/adjust', {'why': 'Tồn đầu', 'lines': [{'pid': 'day', 'v': 300}]}, format='json')
    kg = {'unit': 'kg', 'qty': 8.6, 'wm': 42, 'cut': {'q': 42, 'mode': 'roll', 'n': 1}}
    # nhân viên chưa có quyền: dòng kg / dòng pk không mã duyệt → 403
    r = lan.post('/api/v1/sales/invoices', body('a', kg, 817000), format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval' and 'kg' in r.json()['message']
    pk = {'unit': 'm', 'qty': 120, 'pk': True, 'cut': {'q': 120, 'mode': 'split', 'n': 1, 'extra': True}}
    assert lan.post('/api/v1/sales/invoices', body('b', pk, 2100000), format='json').status_code == 403
    # kèm mã duyệt PIN → qua; kho trừ 42 m (số mét đã cắt), không 43 m (8,6 × 5); nhật ký ghi người duyệt
    j = lan.post('/api/v1/sales/invoices', body('c', {**kg, 'pka': tok(lan, 'Áp giá kg')}, 817000), format='json').json()
    assert j['stock'][0]['v'] == 258 and j['cut']['day']['rem'][-1]['len'] == 58
    assert [a['why'] for a in Invoice.objects.get(no=j['no']).info['appr']] == ['pk']
    # dòng m thường (không pk) vẫn bán bình thường
    src = j['cut']['day']['rem'][-1]['id']
    r = lan.post('/api/v1/sales/invoices', body('d', {'unit': 'm', 'qty': 5, 'cut': {'q': 5, 'mode': 'rem', 'src': src}}, 50000), format='json')
    assert r.status_code == 201
    # Chủ bật "Được áp giá gói" → nhân viên áp ngay; quyền chỉ cho nhân viên
    me = lan.get('/api/v1/auth/me').json()
    u = chu.patch(f'/api/v1/auth/staff/{me["id"]}', {'perms': ['goi']}, format='json').json()  # QNV: ô cũ apk = mã 'goi'
    assert u['perms'] == ['goi']
    lan.handler._force_user.refresh_from_db()  # force_authenticate giữ đối tượng cũ
    j = lan.post('/api/v1/sales/invoices', body('e', {**kg, 'qty': 2, 'wm': 10, 'cut': {'q': 10, 'mode': 'rem', 'src': src}}, 80000), format='json')
    assert j.status_code == 201, j.json()
    # wm âm → chặn
    assert chu.post('/api/v1/sales/invoices', body('f', {**kg, 'wm': -1}, 817000), format='json').status_code == 400
    # báo giá: nhân viên chưa quyền cần mã cho dòng pk; người duyệt ghi trên dòng
    chu.patch(f'/api/v1/auth/staff/{me["id"]}', {'perms': []}, format='json')
    lan.handler._force_user.refresh_from_db()
    q = {'kind': 'quote', 'cid': 'c1', 'lines': [{'pid': 'day', 'vid': None, 'unit': 'kg', 'qty': 2, 'price': 95000}]}
    assert lan.post('/api/v1/docs', {**q, 'uid': 'q1'}, format='json').status_code == 403
    d = lan.post('/api/v1/docs', {**q, 'uid': 'q2', 'lines': [{**q['lines'][0], 'pka': tok(lan, 'Áp giá kg')}]}, format='json').json()['doc']
    assert d['lines'][0]['pkby']
    # CL-4: khung cắt bán theo "cuộn" — dòng giữ đơn vị cuộn, kế hoạch theo mét; nguyên cuộn: khui không cắt, không sinh đoạn dở
    before = cut(lan)
    roll = {'unit': 'cuộn', 'qty': 1, 'cut': {'q': 100, 'mode': 'roll', 'n': 1}}
    j = lan.post('/api/v1/sales/invoices', body('g', roll, 1900000), format='json').json()
    assert j['cut']['day']['rolls'] == before['rolls'] - 1 and len(j['cut']['day']['rem']) == len(before['rem'])
    bad = {**roll, 'cut': {'q': 50, 'mode': 'roll', 'n': 1}}  # số mét kế hoạch không khớp 1 cuộn = 100 m → chặn
    assert lan.post('/api/v1/sales/invoices', body('h', bad, 1900000), format='json').status_code in (400, 409)
