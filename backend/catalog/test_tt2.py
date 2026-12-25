"""TT-2 (DUYỆT WIREFRAME tt-2.html): gộp nhiều giá trị một lần, một giao dịch; một giá trị bị chặn → không gộp gì."""
from catalog.models import Product, Setting, Variant
from catalog.test_hh5 import P, shop  # noqa: F401
from catalog.tests import ONG

S = '/api/v1/catalog/settings/attrDefs'
U = '/api/v1/catalog/attrs/phi/merge'
PHI = {'key': 'phi', 'label': 'Đường kính', 'pre': 'Ø', 'values': ['21', '21.0', 'D21', '27']}


def _mk(chu, pid, code, vals):
    x = {**ONG, 'id': pid, 'code': code, 'name': 'Ống ' + code,
         'variants': {'attrs': [{'key': 'phi', 'label': 'Ø', 'values': vals}, ONG['variants']['attrs'][1]], 'price': {v + '-1.6': 1000 for v in vals}}}
    assert chu.post(P, x, format='json').status_code == 201


def test_gop_nhieu(shop):  # noqa: F811
    chu, _ = shop
    _mk(chu, 'a', 'A1', ['21.0', '27'])
    _mk(chu, 'b', 'B1', ['D21'])
    _mk(chu, 'c', 'C1', ['21.0', 'D21'])  # có cả 21.0 lẫn D21 nhưng không có 21 → gộp D21 sau 21.0 thì đụng
    assert chu.put(S, [PHI], format='json').status_code == 200
    r = chu.post(U, {'srcs': ['21.0', 'D21'], 'to': '21', 'backup': False}, format='json').json()
    assert r['code'] == 'in_use' and 'Ống C1' in r['message'], r
    # rollback cả lượt: 21.0 không bị gộp
    assert Variant.objects.filter(product_id='a', key='21.0-1.6').exists()
    assert '21.0' in next(a for a in Setting.objects.get(pk='attrDefs').value if a['key'] == 'phi')['values']
    Product.objects.filter(pk='c').delete()
    j = chu.post(U, {'srcs': ['21.0', 'D21', '21'], 'to': '21', 'backup': False}, format='json').json()  # đích lẫn trong danh sách → bỏ qua
    assert j['src'] == ['21.0', 'D21'] and j['products'] == 2 and j['vars'] == 2, j
    assert Variant.objects.filter(product_id='a', key='21-1.6').exists() and Variant.objects.filter(product_id='b', key='21-1.6').exists()
    d = next(a for a in Setting.objects.get(pk='attrDefs').value if a['key'] == 'phi')
    assert d['values'] == ['21', '27'] and 'D21' in d['alias']['21'] and '21.0' in d['alias']['21']
    assert chu.post(U, {'srcs': ['21'], 'to': '21'}, format='json').json()['code'] == 'invalid'
