"""TS-1 đợt 1 ("đồng ý" 2026-11-29, ts-1.html): thông số Product.ts {khoá: số | chữ, '+Nhãn': dòng ngoài mẫu} · loại riêng ov.ts
· mẫu thông số của nhóm cfg.ts [{k, good, main}] (chỉ Chủ / Người nhà sửa nhóm) · nhân viên xem được (sửa hồ sơ như Quy cách: Chủ / Người nhà)."""
from catalog.test_hh5 import P, shop  # noqa: F401 (fixture)
from catalog.tests import KEO, ONG


def test_ts1(shop):  # noqa: F811
    chu, lan = shop
    one = lambda i: next(p for p in chu.get('/api/v1/catalog').json()['products'] if p['id'] == i)  # noqa: E731
    assert chu.put(f'{P}/keo', {**KEO, 'ts': {'x' * 50: 1}}, format='json').status_code == 400
    assert chu.put(f'{P}/keo', {**KEO, 'ts': {'dien': 'a' * 81}}, format='json').status_code == 400
    assert chu.put(f'{P}/keo', {**KEO, 'ts': {'cs': 5, 'll': '7.2', 'dien': ' 220V ', '+Màu vỏ': 'xanh', 'trong': ''}}, format='json').status_code == 200
    assert one('keo')['ts'] == {'cs': 5, 'll': '7.2', 'dien': '220V', '+Màu vỏ': 'xanh'}
    chu.put(f'{P}/keo', dict(KEO), format='json')  # máy cũ không gửi ts → giữ
    assert one('keo')['ts']['cs'] == 5
    assert lan.put(f'{P}/keo', {**KEO, 'ts': {'cs': 6}}, format='json').status_code == 403  # như Quy cách: sửa hồ sơ hàng = Chủ / Người nhà
    assert next(p for p in lan.get('/api/v1/catalog').json()['products'] if p['id'] == 'keo')['ts']['cs'] == 5  # nhân viên xem được
    r = chu.put(f'{P}/keo', {**KEO, 'ts': {}}, format='json').json()  # lỗi 2026-11-30: xoá hết → trả {} (máy khách ghép đè)
    assert r['ts'] == {} and one('keo')['ts'] == {}
    assert chu.put(f'{P}/keo', {**KEO, 'tso': ['x' * 50]}, format='json').status_code == 400
    assert chu.put(f'{P}/keo', {**KEO, 'tso': ['ll', ' cs ', 'll', '+Màu vỏ']}, format='json').json()['tso'] == ['ll', 'cs', '+Màu vỏ']  # 2026-11-30 thứ tự dòng riêng hàng
    chu.put(f'{P}/keo', dict(KEO), format='json')  # máy cũ không gửi → giữ
    assert one('keo')['tso'] == ['ll', 'cs', '+Màu vỏ']
    assert chu.put(f'{P}/keo', {**KEO, 'tso': []}, format='json').json()['tso'] is None  # Theo mẫu nhóm
    o = one('ong')
    assert chu.put(f'{P}/ong', {**ONG, 'variants': {**o['variants'], 'ov': {'21-1.6': {'ts': {'ll': 9}}}}, 'ts': {'ll': 6}}, format='json').status_code == 200
    o = one('ong')
    assert o['ts'] == {'ll': 6} and o['variants']['ov']['21-1.6']['ts'] == {'ll': 9}
    tree = chu.get('/api/v1/catalog').json()['cats']
    leaf = next(c for c in tree if c['id'] != 'khac')
    bad = [{**leaf, 'cfg': {**leaf.get('cfg', {}), 'ts': [{'k': 'cs'}, {'k': 'cs'}]}}] + [c for c in tree if c is not leaf]
    assert chu.put('/api/v1/catalog/cats', bad, format='json').status_code == 400
    good = [{**leaf, 'cfg': {**leaf.get('cfg', {}), 'ts': [{'k': 'cs', 'good': 'lo'}, {'k': 'll', 'good': 'hi', 'main': True, 'x': 1}, {'k': 'ip', 'good': 'ord', 'o': ['IPX7', ' IPX4 ', '']}, {'k': 'dien', 'o': ['a']}]}}] + [c for c in tree if c is not leaf]
    assert lan.put('/api/v1/catalog/cats', good, format='json').status_code == 403
    assert chu.put('/api/v1/catalog/cats', good, format='json').status_code == 200
    t = next(c for c in chu.get('/api/v1/catalog').json()['cats'] if c['id'] == leaf['id'])['cfg']['ts']
    assert t == [{'k': 'cs', 'good': 'lo'}, {'k': 'll', 'good': 'hi', 'main': True}, {'k': 'ip', 'good': 'ord', 'o': ['IPX7', 'IPX4']}, {'k': 'dien'}]
