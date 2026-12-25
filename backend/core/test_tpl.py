"""GM-1 giỏ mẫu trên máy chủ: quyền, bỏ dòng hàng đã xoá, Xoá tất cả xoá giỏ mẫu, số phiên bản mảng tpl."""
from django.core.management import call_command

from catalog.models import Product
from catalog.tests import KEO, chu, user  # noqa: F401 (fixture)
from core.models import Tpl, Ver

L = [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'as': None}, {'pid': 'p-mat', 'vid': None, 'unit': 'cái', 'qty': 2}]


def put(c, tid, **kw):
    return c.put(f'/api/v1/pos/tpls/{tid}', {'name': 'Bộ keo', 'scope': 'chung', 'lines': L, **kw}, format='json')


def test_gm1_quyen_va_hang_da_xoa(chu):  # noqa: F811
    assert chu.post('/api/v1/catalog/products', KEO, format='json').status_code in (200, 201)
    lan = user('Lan', 'nv')
    assert put(chu, 't1').status_code == 200
    assert put(lan, 't2').status_code == 403  # nhân viên không tạo mẫu dùng chung
    assert put(lan, 't1', name='đổi').status_code == 403 and lan.delete('/api/v1/pos/tpls/t1').status_code == 403
    assert put(lan, 't3', scope='rieng').status_code == 200 and put(lan, 't4', scope='khach', cust='c1').status_code == 200
    assert put(user('Hoa', 'nv'), 't3', name='x').status_code == 403  # mẫu riêng của người khác
    assert put(chu, 't5', lines=[]).status_code == 400 and put(chu, 't5', lines=[{'pid': 'keo', 'qty': '1'}]).status_code == 400
    r = chu.get('/api/v1/pos/tpls').json()
    t1 = next(x for x in r if x['id'] == 't1')
    assert [x['pid'] for x in t1['lines']] == ['keo'] and t1['by'] == 'Chủ'  # dòng hàng không còn: bỏ
    hoa = user('Hoa2', 'nv').get('/api/v1/pos/tpls').json()
    assert {x['id'] for x in hoa} == {'t1', 't4'}  # mẫu riêng tôi của Lan: người khác không thấy
    v0 = Ver.objects.filter(pk='tpl').values_list('n', flat=True).first() or 0
    assert lan.post('/api/v1/pos/tpls/t1/used').status_code == 204 and Tpl.objects.get(pk='t1').used == 1
    assert (Ver.objects.filter(pk='tpl').values_list('n', flat=True).first() or 0) == v0  # đếm lần dùng: máy khác không cần tải lại
    Product.objects.filter(pk='keo').delete()
    assert chu.get('/api/v1/pos/tpls').json()[0]['lines'] == []


def test_gm1_xoa_tat_ca_xoa_gio_mau(chu):  # noqa: F811
    assert put(chu, 't1').status_code == 200
    call_command('resetdata', khong_sao_luu=True, xac_nhan='XOA TAT CA')
    assert Tpl.objects.count() == 1  # mức 1 giữ danh mục → giữ giỏ mẫu
    call_command('resetall', khong_sao_luu=True, xac_nhan='XOA TAT CA')
    assert Tpl.objects.count() == 0
