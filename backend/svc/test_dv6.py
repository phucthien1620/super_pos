"""DV-6 ("đồng ý DV-6C1…C4", wireframe dich-vu-6.html): ảnh 6 lúc nhận + 6 lúc sửa / trả · trả từng phần nhiều lần, giấy xác nhận theo lần ·
khách lấy về khi chưa sửa xong (phí như từ chối, bỏ báo giá, món ở hãng không lấy được)."""
from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from svc.models import ScItem, ScLog, ScPhoto
from svc.test_dv3 import jpg
from svc.services import fee_due
from svc.test_dv5 import H, S


def up(c, no, n, **kw):
    return c.post(f'{S}/{no}/photo', {'files': [jpg(50, 50) for _ in range(n)], **kw}, format='multipart')


def test_anh_6_cong_6(shop, settings, tmp_path):  # noqa: F811
    settings.MEDIA_ROOT = str(tmp_path)
    chu, lan = shop
    no = lan.post(S, {**H, 'items': [{'name': 'Quạt', 'kind': 'sc', 'tt': 'Cũ'}]}, format='json').json()['no']
    assert up(lan, no, 6, i=0).status_code == 201
    r = up(lan, no, 1, i=0)
    assert r.status_code == 400 and 'lúc nhận' in r.json()['message']
    lan.post(f'{S}/{no}/step', {'i': 0, 'a': 'kiem'}, format='json')
    assert up(lan, no, 6, i=0).status_code == 201 and 'lúc sửa / trả' in up(lan, no, 1, i=0).json()['message']
    assert ScPhoto.objects.filter(st='nhan').count() == 6 and ScPhoto.objects.filter(st='kiem').count() == 6


def test_tra_tung_phan(shop, settings, tmp_path):  # noqa: F811
    settings.MEDIA_ROOT = str(tmp_path)
    chu, lan = shop
    its = [{'name': f'Quạt {k}', 'kind': 'sc', 'tt': 'Cũ'} for k in range(3)]
    no = lan.post(S, {**H, 'items': its}, format='json').json()['no']
    for i in range(3):
        for a in ('kiem', 'kh'):
            lan.post(f'{S}/{no}/step', {'i': i, 'a': a}, format='json')
    pid = lambda: chu.post(f'{S}/{no}/photo', {'kind': 'xn', 'files': [jpg(50, 50)]}, format='multipart').json()[0]['id']  # noqa: E731
    T = lambda ids, ph: chu.post(f'{S}/{no}/tra', {'items': ids, 'scans': {str(i): 'q' for i in ids},  # noqa: E731
                                                   'recv': {'k': 'khong', 'phone': '0912555777', 'name': 'Anh Hùng', 'photos': ph}}, format='json')
    a = pid()
    j = T([0], [a]).json()
    assert [x['st'] for x in j['items']] == ['tra', 'kh', 'kh'] and j['items'][0]['lot'] == 1 and 'Anh Hùng' in j['items'][0]['rv']
    assert ScPhoto.objects.get(pk=a).lot == 1
    assert 'Chụp giấy xác nhận' in T([1], [a]).json()['message']  # giấy lần trước không dùng lại
    b = pid()
    j = chu.post(f'{S}/{no}/tra', {'items': [1], 'scans': {'1': 'q'}, 'recv': {'k': 'co', 'scan': no}}, format='json').json()
    assert j['items'][1]['lot'] == 2 and 'có phiếu' in j['items'][1]['rv'] and j['items'][2]['st'] == 'kh'
    assert T([2], [b]).json()['items'][2]['lot'] == 3 and ScPhoto.objects.get(pk=b).lot == 3
    assert ScLog.objects.filter(sc__no=no, ev='tra').count() == 3
    assert T([2], [b]).status_code == 400  # đã trả


def test_khach_lay_ve(shop):  # noqa: F811
    chu, lan = shop
    its = [{'name': n, 'kind': 'sc', 'tt': 'Cũ', 'fee': fee} for n, fee in (('Quạt', 50000), ('Máy mài', 50000), ('Bơm', 0))]
    no = lan.post(S, {**H, 'items': its}, format='json').json()['no']
    st = lambda i, a, **k: (chu if a in ('bg', 'gui') else lan).post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    assert st(0, 'lv').json()['items'][0]['st'] == 'lv'
    st(1, 'kiem')
    st(1, 'bg', cong=100000, lk=[{'pid': 'keo', 'unit': 'lon', 'q': 1}], amts=[24000])
    assert st(1, 'lv').status_code == 400  # chờ khách duyệt: dùng Khách từ chối
    st(1, 'dong', who='')
    j = st(1, 'lv').json()['items'][1]
    assert j['st'] == 'lv' and j['cong'] is None and j['lk'] == []
    assert 'bỏ báo giá công 100000đ, 1 linh kiện' in ScLog.objects.filter(sc__no=no, ev='lv', i=1).get().txt
    assert fee_due(ScItem.objects.get(sc__no=no, i=1)) == 50000  # thu như khách từ chối, kể cả đang đặt "miễn khi đồng ý sửa"
    st(2, 'kiem')
    st(2, 'bg', cong=1000, lk=[])
    st(2, 'dong', who='')
    st(2, 'gui', to='Hãng X')
    assert st(2, 'lv').status_code == 400  # đang ở hãng
    r = lan.post(f'{S}/{no}/tra', {'items': [0], 'scans': {'0': 'q'}, 'recv': {'k': 'co', 'scan': no}}, format='json')
    assert 'có tiền' in r.json()['message']  # có phí: lập HĐ ở POS
