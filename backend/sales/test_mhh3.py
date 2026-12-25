"""MHH-2 ("đồng ý", wireframe mhh-2.html): công nợ người mua hộ chia nhóm Riêng mình / Mua hộ cho từng khách / Nợ khác —
C1 owed + sổ nợ theo nhóm · C3 phiếu thu ghi "Thu cho" (máy chủ tự tính) · C5 hồ sơ khách được mua hộ: nợ ở sổ người mua hộ."""
from sales.models import Receipt
from sales.test_kh1 import BA, HUNG
from sales.test_mhh1 import _post
from sales.tests import bill, keo, shop  # noqa: F401

OW = '/api/v1/sales/customers/c2/owed'


def _setup(chu, lan):
    for x in (HUNG, BA):
        assert chu.post('/api/v1/sales/customers', x, format='json').status_code == 201
    a = _post(lan, bill('n1', [keo(2, 48000)], 48000, {'debt': 48000}, cid='c2'))  # Hùng tự mua ghi nợ
    b = _post(lan, bill('n2', [keo(4, 96000)], 96000, {'debt': 96000}, buyer='c2', payer='buyer'))  # mua hộ Tùng, Hùng chịu nợ
    c = _post(lan, bill('n3', [keo(1, 24000)], 24000, {'debt': 24000}, cid='c3', buyer='c2', payer='buyer'))  # mua hộ Ba, Hùng chịu nợ
    d = _post(lan, bill('n4', [keo(1, 24000)], 24000, {'debt': 24000}, cid='walk', buyer='c2', payer='buyer'))  # mua hộ khách mua nhanh
    return a, b, c, d


def test_mhh2_nhom_no(shop):  # noqa: F811
    chu, lan = shop
    a, b, c, d = _setup(chu, lan)
    assert chu.post('/api/v1/sales/adjs', {'cid': 'c2', 'amt': 10000, 'dau': True, 'why': 'nợ cũ'}, format='json').status_code in (200, 201)
    g = {o['no']: (o['g'], o['gn']) for o in lan.get(OW).json()}  # nhân viên thu nợ vẫn thấy nhóm (quyền không đổi)
    assert g == {'': ('other', 'Nợ khác'), a: ('me', 'Riêng mình'), b: ('cho:c1', 'Mua hộ cho Anh Tùng'), c: ('cho:c3', 'Mua hộ cho Chú Ba'),
                 d: ('cho:walk', 'Mua hộ cho Khách mua nhanh')}
    assert all('g' not in o for o in chu.get('/api/v1/sales/customers/c3/owed').json())  # Ba không mua hộ ai: không chia nhóm
    # sổ nợ: mỗi dòng gs, danh sách nhóm
    st = chu.get('/api/v1/books/recons/kh/c2').json()
    assert [x[0] for x in st['grp']] == ['me', 'cho:c1', 'cho:c3', 'cho:walk', 'other']
    by = {r['ref']: r['gs'] for r in st['rows']}
    assert by[b] == {'cho:c1': 96000} and by[a] == {'me': 48000}
    assert 'grp' not in chu.get('/api/v1/books/recons/kh/c3').json()
    # C3 thu theo nhóm: tick HĐ của Tùng + Ba → phiếu ghi Thu cho; tiền dư trả trước → Nợ khác ở sổ
    al = [{'no': b, 'amt': 96000}, {'no': c, 'amt': 24000}]
    r = lan.post('/api/v1/sales/receipts', {'cid': 'c2', 'pay': {'cash': 130000}, 'alloc': al}, format='json')
    assert r.status_code in (200, 201), r.json()
    j = r.json()
    assert j['cho'] == ['Mua hộ cho Anh Tùng', 'Mua hộ cho Chú Ba'] and Receipt.objects.get(no=j['no']).info['cho'] == j['cho']
    left = {o['no']: o['left'] for o in chu.get(OW).json()}
    assert b not in left and c not in left and left[a] == 48000
    st = chu.get('/api/v1/books/recons/kh/c2').json()
    assert next(r['gs'] for r in st['rows'] if r['ref'] == j['no']) == {'cho:c1': -96000, 'cho:c3': -24000, 'other': -10000}
    # nhóm còn đủ sau khi trả hết: HĐ đã trả xong vẫn chia được dòng sổ cũ
    tot = {}
    for r in st['rows']:
        for k, v in r['gs'].items():
            tot[k] = tot.get(k, 0) + v
    assert tot['cho:c1'] == 0 and tot['me'] == 48000 and tot['cho:walk'] == 24000 and sum(tot.values()) == sum(r['inc'] - r['dec'] for r in st['rows'])
    # Thu riêng mình: phiếu ghi Riêng mình
    j2 = lan.post('/api/v1/sales/receipts', {'cid': 'c2', 'pay': {'cash': 48000}, 'alloc': [{'no': a, 'amt': 48000}]}, format='json').json()
    assert j2['cho'] == ['Riêng mình']


def test_mhh2_ho_so_duoc_mua_ho(shop):  # noqa: F811
    chu, lan = shop
    _, _, c, _ = _setup(chu, lan)
    k = lan.get('/api/v1/sales/customers/c3/card').json()
    assert k['noAt'] == [{'id': 'c2', 'name': 'Anh Hùng thầu', 'amt': 24000}]
    assert 'noAt' not in chu.get('/api/v1/sales/customers/c2/card').json()
    rb = {'cid': 'c2', 'pay': {'cash': 24000}, 'alloc': [{'no': c, 'amt': 24000}]}
    assert lan.post('/api/v1/sales/receipts', rb, format='json').status_code in (200, 201)
    assert 'noAt' not in chu.get('/api/v1/sales/customers/c3/card').json()  # trả hết → không hiện


def test_khong_mua_ho_khong_ghi_cho(shop):  # noqa: F811
    chu, lan = shop
    for x in (HUNG,):
        assert chu.post('/api/v1/sales/customers', x, format='json').status_code == 201
    a = _post(lan, bill('k1', [keo(1, 24000)], 24000, {'debt': 24000}, cid='c2'))
    j = lan.post('/api/v1/sales/receipts', {'cid': 'c2', 'pay': {'cash': 24000}, 'alloc': [{'no': a, 'amt': 24000}]}, format='json').json()
    assert 'cho' not in j


def test_do_5k(shop):  # noqa: F811
    """MHH-2 đo (PERF=1): người mua hộ 5.000 HĐ nợ cho 100 khách — owed, sổ nợ chia nhóm, hồ sơ khách được mua hộ."""
    import os
    import time

    import pytest
    if not os.environ.get('PERF'):
        pytest.skip('đo hiệu năng: PERF=1')
    from django.contrib.auth import get_user_model

    from sales.models import Customer, CustMove, Invoice
    chu, _ = shop
    u = get_user_model().objects.first()
    Customer.objects.bulk_create([Customer(id=f'k{i}', name=f'Khách {i}', type='than') for i in range(100)])
    Customer.objects.create(id='c2', name='Anh Hùng thầu', type='than')
    invs = [Invoice(no=f'HDP{i:05d}', uid=f'p{i}', customer_id='c2', buyer_id='c2', khach_id=f'k{i % 100}', total=10000, debt=10000, by=u, info={})
            for i in range(5000)]
    Invoice.objects.bulk_create(invs)
    CustMove.objects.bulk_create([CustMove(customer_id='c2', kind='bh', ref=i.no, amt=10000, by=u) for i in invs])
    for url in (OW, '/api/v1/books/recons/kh/c2', '/api/v1/sales/customers/k7/card'):
        t = time.perf_counter()
        assert chu.get(url).status_code == 200
        print(url, round(time.perf_counter() - t, 3), 's')
