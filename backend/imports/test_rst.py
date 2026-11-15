"""RST · C5 ("đồng ý RSTC1…C6", 2026-11-10): cột Ảnh (hàng, trang Bổ sung) / Ảnh loại (trang Loại) trong file danh mục.
Xuất ghi mã ảnh · nhập lại sau xoá sạch danh mục gắn lại ảnh · ô trống = giữ · mã sai dạng / không còn file / của hàng khác → lỗi dòng."""
import io

from django.core.management import call_command
from openpyxl import load_workbook

from catalog.models import Product
from catalog.tests import CATS
from imports.tests import chu, put, saved, up  # noqa: F401 — fixture chu

KA, KB, KC = 'a' * 20, 'b' * 20, 'c' * 20
ONG = {'id': 'ong', 'code': 'PVC-BM', 'name': 'Ống PVC Bình Minh', 'cat': 'dn-ong', 'base': 0, 'alias': '', 'spec': '', 'brand': '',
       'warranty': 'Không', 'gp': {}, 'floor': 0, 'units': [{'n': 'cây', 'f': 1}], 'saleUnit': 'cây', 'buyUnit': 'cây',
       'variants': {'attrs': [{'key': 'phi', 'label': 'Đường kính (Ø)', 'pre': 'Ø', 'values': ['21', '27']}],
                    'price': {'21': 38000, '27': 52000}, 'stock': {'21': 0, '27': 0}}}


def _files(tmp_path, settings, *ks):
    settings.MEDIA_ROOT = str(tmp_path)
    (tmp_path / 'sp').mkdir(exist_ok=True)
    for k in ks:
        (tmp_path / 'sp' / f'{k}-800.webp').write_bytes(b'x')


def test_imgs_roundtrip_after_resetall(chu, tmp_path, settings):  # noqa: F811
    _files(tmp_path, settings, KA, KB, KC)
    assert chu.post('/api/v1/catalog/products', ONG, format='json').status_code in (200, 201)
    Product.objects.filter(pk='ong').update(imgs=[{'k': KA, 'v': ''}, {'k': KB, 'v': ''}, {'k': KC, 'v': '27'}])
    exp = chu.post('/api/v1/imports/export/dm', {}, format='json').content
    wb = load_workbook(io.BytesIO(exp))
    assert [c.value for c in wb['Bổ sung'][1]][-1] == 'Ảnh' and 'Ảnh loại' in [c.value for c in wb['Loại'][1]]
    assert up(chu, exp)['counts']['same'] == 2  # xuất ra nhập lại y nguyên: ảnh không đổi
    call_command('resetall', khong_sao_luu=True, xac_nhan='XOA TAT CA')  # giữ file ảnh hàng
    chu.put('/api/v1/catalog/cats', CATS, format='json')
    r = up(chu, exp)
    assert r['counts']['new'] == 2, [x.get('err') for x in r['rows']]
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    p = Product.objects.get(code='PVC-BM')
    assert p.imgs == [{'k': KA, 'v': ''}, {'k': KB, 'v': ''}, {'k': KC, 'v': '27'}]


def test_imgs_cell_rules(chu, tmp_path, settings):  # noqa: F811
    _files(tmp_path, settings, KA, KB)
    chu.post('/api/v1/catalog/products', ONG, format='json')
    chu.post('/api/v1/catalog/products', {**ONG, 'id': 'ong2', 'code': 'PVC-2', 'name': 'Ống khác'}, format='json')
    Product.objects.filter(pk='ong').update(imgs=[{'k': KA, 'v': ''}])
    Product.objects.filter(pk='ong2').update(imgs=[{'k': KB, 'v': ''}])
    exp = chu.post('/api/v1/imports/export/dm', {}, format='json').content

    def err(v, sheet='Bổ sung', head='Ảnh'):
        wb = load_workbook(io.BytesIO(exp))
        put(wb, sheet, head, 'PVC-BM', v)
        r = up(chu, saved(wb))
        return next((x['err']['m'] for x in r['rows'] if x.get('err')), ''), r
    assert 'sai dạng' in err('http://x.vn/a.jpg')[0]
    assert 'không còn trên máy chủ' in err('d' * 20)[0]
    assert 'đang là ảnh của hàng ong2' in err(KB)[0]
    assert 'Tối đa 3' in err(', '.join([KA] * 4))[0]
    m, r = err(None)  # ô trống = giữ ảnh đang có
    assert not m and r['counts']['same'] == 4
    m, r = err('-')  # - = bỏ hết ảnh của hàng
    assert not m and any('Ảnh' in (x.get('dkeys') or []) for x in r['rows'])
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    assert Product.objects.get(pk='ong').imgs == []
