"""HM-1C4 Bổ sung vốn ("đồng ý HM-1C4"): dòng HĐ thiếu vốn (mọi kỳ) gộp theo hàng + đơn vị, điền sẵn vốn hiện tại; lưu = dòng bổ sung
(HĐ không sửa, mỗi dòng một lần), báo cáo + sổ HĐ đọc vốn từ đó; chỉ Chủ lưu; trống = bỏ qua."""
from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from catalog.tests import user
from reports.test_r1 import inv
from sales.models import CostSup, InvoiceLine

R = '/api/v1/reports/'


def test_bo_sung_von(shop):  # noqa: F811
    chu, lan = shop
    nha = user('Hoa', 'nha')
    h1 = inv(chu, 's1', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'total': 48000}], 48000, {'cash': 48000})
    h2 = inv(chu, 's2', [{'pid': 'keo', 'vid': None, 'unit': 'thùng', 'qty': 1, 'total': 500000},
                         {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'qty': 1, 'total': 38000}], 538000, {'cash': 538000})
    InvoiceLine.objects.filter(product_id='keo').update(cost=None)  # bán lúc chưa có vốn
    assert chu.get(R + 'sales').json()['cards']['lai'] == 38000 - 30600
    m = {r['k']: r for r in chu.get(R + 'sup').json()['rows']}
    assert set(m) == {'keo||lon', 'keo||thùng'} and m['keo||lon']['n'] == 1 and m['keo||lon']['cur'] == 17300 and m['keo||thùng']['cur'] == 17300 * 24
    assert m['keo||thùng']['nos'] == [h2] and m['keo||lon']['rev'] == 48000
    assert lan.get(R + 'sup').status_code == 403
    assert nha.post(R + 'sup', {'rows': [{'k': 'keo||lon', 'cost': 18000}]}, format='json').status_code == 403  # chỉ Chủ lưu
    assert chu.post(R + 'sup', {'rows': [{'k': 'keo||lon', 'cost': None}]}, format='json').status_code == 400  # trống hết
    r = chu.post(R + 'sup', {'rows': [{'k': 'keo||lon', 'cost': 18000}, {'k': 'keo||thùng', 'cost': None}]}, format='json').json()
    assert r['n'] == 1 and [x['k'] for x in r['rows']] == ['keo||thùng']
    assert InvoiceLine.objects.get(inv__no=h1).cost is None and CostSup.objects.get(line__inv__no=h1).cost == 18000  # HĐ không sửa
    assert chu.get(R + 'sales').json()['cards']['lai'] == 38000 - 30600 + 48000 - 36000
    h = next(x for x in chu.get('/api/v1/sales/invoices').json()['invoices'] if x['no'] == h1)
    assert h['lines'][0]['c'] == 36000  # sổ HĐ (lãi HĐ) cũng đọc vốn bổ sung
    assert chu.post(R + 'sup', {'rows': [{'k': 'keo||lon', 'cost': 1}]}, format='json').status_code == 400  # mỗi dòng một lần
    chu.post(R + 'sup', {'rows': [{'k': 'keo||thùng', 'cost': 600000}]}, format='json')  # vốn > giá bán: vẫn lưu (lỗ)
    assert chu.get(R + 'sup').json()['rows'] == []
