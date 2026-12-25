"""QC-1 ("đồng ý" 2026-11-29, wireframe qc-1.html): quy cách đóng gói NCC theo hàng [{q, n}] (tối đa 4 bậc) + loại riêng ov.qc; chỉ thông tin, không đổi giá / tồn."""
from catalog.test_hh5 import P, shop  # noqa: F401 (fixture)
from catalog.tests import KEO, ONG


def test_qc1(shop):  # noqa: F811
    chu, _ = shop
    one = lambda i: next(p for p in chu.get('/api/v1/catalog').json()['products'] if p['id'] == i)  # noqa: E731
    assert chu.put(f'{P}/keo', {**KEO, 'qc': [{'q': 0, 'n': 'hộp'}]}, format='json').status_code == 400
    assert chu.put(f'{P}/keo', {**KEO, 'qc': [{'q': 1, 'n': 'a'}] * 5}, format='json').status_code == 400
    assert chu.put(f'{P}/keo', {**KEO, 'qc': [{'q': 20, 'n': ' hộp '}, {'q': '20', 'n': 'thùng'}]}, format='json').status_code == 200
    assert one('keo')['qc'] == [{'q': 20, 'n': 'hộp'}, {'q': 20, 'n': 'thùng'}]
    chu.put(f'{P}/keo', {k: v for k, v in KEO.items()}, format='json')  # máy cũ không gửi qc → giữ
    assert one('keo')['qc'][1]['n'] == 'thùng'
    chu.put(f'{P}/keo', {**KEO, 'qc': []}, format='json')
    assert one('keo')['qc'] is None
    o = one('ong')
    v = {**o['variants'], 'ov': {'21-1.6': {'qc': [{'q': 10, 'n': 'bó'}]}}}
    assert chu.put(f'{P}/ong', {**ONG, 'variants': v, 'qc': [{'q': 60, 'n': 'thùng'}]}, format='json').status_code == 200
    o = one('ong')
    assert o['qc'] == [{'q': 60, 'n': 'thùng'}] and o['variants']['ov']['21-1.6']['qc'] == [{'q': 10, 'n': 'bó'}]
