"""Kích thước (DUYỆT WIREFRAME Kích thước): dãy số, tuỳ chọn, khuôn theo nhóm, loại riêng, Excel."""
import io

from openpyxl import load_workbook

from catalog import size
from catalog.tests import CATS, KEO, ONG, chu  # noqa: F401
from imports.tests import up


def test_parse_rules():
    assert size.parse('30x62x17') == [30, 62, 17] and size.parse('30*62*17') == [30, 62, 17] and size.parse(' 38,5 × 68 X 18x24') == [38.5, 68, 18, 24]
    assert size.parse('') is None and size.parse([]) is None and size.parse([30, 62.5]) == [30, 62.5]
    for bad, m in (('40xx80', 'liền nhau'), ('30xab', 'chỉ gõ số'), ('0x5', 'lớn hơn 0'), ('1x2x3x4x5x6x7', 'tối đa 6'), ('1.2345x2', 'chỉ gõ số')):
        try:
            size.parse(bad)
            raise AssertionError(bad)
        except Exception as e:  # noqa: BLE001
            assert m in e.message, (bad, e.message)
    assert size.text([38.5, 68]) == '38,5x68'
    assert size.khuon({'k': ['d', 'D', 'B', 'B2'], 'need': 9, 'u': 'mm'}) == {'k': ['d', 'D', 'B', 'B2'], 'need': 4, 'u': 'mm'}
    assert size.khuon({'k': []}) is None


def test_product_variant_and_category(chu):  # noqa: F811
    r = chu.post('/api/v1/catalog/products', {**KEO, 'sz': '30x62x17'}, format='json')
    assert r.status_code == 201
    p = next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'keo')
    assert p['sz'] == [30, 62, 17]
    assert chu.put('/api/v1/catalog/products/keo', {**p, 'sz': '30xx62'}, format='json').json()['message'].startswith('Kích thước: hai dấu x')
    q = {k: v for k, v in p.items() if k != 'sz'}  # máy khách không gửi trường → giữ nguyên
    assert chu.put('/api/v1/catalog/products/keo', q, format='json').status_code == 200
    assert next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'keo')['sz'] == [30, 62, 17]
    assert chu.put('/api/v1/catalog/products/keo', {**p, 'sz': None}, format='json').status_code == 200  # xoá = chưa có
    assert next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'keo')['sz'] is None
    ong = {**ONG, 'sz': [21, 1.6], 'variants': {**ONG['variants'], 'ov': {'27-1.8': {'sz': '27x1,8'}}}}
    assert chu.post('/api/v1/catalog/products', ong, format='json').status_code == 201
    o = next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'ong')
    assert o['sz'] == [21, 1.6] and o['variants']['ov']['27-1.8']['sz'] == [27, 1.8] and 'sz' not in (o['variants']['ov'].get('21-1.6') or {})
    cats = [*CATS[:1], {**CATS[1], 'cfg': {'cost': 'cd', 'sz': {'k': ['d', 'D', 'B'], 'need': 3, 'u': 'mm'}}}]
    t = chu.put('/api/v1/catalog/cats', cats, format='json').json()
    assert next(c for c in t if c['id'] == 'son')['cfg']['sz'] == {'k': ['d', 'D', 'B'], 'need': 3, 'u': 'mm'}
    bad = [*CATS[:1], {**CATS[1], 'cfg': {'sz': {'k': ['d', 'd']}}}]
    assert 'tên không trùng' in chu.put('/api/v1/catalog/cats', bad, format='json').json()['message']


def test_excel_roundtrip(chu):  # noqa: F811
    chu.post('/api/v1/catalog/products', {**KEO, 'sz': [38.5, 68, 18, 24]}, format='json')
    exp = chu.post('/api/v1/imports/export/dm', {}, format='json').content
    wb0 = load_workbook(io.BytesIO(exp))
    ws = wb0['Bổ sung']  # NX-2: Kích thước ở trang Bổ sung, Kích thước riêng ở trang Loại
    head = [x.value for x in ws[1]]
    assert ws.cell(2, head.index('Kích thước') + 1).value == '38,5x68x18x24' and 'Kích thước riêng' in [x.value for x in wb0['Loại'][1]]
    assert up(chu, exp)['counts']['same'] == 1  # xuất ra nhập lại: không đổi

    def put(v):
        wb = load_workbook(io.BytesIO(exp))
        wb['Bổ sung'].cell(2, head.index('Kích thước') + 1).value = v
        buf = io.BytesIO()
        wb.save(buf)
        return up(chu, buf.getvalue())
    r = put('30*62*17')
    assert r['counts']['upd'] == 1 and r['rows'][0]['dkeys'] == ['Kích thước']
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    assert chu.get('/api/v1/catalog').json()['products'][0]['sz'] == [30, 62, 17]
    r = put('30xx62')
    assert r['counts'].get('err') == 1 and 'hai dấu x' in str(r['rows'][0])
