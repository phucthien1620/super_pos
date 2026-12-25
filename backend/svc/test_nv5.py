"""NV-5 ("DUYỆT MÔ TẢ / DUYỆT WIREFRAME NV-5" + "đồng ý", wireframe nv-5.html): nhân viên kỹ thuật — soạn đơn + tiếp nhận, đề nghị linh kiện,
sửa / bảo hành; không báo giá, không thu tiền, không thấy số tiền (máy chủ chặn, không chỉ ẩn) · "Tôi làm" · "Đề nghị gửi ngoài".
Q4: gửi / nhận ngoài, NCC, chi phí ngoài chỉ Chủ / Người nhà; mọi nhân viên không thấy nơi gửi."""
from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from core.models import User
from rest_framework.test import APIClient
from svc.test_dv5 import H, S

LK = [{'pid': 'keo', 'unit': 'lon', 'q': 1}]
U = '/api/v1/auth/staff'


def _kt(chu):
    r = chu.post(U, {'name': 'Minh', 'role': 'nv', 'kt': True, 'soan': True}, format='json')
    assert r.status_code == 201 and r.json()['user']['kt'] is True and r.json()['user']['soan'] is False  # kiểu Kỹ thuật loại trừ Chỉ soạn đơn
    u = User.objects.get(name='Minh')
    u.must_change = False
    u.save(update_fields=['must_change'])
    c = APIClient()
    c.force_authenticate(u)
    return u, c


def test_kieu_ky_thuat_va_cong_quyen(shop):  # noqa: F811
    chu, _ = shop
    u, kt = _kt(chu)
    assert kt.get('/api/v1/auth/me').json()['kt'] is True
    assert kt.get('/api/v1/sd/cat').status_code == 200  # soạn đơn
    assert kt.get(S).status_code == 200  # sửa chữa
    for p in ('/api/v1/catalog', '/api/v1/sales/invoices', '/api/v1/docs'):  # không bán, không phiếu
        r = kt.get(p)
        assert r.status_code == 403 and 'kỹ thuật' in r.json()['message'], p
    assert kt.get('/api/v1/svc/ext').status_code == 403  # không NCC
    assert chu.patch(f'{U}/{u.id}', {'soan': True}, format='json').json()['kt'] is False  # đổi sang Chỉ soạn đơn: hết Kỹ thuật
    u.refresh_from_db()
    assert u.soan and not u.kt


def test_ky_thuat_lam_tron_vong(shop):  # noqa: F811
    chu, _ = shop
    _, kt = _kt(chu)
    assert chu.put('/api/v1/catalog/settings/svcPrint', {'war': 'x', 'ck': 30000, 'how': 'mien', 'kh': False, 'bh': 0}, format='json').status_code == 200
    j = kt.post(S, {**H, 'items': [{'name': 'Máy bơm', 'kind': 'sc', 'tt': 'Kêu to', 'fee': 1}]}, format='json').json()
    no = j['no']
    from svc.models import ScItem
    assert ScItem.objects.get(sc__no=no).fee == 30000 and j['items'][0]['fee'] == 0  # phí theo Mẫu in, kỹ thuật không thấy số
    st = lambda c, a, **k: c.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    assert j['items'][0]['who'] == f'u:{User.objects.get(name="Minh").id}'  # kỹ thuật tiếp nhận: người làm là mình
    assert st(kt, 'nhan').status_code == 400  # đã có người làm
    no2 = chu.post(S, {**H, 'items': [{'name': 'Quạt', 'kind': 'sc', 'tt': 'Cũ'}]}, format='json').json()['no']
    assert kt.post(f'{S}/{no2}/step', {'i': 0, 'a': 'nhan'}, format='json').json()['items'][0]['who'].startswith('u:')  # Tôi làm món chưa có người
    st(kt, 'kiem')
    assert st(kt, 'de', lk=LK, loi='hỏng phớt').json()['items'][0]['st'] == 'cho'
    for a, k in (('bg', {'cong': 1, 'lk': LK}), ('tl', {'why': 'x'})):
        assert st(kt, a, **k).status_code == 403
    st(chu, 'bg', cong=150000, lk=LK, amts=[48000])
    assert st(kt, 'dong').status_code == 403  # ghi khách đồng ý: quầy
    j = kt.get(S).json()[0]
    it = j['items'][0]
    assert it['cong'] is None and all('cong' not in b and 'tot' not in b for b in it['bgs']) and '150.000' not in str(j['logs'])  # không thấy tiền
    st(chu, 'dong')
    it = st(kt, 'xong').json()['items'][0]
    assert it['st'] == 'xong' and it['pay'] is True  # còn tiền công → Chờ quầy thu tiền
    r = kt.post(f'{S}/{no}/tra', {'items': [0], 'scans': {'0': 'q'}, 'recv': {'k': 'co', 'scan': no}}, format='json')
    assert r.status_code == 400 and 'lập HĐ ở POS' in r.json()['message']  # món còn tiền: chỉ quầy trả


def test_tra_bao_hanh_mien_phi(shop):  # noqa: F811
    chu, _ = shop
    _, kt = _kt(chu)
    no = kt.post(S, {**H, 'items': [{'name': 'Quạt', 'kind': 'sc', 'tt': 'Không quay'}]}, format='json').json()['no']
    st = lambda a, **k: kt.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st('kiem')
    it = st('kh').json()['items'][0]
    assert it['st'] == 'kh' and it['pay'] is False
    j = kt.post(f'{S}/{no}/tra', {'items': [0], 'scans': {'0': 'q'}, 'recv': {'k': 'co', 'scan': no}}, format='json').json()
    assert j['items'][0]['st'] == 'tra'


def test_gui_ngoai_chi_chu(shop):  # noqa: F811
    chu, lan = shop
    _, kt = _kt(chu)
    no = lan.post(S, {**H, 'items': [{'name': 'Quạt', 'kind': 'sc', 'tt': 'Không quay'}]}, format='json').json()['no']
    st = lambda c, a, **k: c.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st(lan, 'kiem')
    assert st(lan, 'ngoai', to='Hãng X').status_code == 403 and lan.get('/api/v1/svc/ext').status_code == 403
    assert st(lan, 'dng').status_code == 400  # thiếu lý do
    assert st(kt, 'dng', why='không có linh kiện').json()['items'][0]['dng']['by'] == 'Minh'
    assert st(lan, 'bdng').status_code == 403
    assert st(chu, 'ngoai', to='Hãng X', xeAmt=0).json()['items'][0]['dng'] == {}  # Chủ gửi → hết đề nghị
    for c in (lan, kt):
        j = c.get(S).json()[0]
        assert j['items'][0]['ext']['to'] == 'ngoài' and 'Hãng X' not in str(j), c  # nhân viên không thấy nơi gửi
    assert 'Hãng X' in str(chu.get(S).json()[0])
    assert st(lan, 've').status_code == 403
    assert lan.post('/api/v1/svc/c6', {'items': [{'no': no, 'i': 0}], 'to': 've'}, format='json').status_code == 403
