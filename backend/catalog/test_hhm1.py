"""HHM-1 B1: bước chuyển ghi mul cho đơn vị phụ đang trống giá (giá đang bán không đổi) · B2: máy chủ chặn bán đơn vị phụ giá 0."""
import importlib

from catalog.test_hh5 import shop  # noqa: F401 (fixture)

M = importlib.import_module('catalog.migrations.0024_hhm1_mul')


def test_mark():
    us = [{'n': 'lon', 'f': 1}, {'n': 'thùng', 'f': 24}, {'n': 'lốc', 'f': 6, 'fixed': 130000}, {'n': 'két', 'f': 12, 'disc': 5},
          {'n': 'bao', 'f': 10, 'gp': {'Sỉ': 90000}}, {'n': 'kg', 'f': 2, 'w': True}]
    assert M.mark(us) == 1 and us[1]['mul'] is True and all('mul' not in u for i, u in enumerate(us) if i != 1)
    assert M.mark(us) == 0  # chạy lại không đổi


def test_ban_don_vi_chua_co_gia(shop):  # noqa: F811
    chu, _ = shop
    keo = next(p for p in chu.get('/api/v1/catalog').json()['products'] if p['id'] == 'keo')
    chu.put('/api/v1/catalog/products/keo', {**keo, 'units': [{'n': keo['units'][0]['n'], 'f': 1}, {'n': 'thùng', 'f': 24}]}, format='json')
    r = chu.post('/api/v1/sales/invoices', {'uid': 'hhm1', 'cid': 'walk', 'group': 'Lẻ', 'lines': [{'pid': 'keo', 'vid': None, 'unit': 'thùng', 'qty': 1, 'total': 0}],
                                            'need': 0, 'pay': {'cash': 0}, 'discount': {'type': 'vnd', 'val': 0}}, format='json')
    assert r.status_code == 400 and 'chưa có giá' in r.json()['message']
