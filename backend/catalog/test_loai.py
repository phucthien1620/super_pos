"""Lát V (DUYỆT WIREFRAME Hàng hoá · Loại hàng v2, 2026-10-17): phần riêng từng loại — hệ số quy đổi (0 = không dùng),
giá nhóm, bậc thang, cờ ảnh; máy chủ tính số lượng về đơn vị chính theo ĐÚNG loại khi bán / nhập / báo giá. Hàng mẫu chỉ là ví dụ."""
from decimal import Decimal

import pytest

from catalog.models import Product
from catalog.services import unit_f
from catalog.tests import CATS, KEO, user
from purchase.tests import draft, stock

OV8 = {'gp': {'Thợ': 17000}, 'tiers': {'Lẻ': {'cái': [{'min': 5, 'v': 17500, 't': 'đ'}]}}}
MK = {'id': 'mk', 'code': 'MK-SK', 'name': 'Mũi khoan Inox Senka', 'cat': 'son', 'units': [{'n': 'cái', 'f': 1}, {'n': 'hộp', 'f': 10, 'disc': 5}],
      'saleUnit': 'cái', 'buyUnit': 'cái', 'tiers': [{'min': 10, 'pct': 5}],
      'variants': {'attrs': [{'key': 'co', 'label': 'Cỡ', 'values': ['1mm', '8mm', '14mm']}], 'price': {'1mm': 5000, '8mm': 18000, '14mm': 45000},
                   'ov': {'1mm': {'u': {'hộp': 20}}, '14mm': {'u': {'hộp': 0}, 'img': True}, '8mm': OV8}}}
XM = {'id': 'xm', 'code': 'XM', 'name': 'Dây xích mạ', 'cat': 'son', 'units': [{'n': 'mét', 'f': 1}, {'n': 'kg', 'f': 0}], 'saleUnit': 'mét', 'buyUnit': 'kg',
      'variants': {'attrs': [{'key': 'co', 'label': 'Cỡ', 'values': ['3mm', '8mm']}], 'price': {'3mm': 12000, '8mm': 70000},
                   'ov': {'3mm': {'u': {'kg': 4.8}}, '8mm': {'u': {'kg': 0.6}}}}}


@pytest.fixture
def shop(db):
    chu = user('Chủ', 'chu')
    assert chu.put('/api/v1/catalog/cats', CATS, format='json').status_code == 200
    assert chu.put('/api/v1/catalog/settings/groups', [{'n': 'Thợ', 'k': 0.95}], format='json').status_code == 200
    for p in (KEO, MK, XM):
        r = chu.post('/api/v1/catalog/products', p, format='json')
        assert r.status_code == 201, r.json()
    sid = chu.post('/api/v1/purchase/suppliers', {'name': 'NCC thử', 'phone': '0900', 'term': 0, 'lim': 0}, format='json').data['id']
    return chu, sid


def front(c, pid):
    return next(p for p in c.get('/api/v1/catalog').json()['products'] if p['id'] == pid)


def test_ov_roundtrip_and_unit_factor(shop):
    chu, _ = shop
    v = front(chu, 'mk')['variants']
    assert v['ov'] == {'1mm': {'u': {'hộp': 20}}, '14mm': {'u': {'hộp': 0}, 'img': True}, '8mm': OV8}
    p = Product.objects.prefetch_related('vars').get(pk='mk')
    assert unit_f(p, '1mm', 'hộp') == 20 and unit_f(p, '8mm', 'hộp') == 10 and unit_f(p, '14mm', 'hộp') is None and unit_f(p, '14mm', 'cái') == 1
    x = Product.objects.prefetch_related('vars').get(pk='xm')
    assert unit_f(x, '3mm', 'kg') == Decimal('4.8') and unit_f(x, '8mm', 'kg') == Decimal('0.6')
    assert 'ov' not in (front(chu, 'keo').get('variants') or {}) and front(chu, 'keo')['ch'] == {}  # hàng có sẵn: không đổi
    assert front(chu, 'mk')['tiers'] == {'Lẻ': {'cái': [{'min': 10, 'v': 5, 't': '%'}]}}  # bậc kiểu cũ (% mọi nhóm) đổi sang nhóm × đơn vị


@pytest.mark.parametrize('bad, msg', [
    ({'units': XM['units'], 'variants': {**XM['variants'], 'ov': {'3mm': {'u': {'kg': 4.8}}}}}, 'Loại 8mm: chưa có hệ số đơn vị mua "kg"'),
    ({'variants': {**MK['variants'], 'ov': {'1mm': {'u': {'thùng': 5}}}}}, 'đơn vị riêng phải là đơn vị quy đổi đã khai'),
    ({'variants': {**MK['variants'], 'ov': {'1mm': {'gp': {'Sỉ': 4000}}}}}, 'nhóm giá phải có'),
    ({'variants': {**MK['variants'], 'ov': {'1mm': {'tiers': [{'min': 0, 'pct': 5}]}}}}, 'số lượng từ phải > 0'),
    ({'variants': {**MK['variants'], 'ov': {'1mm': {'tiers': {'Thợ': {'thùng': [{'min': 2, 'v': 5, 't': '%'}]}}}}}}, 'đơn vị "thùng" không có'),
    ({'variants': {**MK['variants'], 'ov': {'1mm': {'tiers': {'Lẻ': {'cái': [{'min': 2, 'v': 120, 't': '%'}]}}}}}}, '% giảm từ trên 0 tới dưới 100'),
    ({'variants': {**MK['variants'], 'ov': {'1mm': {'gx': ['Sỉ']}}}}, 'nhóm riêng phải là nhóm giá đã có'),
    ({'variants': {**MK['variants'], 'ov': {'1mm': {'ugp': {'cái': {'Lẻ': 4000}}}}}}, 'giá lẻ đơn vị chính sửa ở ô giá lẻ'),
    ({'variants': {**MK['variants'], 'ov': {'1mm': {'cm': 'x'}}}}, 'cách tính vốn'),
    ({'variants': {**MK['variants'], 'price': {**MK['variants']['price'], '8mm': 0}}}, 'Loại 8mm: thiếu giá lẻ'),
    ({'ch': {'xyz': False}}, 'Bộ chung / riêng không hợp lệ'),
    ({'variants': {**MK['variants'], 'ov': {'1mm': {'x': 1}}}}, 'phần riêng không hợp lệ'),
    ({'variants': None, 'base': 5000, 'units': [{'n': 'cái', 'f': 1}, {'n': 'hộp', 'f': 0}]}, 'chỉ dùng cho hàng nhiều loại'),
])
def test_ov_validation(shop, bad, msg):
    chu, _ = shop
    src = XM if 'kg' in str(bad.get('units', '')) else MK
    r = chu.put(f'/api/v1/catalog/products/{src["id"]}', {**src, **bad}, format='json')
    assert r.status_code == 400 and msg in r.json()['message'], r.json()


def test_sale_uses_variant_factor(shop):
    chu, sid = shop
    ln = lambda vid, unit, qty, total: {'pid': 'mk', 'vid': vid, 'unit': unit, 'qty': qty, 'total': total}  # noqa: E731
    pn = draft('n1', sid, [{'pid': 'mk', 'vid': k, 'unit': 'cái', 'qty': 100, 'price': 3000, 'dT': '%', 'dV': 0, 'upd': False} for k in ('1mm', '8mm', '14mm')])
    assert chu.post('/api/v1/purchase/receipts', pn, format='json').status_code == 201
    body = {'uid': 's1', 'cid': None, 'group': 'Lẻ', 'lines': [ln('1mm', 'hộp', 1, 95000), ln('8mm', 'hộp', 1, 171000)], 'need': 266000,
            'pay': {'cash': 266000}, 'discount': {'type': 'vnd', 'val': 0}}
    assert chu.post('/api/v1/sales/invoices', body, format='json').status_code == 201
    assert stock('mk', '1mm') == 80 and stock('mk', '8mm') == 90  # hộp 1mm = 20 cái, hộp 8mm = 10 cái (chung)
    bad = {**body, 'uid': 's2', 'lines': [ln('14mm', 'hộp', 1, 450000)], 'need': 450000, 'pay': {'cash': 450000}}
    r = chu.post('/api/v1/sales/invoices', bad, format='json')
    assert r.status_code == 400 and 'loại này không dùng' in r.json()['message']  # 14mm chỉ bán cái


def test_purchase_kg_to_metre_per_variant(shop):
    chu, sid = shop
    lines = [{'pid': 'xm', 'vid': '3mm', 'unit': 'kg', 'qty': 10, 'price': 55000, 'dT': '%', 'dV': 0, 'upd': False},
             {'pid': 'xm', 'vid': '8mm', 'unit': 'kg', 'qty': 10, 'price': 40000, 'dT': '%', 'dV': 0, 'upd': False}]
    assert chu.post('/api/v1/purchase/receipts', draft('n2', sid, lines), format='json').status_code == 201
    assert stock('xm', '3mm') == 48 and stock('xm', '8mm') == 6  # 10 kg × 4,8 m · 10 kg × 0,6 m


def test_ho_so_v3_rieng_tung_loai(shop):
    """Hồ sơ v3: phần riêng mới của loại (tên phụ, thông số, kệ, vốn, nhóm riêng, không áp nhóm chung, giá ĐV × nhóm, bậc theo nhóm × ĐV, không bậc)
    + bộ chung / riêng: bỏ tick đơn vị → mỗi loại tự đặt hệ số (thiếu hệ số ĐV mua thì chặn)."""
    chu, _ = shop
    ov = {'1mm': {'alias': 'mũi 1 ly', 'spec': '-', 'shelf': 'C9', 'cm': 'cd', 'gx': ['Thợ'], 'gp': {'Thợ': 0}, 'ugp': {'hộp': {'Lẻ': 90000, 'Thợ': 0}},
                  'tiers': {'Thợ': {'hộp': [{'min': 3, 'v': 85000, 't': 'đ'}], 'cái': [{'min': 50, 'v': 4, 't': '%'}]}}},
          '14mm': {'tiers': {}}}
    body = {**MK, 'gp': {'Thợ': {'pct': 5}}, 'ch': {'alias': False, 'spec': True}, 'variants': {**MK['variants'], 'ov': ov}}
    r = chu.put('/api/v1/catalog/products/mk', body, format='json')
    assert r.status_code == 200, r.json()
    f = front(chu, 'mk')
    assert f['ch'] == {'alias': False}  # chỉ lưu trường bỏ tick
    assert f['variants']['ov']['1mm'] == {'alias': 'mũi 1 ly', 'spec': '', 'shelf': 'C9', 'cm': 'cd', 'gx': ['Thợ'], 'gp': {'Thợ': 0},
                                          'ugp': {'hộp': {'Lẻ': 90000, 'Thợ': 0}}, 'tiers': ov['1mm']['tiers']}
    assert f['variants']['ov']['14mm'] == {'tiers': {}}  # có khoá, rỗng = riêng không bậc
    # bỏ tick chung đơn vị (Hồ sơ v3 U-1): loại tự có đơn vị phụ riêng; loại chưa khai đơn vị thì chỉ có đơn vị chính
    own = {**MK, 'ch': {'u': False}, 'variants': {**MK['variants'], 'ov': {'1mm': {'us': [{'n': 'hộp', 'f': 20}]}}}}
    r = chu.put('/api/v1/catalog/products/mk', own, format='json')
    assert r.status_code == 200, r.json()
    p = Product.objects.prefetch_related('vars').get(pk='mk')
    assert unit_f(p, '1mm', 'hộp') == 20 and unit_f(p, '8mm', 'hộp') is None


def test_migration_doi_bac_cu():
    from importlib import import_module
    conv = import_module('catalog.migrations.0007_ho_so_v3').conv
    old = [{'min': 10, 'pct': 5}, {'min': 20, 'price': {'Thợ': 9000}}]
    assert conv(old, ['Thợ'], 'cây') == {'Lẻ': {'cây': [{'min': 10, 'v': 5, 't': '%'}]},
                                         'Thợ': {'cây': [{'min': 10, 'v': 5, 't': '%'}, {'min': 20, 'v': 9000, 't': 'đ'}]}}
    assert conv({'Lẻ': {}}, [], 'cây') == {'Lẻ': {}} and conv([], [], 'cây') == {}


def test_don_vi_rieng_tung_loai(shop):
    """Hồ sơ v3 · U-1…U-4: bỏ tick chung đơn vị → mỗi loại có đơn vị phụ riêng (tên, hệ số, % giảm) + bán / mua mặc định riêng;
    đơn vị chính vẫn chung. Bán / nhập theo đơn vị riêng tính đúng về đơn vị chính."""
    chu, sid = shop
    ov = {'3mm': {'us': [{'n': 'kg', 'f': 4.8}, {'n': 'cuộn', 'f': 50, 'disc': 5}], 'bu': 'kg', 'su': 'cuộn'},
          '8mm': {'us': [{'n': 'bao', 'f': 25}], 'bu': 'bao'}}
    body = {**XM, 'units': [{'n': 'mét', 'f': 1}], 'buyUnit': 'mét', 'ch': {'u': False}, 'variants': {**XM['variants'], 'ov': ov}}
    r = chu.put('/api/v1/catalog/products/xm', body, format='json')
    assert r.status_code == 200, r.json()
    assert front(chu, 'xm')['variants']['ov'] == ov
    x = Product.objects.prefetch_related('vars').get(pk='xm')
    assert unit_f(x, '3mm', 'cuộn') == 50 and unit_f(x, '8mm', 'bao') == 25 and unit_f(x, '8mm', 'kg') is None and unit_f(x, '3mm', 'mét') == 1
    lines = [{'pid': 'xm', 'vid': '3mm', 'unit': 'kg', 'qty': 10, 'price': 55000, 'dT': '%', 'dV': 0, 'upd': False},
             {'pid': 'xm', 'vid': '8mm', 'unit': 'bao', 'qty': 2, 'price': 900000, 'dT': '%', 'dV': 0, 'upd': False}]
    assert chu.post('/api/v1/purchase/receipts', draft('n3', sid, lines), format='json').status_code == 201
    assert stock('xm', '3mm') == 48 and stock('xm', '8mm') == 50  # 10 kg × 4,8 m · 2 bao × 25 m
    sale = {'uid': 's3', 'cid': None, 'group': 'Lẻ', 'lines': [{'pid': 'xm', 'vid': '3mm', 'unit': 'cuộn', 'qty': 0.5, 'total': 285000}], 'need': 285000,
            'pay': {'cash': 285000}, 'discount': {'type': 'vnd', 'val': 0}}
    assert chu.post('/api/v1/sales/invoices', sale, format='json').status_code == 201
    assert stock('xm', '3mm') == 23  # nửa cuộn 50 m = 25 m
    bad = {**sale, 'uid': 's4', 'lines': [{'pid': 'xm', 'vid': '8mm', 'unit': 'kg', 'qty': 1, 'total': 70000}], 'need': 70000, 'pay': {'cash': 70000}}
    r = chu.post('/api/v1/sales/invoices', bad, format='json')
    assert r.status_code == 400 and 'đơn vị "kg"' in r.json()['message']  # 8mm không có kg


@pytest.mark.parametrize('ov, msg', [
    ({'3mm': {'us': [{'n': 'kg', 'f': 4.8}, {'n': 'kg', 'f': 2}], 'bu': 'kg'}}, 'tên đơn vị riêng trống hoặc trùng'),
    ({'3mm': {'us': [{'n': 'mét', 'f': 2}]}}, 'tên đơn vị riêng trống hoặc trùng'),
    ({'3mm': {'us': [{'n': 'kg', 'f': 4.8}], 'bu': 'bao'}}, 'đơn vị mua mặc định "bao" không có'),
    ({'3mm': {'us': [{'n': 'kg', 'f': 0}], 'bu': 'kg'}}, 'Loại 3mm: chưa có hệ số đơn vị mua "kg"'),
    ({'3mm': {'us': [{'n': 'kg', 'f': 4.8, 'disc': 100}]}}, 'phải dưới 100'),
])
def test_don_vi_rieng_kiem(shop, ov, msg):
    chu, _ = shop
    body = {**XM, 'units': [{'n': 'mét', 'f': 1}], 'buyUnit': 'mét', 'ch': {'u': False}, 'variants': {**XM['variants'], 'ov': ov}}
    r = chu.put('/api/v1/catalog/products/xm', body, format='json')
    assert r.status_code == 400 and msg in r.json()['message'], r.json()
