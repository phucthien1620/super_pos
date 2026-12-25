"""DV-19 (wireframe dv-19.html, "đồng ý" 2026-12-08): gửi ngoài — vốn công + vật tư NCC tách dòng, giá tính khách riêng ·
gõ lúc nhận về hoặc sau (bước gk) · nhân viên không thấy vốn · HĐ trả máy: vốn từng dòng (công / vật tư / tiền xe) · Bảo hành mặc định 0."""
from catalog.services import free_svc
from catalog.test_hh5 import bill, shop, stock  # noqa: F401 (fixture)
from purchase.models import Supplier
from purchase.services import debts
from svc.models import Sc, ScItem
from svc.services import ct_of, front, gk_due, money_left

S = '/api/v1/svc/sc'
H = {'name': 'Bác Hai', 'phone': '0912 555 999', 'hen': '2099-01-01'}
CT = [{'t': 'c', 'n': 'Công NCC sửa', 'q': 1, 'v': 150000, 'k': 250000}, {'t': 'v', 'n': 'Cảm biến tải', 'q': 1, 'v': 320000},
      {'t': 'v', 'n': 'Pin sạc 6V', 'q': 2, 'v': 60000, 'k': 100000}]


def test_gia_khach(shop):  # noqa: F811
    chu, lan = shop
    sp = Supplier.objects.create(id='s-hn', name='Hữu Nghị')
    no = lan.post(S, {**H, 'items': [{'name': 'Cân ghế', 'kind': 'sc', 'tt': 'Cũ'}]}, format='json').json()['no']
    st = lambda i, a, c=chu, **k: c.post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    st(0, 'kiem'), st(0, 'bg', cong=0, lk=[]), st(0, 'dong', who=''), st(0, 'gui', ref=f's:{sp.id}')  # báo giá 0đ = chưa có giá
    r = st(0, 've', kq='sua', scan='q', ck='co', ct=CT, cost=1, pay='no')
    assert r.status_code == 200, r.json()
    e = r.json()['items'][0]['ext']
    assert e['cost'] == 530000 and len(e['ct']) == 3 and debts()[sp.id] == 530000  # tiền hãng = tổng vốn, vào nợ NCC như cũ
    it = ScItem.objects.get(sc__no=no, i=0)
    assert [x['n'] for x in gk_due(it)] == ['Công NCC sửa', 'Cảm biến tải', 'Pin sạc 6V'] and money_left(it)
    j = front(Sc.objects.get(no=no), False)['items'][0]
    assert all('v' not in x for x in j['ext']['ct']) and 'cost' not in j['ext'] and j['bgk'] is False  # nhân viên: không vốn
    assert st(0, 'gk', c=lan, ct=CT).status_code == 403
    bad = [{**CT[0], 'v': 100000}, *CT[1:]]
    assert 'phải bằng tiền hãng 530.000đ' in st(0, 'gk', ct=bad).json()['message']
    ct = [CT[0], {**CT[1], 'k': 400000}, CT[2]]
    r = st(0, 'gk', ct=ct)
    assert r.status_code == 200 and 'Cảm biến tải 400.000đ' in r.json()['logs'][-1]['txt']
    assert front(Sc.objects.get(no=no), False)['logs'][-1]['txt'] == 'cập nhật giá khách gửi ngoài'
    # chưa lập HĐ: không trả không tiền
    assert 'lập HĐ' in lan.post(f'{S}/{no}/tra', {'items': [0], 'scans': {'0': 'q'}, 'recv': {'k': 'co', 'scan': no}}, format='json').json()['message']
    free_svc()  # dịch vụ "Công lắp / sửa (khác)" (máy thật đã có)
    ln = lambda t, n: {'pid': 'dv-khac', 'vid': None, 'unit': 'lần', 'qty': 1, 'total': t, 'note': n}  # noqa: E731
    lines = [ln(250000, f'Sửa {no}-1 · Cân ghế'), ln(100000, f'Vật tư {no}-1 · Pin sạc 6V × 2'), ln(400000, f'Vật tư {no}-1 · Cảm biến tải × 1')]
    r = lan.post('/api/v1/sales/invoices', {**bill('dv19', lines, 750000), 'sc': {'no': no, 'items': [0], 'scans': {'0': 'q'}, 'recv': {'k': 'co', 'scan': no}}}, format='json')
    assert r.status_code == 201, r.json()
    h = next(x for x in chu.get('/api/v1/sales/invoices').json()['invoices'] if x['no'] == r.json()['no'])
    c0 = h['lines'][0]['c'] - 150000  # vốn riêng dòng dịch vụ (nếu có)
    assert h['lines'][1]['c'] - c0 == 60000 and h['lines'][2]['c'] - c0 == 320000  # vật tư khớp theo tên, không theo thứ tự
    assert chu.get('/api/v1/reports/svc').json()['c1']['cp'] == sum(x['c'] for x in h['lines'])  # không cộng tiền hãng lần hai
    # Bảo hành: tính khách mặc định 0 → không phải thu
    b = ScItem(kind='bh', ext={'back': '2026-12-08', 'cost': 90000}, lk=[])
    assert ct_of(b)[0]['k'] == 0 and not gk_due(b) and not money_left(b)


def test_sua_tien_hang_tach(shop):  # noqa: F811
    chu, _ = shop
    sp = Supplier.objects.create(id='s-hn', name='Hữu Nghị')
    no = chu.post(S, {**H, 'items': [{'name': 'Cân', 'kind': 'sc', 'tt': 'Cũ'}]}, format='json').json()['no']
    st = lambda a, **k: chu.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st('kiem'), st('bg', cong=0, lk=[]), st('dong', who=''), st('gui', ref=f's:{sp.id}'), st('ve', kq='sua', scan='q', ck='cb')
    assert 'Chưa ghi tiền hãng' in st('gk', ct=CT).json()['message']
    assert st('cost', ct=CT[:1], pay='no').json()['items'][0]['ext']['cost'] == 150000
    assert 'Tổng vốn không đổi' in st('cost2', ct=[{**CT[0], 'v': 100000}, {**CT[1], 'v': 50000}], why='tách').json()['message']
    e = st('cost2', ct=CT, why='NCC thay thêm vật tư').json()['items'][0]['ext']
    assert e['cost'] == 530000 and len(e['ct']) == 3 and debts()[sp.id] == 530000
    assert 'tên vật tư' in st('gk', ct=[*CT, {'t': 'v', 'n': '', 'v': 0}]).json()['message']
