"""MHH-1 đợt 1 ("đồng ý", wireframe mhh-1.html): A1 HĐ gom theo người (tự mua / mua hộ từng khách / giới thiệu), kỳ, trả hàng trừ, còn nợ,
mở danh sách 50 HĐ · A2 hồ sơ khách "Mua hộ bởi" + lọc máy chủ · A3 Sổ chứng từ lọc người mua hộ / giới thiệu + cột Excel."""
from datetime import timedelta

from django.utils import timezone

from sales.models import Invoice
from sales.test_kh1 import BA, HUNG
from sales.tests import bill, keo, shop  # noqa: F401

R = '/api/v1/sales/customers/c2/roles'


def _post(c, b):
    r = c.post('/api/v1/sales/invoices', b, format='json')
    assert r.status_code == 201, r.json()
    return r.json()['no']


def test_mhh1_gom_theo_nguoi(shop):  # noqa: F811
    chu, lan = shop
    for x in (HUNG, BA):
        assert chu.post('/api/v1/sales/customers', x, format='json').status_code == 201
    _post(lan, bill('m1', [keo(2, 48000)], 48000, {'cash': 48000}, cid='c2'))  # Hùng tự mua
    n2 = _post(lan, bill('m2', [keo(4, 96000)], 86000, {'debt': 86000}, buyer='c2', payer='buyer', discount={'type': 'vnd', 'val': 10000}))  # mua hộ Tùng, Hùng chịu nợ  # noqa: E501
    _post(lan, bill('m3', [keo(1, 24000)], 24000, {'cash': 24000}, cid='c3', buyer='c2'))  # mua hộ Ba, Ba trả
    _post(lan, bill('m4', [keo(1, 24000)], 24000, {'cash': 24000}, cid='c3', ref='c2'))  # giới thiệu Ba
    _post(lan, bill('m5', [keo(1, 24000)], 24000, {'cash': 24000}, cid='walk', buyer='c2', payer='buyer'))  # mua hộ khách mua nhanh
    old = Invoice.objects.get(uid='m3')
    Invoice.objects.filter(pk=old.pk).update(at=timezone.now() - timedelta(days=60))
    # trả 1 lon HĐ m2 → tiền hàng trừ 21.500
    rb = {'hd': n2, 'rq': [1], 'reason': 'thừa', 'back': 'kho', 'how': 'Trừ nợ', 'rows': [{'i': 0, 'qty': 1, 'refund': 21500}]}
    assert lan.post('/api/v1/sales/returns', rb, format='json').status_code in (200, 201)
    g = {x['g']: x for x in chu.get(R).json()['groups']}
    assert list(g)[0] == 'self' and g['self']['n'] == 1 and g['self']['goods'] == 48000
    assert g['buyer:c1']['name'] == 'Anh Tùng' and g['buyer:c1']['goods'] == 64500 and g['buyer:c1']['pay'] == 1 and g['buyer:c1']['left'] == 64500
    assert g['buyer:c3']['n'] == 1 and g['buyer:c3']['pay'] == 0 and g['ref:c3']['n'] == 1 and g['buyer:walk']['name'] == 'Khách mua nhanh'
    # kỳ: 30 ngày → HĐ mua hộ Ba 60 ngày trước không tính
    d0 = (timezone.localdate() - timedelta(days=30)).isoformat()
    assert 'buyer:c3' not in {x['g'] for x in chu.get(R, {'from': d0}).json()['groups']}
    assert chu.get(R, {'from': '2000-01-01', 'to': '2000-01-02'}).json()['groups'] == []
    assert chu.get(R, {'from': 'x'}).status_code == 400
    # mở một dòng: HĐ của dòng đó, mới nhất trước, có còn nợ / chịu nợ / trả hàng
    rows = chu.get(R + '/inv', {'g': 'buyer:c1'}).json()['rows']
    assert [x['no'] for x in rows] == [n2] and rows[0]['payer'] and rows[0]['ret'] and rows[0]['left'] == 64500 and rows[0]['goods'] == 64500
    assert [x['no'] for x in chu.get(R + '/inv', {'g': 'buyer:walk'}).json()['rows']] == [Invoice.objects.get(uid='m5').no]
    assert len(chu.get(R + '/inv', {'g': 'self'}).json()['rows']) == 1 and chu.get(R + '/inv', {'g': 'x'}).status_code == 400
    # A2 hồ sơ khách Ba: nhãn Mua hộ bởi + chip + lọc máy chủ
    k = chu.get('/api/v1/sales/customers/c3/card').json()
    assert {(x['id'], x['n']) for x in k['hdBy']} == {('', 1), ('c2', 1)}
    assert next(x for x in k['hd'] if x['no'] == old.no)['by'] == 'Anh Hùng thầu'
    H = '/api/v1/sales/customers/c3/hd'
    assert [x['no'] for x in chu.get(H, {'by': 'c2'}).json()['rows']] == [old.no]
    assert old.no not in [x['no'] for x in chu.get(H, {'by': 'self'}).json()['rows']]
    assert chu.get('/api/v1/sales/customers/c1/card').json()['hdBy'][0]['id'] == 'c2'
    kc = chu.get('/api/v1/sales/customers/c2/card').json()  # hồ sơ người mua hộ: HĐ chịu nợ thay khách → "Mua hộ cho"
    assert next(x for x in kc['hd'] if x['no'] == n2)['for'] == 'Anh Tùng' and 'by' not in next(x for x in kc['hd'] if x['no'] == n2)
    assert {x['id'] for x in kc['hdBy']} >= {'', 'c:c1', 'c:walk'} and 'c2' not in {x['id'] for x in kc['hdBy']}
    assert [x['no'] for x in chu.get('/api/v1/sales/customers/c2/hd', {'by': 'c:c1'}).json()['rows']] == [n2]  # Tùng: HĐ Hùng mua hộ (Hùng chịu nợ) cũng hiện
    # A3 Sổ chứng từ lọc người mua hộ: chỉ HĐ bán + phiếu trả của HĐ đó; tên khách là người dùng hàng; cột Excel
    b = chu.get('/api/v1/books', {'buyer': 'c2', 'from': (timezone.localdate() - timedelta(days=90)).isoformat()}).json()
    assert {x['k'] for x in b['rows']} == {'ban', 'tra'} and b['n'] == 4
    r2 = next(x for x in b['rows'] if x['no'] == n2)
    assert r2['who'] == 'Anh Tùng' and r2['mh'] == 'Anh Hùng thầu · chịu nợ'
    assert chu.get('/api/v1/books', {'ref': 'c2'}).json()['n'] == 1
    assert lan.get('/api/v1/books', {'q': 'tung hung chiu no'}).json()['n'] == 1  # tìm theo người mua hộ


def test_do_10k(shop):  # noqa: F811
    """MHH-1 đo (PERF=1): 10.000 HĐ mua hộ cho 200 khách + 2.000 HĐ tự mua — tab gom theo người, mở một dòng, lọc hồ sơ khách."""
    import os
    import time

    import pytest
    if not os.environ.get('PERF'):
        pytest.skip('đo hiệu năng: PERF=1')
    from core.models import User
    from sales.models import Customer
    chu, _ = shop
    Customer.objects.bulk_create([Customer(id=f'k{i}', name=f'Khách {i}', type='than') for i in range(200)] + [Customer(id='c2', name='Anh Hùng thầu', type='than')])  # noqa: E501
    by = User.objects.get(name='Chủ')
    Invoice.objects.bulk_create([Invoice(no=f'HDP{i:06}', uid=f'p{i}', customer_id='c2' if i % 6 == 0 else f'k{i % 200}', khach_id=f'k{i % 200}' if i % 6 == 0 else None,  # noqa: E501
                                         buyer_id='c2', grp='Lẻ', by=by, total=100000, debt=100000 if i % 6 == 0 else 0, info={'sub': 110000, 'disc': 10000})
                                 for i in range(10000)] +
                                [Invoice(no=f'HDS{i:06}', uid=f's{i}', customer_id='c2', grp='Lẻ', by=by, total=50000, info={'sub': 50000}) for i in range(2000)], batch_size=2000)  # noqa: E501
    ts = []
    for path, p in ((R, {}), (R + '/inv', {'g': 'buyer:k7'}), (R + '/inv', {'g': 'self', 'o': 1000}), ('/api/v1/sales/customers/k7/card', {}),
                    ('/api/v1/sales/customers/k7/hd', {'by': 'c2'})):
        t = time.perf_counter()
        r = chu.get(path, p)
        ts.append(round(time.perf_counter() - t, 3))
        assert r.status_code == 200, r.content[:200]
    g = {x['g']: x for x in chu.get(R).json()['groups']}
    assert len(g) == 201 and g['self']['n'] == 2000 and g['buyer:k0']['goods'] == 50 * 100000
    print(f'\nMHH-1 10k HĐ mua hộ: {ts}s')
    assert max(ts) < 0.3
