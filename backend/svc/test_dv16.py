"""DV-16 D7 Thay vật tư ("đồng ý" 2026-12-07): tiếp nhận kèm vật tư + công (khách đồng ý giá) → Đang thay, không phí kiểm tra, không hỏi PIN đổi loại ·
xong chọn người thay · chuyển sang Sửa chữa (bắt lỗi thấy thêm, giữ báo giá lần 1, không chuyển ngược) · nhân viên kỹ thuật không thấy tiền."""
from catalog.test_hh5 import bill, shop  # noqa: F401 (fixture)
from core.models import User
from svc.models import ScItem, ScLog

S = '/api/v1/svc/sc'
BASE = {'name': 'Anh Tư', 'phone': '0909 111 222', 'hen': '2099-01-01'}
TV = {'name': 'Máy khoan bê tông', 'kind': 'tv', 'tt': 'Trầy nhẹ', 'lk': [{'pid': 'keo', 'unit': 'lon', 'q': 2, 'gia': 22000}], 'amts': [44000], 'cong': 30000}


def test_thay_vat_tu(shop):  # noqa: F811
    chu, lan = shop
    assert 'ít nhất một vật tư' in lan.post(S, {**BASE, 'items': [{**TV, 'lk': [], 'cong': 0}]}, format='json').json()['message']
    s = lan.post(S, {**BASE, 'items': [{**TV, 'fee': 50000}]}, format='json').json()
    no, it = s['no'], s['items'][0]
    assert it['tv'] and it['kind'] == 'sc' and it['st'] == 'xl' and it['cong'] == 30000 and it['fee'] == 0
    assert ScItem.objects.get(sc__no=no).lk == [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'q': 2, 'gia': 22000}] and 'gia' not in it['lk'][0]  # giá chốt; nhân viên không thấy (DV-13C5)
    assert it['bgs'][0]['tot'] == 74000 and it['bgs'][0]['kq'] == 'dong' and it['bgs'][0]['tv'] == 1
    st = lambda a, u=lan, **k: u.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    assert st('kiem').status_code == 400  # không qua kiểm tra
    assert 'lỗi thấy thêm' in st('tvsc').json()['message']
    j = st('tvsc', why='cuộn dây cháy').json()['items'][0]
    assert not j.get('tv') and j['st'] == 'kiem' and j['loi'] == 'cuộn dây cháy' and j['cong'] == 30000 and len(j['bgs']) == 1
    assert ScLog.objects.filter(sc__no=no, ev='tvsc', txt__contains='Chuyển từ Thay vật tư').exists()
    assert st('tvsc', why='x').status_code == 400  # không chuyển ngược / lần hai
    j = st('bg', chu, cong=80000, lk=[{'pid': 'keo', 'unit': 'lon', 'q': 2, 'gia': 22000}], amts=[44000]).json()['items'][0]
    assert j['st'] == 'bg' and len(j['bgs']) == 2  # báo giá lần 2 so với phần thay đã báo


def test_xong_chon_nguoi(shop):  # noqa: F811
    chu, lan = shop
    no = lan.post(S, {**BASE, 'items': [TV]}, format='json').json()['no']
    lid = User.objects.get(name='Lan').id
    j = lan.post(f'{S}/{no}/step', {'i': 0, 'a': 'xong', 'who': f'u:{lid}', 'tm': 20}, format='json').json()
    x = ScItem.objects.get(sc__no=no, i=0)
    assert j['items'][0]['st'] == 'xong' and x.tv and x.who == f'u:{lid}' and x.tm == 20  # người thay → dòng công khi trả (Công thợ)
