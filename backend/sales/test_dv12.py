"""DV-12 ("đồng ý DV-11, DV-12"): C1 dịch vụ định giá sẵn / gõ giá + thời gian chuẩn + cách tính vốn (chỉ Chủ / Người nhà) · C2 lương / giờ
(chỉ Chủ, mức chung) · C3/C4 vốn công chốt lúc bán = phút × lương / giờ người làm; nhân viên bán công gõ giá / ngoài danh mục → Bổ sung vốn
(Người nhà chốt được dòng công) · C6 phút sửa ở Sửa chữa → HĐ trả sửa tính theo thời gian."""
from catalog.models import Product
from catalog.test_hh5 import P, bill, shop  # noqa: F401 (fixture)
from catalog.tests import user
from core.models import User
from sales.models import InvoiceLine, Work

S = '/api/v1/sales/invoices'
SV = {'code': 'DV-', 'cat': 'son', 'units': [{'n': 'lần', 'f': 1}], 'saleUnit': 'lần', 'buyUnit': 'lần', 'svc': True}


def svc(c, id, base, **sv):
    return c.post(P, {**SV, 'id': id, 'code': 'DV-' + id, 'name': 'Công ' + id, 'base': base, 'sv': sv}, format='json')


def test_dv12(shop):  # noqa: F811
    chu, lan = shop
    nha = user('Hoa', 'nha')
    # C1 cách giá / cách tính vốn
    assert svc(chu, 'bon', 0, pm='fix', t=90).json()['details']['field'] == 'base'
    assert svc(chu, 'bon', 350000, pm='fix', t=90).status_code == 201
    assert svc(chu, 'cat', 20000, pm='go', t=10).status_code == 201
    assert Product.objects.get(pk='bon').sv == {'pm': 'fix', 't': 90, 'vm': 'tg'}
    r = svc(lan, 've', 50000, pm='fix', t=20, vm='cd')  # nhân viên: chờ duyệt, không đặt cách tính vốn
    assert r.status_code == 201 and Product.objects.get(pk='ve').st == 'cho' and Product.objects.get(pk='ve').sv['vm'] == 'tg'
    ps = {p['id']: p for p in lan.get('/api/v1/catalog').json()['products']}
    assert ps['bon']['sv'] == {'pm': 'fix', 't': 90}  # nhân viên không nhận cách tính vốn
    # C2 lương / giờ: chỉ Chủ
    lid = User.objects.get(name='Lan').id
    assert nha.put('/api/v1/auth/wage', {'all': 1}, format='json').status_code == 403
    assert chu.put('/api/v1/auth/wage', {'all': 0}, format='json').status_code == 400
    assert chu.put('/api/v1/auth/wage', {'all': 36000}, format='json').json() == {'all': 36000}
    assert chu.patch(f'/api/v1/auth/staff/{lid}', {'wage': 40000}, format='json').json()['wage'] == 40000
    assert 'wg' not in lan.get('/api/v1/sales/partners').json()['users'][0]
    us = {u['name']: u for u in nha.get('/api/v1/sales/partners').json()['users']}
    assert us['Lan']['wg'] == 40000 and us['Chủ']['wg'] == 36000
    # C4 vốn chốt lúc bán: phút × lương / giờ người làm
    ln = lambda pid, total, **w: {'pid': pid, 'vid': None, 'unit': 'lần', 'qty': 1, 'total': total, 'who': {'': {'w': f'u:{lid}', **w}}}  # noqa: E731
    h1 = lan.post(S, bill('d1', [ln('bon', 350000)], 350000), format='json').json()['no']  # thời gian chuẩn 90'
    assert InvoiceLine.objects.get(inv__no=h1).cost == 60000 and Work.objects.get(inv__no=h1).tm == 90
    h2 = chu.post(S, bill('d2', [ln('bon', 350000, tm=45, v=25000)], 350000), format='json').json()['no']  # Chủ sửa vốn
    assert InvoiceLine.objects.get(inv__no=h2).cost == 25000
    chu.patch(f'/api/v1/auth/staff/{lid}', {'wage': 80000}, format='json')
    assert InvoiceLine.objects.get(inv__no=h1).cost == 60000  # đổi lương: HĐ cũ giữ vốn đã chốt
    # nhân viên bán công gõ giá → Bổ sung vốn kèm thời gian + gợi ý; Người nhà chốt dòng công
    h3 = lan.post(S, bill('d3', [ln('cat', 30000, tm=15)], 30000), format='json').json()['no']
    l3 = InvoiceLine.objects.get(inv__no=h3)
    assert l3.cost is None
    row = next(x for x in nha.get('/api/v1/reports/sup').json()['rows'] if x['k'] == f'L{l3.id}')
    assert row['tm'] == 15 and row['whoName'] == 'Lan' and row['cur'] == 20000  # 15' × 80.000 / giờ
    assert nha.post('/api/v1/reports/sup', {'rows': [{'k': f'L{l3.id}', 'cost': 20000}]}, format='json').status_code == 200
    assert Work.objects.get(inv__no=h3).von == 20000
    assert nha.post('/api/v1/reports/sup', {'rows': [{'k': 'keo||lon', 'cost': 1}]}, format='json').status_code == 403  # vốn hàng: chỉ Chủ
    lai = chu.get('/api/v1/reports/sales').json()['cards']['lai']
    assert lai == (350000 - 60000) + (350000 - 25000) + (30000 - 20000)


def test_dv12_sc(shop):  # noqa: F811
    """C6: người sửa + phút sửa → HĐ trả sửa (nhân viên lập) tính vốn công theo thời gian."""
    chu, lan = shop
    lid = User.objects.get(name='Lan').id
    chu.patch(f'/api/v1/auth/staff/{lid}', {'wage': 60000}, format='json')
    T = '/api/v1/svc/sc'
    it = [{'name': 'Máy mài', 'kind': 'sc', 'tt': 'Cũ'}]
    no = chu.post(T, {'name': 'Anh Ba', 'phone': '0903 000 111', 'hen': '', 'items': it}, format='json').json()['no']
    st = lambda a, **k: chu.post(f'{T}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st('kiem'), st('bg', cong=100000, lk=[], amts=[])
    assert st('dong', who=f'u:{lid}', tm=30).json()['items'][0]['tm'] == 30
    assert st('sua', who=f'u:{lid}', tm=-1).status_code == 400
    assert st('xong').status_code == 200
    from catalog.services import free_svc
    free_svc()
    line = {'pid': 'dv-khac', 'vid': None, 'unit': 'lần', 'qty': 1, 'total': 100000, 'who': {'': {'w': f'u:{lid}', 'tm': 30}}}
    h = lan.post(S, {**bill('s1', [line], 100000), 'sc': {'no': no, 'items': [0], 'scans': {'0': 'q'}, 'recv': {'k': 'co', 'scan': no}}}, format='json')
    assert h.status_code == 201, h.json()
    assert InvoiceLine.objects.get(inv__no=h.json()['no']).cost == 30000
    # DV-11 báo cáo Dịch vụ: chỉ Chủ / Người nhà
    assert lan.get('/api/v1/reports/svc').status_code == 403
    r = chu.get('/api/v1/reports/svc').json()
    assert r['c1']['nhan'] == 1 and r['c1']['tra'] == 1 and r['c1']['giu'] == 0 and r['c1']['dt'] == 100000 and r['c1']['cp'] == 30000
    assert r['c1']['lai'] == 70000 and r['c1']['miss'] == 0 and r['c2']['dong'] == 100
    assert r['c3'][0] == {'k': 'Lan', 'n': 1, 'thu': 100000, 'von': 30000, 'out': None, 'late': None, 'in': True}
    x = chu.post('/api/v1/reports/xlsx', {'tab': 'svc'}, format='json')
    assert x.status_code == 200 and x['Content-Type'].startswith('application/vnd.openxml')
