"""GN-1 (người dùng báo 2026-12-06): quyết định gửi ngoài nhưng còn chờ đóng gói / chờ gửi → món vẫn ở tiệm: vào kiểm kệ (kệ chờ gửi); đã gửi đi → không."""
from catalog.test_hh5 import shop  # noqa: F401 (fixture)

S = '/api/v1/svc/sc'


def test_cho_dong_goi_van_kiem_ke(shop):  # noqa: F811
    chu, lan = shop
    no = chu.post(S, {'name': 'Anh Lộc', 'phone': '0903 222 444', 'hen': '', 'items': [{'name': 'Máy A', 'kind': 'sc', 'tt': 'Cũ'}, {'name': 'Máy B', 'kind': 'sc', 'tt': 'Cũ'}]},
                  format='json').json()['no']
    st = lambda i, a, **k: chu.post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    for i in range(2):
        st(i, 'kiem'), st(i, 'bg', cong=100000, lk=[], amts=[]), st(i, 'dong', who='')
    assert st(0, 'gui', to='NCC Minh Phát', c6='cg', ke='B2').json()['items'][0]['ext']['c6'] == 'cg'
    assert st(1, 'gui', to='NCC Minh Phát', how='tay').json()['items'][1]['ext']['c6'] == 'ncc'  # tự mang tới: đã ở ngoài
    k = {x['c']: x for x in lan.get('/api/v1/svc/kiem').json()['items'] if x['c'].startswith(no)}
    assert list(k) == [f'{no}-1'] and k[f'{no}-1']['ke'] == 'B2'


def test_nhan_vien_dong_goi_khong_gui(shop):  # noqa: F811
    from core.models import User
    from svc.models import Sc, ScLog, ScPhoto
    chu, lan = shop
    no = chu.post(S, {'name': 'Chị Mai', 'phone': '0903 222 555', 'hen': '', 'items': [{'name': 'Máy C', 'kind': 'sc', 'tt': 'Cũ'}]}, format='json').json()['no']
    st = lambda a, **k: chu.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st('kiem'), st('bg', cong=100000, lk=[], amts=[]), st('dong', who='')
    st('gui', to='NCC Minh Phát', c6='cg', ke='B2')
    C, one = '/api/v1/svc/c6', [{'no': no, 'i': 0}]
    assert 'ảnh' in lan.post(C, {'items': one, 'to': 'dg', 'kien': 1}, format='json').json()['message']  # vẫn cần ảnh tình trạng
    ScPhoto.objects.create(sc=Sc.objects.get(no=no), i=0, kind='tt', f='x.jpg', by=User.objects.get(name='Chủ'))
    j = lan.post(C, {'items': one, 'to': 'dg', 'kien': 2, 'pk': 'sạc'}, format='json').json()['scs'][0]['items'][0]
    assert j['ext']['c6'] == 'dg' and j['ext']['to'] == 'ngoài'  # nhân viên vẫn không thấy nơi gửi (NV-5)
    assert ScLog.objects.filter(sc__no=no, ev='c6', txt__contains='đã đóng gói · 2 kiện').exists()
    r = lan.post(C, {'items': one, 'to': 'di', 'how': 'tay'}, format='json')
    assert r.status_code == 403  # gửi đi: Chủ / Người nhà
