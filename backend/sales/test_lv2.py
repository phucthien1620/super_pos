"""LV-2 mẫu chung món ngoài danh mục ("DUYỆT WIREFRAME LV-2" bản 3 + "đồng ý" 2026-11-19): vốn gõ (Chủ / Người nhà; nhân viên bị bỏ qua) ·
bán tự thêm / cập nhật (trùng không dấu) · thêm / sửa / xoá chỉ Chủ / Người nhà, bill cũ giữ tên · nhân viên không thấy vốn · giá khách mua lần trước."""
from sales.free import fkey
from sales.models import FreeItem, InvoiceLine
from sales.test_lv import go
from catalog.test_hh5 import bill, shop  # noqa: F401 (fixture)

S, F = '/api/v1/sales/invoices', '/api/v1/sales/free'


def test_fkey():
    assert fkey('  Dây  RÚT nhỏ ') == fkey('day rut nho') == 'day rut nho'
    assert fkey('Đầu nối') == 'dau noi' and fkey('   ') == ''


def test_von_go_tu_them_sua_xoa(shop):  # noqa: F811
    chu, lan = shop
    assert chu.post(S, bill('a', [go('Dây rút nhỏ', 6000, 3, cost=1500)], 6000), format='json').status_code == 201
    assert InvoiceLine.objects.get(inv__uid='a').cost == 1500  # Chủ gõ vốn / cái
    rb = lan.post(S, bill('b', [go('day rut NHO', 2000, 1, cost=10)], 2000), format='json')
    assert rb.status_code == 201, rb.json()
    assert InvoiceLine.objects.get(inv__uid='b').cost == 1400  # nhân viên gửi vốn → bỏ qua, 70%
    r = FreeItem.objects.get()
    assert (r.name, r.n, r.price, r.cost, r.w) == ('Dây rút nhỏ', 2, 2000, 1500, ['go'])  # trùng không dấu → cập nhật; vốn giữ số Chủ gõ
    chu.post(S, bill('c', [go('', 1000)], 1000), format='json')
    assert FreeItem.objects.count() == 1  # trống tên không vào danh sách
    # nhân viên: xem tên + giá, không vốn, không thêm / sửa / xoá
    x = lan.get(F).json()
    assert x['total'] == 1 and 'cost' not in x['rows'][0] and x['rows'][0]['price'] == 2000
    assert lan.post(F, {'name': 'Ốc', 'price': 500}, format='json').status_code == 403
    assert lan.put(f'{F}/{r.id}', {'name': 'X', 'price': 1}, format='json').status_code == 403
    assert lan.delete(f'{F}/{r.id}').status_code == 403
    # Chủ thêm / trùng / sửa / xoá / hoàn tác
    a = chu.post(F, {'name': 'Ốc vít lẻ', 'unit': 'con', 'price': 500, 'cost': 300}, format='json')
    assert a.status_code == 201 and a.json()['cost'] == 300 and a.json()['n'] == 0
    d = chu.post(F, {'name': 'oc vit le', 'price': 1}, format='json')
    assert d.status_code == 409 and d.json()['details']['id'] == a.json()['id']
    assert chu.put(f'{F}/{a.json()["id"]}', {'name': 'DÂY rút nhỏ', 'price': 1}, format='json').status_code == 409
    e = chu.put(f'{F}/{r.id}', {'name': 'Dây rút loại nhỏ', 'unit': 'sợi', 'price': 2500, 'cost': ''}, format='json').json()
    assert e['name'] == 'Dây rút loại nhỏ' and e['cost'] is None and e['n'] == 2
    assert InvoiceLine.objects.get(inv__uid='a').note == 'Dây rút nhỏ'  # bill cũ giữ tên
    o = chu.delete(f'{F}/{r.id}').json()
    assert not FreeItem.objects.filter(pk=r.id).exists() and InvoiceLine.objects.filter(inv__uid='a').exists()
    u = chu.post(F, o, format='json').json()  # Hoàn tác
    assert u['n'] == 2 and u['at'] == o['at'] and u['name'] == 'Dây rút loại nhỏ'
    # tìm / lọc nơi dùng
    assert [x['name'] for x in chu.get(F, {'q': 'VIT'}).json()['rows']] == ['Ốc vít lẻ']
    assert chu.get(F, {'w': 'lk'}).json()['rows'] == [] and chu.get(F, {'w': 'lk', 'q': 'vit'}).json()['wn'] == 1


def test_khach_mua_lan_truoc(shop):  # noqa: F811
    chu, _ = shop
    from sales.tests import TUNG
    chu.post('/api/v1/sales/customers', TUNG, format='json')
    for i, p in enumerate((1500, 2000, 2500, 3000)):
        b = {**bill(f'h{i}', [go('Dây rút nhỏ', p * 2, 2)], p * 2), 'cid': TUNG['id']}
        rh = chu.post(S, b, format='json')
        assert rh.status_code == 201, rh.json()
    chu.post(S, bill('w', [go('dây rút nhỏ', 4000)], 4000), format='json')  # khách khác
    h = chu.get(f'{F}/hist', {'cid': TUNG['id'], 'name': 'DAY RUT NHO'}).json()
    assert [x['price'] for x in h['rows']] == [3000, 2500, 2000] and h['last']['price'] == 4000
    assert chu.get(f'{F}/hist', {'cid': TUNG['id'], 'name': 'khác'}).json()['rows'] == []


def test_nap_tu_bill_cu(shop):  # noqa: F811
    import importlib

    from django.apps import apps
    chu, _ = shop
    for i, (n, t) in enumerate((('Keo dán', 5000), ('KEO DAN', 6000), ('', 1000))):
        chu.post(S, bill(f's{i}', [go(n, t)], t), format='json')
    FreeItem.objects.all().delete()
    importlib.import_module('sales.migrations.0025_lv2_free').seed(apps, None)
    r = FreeItem.objects.get()
    assert (r.name, r.n, r.price, r.w) == ('Keo dán', 2, 6000, ['go'])  # gộp không dấu, giá lần gần nhất, tên trống bỏ qua
