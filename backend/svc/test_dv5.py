"""DV-5 ("đồng ý DV-5C1…C5", wireframe dich-vu-5.html): giấy xác nhận (bắt ảnh, 180 ngày) · Lưu một lần ra nhiều phiếu, một giao dịch · món của khách khác ·
khách mua nhanh không SĐT tra lại qua phiếu cũ · đếm lần BH, đủ số lượng cần PIN · bổ sung tiền hãng."""
from datetime import timedelta

from django.utils import timezone

from catalog.test_hh5 import P, bill, shop  # noqa: F401 (fixture)
from catalog.tests import KEO
from core.auth import appr_token
from core.models import User
from sales.models import Driver, Invoice, Work
from svc import photo
from svc.models import Sc, ScItem, ScLog, ScPhoto
from svc.test_dv3 import jpg

S = '/api/v1/svc/sc'
H = {'name': 'Chị Mai', 'phone': '0912 555 777', 'hen': '2099-01-01'}


def hd(chu, walk, qty=1):
    b = {**bill(f'dv5-{Invoice.objects.count()}', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': qty, 'total': 24000 * qty}], 24000 * qty), 'walk': walk}
    return chu.post('/api/v1/sales/invoices', b, format='json').json()['no']


def war(chu):
    chu.put(f'{P}/keo', {**KEO, 'warranty': '6 tháng', 'warrantyOwn': True}, format='json')


def test_nhieu_khach_va_lan_bh(shop):  # noqa: F811
    chu, lan = shop
    war(chu)
    a, b, w = hd(chu, {'name': 'Chị Mai', 'phone': '0912555777'}), hd(chu, {'name': 'Anh Tư', 'phone': '0905111222'}), hd(chu, {})
    it = lambda x, **k: {'hd': x, 'hdi': 0, 'kind': 'bh', 'tt': 'Móp', **k}  # noqa: E731
    # một giao dịch: phiếu 2 sai → không phiếu nào được lưu
    bad = lan.post(S, {'groups': [{**H, 'items': [it(a)]}, {**H, 'name': '', 'items': [it(b)]}]}, format='json')
    assert bad.status_code == 400 and not Sc.objects.exists()
    g2 = {'name': 'Anh Tư', 'phone': '0905111222', 'hen': '2099-01-01', 'items': [{'name': 'Quạt', 'kind': 'sc', 'tt': 'Cũ'}]}
    r = lan.post(S, {'groups': [{**H, 'items': [it(a), it(b), it(w, via='ten')]}, g2]}, format='json').json()
    assert len(r) == 2 and [x['own'] for x in r[0]['items']] == ['', 'Anh Tư', ''] and [x['lan'] for x in r[0]['items']] == [1, 1, 1]
    assert 'tìm bằng tên hàng' in ScLog.objects.get(sc__no=r[0]['no'], ev='nosdt').txt
    # HĐ mua nhanh không SĐT tra lại được theo SĐT người đã mang đến
    assert {x['hd'] for x in lan.get('/api/v1/svc/look', {'q': '0912555777'}).json()} == {a, b, w}
    x = lan.get('/api/v1/svc/look', {'q': a}).json()[0]
    assert x['bhN'] == 1 and x['open'] == [r[0]['no']] and x['qty'] == 1 and x['last']['no'] == r[0]['no']
    # đủ số lượng đang ở tiệm: nhân viên PIN, Chủ thẳng + ghi nhật ký; đếm cả trùng trong lượt
    q = lan.post(S, {**H, 'items': [it(a)]}, format='json')
    assert q.status_code == 403 and 'đủ số lượng' in q.json()['message']
    tok = appr_token(User.objects.get(name='Chủ'), User.objects.get(name='Lan'))
    j = lan.post(S, {**H, 'appr': tok, 'items': [it(a)]}, format='json').json()
    assert j['items'][0]['lan'] == 2 and j['items'][0]['prev'][0]['no'] == r[0]['no']
    assert 'Chủ' in ScLog.objects.get(sc__no=j['no'], ev='vuot').txt
    c2 = hd(chu, {'name': 'Chị Mai', 'phone': '0912555777'}, qty=2)
    assert lan.post(S, {**H, 'items': [it(c2), it(c2)]}, format='json').status_code == 201  # mua 2, mang 2
    assert chu.post(S, {**H, 'items': [it(c2)]}, format='json').status_code == 201
    assert ScLog.objects.filter(ev='vuot', txt__contains='Chủ').count() == 2
    # đã đổi mới: lần sau ra hàng thay
    n = j['no']
    lan.post(f'{S}/{n}/step', {'i': 0, 'a': 'kiem'}, format='json')
    chu.post(f'{S}/{n}/doi', {'i': 0, 'pid': 'ong', 'vid': '21-1.6'}, format='json')
    x = chu.get('/api/v1/svc/look', {'q': a}).json()[0]
    assert x['doi']['no'] == n and x['pid'] == 'ong' and x['vid'] == '21-1.6'


def test_giay_xac_nhan(shop, settings, tmp_path):  # noqa: F811
    settings.MEDIA_ROOT = str(tmp_path)
    chu, lan = shop
    no = lan.post(S, {**H, 'items': [{'name': 'Quạt', 'kind': 'sc', 'tt': 'Cũ'}]}, format='json').json()['no']
    for a in ('kiem', 'kh'):
        lan.post(f'{S}/{no}/step', {'i': 0, 'a': a}, format='json')
    pid = lambda k: chu.post(f'{S}/{no}/photo', {'kind': k, 'files': [jpg(100, 100)]}, format='multipart').json()[0]['id']  # noqa: E731
    rv = {'k': 'khong', 'phone': '0912555777', 'name': 'Anh Hùng'}
    T = lambda ps, **k: chu.post(f'{S}/{no}/tra', {'items': [0], 'scans': {'0': 'q'}, 'recv': {**rv, 'photos': ps, **k}}, format='json')  # noqa: E731
    assert 'Chụp giấy xác nhận' in T([pid('nn')]).json()['message']  # ảnh thường không thay được giấy đã ký
    x = pid('xn')
    assert T([x], zalo=True).json()['items'][0]['st'] == 'tra'
    assert 'đã gửi Zalo chủ phiếu' in ScLog.objects.get(sc__no=no, ev='tra').txt
    t = timezone.localdate()
    assert photo.purge(t + timedelta(days=179), force=True) >= 0 and not ScPhoto.objects.get(pk=x).gone
    photo.purge(t + timedelta(days=180), force=True)
    assert ScPhoto.objects.get(pk=x).gone
    assert chu.put('/api/v1/svc/photo-cfg', {'tt': 90, 'nn': 30, 'xn': 10}, format='json').status_code == 400
    assert chu.put('/api/v1/svc/photo-cfg', {'tt': 90, 'nn': 30, 'xn': 365}, format='json').json()['cfg']['xn'] == 365


def test_bo_sung_tien_hang(shop):  # noqa: F811
    chu, lan = shop
    no = lan.post(S, {**H, 'items': [{'name': 'Máy mài', 'kind': 'sc', 'tt': 'Cũ'}]}, format='json').json()['no']
    tho = Driver.objects.create(name='Thợ Tư', kind='th')
    st = lambda a, c=lan, **k: (chu if a == 'bg' else c).post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st('kiem')
    assert st('cost', chu, cost=1000).status_code == 400  # chưa nhận về
    st('bg', cong=100000, lk=[])
    st('dong', who='')
    st('gui', ref=f'x:{tho.id}')
    assert st('ve', kq='sua', scan='q').json()['items'][0]['ext']['wait'] is True
    assert st('cost', cost=80000).status_code == 403 and st('cost', chu, cost=0).status_code == 400
    e = st('cost', chu, cost=80000).json()['items'][0]['ext']
    assert e['cost'] == 80000 and 'wait' not in e and Work.objects.get().pay == 80000
    assert 'cost' not in lan.get(S, {'q': no}).json()[0]['items'][0]['ext']
    assert st('cost', chu, cost=90000).status_code == 400 and Work.objects.count() == 1  # ghi một lần
    assert ScItem.objects.get(sc__no=no).ext['cost'] == 80000
