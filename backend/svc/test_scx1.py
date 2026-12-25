"""SCX-1 ("đồng ý" 2026-11-24): thợ kiểm tra chọn lúc tiếp nhận (không bắt buộc) · bước giao / đổi thợ (Chủ / Người nhà hoặc người tiếp nhận) ·
hạn kiểm tra (giờ) trong cài đặt Dịch vụ."""
from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from svc.test_dv5 import H, S
from svc.test_nv5 import _kt

IT = [{'name': 'Máy khoan', 'kind': 'sc', 'tt': 'Không chạy'}, {'name': 'Máy mài', 'kind': 'sc', 'tt': 'Kêu'}]


def test_giao_tho_kiem_tra(shop):  # noqa: F811
    chu, _ = shop
    u, kt = _kt(chu)
    w = f'u:{u.id}'
    j = chu.post(S, {**H, 'items': IT, 'kt': w}, format='json').json()
    assert [x['who'] for x in j['items']] == [w, w]  # giao cả phiếu
    assert any(lg['ev'] == 'giao' for lg in j['logs'])
    no = chu.post(S, {**H, 'items': IT}, format='json').json()['no']  # không bắt buộc
    assert chu.post(S, {**H, 'items': IT, 'kt': 'x:1'}, format='json').status_code == 400  # chỉ nhân viên tiệm
    assert chu.post(S, {**H, 'items': IT, 'kt': 'u:99999'}, format='json').status_code == 400
    r = chu.post(f'{S}/{no}/step', {'i': 0, 'a': 'giao', 'who': w}, format='json').json()
    assert r['items'][0]['who'] == w and r['items'][1]['who'] == ''
    assert kt.post(f'{S}/{no}/step', {'i': 1, 'a': 'giao', 'who': w}, format='json').status_code == 403  # kỹ thuật bấm "Tôi làm"
    r = chu.post(f'{S}/{no}/step', {'i': 0, 'a': 'giao', 'who': ''}, format='json').json()
    assert r['items'][0]['who'] == '' and r['logs'][-1]['txt'] == 'bỏ giao thợ'
    chu.post(f'{S}/{no}/step', {'i': 1, 'a': 'kiem'}, format='json')
    chu.post(f'{S}/{no}/step', {'i': 1, 'a': 'bg', 'cong': 1000, 'lk': []}, format='json')
    assert chu.post(f'{S}/{no}/step', {'i': 1, 'a': 'giao', 'who': w}, format='json').status_code == 400  # qua bước kiểm tra thì thôi


def test_han_kiem_tra(shop):  # noqa: F811
    chu, _ = shop
    P = '/api/v1/catalog/settings/svcPrint'
    v = chu.get('/api/v1/catalog').json()['svcPrint']
    assert v['kt'] == 4
    assert chu.put(P, {**v, 'kt': 0}, format='json').status_code == 400
    assert chu.put(P, {**v, 'kt': 25}, format='json').status_code == 400
    assert chu.put(P, {**v, 'kt': 2}, format='json').json()['kt'] == 2
