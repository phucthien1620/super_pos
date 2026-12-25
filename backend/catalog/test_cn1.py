"""CN-1 cân nặng hàng ("đồng ý" 2026-12-01, wireframe can-nang.html): đơn vị chính kg = tịnh / 1 đơn vị chính, đơn vị phụ kgb = cân cả bì
(chỉ để chở), loại ov.kg; công tắc hiện tổng shop.kgShow chỉ Chủ / Người nhà. Không migration. Hàng mẫu chỉ là ví dụ."""
from catalog.models import Product
from catalog.test_loai import MK, front, shop  # noqa: F401 (fixture)
from catalog.tests import KEO, user

P = '/api/v1/catalog/products'
S = '/api/v1/catalog/settings/shop'


def test_can_nang_luu_va_kiem(shop):  # noqa: F811
    chu, _ = shop
    us = [{'n': 'lon', 'f': 1, 'kg': 1, 'kgb': 9}, {'n': 'thùng', 'f': 24, 'kgb': '30.8', 'kg': 5}]
    r = chu.put(f'{P}/keo', {**KEO, 'units': us}, format='json')
    assert r.status_code == 200, r.json()
    # đơn vị chính giữ kg, đơn vị phụ giữ kgb (khoá sai chỗ bị bỏ)
    assert front(chu, 'keo')['units'] == [{'n': 'lon', 'f': 1, 'kg': 1}, {'n': 'thùng', 'f': 24, 'kgb': 30.8}]
    bad = chu.put(f'{P}/keo', {**KEO, 'units': [{'n': 'lon', 'f': 1, 'kg': -1}, KEO['units'][1]]}, format='json')
    assert bad.status_code == 400 and 'Cân nặng lon' in bad.json()['message']
    assert chu.put(f'{P}/keo', {**KEO, 'units': [{'n': 'lon', 'f': 1, 'kg': 200000}, KEO['units'][1]]}, format='json').status_code == 400
    assert chu.put(f'{P}/keo', {**KEO, 'units': [{'n': 'lon', 'f': 1, 'kg': ''}, KEO['units'][1]]}, format='json').status_code == 200
    assert 'kg' not in Product.objects.get(pk='keo').units[0]  # trống = chưa có
    # loại: cân nặng tịnh riêng (ov.kg) + cân cả bì đơn vị riêng
    v = {**MK['variants'], 'ov': {**MK['variants']['ov'], '1mm': {'u': {'hộp': 20}, 'kg': 0.004}}}
    assert chu.put(f'{P}/mk', {**MK, 'variants': v}, format='json').status_code == 200
    assert front(chu, 'mk')['variants']['ov']['1mm']['kg'] == 0.004
    v['ov']['1mm']['kg'] = -2
    assert 'loại 1mm' in chu.put(f'{P}/mk', {**MK, 'variants': v}, format='json').json()['message']


def test_cong_tac_hien_can_nang(shop):  # noqa: F811
    chu, _ = shop
    lan = user('Lan', 'nv')
    s = chu.get('/api/v1/catalog').json()['shop']
    assert lan.put(S, {**s, 'kgShow': {'on': True}}, format='json').status_code == 403
    assert chu.put(S, {**s, 'kgShow': {'on': 'x'}}, format='json').status_code == 400
    assert chu.put(S, {**s, 'kgShow': {'on': True, 'pos': True, 'pg': False}}, format='json').status_code == 200
    assert chu.get('/api/v1/catalog').json()['shop']['kgShow'] == {'on': True, 'pos': True, 'pg': False}


def test_excel_can_nang(db):
    """Excel: cột Cân nặng tịnh (ĐV gốc) + Cân nặng riêng (dòng loại); - = xoá; nhập lại không mất cân cả bì đã gõ ở hồ sơ"""
    from imports.tests import ROWS, book, chu as _chu, up  # noqa: F401
    c = user('Chủ', 'chu')
    from catalog.tests import CATS
    c.put('/api/v1/catalog/cats', CATS, format='json')
    c.put('/api/v1/catalog/settings/attrDefs', [{'key': 'phi', 'label': 'Đường kính (Ø)', 'pre': 'Ø', 'values': []}], format='json')
    rows = [{**ROWS[0], 'Giá Thợ': None, 'Cân nặng tịnh': '0,25'}, {**ROWS[1], 'Giá Thợ': None}, {**ROWS[2], 'Cân nặng riêng': '0,04'}]
    r = up(c, book(c, 'dm', rows))
    assert r['counts']['err'] == 0, r['rows']
    c.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    p = Product.objects.get(code='BKN')
    assert p.units[0]['kg'] == 0.25
    assert Product.objects.get(code='CO-T').vars.get(key='21').ov['kg'] == 0.04
    p.units[1]['kgb'] = 2.8
    p.save(update_fields=['units'])
    r = up(c, book(c, 'dm', [{'Mã SP': 'BKN', 'Cân nặng tịnh': '-'}]))
    assert r['counts']['err'] == 0 and r['counts'].get('upd'), r
    c.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    p.refresh_from_db()
    assert 'kg' not in p.units[0] and p.units[1]['kgb'] == 2.8
