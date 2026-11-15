"""Gộp hàng G2 · Gợi ý sắp xếp ("đồng ý GH2-1…GH2-4"): A vào hàng nhiều loại · B hàng nhiều loại mới · C nghi trùng · chuẩn cách viết · bỏ qua nhớ."""
from catalog.test_merge import C, L, seed
from catalog.tests import CATS, KEO, ONG, chu, user  # noqa: F401


def sugs(c):
    return {s['t'] + ':' + ','.join(s['ids']): s for s in c.get(C + '/merge/sug').json()['sug']}


def test_sug_kinds_skip(chu):  # noqa: F811
    seed(chu)  # Ống PVC Bình Minh + 4 hàng lẻ "Ống BM …"
    for d in (L('b1', 'Bạc đạn 6201', u='cái', su='cái'), L('b2', 'Bạc đạn 6202', u='cái', su='cái'), L('b3', 'Bạc đạn 6203', u='cái', su='cái'),
              L('k1', 'Keo dán ống', u='tuýp', su='tuýp'), L('k2', 'Keo dán ống PVC', u='tuýp', su='tuýp'),
              L('k3', 'Co D21 Tiền Phong', u='cái', su='cái'), L('k4', 'Khóa nước tay gạt', u='cái', su='cái')):
        assert chu.post(C + '/products', d, format='json').status_code == 201, d
    s = sugs(chu)
    a = next(x for x in s.values() if x['t'] == 'A')
    assert a['tgt'] == 'ong' and set(a['ids']) == {'ong', 'l1', 'l2', 'l3'}, a  # l6 "(hộp)" có chữ thừa → không đoán
    b = next(x for x in s.values() if x['t'] == 'B')
    assert set(b['ids']) == {'b1', 'b2', 'b3'} and b['name'] == 'Bạc đạn' and b['vals']['b2'] == '6202' and b['label'] == 'Mã', b
    c = next(x for x in s.values() if x['t'] == 'C')
    assert set(c['ids']) == {'k1', 'k2'} and c['keep'] == 'k1' and c['pct'] >= 80, c
    r = next(x for x in s.values() if x['t'] == 'ren')  # hàng trong gợi ý gộp không đổi tên
    assert {x['id']: x['new'] for x in r['ren']} == {'k3': 'Co Ø21 Tiền Phong', 'k4': 'Khoá nước tay gạt', 'l6': 'Ống BM Ø49 (hộp)'}, r
    assert user('Lan', 'nv').get(C + '/merge/sug').status_code == 403
    j = chu.post(C + '/merge/sug', {'skip': b['sig']}, format='json').json()
    assert j['skipped'] == 1 and not any(x['t'] == 'B' for x in j['sug'])
    assert chu.post(C + '/products', L('b4', 'Bạc đạn 6204', u='cái', su='cái'), format='json').status_code == 201
    assert any(x['t'] == 'B' and 'b4' in x['ids'] for x in sugs(chu).values())  # nhóm có thêm hàng → hiện lại
    assert chu.post(C + '/merge/sug', {'reset': True}, format='json').json()['skipped'] == 0
