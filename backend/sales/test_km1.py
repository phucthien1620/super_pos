"""KM-1 đợt 1 ("đồng ý" 2026-11-30, wireframe km-1.html W2 / W3 / W4): KM tay trên dòng — POS gửi tiền sau KM, máy chủ kiểm giá sàn theo giá bán,
quyền 'km' (nhân viên chưa tick → mã duyệt), KM ≤ tiền dòng, cần lý do · giá cũ theo khách lấy giá bán · Giảm giá bill vượt bớt lẻ cần quyền KM ·
đổi trả hoàn không quá tiền sau KM · báo cáo thẻ KM."""
from rest_framework.test import APIClient

from core.models import User
from sales.models import Invoice, InvoiceLine
from sales.services import _pm_row
from catalog.test_hh5 import bill, shop  # noqa: F401 (fixture)

S = '/api/v1/sales/invoices'


def keo(q, total, km=None):
    return {'pid': 'keo', 'vid': '', 'unit': 'lon', 'qty': q, 'total': total, **({'km': km} if km else {})}


def tok(c, who='Chủ'):
    return c.post('/api/v1/auth/approve', {'user': User.objects.get(name=who).id, 'pin': '204816', 'why': 'KM'}, format='json').json()['tok']


def test_km_dong_quyen_gia(shop):  # noqa: F811
    chu, lan = shop
    tang = {'v': 24000, 'k': 'n', 'x': 1, 'w': 'Khách quen'}
    r = lan.post(S, bill('a', [keo(2, 24000, tang)], 24000), format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'  # nhân viên chưa có quyền KM
    r = lan.post(S, bill('a', [keo(2, 24000, {**tang, 'ap': tok(lan)})], 24000), format='json')
    assert r.status_code == 201, r.json()  # 12.000 / lon < giá sàn 22.000 nhưng phần thấp là KM: không hỏi giá sàn
    ln = InvoiceLine.objects.get(inv__uid='a')
    assert ln.total == 24000 and ln.km['v'] == 24000 and ln.km['w'] == 'Khách quen' and ln.km['by'] == 'Chủ'
    inv = Invoice.objects.get(uid='a')
    assert inv.info['km'] == 24000 and inv.info['sub'] == 24000 and any(x['why'] == 'km' for x in inv.info['appr'])
    assert _pm_row(ln, True)['p'] == 24000  # giá cũ theo khách = giá bán, không phải giá sau KM
    h = chu.get(S, {'no': inv.no}).json()
    row = next(x for x in (h if isinstance(h, list) else h['invoices']) if x['no'] == inv.no)
    assert row['lines'][0]['km']['v'] == 24000 and 'by' not in row['lines'][0]['km'] and row['t']['km'] == 24000
    # chặn: KM lớn hơn tiền dòng · thiếu lý do · hàng gõ tay
    assert chu.post(S, bill('b', [keo(1, -1000, {'v': 25000, 'w': 'x'})], 0), format='json').json()['message'] == 'total: không được âm'  # KM > tiền dòng
    assert 'cần lý do' in chu.post(S, bill('c', [keo(1, 0, {'v': 24000})], 0), format='json').json()['message']
    # nhân viên được tick quyền KM → làm thẳng; Chủ làm thẳng
    me = User.objects.get(name='Lan')
    chu.patch(f'/api/v1/auth/staff/{me.id}', {'perms': ['km']}, format='json')
    lan = APIClient()
    lan.force_authenticate(User.objects.get(name='Lan'))  # bản người dùng mới (đã có quyền)
    assert lan.post(S, bill('d', [keo(1, 0, {'v': 24000, 'k': 'all', 'w': 'Mua nhiều'})], 0), format='json').status_code == 201
    assert InvoiceLine.objects.get(inv__uid='d').km['by'] == 'Lan'
    # báo cáo: thẻ KM
    assert chu.get('/api/v1/reports/sales').json()['cards']['km'] == 48000


def test_giam_bill_va_tra(shop):  # noqa: F811
    chu, lan = shop
    b = {**bill('g', [keo(2, 48000)], 43000), 'discount': {'type': 'vnd', 'val': 5000}}
    assert lan.post(S, b, format='json').json()['code'] == 'need_approval'  # vượt bớt lẻ 1.000đ
    assert lan.post(S, {**bill('g1', [keo(2, 48000)], 47000), 'discount': {'type': 'vnd', 'val': 1000}}, format='json').status_code == 201
    assert lan.post(S, {**b, 'discAppr': tok(lan)}, format='json').status_code == 201
    assert chu.post(S, {**b, 'uid': 'g2'}, format='json').status_code == 201
    # trả hàng: hoàn không quá tiền sau KM
    chu.post(S, bill('t', [keo(2, 24000, {'v': 24000, 'k': 'n', 'x': 1, 'w': 'Khách quen'})], 24000), format='json')
    no = Invoice.objects.get(uid='t').no
    rt = lambda uid, f: chu.post(S, {**bill(uid, [], -f), 'pay': {}, 'ret': {'hd': no, 'rows': [{'i': 0, 'qty': 1, 'refund': f}]}}, format='json')  # noqa: E731
    assert rt('t1', 24000).json()['code'] == 'mismatch'
    r = rt('t2', 12000)
    assert r.status_code == 201, r.json()


SET = {'id': 's1', 'n': 'Mua keo tặng ống', 'min': 2, 'per': 'moi', 'gifts': [{'opts': [{'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'q': 1}]}], 'pids': ['keo']}


def ong(q, km=None):
    return {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'qty': q, 'total': 0, **({'km': km} if km else {})}


def test_bo_km(shop):  # noqa: F811
    """KM-1 đợt 2: bộ KM (cài đặt kmSets, Chủ / Người nhà) · quà / giảm đúng bộ đang chạy → nhân viên không cần PIN · quá SL / sai hàng / bộ tắt → cần quyền KM."""
    chu, lan = shop
    K = '/api/v1/catalog/settings/kmSets'
    assert lan.put(K, [SET], format='json').status_code == 403
    assert chu.put(K, [{**SET, 'gifts': []}], format='json').json()['message'].endswith('cần ít nhất một ưu đãi (tặng hàng / giảm)')
    assert chu.put(K, [{**SET, 'from': '2026-12-31', 'to': '2026-01-01'}], format='json').status_code == 400
    assert chu.put(K, [SET, {**SET, 'id': 's2', 'giam': {'k': 'pct', 'x': 5}, 'gifts': []}], format='json').status_code == 400  # trùng tên
    assert chu.put(K, [SET, {**SET, 'id': 's2', 'n': 'Keo giảm 5%', 'giam': {'k': 'pct', 'x': 5}, 'gifts': []}], format='json').status_code == 200
    assert [s['id'] for s in chu.get('/api/v1/catalog').json()['kmSets']] == ['s1', 's2']
    gift = {'v': 76000, 'k': 'all', 'x': 0, 'w': 'x', 'set': 's1', 'par': 0, 'gi': 0}
    r = lan.post(S, {**bill('k1', [keo(4, 96000), ong(2, gift)], 96000), 'kmx': ['s9']}, format='json')
    assert r.status_code == 201, r.json()  # 4 lon // mua từ 2 = tặng 2 cây, không PIN
    ln = InvoiceLine.objects.filter(inv__uid='k1').order_by('id')[1]
    assert ln.km['set'] == 's1' and ln.km['w'] == 'Mua keo tặng ống' and ln.km['by'] == 'Lan' and ln.total == 0
    inv = Invoice.objects.get(uid='k1')
    assert inv.info['kmx'] == ['s9'] and not any(x['why'] == 'km' for x in inv.info['appr'])
    assert lan.post(S, bill('k2', [keo(4, 96000), ong(3, {**gift, 'v': 114000})], 96000), format='json').json()['code'] == 'need_approval'  # quá SL
    assert lan.post(S, bill('k3', [keo(1, 24000), ong(1, {**gift, 'v': 38000})], 24000), format='json').json()['code'] == 'need_approval'  # chưa đủ mua từ 2
    # giảm đúng bộ s2 (5% trên dòng keo) → không PIN; sai mức → cần quyền
    r = lan.post(S, bill('k4', [keo(2, 45600, {'v': 2400, 'k': 'pct', 'x': 5, 'w': 'x', 'set': 's2'})], 45000), format='json')
    assert r.status_code == 201, r.json()
    assert lan.post(S, bill('k5', [keo(2, 43200, {'v': 4800, 'k': 'pct', 'x': 10, 'w': 'x', 'set': 's2'})], 43000), format='json').json()['code'] == 'need_approval'
    # bộ tắt → như KM tay
    chu.put(K, [{**SET, 'on': False}], format='json')
    assert lan.post(S, bill('k6', [keo(4, 96000), ong(2, gift)], 96000), format='json').json()['code'] == 'need_approval'
    # báo cáo hiệu quả bộ KM (W8)
    rp = {x['id']: x for x in chu.get('/api/v1/reports/km').json()}
    assert rp['s1']['hd'] == 1 and rp['s1']['v'] == 76000 and rp['s1']['c'] == 61200 and rp['s1']['dt'] == 96000  # 2 cây × vốn 30.600
    assert rp['s2']['hd'] == 1 and rp['s2']['v'] == 2400 and rp['s9']['bo'] == 1
    assert lan.get('/api/v1/reports/km').status_code == 403


def test_bo_km_don_vi_chinh(shop):  # noqa: F811
    """K1 (TKM-1 2026-11-30): "Mỗi 2 lon tặng 1 ống" — dòng bán 1 thùng (12 lon) quy ra 12 lon → tặng tới 6 ống không PIN; 7 ống cần quyền."""
    from catalog.models import Product
    chu, lan = shop
    Product.objects.filter(id='keo').update(units=[{'n': 'lon', 'f': 1}, {'n': 'thùng', 'f': 12}])
    assert chu.put('/api/v1/catalog/settings/kmSets', [SET], format='json').status_code == 200
    thung = {'pid': 'keo', 'vid': '', 'unit': 'thùng', 'qty': 1, 'total': 288000}
    gift = {'k': 'all', 'x': 0, 'w': 'x', 'set': 's1', 'par': 0, 'gi': 0}
    r = lan.post(S, bill('t1', [thung, ong(6, {**gift, 'v': 228000})], 288000), format='json')
    assert r.status_code == 201, r.json()
    assert lan.post(S, bill('t2', [thung, ong(7, {**gift, 'v': 266000})], 288000), format='json').json()['code'] == 'need_approval'
