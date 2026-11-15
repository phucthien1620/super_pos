"""DV-8 ("đồng ý DV-8C1…C4", wireframe dv-8.html · t137): báo giá phát sinh khi đang sửa (lý do bắt buộc, lịch sử lần 1 → lần 2) ·
đồng ý / từ chối ghi cách khách báo · từ chối phát sinh → sửa theo báo giá cũ / dừng sửa (phần đã làm: Chủ / Người nhà) · khách đổi ý → sửa ·
nhân viên ngoài đề nghị phát sinh, không tự báo giá · máy đã trả thì không đổi ý được."""
from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from svc.models import ScItem, ScLog
from svc.services import fee_due
from svc.test_dv5 import H, S

LK = [{'pid': 'keo', 'unit': 'lon', 'q': 1}]
LK2 = [*LK, {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'q': 2}]


def _xl(chu, lan):
    """Món đã báo giá lần 1 (công 100.000 + keo) và khách đồng ý → Đang sửa."""
    chu.put('/api/v1/catalog/settings/svcPrint', {'war': 'BH 30 ngày', 'ck': 50000, 'how': 'mien', 'kh': False, 'bh': 0}, format='json')
    no = lan.post(S, {**H, 'items': [{'name': 'Máy bơm', 'kind': 'sc', 'tt': 'Kêu to', 'loi': 'rỉ nước', 'fee': 50000}]}, format='json').json()['no']
    st = lambda c, a, **k: c.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st(lan, 'kiem')
    st(chu, 'bg', cong=100000, lk=LK, amts=[25000])
    j = st(lan, 'dong', who='', how='Gọi điện').json()['items'][0]
    assert j['st'] == 'xl' and j['bgs'][0]['kq'] == 'dong' and j['bgs'][0]['how'] == 'Gọi điện' and j['bgs'][0]['kby'] == 'Lan' and j['bgs'][0]['tot'] == 125000
    return no, st


def test_phat_sinh_va_tu_choi_sua_theo_cu(shop):  # noqa: F811
    chu, lan = shop
    no, st = _xl(chu, lan)
    assert 'lý do' in st(chu, 'ps', cong=150000, lk=LK2, why=' ').json()['message']
    assert st(lan, 'ps', cong=150000, lk=LK2, why='cháy tụ').status_code == 403  # nhân viên ngoài: đề nghị, không báo giá
    assert st(chu, 'dong', who='', how='Fax').status_code == 400  # cách báo không hợp lệ
    j = st(chu, 'ps', cong=150000, lk=LK2, amts=[25000, 90000], why='mở ra thấy cháy tụ').json()['items'][0]
    assert j['st'] == 'bg' and len(j['bgs']) == 2 and j['bgs'][1]['why'] == 'mở ra thấy cháy tụ' and j['bgs'][1]['tot'] == 265000 and j['cong'] == 150000
    assert 'sửa theo báo giá cũ hoặc dừng sửa' in st(chu, 'tu', how='Tại quầy').json()['message']
    j = st(chu, 'tu', how='Tại quầy', pick='cu').json()['items'][0]
    assert j['st'] == 'xl' and j['cong'] == 100000 and len(j['lk']) == 1 and j['bgs'][1]['kq'] == 'tu_cu' and len(j['bgs']) == 2  # lịch sử còn đủ
    assert any('phát sinh · báo giá lần 2' in t for t in ScLog.objects.filter(sc__no=no).values_list('txt', flat=True))


def test_dung_sua_phan_da_lam_roi_doi_y(shop):  # noqa: F811
    chu, lan = shop
    no, st = _xl(chu, lan)
    st(chu, 'ps', cong=150000, lk=LK2, why='thêm phao', amts=[25000, 90000])
    assert st(lan, 'tu', how='Tại quầy', pick='dung', extra=80000).status_code == 403  # phần đã làm: chỉ Chủ / Người nhà
    j = st(chu, 'tu', how='Nhắn tin', pick='dung', extra=80000).json()['items'][0]
    assert j['st'] == 'tu' and j['cong'] == 80000 and j['lk'] == [] and j['bgs'][1]['kq'] == 'dung' and j['bgs'][1]['extra'] == 80000
    assert fee_due(ScItem.objects.get(sc__no=no, i=0)) == 50000  # dừng sửa: phí kiểm tra + phần đã làm (thu như tiền công)
    j = st(lan, 'doi', how='Gọi điện', who='', cong=1).json()['items'][0]  # nhân viên: không đổi được giá, sửa theo báo giá cuối
    assert j['st'] == 'xl' and j['cong'] == 150000 and len(j['lk']) == 2 and j['bgs'][1]['kq'] == 'dung' and j['bgs'][1]['doi']['how'] == 'Gọi điện'
    assert fee_due(ScItem.objects.get(sc__no=no, i=0)) == 0  # đổi ý = đồng ý sửa → miễn phí kiểm tra (how mien)


def test_tu_choi_lan_1_doi_y_chu_sua_cong(shop):  # noqa: F811
    chu, lan = shop
    no = lan.post(S, {**H, 'items': [{'name': 'Quạt', 'kind': 'sc', 'tt': 'Không quay'}]}, format='json').json()['no']
    st = lambda c, a, **k: c.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st(lan, 'kiem')
    st(chu, 'bg', cong=90000, lk=[])
    j = st(lan, 'tu', how='Tại quầy').json()['items'][0]
    assert j['st'] == 'tu' and j['cong'] is None and j['bgs'][0]['kq'] == 'tu'  # lần 1: không hỏi lựa chọn, báo giá còn trong lịch sử
    j = st(chu, 'doi', how='Nhắn tin', who='', cong=70000).json()['items'][0]
    assert j['st'] == 'xl' and j['cong'] == 70000 and j['bgs'][0]['kq'] == 'tu' and j['bgs'][0]['doi']['cong2'] == 70000


def test_nhan_vien_de_nghi_phat_sinh(shop):  # noqa: F811
    chu, lan = shop
    no, st = _xl(chu, lan)
    assert 'lỗi phát sinh' in st(lan, 'de', lk=LK2, note='gấp').json()['message']  # DV-9C3: lỗi phát sinh bắt buộc, không lấy lỗi lúc nhận
    j = st(lan, 'de', lk=LK2, loi='cháy tụ').json()['items'][0]
    assert j['st'] == 'cho' and j['de']['loi'] == 'cháy tụ'
    j = st(chu, 'tl', why='không cần').json()['items'][0]
    assert j['st'] == 'xl' and j['cong'] == 100000  # trả lại đề nghị phát sinh → sửa tiếp theo báo giá đã đồng ý
    st(lan, 'de', lk=LK2, loi='cháy tụ', note='nên thay cả bộ')
    r = st(chu, 'bg', cong=120000, lk=LK2).json()  # DV-9C1: trang cũ không gửi tiền linh kiện → báo tải lại, không ghi số 0
    assert r['code'] == 'stale' and 'tải lại' in r['message']
    j = st(chu, 'bg', cong=120000, lk=LK2, amts=[25000, 90000]).json()['items'][0]
    assert j['st'] == 'bg' and len(j['bgs']) == 2 and j['bgs'][1]['why'] == 'cháy tụ'
