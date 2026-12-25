"""R3 ("đồng ý" 2026-11-29, wireframe r3.html): số kỳ trước (pf / pt) · một ngày theo giờ · chi tiết một dòng (nhóm, người bán, thanh toán, tất cả)
· bộ ghim: theo hàng / loại / nhóm, mọi bộ (cả bộ tắt), Cộng không tính trùng, chi tiết bộ + hàng không bán · Excel · nhân viên 403."""
import io
from datetime import timedelta

from django.utils import timezone
from openpyxl import load_workbook

from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from sales.models import Invoice
from reports.test_r1 import inv

R = '/api/v1/reports/'
KEO = {'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'total': 48000}
ONG = {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'qty': 2, 'total': 76000}
PINS = [{'id': 'a', 'name': 'Keo', 'enabled': True, 'items': ['p:keo'], 'from': '', 'to': '', 'lunar': False},
        {'id': 'b', 'name': 'Ống loại 21', 'enabled': False, 'items': ['v:ong|21-1.6', 'p:keo'], 'from': '', 'to': '', 'lunar': False},
        {'id': 'c', 'name': 'Nhóm ống', 'enabled': True, 'items': ['c:dn-ong'], 'from': '', 'to': '', 'lunar': False},
        {'id': 'd', 'name': 'Trống', 'enabled': True, 'items': [], 'from': '', 'to': '', 'lunar': False}]


def test_r3(shop):  # noqa: F811
    chu, lan = shop
    t = timezone.localdate()
    y = (t - timedelta(days=1)).isoformat()
    old = inv(chu, 'r3o', [KEO], 48000, {'cash': 48000})
    Invoice.objects.filter(no=old).update(at=timezone.now() - timedelta(days=1))  # hôm qua
    inv(chu, 'r3a', [KEO], 48000, {'cash': 48000})
    inv(chu, 'r3b', [ONG, {**KEO, 'qty': 1, 'total': 24000}], 100000, {'cash': 60000, 'ck': 40000})
    # kỳ trước + theo giờ
    s = chu.get(R + 'sales', {'by': 'nhom', 'pf': y, 'pt': y}).json()
    assert s['cards']['dt'] == 148000 and s['prev']['cards']['dt'] == 48000 and s['prev']['cards']['hd'] == 1
    assert s['prev']['rows'] == {'Sơn': 48000} and sum(h['dt'] for h in s['hours']) == 148000 and s['hours'][0]['hd'] >= 1
    assert 'prev' not in chu.get(R + 'sales').json() and 'hours' not in chu.get(R + 'sales', {'from': y}).json()
    # chi tiết
    d = chu.get(R + 'detail', {'kind': 'nhom', 'k': 'Sơn'}).json()
    assert d['sum']['dt'] == 72000 and d['sum']['hd'] == 2 and [x['pid'] for x in d['items']] == ['keo'] and d['items'][0]['q'] == 3
    assert {x['no'] for x in d['invs']} == {i.no for i in Invoice.objects.exclude(no=old)} and d['invs'][0]['cust'] == 'Khách mua nhanh'
    tt = chu.get(R + 'detail', {'kind': 'tt', 'k': 'Chuyển khoản'}).json()
    assert tt['sum']['dt'] == 40000 and len(tt['invs']) == 1  # phần CK của HĐ trả kết hợp
    assert chu.get(R + 'detail', {'kind': 'all'}).json()['sum']['dt'] == 148000
    assert chu.get(R + 'detail', {'kind': 'x'}).status_code == 400
    # bộ ghim
    assert chu.put('/api/v1/catalog/settings/pinned', PINS, format='json').status_code == 200
    p = chu.get(R + 'pins', {'pf': y, 'pt': y}).json()
    r = {x['id']: x for x in p['rows']}
    assert r['a']['dt'] == 72000 and r['a']['n'] == 1 and r['a']['pv'] == 48000
    assert r['b']['dt'] == 148000 and r['b']['nh'] == 2  # bộ tắt vẫn tính; loại + hàng
    assert r['c']['dt'] == 76000 and r['d']['dt'] == 0 and r['d']['n'] == 0
    assert p['tot']['dt'] == 148000 == p['all'] and p['tot']['hd'] == 2 and p['nMulti'] == 1  # keo ở 2 bộ: Cộng không tính trùng
    pd = chu.get(R + 'detail', {'kind': 'pin', 'k': 'c'}).json()
    assert pd['name'] == 'Nhóm ống' and [x['pid'] for x in pd['items']] == ['ong'] and pd['items'][0]['vid'] == '21-1.6' and pd['none'] == []
    pd = chu.get(R + 'detail', {'kind': 'pin', 'k': 'a', 'from': y, 'to': y}).json()
    assert pd['sum']['dt'] == 48000
    pe = chu.get(R + 'detail', {'kind': 'pin', 'k': 'b', 'from': y, 'to': y}).json()  # hôm qua chỉ bán keo → loại ống 21 không bán
    assert [(x['pid'], x['vid']) for x in pe['none']] == [('ong', '21-1.6')] and pe['none'][0]['q'] == 58 and pe['none'][0]['last'] == t.isoformat()
    assert chu.get(R + 'detail', {'kind': 'pin', 'k': 'zz'}).status_code == 404
    ws = load_workbook(io.BytesIO(chu.post(R + 'xlsx', {'tab': 'pins'}, format='json').content)).active
    assert ws['A1'].value == 'Bộ ghim' and ws['A2'].value in ('Ống loại 21',) and any(str(c.value).startswith('Cộng') for c in ws['A'])
    wb = load_workbook(io.BytesIO(chu.post(R + 'xlsx', {'tab': 'pins', 'pin': 'b', 'from': y, 'to': y}, format='json').content))
    assert wb.worksheets[1]['A2'].value and wb.worksheets[0]['B1'].value == 'Ống loại 21'
    assert all(lan.get(R + x).status_code == 403 for x in ('pins', 'detail'))


def test_r3_do(shop):  # noqa: F811
    """R3 đo (PERF=1): 3.000 HĐ × 3 dòng trong tháng, 10 bộ ghim — sales có kỳ trước, pins, chi tiết bộ, chi tiết nhóm."""
    import os
    import time

    import pytest
    if not os.environ.get('PERF'):
        pytest.skip('đo hiệu năng: PERF=1')
    from django.contrib.auth import get_user_model

    from catalog.models import Variant
    from sales.models import InvoiceLine
    chu, _ = shop
    u, v = get_user_model().objects.first(), Variant.objects.get(product_id='ong', key='21-1.6')
    invs = Invoice.objects.bulk_create([Invoice(no=f'HDQ{i:05d}', uid=f'q{i}', total=124000, by=u, grp='Lẻ', info={'pay': {'cash': 124000}}) for i in range(3000)])
    InvoiceLine.objects.bulk_create([ln for i in invs for ln in (
        InvoiceLine(inv=i, product_id='keo', unit='lon', qty=2, base=2, total=48000, cost=17300),
        InvoiceLine(inv=i, product_id='ong', variant=v, unit='cây', qty=2, base=2, total=76000, cost=30000),
        InvoiceLine(inv=i, product_id='keo', unit='lon', qty=1, base=1, total=0, cost=None))])
    chu.put('/api/v1/catalog/settings/pinned', [{**PINS[i % 4], 'id': f'p{i}'} for i in range(10)], format='json')
    t = timezone.localdate()
    a, y = (t - timedelta(days=29)).isoformat(), (t - timedelta(days=30)).isoformat()
    for url, q in ((R + 'sales', {'from': a, 'by': 'nhom', 'pf': y, 'pt': y}), (R + 'pins', {'from': a, 'pf': y, 'pt': y}),
                   (R + 'detail', {'from': a, 'kind': 'pin', 'k': 'p1'}), (R + 'detail', {'from': a, 'kind': 'nhom', 'k': 'Sơn'})):
        t0 = time.perf_counter()
        assert chu.get(url, q).status_code == 200
        print(url, q.get('kind', ''), round(time.perf_counter() - t0, 2), 's')
