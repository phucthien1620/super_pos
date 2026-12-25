"""LCH-1 ("đồng ý" 2026-11-24): loại hay bán = số lần bán 90 ngày, nhiều trước; hàng một loại không có; nhân viên đọc được."""
from catalog.test_hh5 import bill, shop  # noqa: F401 (fixture)
from sales import hotv

L = lambda v: {'pid': 'ong', 'vid': v, 'unit': 'cây', 'qty': 1, 'total': 38000 if v == '21-1.6' else 52000}  # noqa: E731


def test_loai_hay_ban(shop):  # noqa: F811
    chu, lan = shop
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': 'ong', 'vid': '27-1.8', 'v': 10}]}, format='json')
    for i, v in enumerate(['21-1.6', '27-1.8', '27-1.8']):
        need = L(v)['total']
        assert chu.post('/api/v1/sales/invoices', bill(f'hv{i}', [L(v)], need), format='json').status_code == 201
    chu.post('/api/v1/sales/invoices', bill('hvk', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000}], 24000), format='json')
    hotv._C['at'] = -1e9
    r = lan.get('/api/v1/sales/hotv')
    assert r.status_code == 200 and r.json() == {'ong': ['27-1.8', '21-1.6']}
