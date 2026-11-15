"""LT-1C3 ("đồng ý LT-1"): dịch vụ trong danh mục bắt buộc Tiền công khách trả + Vốn công (dịch vụ gõ giá của hệ thống thì không) ·
"Công ngoài danh mục" (dòng ad của dịch vụ gõ giá): Chủ ghi vốn công lúc bán → có vốn; nhân viên / để trống → dòng thiếu vốn vào Bổ sung vốn,
mỗi lần một dòng; bổ sung xong tiền phải trả thợ ngoài = vốn vừa ghi."""
from django.test import override_settings

from catalog.models import Product
from catalog.test_hh5 import P, bill, shop  # noqa: F401 (fixture)
from catalog.test_hh5b import CL
from sales.models import Driver, InvoiceLine, Work

R = '/api/v1/reports/'


def test_lt1_quy_dinh_cong(shop):  # noqa: F811
    chu, lan = shop
    r = chu.post(P, {**CL, 'base': 0}, format='json')
    assert r.status_code == 400 and r.json()['details']['field'] == 'base'
    r = chu.post(P, {**CL, 'costFix': None, 'sv': {'vm': 'cd'}}, format='json')  # DV-12: vốn cố định cần vốn; theo thời gian thì không
    assert r.status_code == 400 and r.json()['details']['field'] == 'costFix'
    assert chu.post(P, CL, format='json').status_code == 201
    with override_settings(SEED_SVC=True):
        chu.get('/api/v1/catalog')  # tạo dịch vụ gõ giá của hệ thống (giá 0 vẫn được)
    assert Product.objects.get(pk='dv-khac').base == 0
    tho = Driver.objects.create(name='Thợ Bảy', kind='th')
    ad = lambda note, total, **k: {'pid': 'dv-khac', 'vid': None, 'unit': 'lần', 'qty': 1, 'total': total, 'note': note, 'ad': True, **k}  # noqa: E731
    w = lambda pay: {'': {'w': f'x:{tho.id}', 'pay': pay}}  # noqa: E731
    h1 = chu.post('/api/v1/sales/invoices', bill('a1', [ad('Đục tường', 150000, who=w(90000))], 150000), format='json').json()['no']
    h2 = lan.post('/api/v1/sales/invoices', bill('a2', [ad('Khoan bê tông', 80000, who=w(1))], 80000), format='json').json()['no']  # nhân viên ngoài
    h3 = chu.post('/api/v1/sales/invoices', bill('a3', [ad('Lắp giá', 60000)], 60000), format='json').json()['no']
    assert InvoiceLine.objects.get(inv__no=h1).cost == 90000  # Chủ ghi vốn công lúc bán
    assert InvoiceLine.objects.get(inv__no=h2).cost is None and InvoiceLine.objects.get(inv__no=h3).cost is None  # nhân viên / để trống
    rows = {x['k']: x for x in chu.get(R + 'sup').json()['rows']}
    k2 = f'L{InvoiceLine.objects.get(inv__no=h2).id}'
    assert {x['name'] for x in rows.values()} >= {'Công ngoài DM: Khoan bê tông', 'Công ngoài DM: Lắp giá'} and rows[k2]['nos'] == [h2]
    lai0 = chu.get(R + 'sales').json()['cards']['lai']
    chu.post(R + 'sup', {'rows': [{'k': k2, 'cost': 50000}]}, format='json')
    assert Work.objects.get(inv__no=h2).pay == 50000  # thợ ngoài: phải trả = vốn bổ sung
    assert chu.get(R + 'sales').json()['cards']['lai'] == lai0 + 80000 - 50000
