"""DV-7 ("đồng ý DV-7C1…C5", wireframe dich-vu-7.html · t129): nhân viên ngoài đề nghị linh kiện → Chờ báo giá → Chủ / Người nhà báo giá
hoặc trả lại kèm lý do · nhân viên không báo giá được (máy chủ chặn) · Đã gọi khách."""
from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from svc.models import ScItem, ScLog
from svc.test_dv5 import H, S

LK = [{'pid': 'keo', 'unit': 'lon', 'q': 2}]


def _new(lan):
    no = lan.post(S, {**H, 'items': [{'name': 'Máy bơm', 'kind': 'sc', 'tt': 'Kêu to', 'loi': 'rỉ nước'}]}, format='json').json()['no']
    lan.post(f'{S}/{no}/step', {'i': 0, 'a': 'kiem'}, format='json')
    return no


def test_de_nghi_bao_gia(shop):  # noqa: F811
    chu, lan = shop
    no = _new(lan)
    st = lambda c, a, **k: c.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    r = st(lan, 'bg', cong=100000, lk=LK, amts=[48000])
    assert r.status_code == 403 and 'Chủ / Người nhà báo giá' in r.json()['message']  # nhân viên không tự báo giá
    assert 'ít nhất một linh kiện' in st(lan, 'de', lk=[]).json()['message']
    j = st(lan, 'de', lk=LK, loi='hỏng phớt', note='nên thay cả bộ', cong=999).json()['items'][0]
    assert j['st'] == 'cho' and j['cong'] is None and j['de']['by'] == 'Lan' and j['de']['lk'][0]['q'] == 2 and j['de']['note'] == 'nên thay cả bộ'
    assert 'g' not in str(j['de']['lk'])  # đề nghị không có giá
    assert st(lan, 'de', lk=[*LK, {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'q': 1}]).json()['items'][0]['de']['lk'][1]['pid'] == 'ong'  # sửa lại
    assert st(lan, 'bg', cong=1, lk=LK).status_code == 403 and st(lan, 'tl', why='x').status_code == 403
    j = st(chu, 'bg', cong=150000, lk=LK, amts=[48000]).json()['items'][0]
    assert j['st'] == 'bg' and j['cong'] == 150000 and j['de']['by'] == 'Lan'
    ev = list(ScLog.objects.filter(sc__no=no).values_list('ev', 'by__name'))
    assert ('de', 'Lan') in ev and ('bg', 'Chủ') in ev


def test_tra_lai_va_chu_bao_thang(shop):  # noqa: F811
    chu, lan = shop
    no = _new(lan)
    st = lambda c, a, **k: c.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st(lan, 'de', lk=LK)
    assert 'lý do' in st(chu, 'tl', why=' ').json()['message']
    j = st(chu, 'tl', why='kiểm lại tụ đề').json()['items'][0]
    assert j['st'] == 'kiem' and j['de']['ret'] == 'kiểm lại tụ đề'
    assert st(lan, 'de', lk=LK).json()['items'][0]['de']['ret'] == ''  # gửi lại: xoá lý do cũ
    no2 = _new(lan)  # Chủ tự kiểm: báo giá thẳng từ Kiểm tra
    assert chu.post(f'{S}/{no2}/step', {'i': 0, 'a': 'bg', 'cong': 50000, 'lk': []}, format='json').json()['items'][0]['st'] == 'bg'
    assert st(lan, 'kh').json()['items'][0]['st'] == 'kh'  # đang chờ báo giá vẫn chọn được Không sửa được


def test_da_goi_khach(shop):  # noqa: F811
    chu, lan = shop
    no = _new(lan)
    st = lambda a: lan.post(f'{S}/{no}/step', {'i': 0, 'a': a}, format='json')  # noqa: E731
    assert st('goi').status_code == 400  # chưa xong
    j = st('kh').json()['items'][0]
    assert j['goi'] is None
    assert st('goi').json()['items'][0]['goi'] and ScItem.objects.get(sc__no=no).goi
    assert st('goi').status_code == 200 and ScLog.objects.filter(sc__no=no, ev='goi').count() == 2  # DV-10C3: gọi nhiều lần vẫn giữ đủ
    from core.models import User
    assert lan.get(S).json()[0]['byId'] == User.objects.get(name='Lan').id
