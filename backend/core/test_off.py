"""OFF-1 Đợt 1: bật / gỡ máy chỉ Chủ, mã khác mọi PIN, bản sao không lộ vốn kể cả khi Chủ đăng nhập, lấy phần đổi."""
import hashlib
import json

import pytest

from catalog.tests import user
from core.models import OffCfg, OffMay
from sales.tests import bill, keo, shop  # noqa: F401

U, CODE = '/api/v1/off/', '730518'


def on(chu, may='m1', name='PC quầy'):
    assert chu.put(U + 'cfg', {'code': CODE, 'on': True}, format='json').status_code == 200
    return chu.post(U + 'mays', {'may': may, 'name': name}, format='json').json()


def snap(c, key, **q):
    return c.get(U + 'snap', q, HTTP_X_OFF_KEY=key)


def keys(o):
    if isinstance(o, dict):
        for k, v in o.items():
            yield k, v
            yield from keys(v)
    elif isinstance(o, list):
        for x in o:
            yield from keys(x)


def test_quyen_ma(shop):  # noqa: F811
    chu, lan = shop
    nha = user('Cô Hoa', 'nha')
    for c in (lan, nha):
        assert c.get(U + 'cfg').status_code == 403 and c.put(U + 'cfg', {'on': True}, format='json').status_code == 403
        assert c.post(U + 'mays', {'may': 'x', 'name': 'x'}, format='json').status_code == 403
        assert c.patch(U + 'mays/1', {'name': 'x'}, format='json').status_code == 403 and c.delete(U + 'mays/1').status_code == 403
    r = chu.get(U + 'cfg').json()
    assert r['on'] is False and r['code'] is False  # mặc định tắt
    assert chu.put(U + 'cfg', {'on': True}, format='json').json()['code'] == 'need_code'
    for bad in ('123456', '111111', '12', 'abcdef'):
        assert chu.put(U + 'cfg', {'code': bad}, format='json').json()['code'] == 'weak_code'
    u = lan.handler._force_user
    u.set_pin('846201')
    u.save()
    assert chu.put(U + 'cfg', {'code': '846201'}, format='json').json()['code'] == 'code_is_pin'
    on(chu)
    c = OffCfg.objects.get()
    assert CODE not in (c.code + c.salt) and c.code == hashlib.pbkdf2_hmac('sha256', CODE.encode(), bytes.fromhex(c.salt), 300_000).hex()
    r = lan.post('/api/v1/auth/pin/change', {'old': '846201', 'new': CODE}, format='json')  # chiều ngược lại: PIN mới trùng mã
    assert r.status_code == 400 and 'mã mất kết nối' in r.json()['message']
    assert 'h' not in chu.get(U + 'cfg').json() and c.code not in chu.get(U + 'cfg').content.decode()


def test_may(shop):  # noqa: F811
    chu, lan = shop
    a, b = on(chu), on(chu, 'm2', 'ĐT Lan')
    assert (a['no'], b['no']) == (1, 2) and OffMay.objects.get(no=1).key != a['key']
    assert snap(lan, a['key'], pend=3).status_code == 200
    assert chu.get(U + 'cfg').json()['mays'][0]['pend'] == 3
    assert snap(lan, '').json()['code'] == snap(lan, 'sai').json()['code'] == 'off_gone'
    a2 = on(chu)  # bật lại cùng máy: khoá mới, giữ số
    assert a2['no'] == 1 and snap(lan, a['key']).status_code == 403 and snap(lan, a2['key']).status_code == 200
    chu.patch(U + f"mays/{b['id']}", {'name': 'ĐT chị Lan'}, format='json')
    assert snap(lan, b['key']).json()['may']['name'] == 'ĐT chị Lan'
    assert len(chu.delete(U + f"mays/{b['id']}").json()['mays']) == 1
    assert snap(lan, b['key']).json()['code'] == 'off_gone'
    assert on(chu, 'm2', 'x')['no'] == 3  # số máy không dùng lại
    chu.put(U + 'cfg', {'on': False}, format='json')
    assert snap(lan, a2['key']).json()['code'] == 'off_off'
    lan.handler._force_user.soan = True
    assert snap(lan, a2['key']).status_code == 403  # chỉ soạn đơn không lấy được giá


def test_khong_lo_von(shop):  # noqa: F811
    """Chủ đăng nhập vẫn chỉ nhận bản mức nhân viên: dò cả cây, rồi dò luôn con số vốn."""
    chu, lan = shop
    chu.put('/api/v1/catalog/settings/shop', {**chu.get('/api/v1/catalog').json()['shop'], 'cc': {'map': 'ABCDEFGHIK', 'nv': True}}, format='json')
    assert lan.post('/api/v1/sales/invoices', bill('o1', [keo(1, 24000)], 24000, {'cash': 24000}), format='json').status_code == 201
    k = on(chu)['key']
    full = chu.get('/api/v1/catalog').json()
    von = {v for p in full['products'] for v in [p.get('costFix'), *((p.get('variants') or {}).get('cost') or {}).values()] if v}
    assert von  # dữ liệu mẫu có vốn, không thì test vô nghĩa
    r = snap(chu, k).json()
    cấm = {'cost', 'costFix', 'costCode', 'costAt', 'costR', 'lastR', 'quoteR', 'lastNcc', 'quoteNcc', 'cA', 'tA', 'pAt', 'cc', 'gopct', 'vm', 'sup', 'adjs', 'wage', 'ud'}
    assert [(a, b) for a, b in keys(r) if a in cấm and b] == []
    assert all(not set(x) & {'c'} for c in r['cs'] for rows in (c.get('pm') or {}).values() for x in rows)
    txt = json.dumps([r['ps'], r['base'], r['cs']])
    assert not [v for v in von if f': {v}' in txt or f': {v}.' in txt]
    assert r['cs'][0]['pm'] and next(p for p in r['ps'] if p['id'] == 'keo')['base']
    son = next(p for p in r['ps'] if p['id'] == 'son5')
    assert son['variants']['price'] == {'5L': 500000}
    assert snap(lan, k).json()['ps'] == r['ps']


def test_phan_doi(shop):  # noqa: F811
    chu, lan = shop
    k = on(chu)['key']
    a = snap(lan, k).json()
    assert a['full'] and len(a['ps']) == a['n'] and a['people'] and 'products' not in a['base']
    q = {'since': a['at'], 'gen': a['gen'], 'n': a['n']}
    b = snap(lan, k, **q).json()
    assert not b['full'] and b['ps'] == [] and {x: v for x, v in b['base'].items()} == a['base']
    lan.post('/api/v1/sales/invoices', bill('o2', [keo(2, 48000)], 48000, {'cash': 48000}), format='json')
    b = snap(lan, k, **q).json()
    assert [(p['id'], p['stock']) for p in b['ps']] == [('keo', 48)]
    assert snap(lan, k, **{**q, 'n': a['n'] + 1}).json()['full'] and snap(lan, k, **{**q, 'gen': 'x'}).json()['full'] and snap(lan, k, **{**q, 'since': 'x'}).json()['full']


@pytest.mark.parametrize('all_', [False, True])
def test_xoa_lam_lai_doi_the_he(shop, all_):  # noqa: F811
    from core.management.commands.resetdata import reset
    chu, _ = shop
    k = on(chu)['key']
    g = snap(chu, k).json()['gen']
    reset(all_)
    assert snap(chu, k).json()['gen'] != g and OffMay.objects.count() == 1


def test_von_chi_dinh(shop):  # noqa: F811
    """OFF-2: chỉ máy Chủ chỉ định có gói vốn, gói đã khoá với mọi người đăng nhập, mở đúng bằng mật khẩu."""
    from base64 import b64decode

    from cryptography.exceptions import InvalidTag
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    chu, lan = shop
    a, b = on(chu), on(chu, 'm2', 'ĐT Lan')
    assert chu.patch(U + f"mays/{a['id']}", {'von': True}, format='json').json()['code'] == 'need_vpw'
    for bad in ('', '730518', '0901234567', 'matkhaudai', 'a1a1a1a1a1a1'):
        assert chu.put(U + 'cfg', {'vpw': bad}, format='json').json()['code'] == 'weak_code'
    pw = 'Giá vốn 2026'
    r = chu.put(U + 'cfg', {'vpw': pw}, format='json')
    c = OffCfg.objects.get()
    assert r.json()['vk'] is True and c.vk not in r.content.decode() and pw not in c.vk
    assert snap(chu, a['key']).json()['von'] is None  # có mật khẩu mà chưa chỉ định máy
    assert lan.patch(U + f"mays/{a['id']}", {'von': True}, format='json').status_code == 403
    r = chu.patch(U + f"mays/{a['id']}", {'von': True}, format='json').json()
    assert [(m['no'], m['von'], m['name']) for m in r['mays']] == [(1, True, 'PC quầy'), (2, False, 'ĐT Lan')]
    assert snap(chu, b['key']).json()['von'] is None
    res = snap(lan, a['key'])
    v = res.json()['von']
    assert c.vk not in res.content.decode()
    mo = lambda p: json.loads(AESGCM(hashlib.pbkdf2_hmac('sha256', p.encode(), bytes.fromhex(v['salt']), v['it'])).decrypt(bytes.fromhex(v['iv']), b64decode(v['ct']), None))  # noqa: E731
    full = {p['id']: p for p in chu.get('/api/v1/catalog').json()['products']}
    d = mo(pw)
    assert d['ps']['keo'] == [full['keo']['costFix']]
    assert d['ps']['son5'][1] == full['son5']['variants']['cost']
    with pytest.raises(InvalidTag):
        mo('Giá vốn 2027')
    assert snap(lan, a['key'], vh=v['h']).json()['von'] == {'h': v['h']}  # không đổi thì không gửi lại
    from catalog.models import Product
    Product.objects.filter(pk='keo').update(cost_fix=19000)
    assert 'ct' in snap(lan, a['key'], vh=v['h']).json()['von']
    v2 = snap(lan, a['key']).json()['von']
    chu.put(U + 'cfg', {'vpw': 'matkhau moi 1'}, format='json')
    assert snap(lan, a['key'], vh=v2['h']).json()['von']['salt'] != v2['salt']  # đổi mật khẩu → gói mới
    chu.patch(U + f"mays/{a['id']}", {'von': False}, format='json')
    assert snap(lan, a['key'], vh=v2['h']).json()['von'] is None
