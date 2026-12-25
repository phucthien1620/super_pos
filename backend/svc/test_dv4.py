"""DV-4 ("đồng ý DV-4C1…C4", wireframe dich-vu-4.html): Mẫu in › Dịch vụ (quyền, kiểm) · điều kiện BH riêng nhóm → hàng (ghi riêng đè) · phí từng món ·
luật phí lúc trả: đồng ý sửa miễn / thu thêm, từ chối thu, không sửa được theo cấu hình, BH thu · bớt phí: nhân viên cần PIN."""
from catalog.models import Category, Product
from catalog.services import free_svc
from catalog.test_hh5 import P, bill, shop  # noqa: F401 (fixture)
from catalog.tests import KEO
from core.auth import appr_token
from core.models import User
from svc.models import ScItem, ScLog

S, SP = '/api/v1/svc/sc', '/api/v1/catalog/settings/svcPrint'
CO = lambda no: {'k': 'co', 'scan': no}  # noqa: E731


def test_mau_in_dich_vu(shop):  # noqa: F811
    chu, lan = shop
    v = {'war': 'Không BH khi vào nước.', 'ck': 50000, 'how': 'mien', 'kh': False, 'bh': 20000}
    assert lan.put(SP, v, format='json').status_code == 403
    assert chu.put(SP, {**v, 'war': '  '}, format='json').status_code == 400 and chu.put(SP, {**v, 'how': 'x'}, format='json').status_code == 400
    assert chu.put(SP, {**v, 'war': 'x' * 301}, format='json').status_code == 400
    v = {**v, 'rule': [30, 90, 15], 'ask': 7, 'last': 15, 'bo': 30, 'kt': 4}  # DV-C2 · DV-10C3 bổ sung: máy khách cũ không gửi → mặc định
    assert chu.put(SP, v, format='json').json() == v
    assert lan.get('/api/v1/catalog').json()['svcPrint'] == v  # nhân viên đọc được (in phiếu)


def test_dieu_kien_bh_rieng(shop):  # noqa: F811
    chu, lan = shop
    Category.objects.filter(pk='son').update(cfg={'warN': 'Không BH khi pha sai dung môi'})
    its = [{'pid': 'keo', 'kind': 'sc', 'tt': 'Móp'}, {'name': 'Quạt', 'kind': 'sc', 'tt': 'Cũ'}]
    s = lan.post(S, {'name': 'Chị Mai', 'phone': '0912 555 777', 'hen': '2099-01-01', 'items': its}, format='json').json()
    assert [x['wn'] for x in s['items']] == ['Không BH khi pha sai dung môi', '']  # theo nhóm · mua nơi khác: không có
    assert chu.put(f'{P}/keo', {**KEO, 'warNote': 'Không BH nắp', 'warNoteOwn': True}, format='json').status_code == 200
    assert lan.get(S, {'q': s['no']}).json()[0]['items'][0]['wn'] == 'Không BH nắp'  # hàng ghi riêng đè nhóm
    chu.put(f'{P}/keo', KEO, format='json')  # máy khách cũ không gửi warNote → giữ
    assert Product.objects.get(pk='keo').war_note == 'Không BH nắp'


def test_phi_khi_tra(shop):  # noqa: F811
    chu, lan = shop
    free_svc()
    assert Product.objects.filter(pk__in=['dv-phikt', 'dv-phibh'], svc=True).count() == 2
    chu.put(SP, {'war': 'BH 30 ngày', 'ck': 50000, 'how': 'mien', 'kh': False, 'bh': 0}, format='json')
    its = [{'name': f'Máy {k}', 'kind': 'sc', 'tt': 'Trầy', 'fee': 50000} for k in range(3)]
    s = lan.post(S, {'name': 'Chị Mai', 'phone': '0912 555 777', 'hen': '2099-01-01', 'items': its}, format='json').json()
    no = s['no']
    assert [x['fee'] for x in s['items']] == [50000] * 3
    st = lambda i, a, **k: (chu if a == 'bg' else lan).post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    for i in range(3):
        st(i, 'kiem')
    st(0, 'bg', cong=120000, lk=[])
    st(0, 'dong', who='')
    st(0, 'xong')  # món 0 đồng ý sửa → miễn
    st(1, 'bg', cong=80000, lk=[])
    st(1, 'tu')  # món 1 từ chối → thu
    st(2, 'kh')  # món 2 không sửa được → mặc định không thu
    from svc.services import fee_due
    assert [int(fee_due(it)) for it in ScItem.objects.filter(sc__no=no).order_by('i')] == [0, 50000, 0]
    tra = lambda i: lan.post(f'{S}/{no}/tra', {'items': [i], 'scans': {str(i): 'q'}, 'recv': CO(no)}, format='json')  # noqa: E731
    assert 'có tiền sửa / phí' in tra(1).json()['message']  # có phí: phải lập HĐ
    assert tra(2).json()['items'][2]['st'] == 'tra'  # không thu: phiếu trả
    chu.put(SP, {'war': 'BH 30 ngày', 'ck': 50000, 'how': 'them', 'kh': True, 'bh': 0}, format='json')
    assert int(fee_due(ScItem.objects.get(sc__no=no, i=0))) == 50000  # thu thêm
    chu.put(SP, {'war': 'BH 30 ngày', 'ck': 50000, 'how': 'mien', 'kh': False, 'bh': 0}, format='json')
    # HĐ món 1: dòng phí đủ → đóng món; bớt phí: nhân viên cần PIN
    fee = lambda t: {'pid': 'dv-phikt', 'vid': None, 'unit': 'lần', 'qty': 1, 'total': t, 'note': f'Phí kiểm tra {no}-2'}  # noqa: E731
    sc = {'no': no, 'items': [1], 'scans': {'1': 'q'}, 'recv': CO(no)}
    r = lan.post('/api/v1/sales/invoices', {**bill('dv4a', [fee(30000)], 30000), 'sc': sc}, format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'
    tok = appr_token(User.objects.get(name='Chủ'), User.objects.get(name='Lan'))
    r = lan.post('/api/v1/sales/invoices', {**bill('dv4b', [fee(30000)], 30000), 'sc': {**sc, 'appr': tok}}, format='json')
    assert r.status_code == 201, r.json()
    assert ScItem.objects.get(sc__no=no, i=1).st == 'tra'
    assert 'bớt phí 20000đ (Chủ)' in ScLog.objects.filter(sc__no=no, ev='tra', i=1).last().txt
    # món 0 (đồng ý sửa, phí miễn): HĐ chỉ có công, không cần PIN
    cong = {'pid': 'dv-khac', 'vid': None, 'unit': 'lần', 'qty': 1, 'total': 120000, 'note': f'Sửa {no}-1'}
    r = lan.post('/api/v1/sales/invoices', {**bill('dv4c', [cong], 120000), 'sc': {'no': no, 'items': [0], 'scans': {'0': 'q'}, 'recv': CO(no)}}, format='json')
    assert r.status_code == 201, r.json()
