"""DC-1: chi tiết chứng từ cộng khớp sổ, HĐ / phiếu nhập còn nợ cộng = nợ cả sổ, Excel 2 trang cộng khớp, quyền. Khách, NCC là ví dụ."""
from decimal import Decimal
from io import BytesIO

from openpyxl import load_workbook

from catalog.tests import user
from purchase.tests import KEO_L, ONG_L, draft, shop as pshop  # noqa: F401
from sales.tests import bill, keo, shop  # noqa: F401

R = '/api/v1/books/recons'


def _sum(items):
    return sum(Decimal(str(i['t'])) for i in items)


def _xl(c, body):
    r = c.post(R + '/xlsx', body, format='json')
    assert r.status_code == 200, r.content[:300]
    return r, load_workbook(BytesIO(r.content))


def test_dc1_khach(shop):  # noqa: F811
    chu, lan = shop
    # HĐ 3 lon 72.000, giảm 2.000, trả ngay 20.000 tiền mặt, ghi nợ 50.000
    r = lan.post('/api/v1/sales/invoices', bill('d1', [keo(3, 72000)], 70000, {'cash': 20000, 'debt': 50000}, discount={'type': 'vnd', 'val': 2000}), format='json')
    assert r.status_code == 201, r.json()
    hd = r.json()['no']
    lan.post('/api/v1/sales/invoices', bill('d2', [keo(1, 24000)], 24000, {'debt': 24000}), format='json')
    pt = lan.post('/api/v1/sales/receipts', {'cid': 'c1', 'pay': {'ck': 30000}, 'alloc': [{'no': hd, 'amt': 30000}]}, format='json').json()['no']
    st = chu.get(f'{R}/kh/c1').json()
    nets = {}
    for x in st['rows']:
        nets[x['ref']] = nets.get(x['ref'], 0) + x['inc'] - x['dec']
    d = chu.get(f'{R}/kh/c1/detail?refs={hd},{pt},XX999').json()['d']
    assert set(d) == {hd, pt}  # chứng từ lạ bị bỏ
    for ref, v in d.items():
        assert _sum(v['items']) == nets[ref], ref  # cộng các dòng = tăng − giảm trong sổ
    ns = [i['n'] for i in d[hd]['items']]
    assert ns[0] == 'Keo dán ống' and 'Giảm giá bill' in ns and any(n.startswith('Đã trả lúc mua (Tiền mặt 20.000') for n in ns)
    assert d[hd]['total'] == 70000 and d[hd]['paid'] == 20000 and d[hd]['debt'] == 50000 and 'c' not in str(d[hd]['items'][0].get('cost', ''))
    assert d[pt]['items'][0]['t'] == -30000 and d[pt]['al'] == f'{hd} 30.000' and d[pt]['how'] == 'CK'
    # HĐ còn nợ: các lần trả, cộng = nợ cả sổ; trả dư → trả trước còn dư (âm)
    o = chu.get(f'{R}/kh/c1/owed').json()
    h = next(x for x in o['rows'] if x['no'] == hd)
    assert h['left'] == 20000 and h['paid'] == 50000 and [p['amt'] for p in h['pays']] == [20000, 30000] and h['pays'][1]['no'] == pt
    assert sum(x['left'] for x in o['rows']) + o['credit'] == o['debt'] == 44000
    lan.post('/api/v1/sales/receipts', {'cid': 'c1', 'pay': {'cash': 50000}, 'over': 'credit'}, format='json')
    o = chu.get(f'{R}/kh/c1/owed').json()
    assert o['rows'] == [] and o['credit'] == -6000 == o['debt']
    # Excel: trang 2 cộng theo chứng từ = tăng − giảm
    rows = [{'d': x['d'], 'ref': x['ref'], 'name': x['k'], 'inc': x['inc'], 'dec': x['dec'], 'bal': 0} for x in chu.get(f'{R}/kh/c1').json()['rows']]
    r, wb = _xl(chu, {'kind': 'kh', 'id': 'c1', 'title': 'BIÊN BẢN', 'head': 0, 'rows': rows, 'end': -6000})
    assert 'doi-chieu-anh-tung' in r['Content-Disposition'] and wb.sheetnames == ['Đối chiếu', 'Chi tiết hàng']
    by = {}
    for row in wb['Chi tiết hàng'].iter_rows(min_row=2, values_only=True):
        by[row[1]] = by.get(row[1], 0) + Decimal(str(row[8]))
    n2 = {}
    for x in rows:
        n2[x['ref']] = n2.get(x['ref'], 0) + x['inc'] - x['dec']
    assert by == {k: Decimal(v) for k, v in n2.items()}
    # quyền: nhân viên không xem; Người nhà xuất Excel cần PIN Chủ
    assert lan.get(f'{R}/kh/c1/detail?refs={hd}').status_code == 403 and lan.get(f'{R}/kh/c1/owed').status_code == 403
    assert lan.post(R + '/xlsx', {'kind': 'kh', 'id': 'c1', 'rows': []}, format='json').status_code == 403
    nha = user('Cô Hoa', 'nha')
    assert nha.get(f'{R}/kh/c1/owed').status_code == 200
    assert nha.post(R + '/xlsx', {'kind': 'kh', 'id': 'c1', 'rows': rows}, format='json').status_code in (400, 403)
    assert chu.get(f'{R}/kh/c1/bogus').status_code == 404


def test_dc1_ncc(pshop):  # noqa: F811
    chu, lan, sid = pshop
    r = chu.post('/api/v1/purchase/receipts', draft('u1', sid, [KEO_L, ONG_L], dT='đ', dV=72000, pay=1000000), format='json')
    assert r.status_code == 201, r.data
    pn = r.data['no']
    st = chu.get(f'{R}/ncc/{sid}').json()
    nets = {}
    for x in st['rows']:
        nets[x['ref']] = nets.get(x['ref'], 0) + x['inc'] - x['dec']
    d = chu.get(f'{R}/ncc/{sid}/detail?refs=' + ','.join(nets)).json()['d']
    for ref, v in d.items():
        assert _sum(v['items']) == nets[ref], ref
    ns = [i['n'] for i in d[pn]['items']]
    assert 'Chiết khấu phiếu' in ns and d[pn]['items'][1]['p'] == 1746000  # giá sau CK dòng 3%
    o = chu.get(f'{R}/ncc/{sid}/owed').json()
    assert [(x['no'], x['left'], x['paid']) for x in o['rows']] == [(pn, nets[pn] - 1000000, 1000000)]
    assert sum(x['left'] for x in o['rows']) + o['credit'] + o['other'] == o['debt']
    assert lan.get(f'{R}/ncc/{sid}/owed').status_code == 403


def test_dc1_mua_ho(shop):  # noqa: F811
    """Đợt 2: Hùng (c2) mua hộ Tùng (c1), Hùng chịu nợ → sổ Tùng có phần tham khảo (không cộng nợ); hồ sơ Hùng: HĐ mua hộ + Excel."""
    from sales.test_kh1 import BA, HUNG
    from sales.test_mhh1 import _post
    chu, lan = shop
    for x in (HUNG, BA):
        assert chu.post('/api/v1/sales/customers', x, format='json').status_code == 201
    b = _post(lan, bill('m1', [keo(4, 96000)], 96000, {'debt': 96000}, buyer='c2', payer='buyer'))
    _post(lan, bill('m2', [keo(1, 24000)], 24000, {'debt': 24000}))  # Tùng tự nợ
    lan.post('/api/v1/sales/receipts', {'cid': 'c2', 'pay': {'cash': 30000}, 'alloc': [{'no': b, 'amt': 30000}]}, format='json')
    h = chu.get(f'{R}/kh/c1/ho?det=1').json()['rows']
    assert [(x['no'], x['who'], x['total'], x['paid'], x['left']) for x in h] == [(b, HUNG['name'], 96000, 30000, 66000)] and h[0]['items'][0]['n'] == 'Keo dán ống'
    assert chu.get(f'{R}/kh/c1/owed').json()['debt'] == 24000  # phần Hùng chịu không cộng vào nợ Tùng
    rows = [{'d': '', 'ref': x['ref'], 'name': x['k'], 'inc': x['inc'], 'dec': x['dec']} for x in chu.get(f'{R}/kh/c1').json()['rows']]
    _, wb = _xl(chu, {'kind': 'kh', 'id': 'c1', 'rows': rows, 'end': 24000, 'ho': h})
    assert any(b == r[1] and r[6] == 66000 for r in wb['Đối chiếu'].iter_rows(values_only=True))
    rs = chu.get('/api/v1/books/roles/c2').json()['rows']
    assert [(x['no'], x['vai'], x['kh'], x['so'], x['left']) for x in rs] == [(b, 'Mua hộ', 'Anh Tùng', HUNG['name'], 66000)]
    r = chu.post('/api/v1/books/roles/c2/xlsx', {}, format='json')
    assert r.status_code == 200 and load_workbook(BytesIO(r.content)).sheetnames == ['HĐ', 'Chi tiết hàng']
    assert lan.get('/api/v1/books/roles/c2').status_code == 403 and lan.get(f'{R}/kh/c1/ho').status_code == 403


def test_dc2_bang_ke(shop):  # noqa: F811
    """DC-2: bảng kê HĐ còn nợ — cộng dòng khớp còn nợ, gộp cùng món nhiều giá → dòng con; trả hàng trừ nợ âm; thu nợ gạch kèm nhóm; Excel SUM khớp."""
    chu, lan = shop
    h1 = lan.post('/api/v1/sales/invoices', bill('b1', [keo(2, 48000)], 48000, {'debt': 48000}), format='json').json()['no']
    h2 = lan.post('/api/v1/sales/invoices', bill('b2', [keo(3, 75000)], 70000, {'cash': 50000, 'debt': 20000}, discount={'type': 'vnd', 'val': 5000}), format='json').json()['no']
    assert lan.post('/api/v1/sales/returns', {'hd': h1, 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'how': 'Trừ nợ', 'back': 'kho', 'reason': 'Dư'}, format='json').status_code in (200, 201)
    pt = lan.post('/api/v1/sales/receipts', {'cid': 'c1', 'pay': {'cash': 10000}, 'alloc': [{'no': h2, 'amt': 10000}]}, format='json').json()['no']
    b = chu.get(f'{R}/kh/c1/items?refs={h1},{h2},{pt}').json()
    assert [h['no'] for h in b['hd']] == [h1, h2]  # phiếu thu không phải HĐ → bỏ
    for h in b['hd']:
        assert _sum(h['items']) - Decimal(str(h['paid'])) == Decimal(str(h['left'])), h['no']
    a, c = b['hd']
    assert a['ret'] == -24000 and a['left'] == 24000 and any(i.get('r') and i['q'] == -1 for i in a['items'])
    assert c['total'] == 70000 and c['paid'] == 60000 and c['left'] == 10000
    s = b['sum']
    assert s['goods'] + s['x'] - s['paid'] == s['left'] == 34000
    g = b['gop']
    k = next(r for r in g['rows'] if r['n'] == 'Keo dán ống')
    assert (k['q'], k['t'], k['lo'], k['hi']) == (4, 99000, 24000, 25000)  # 2 − 1 trả @24.000 + 3 @25.000
    assert [(p['p'], p['q'], p['hd']) for p in k['ps']] == [(24000, 1, [h1]), (25000, 3, [h2])]
    assert g['x'] == -5000 and g['xhd'] == [h2]
    d = chu.get(f'{R}/kh/c1/detail?refs={pt}').json()['d'][pt]
    assert d['als'] == [{'no': h2, 'amt': 10000}] and d['tot'] == 10000
    r, wb = _xl(chu, {'bk': 1, 'kind': 'kh', 'id': 'c1', 'refs': [h1, h2], 'gop': 1})
    assert 'bang-ke-anh-tung' in r['Content-Disposition'] and wb.sheetnames == ['Bảng kê', 'Gộp']
    rows = list(wb['Bảng kê'].iter_rows(min_row=3, values_only=True))
    assert sum(Decimal(str(x[8] or 0)) for x in rows[:-1]) == rows[-1][8] == 34000
    rows = list(wb['Gộp'].iter_rows(min_row=2, values_only=True))
    assert sum(Decimal(str(x[4] or 0)) for x in rows[:-1]) == rows[-1][4] == 34000
    assert lan.get(f'{R}/kh/c1/items?refs={h1}').status_code == 403


def test_dc2_mua_ho_gach(shop):  # noqa: F811
    """DC-2 T1: một phiếu thu gạch HĐ của 2 phần → als có nhóm từng HĐ."""
    from sales.test_kh1 import HUNG
    from sales.test_mhh1 import _post
    chu, lan = shop
    assert chu.post('/api/v1/sales/customers', HUNG, format='json').status_code == 201
    m = _post(lan, bill('g1', [keo(1, 24000)], 24000, {'debt': 24000}, buyer='c2', payer='buyer'))
    o = _post(lan, bill('g2', [keo(1, 24000)], 24000, {'debt': 24000}, cid='c2'))
    pt = lan.post('/api/v1/sales/receipts', {'cid': 'c2', 'pay': {'cash': 48000}, 'alloc': [{'no': m, 'amt': 24000}, {'no': o, 'amt': 24000}]}, format='json').json()['no']
    d = chu.get(f'{R}/kh/c2/detail?refs={pt}').json()['d'][pt]
    assert d['tot'] == 48000 and {x['no']: x['g'] for x in d['als']} == {m: 'cho:c1', o: 'me'}
    b = chu.get(f'{R}/kh/c2/items?refs={m},{o}').json()
    assert {h['no']: h.get('g') for h in b['hd']} == {m: 'cho:c1', o: 'me'}
