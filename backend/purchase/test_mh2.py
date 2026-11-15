"""MH-2 Trả NCC theo bước ("đồng ý MH-C2"): gom (nhân viên, không giá) → đóng gói (giữ hàng) → giao NCC (Chủ / Người nhà, trừ kho, chặn tồn thiếu,
chia nhiều phiếu nhập) → hoàn tất (NCC nhận một phần: phần còn lại về kho; trừ nợ đúng phần nhận) · huỷ · Trả ngay · phiếu dừng lâu."""
from datetime import timedelta

from django.utils import timezone

from cash.models import Cash
from purchase.models import Tn
from purchase.services import debts
from purchase.tests import KEO_L, draft, shop, stock  # noqa: F401

T = '/api/v1/purchase/tns'
IT = {'pid': 'keo', 'vid': None, 'unit': 'thùng'}


def test_tra_ncc_theo_buoc(shop):  # noqa: F811
    chu, lan, sid = shop
    chu.post('/api/v1/purchase/receipts', draft('m1', sid, [KEO_L]), format='json')  # PN000001 480.000 / thùng
    chu.post('/api/v1/purchase/receipts', draft('m2', sid, [{**KEO_L, 'price': 500000}]), format='json')  # PN000002 500.000 (mới hơn)
    d0 = debts()[sid]
    assert stock('keo') == 48
    assert lan.post(T, {'sid': sid, 'items': [{**IT, 'qty': 3}]}, format='json').json()['message'].endswith('chỉ còn trả được 2 thùng')
    r = lan.post(T, {'sid': sid, 'items': [{**IT, 'qty': 2}], 'why': 'Hàng lỗi'}, format='json')
    assert r.status_code == 201 and r.data['tn']['st'] == 'gom' and 'val' not in r.data['tn']  # nhân viên không thấy giá
    no = r.data['tn']['no']
    assert stock('keo') == 48 and debts()[sid] == d0  # đang gom: chưa trừ kho, chưa đụng nợ
    assert [t['no'] for t in lan.get('/api/v1/purchase').json()['tn']] == [no]
    j = lan.post(f'{T}/{no}', {'do': 'goi'}, format='json').json()
    assert j['tn']['st'] == 'goi' and j['hold'] == {'keo|': 48}
    assert chu.get('/api/v1/catalog').json()['hold'] == {'keo|': 48}  # POS: tồn bán được = tồn − giữ
    assert lan.post(f'{T}/{no}', {'do': 'giao'}, format='json').status_code == 403  # đụng kho / nợ: chỉ Chủ / Người nhà
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm', 'lines': [{'pid': 'keo', 'v': 30}]}, format='json')
    assert 'không đủ trả 48' in chu.post(f'{T}/{no}', {'do': 'giao', 'by': 'Hùng'}, format='json').json()['message']  # tồn thiếu → chặn
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm', 'lines': [{'pid': 'keo', 'v': 48}]}, format='json')
    j = chu.post(f'{T}/{no}', {'do': 'giao', 'by': 'Hùng'}, format='json').json()
    t = j['tn']
    assert t['st'] == 'giao' and t['gBy'] == 'Hùng' and t['from'] == 'PN000002, PN000001' and t['val'] == 980000 and j['hold'] == {}
    assert [(x['src'], x['price']) for x in t['lines']] == [('PN000002', 500000), ('PN000001', 480000)]  # chia nhiều phiếu nhập, mới trước
    assert stock('keo') == 0 and debts()[sid] == d0  # giao NCC: trừ kho, chưa trừ nợ (chờ NCC xác nhận)
    assert chu.post(f'{T}/{no}', {'do': 'huy'}, format='json').status_code == 400  # đã giao thì không huỷ
    t = chu.post(f'{T}/{no}', {'do': 'xong', 'acc': [1, 0], 'rej': 'kho', 'how': 'debt'}, format='json').json()['tn']
    assert t['st'] == 'xong' and t['val'] == 500000 and t['how'] == 'debt' and t['lines'][1]['acc'] == 0
    assert stock('keo') == 24 and debts()[sid] == d0 - 500000  # phần NCC không nhận về kho; trừ nợ đúng phần nhận
    rl = {x['no']: x['lines'][0].get('ret') for x in chu.get('/api/v1/purchase').json()['rc']}
    assert rl['PN000002'] == 1 and not rl['PN000001']  # thùng về kho được trả lại lần sau
    # huỷ khi còn gom · mở lại để gom
    n2 = lan.post(T, {'sid': sid, 'items': [{**IT, 'qty': 1}]}, format='json').data['tn']['no']
    assert lan.post(f'{T}/{n2}', {'do': 'goi'}, format='json').json()['tn']['st'] == 'goi'
    assert lan.post(f'{T}/{n2}', {'do': 'gom'}, format='json').json()['tn']['st'] == 'gom'
    assert lan.post(T, {'no': n2, 'items': [{**IT, 'qty': 1}], 'why': 'Sai quy cách'}, format='json').data['tn']['why'] == 'Sai quy cách'
    assert lan.post(f'{T}/{n2}', {'do': 'huy'}, format='json').json()['tn']['st'] == 'huy' and stock('keo') == 24
    # phiếu dừng lâu → Việc cần làm
    n3 = lan.post(T, {'sid': sid, 'items': [{**IT, 'qty': 1}]}, format='json').data['tn']['no']
    Tn.objects.filter(no=n3).update(st_at=timezone.now() - timedelta(days=9))
    assert [(x['no'], x['days']) for x in lan.get(T).json()] == [(n3, 9)] and 'val' not in lan.get(T).json()[0]
    # Trả ngay (xe NCC lấy luôn): đi hết các bước, NCC hoàn tiền mặt
    assert lan.post(T, {'sid': sid, 'items': [{**IT, 'qty': 1}], 'now': {'how': 'cash'}}, format='json').status_code == 403
    Tn.objects.filter(no=n3).update(st='huy')
    t = chu.post(T, {'sid': sid, 'items': [{**IT, 'qty': 1}], 'now': {'how': 'cash'}}, format='json').json()['tn']
    assert t['st'] == 'xong' and t['how'] == 'cash' and t['val'] == 480000 and stock('keo') == 0
    assert sum(c.amt for c in Cash.objects.filter(no=t['no'])) == 480000
    assert [x['st'] for x in Tn.objects.order_by('id').values('st')][:1] == ['xong']


def test_tra_ncc_qua_nha_xe_mh6(shop):  # noqa: F811
    chu, lan, sid = shop
    chu.post('/api/v1/purchase/receipts', draft('x1', sid, [KEO_L]), format='json')
    nx = {'name': 'Nhà xe Phương Nam', 'phone': '0909555101', 'kind': 'nx', 'ben': 'Bến xe Miền Tây', 'tuyen': 'SG – Cần Thơ'}
    x = chu.post('/api/v1/sales/drivers', nx, format='json').json()
    d = next(y for y in x['drivers'] if y['id'] == x['id'])
    assert d['kind'] == 'nx' and d['ben'] == 'Bến xe Miền Tây' and d['tuyen'] == 'SG – Cần Thơ'
    no = lan.post(T, {'sid': sid, 'items': [{**IT, 'qty': 1}]}, format='json').data['tn']['no']
    lan.post(f'{T}/{no}', {'do': 'goi'}, format='json')
    assert chu.post(f'{T}/{no}', {'do': 'giao', 'ship': {'how': 'xe'}}, format='json').json()['message'] == 'Chọn nhà xe'
    t = chu.post(f'{T}/{no}', {'do': 'giao', 'ship': {'how': 'xe', 'xe': x['id'], 'bn': 'BN-88', 'cuoc': 30000, 'cuocBy': 'ch'}}, format='json').json()['tn']
    assert t['ship']['xeName'] == 'Nhà xe Phương Nam' and t['ship']['lay'] is False and stock('keo') == 0  # gửi xe: trừ kho
    assert [(c.cat, c.amt) for c in Cash.objects.filter(no=no)] == [('Cước gửi xe trả NCC', -30000)]  # cửa hàng trả cước → phiếu chi
    assert 'bấm "NCC đã lấy ở nhà xe" trước' in chu.post(f'{T}/{no}', {'do': 'xong'}, format='json').json()['message']
    Tn.objects.filter(no=no).update(st_at=timezone.now() - timedelta(days=3))
    s = chu.get(T).json()
    assert [(y['no'], y['xe'], y['xePhone'], y['supPhone']) for y in s] == [(no, 'Nhà xe Phương Nam', '0909555101', '0283000100')]  # nhắc sau 2 ngày
    assert lan.post(f'{T}/{no}', {'do': 'lay'}, format='json').status_code == 403
    assert chu.post(f'{T}/{no}', {'do': 'lay'}, format='json').json()['tn']['ship']['lay'] is True
    assert chu.get(T).json() == []  # đã lấy: hết nhắc (bước giao còn mốc 7 ngày)
    assert chu.post(f'{T}/{no}', {'do': 'xong', 'how': 'debt'}, format='json').json()['tn']['st'] == 'xong'
    # đóng gói 3 ngày chưa giao → nhắc (2 ngày)
    chu.post('/api/v1/purchase/receipts', draft('x2', sid, [KEO_L]), format='json')
    n2 = lan.post(T, {'sid': sid, 'items': [{**IT, 'qty': 1}]}, format='json').data['tn']['no']
    Tn.objects.filter(no=n2).update(st='goi', st_at=timezone.now() - timedelta(days=3))
    assert [y['no'] for y in lan.get(T).json()] == [n2]
