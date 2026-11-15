"""Kho K1 ("đồng ý K1-1…K1-4"): đợt kiểm theo NCC (m tháng) + nhóm, bỏ tick, giao người đếm; nhân viên không nhận NCC / tồn máy / vốn;
lượt đếm cộng dồn, quét cộng thêm, món ngoài phạm vi; bán trong lúc đếm → tồn sau duyệt = đếm + biến động; lệch lớn chỉ Chủ; luôn PIN;
xuất huỷ quy đổi đơn vị + huỷ phiếu ngược (PIN Chủ); thẻ kho cân."""
from datetime import timedelta

from django.utils import timezone

from catalog.tests import user
from core.models import User
from purchase.models import Pn
from purchase.tests import KEO_L, ONG_L, draft
from sales.tests import bill, keo, shop, stock  # noqa: F401 — fixture shop

A = '/api/v1/stock/audits'


def pin(c, who):
    return c.post('/api/v1/auth/approve', {'user': User.objects.get(name=who).id, 'pin': '204816', 'why': 'Duyệt'}, format='json').json()['tok']


def test_kiem_kho_k1(shop):  # noqa: F811
    chu, lan = shop
    ha = user('Hà', 'nha')
    lid = User.objects.get(name='Lan').id
    a1 = chu.post('/api/v1/purchase/suppliers', {'name': 'Bình Minh'}, format='json').json()['id']
    a2 = chu.post('/api/v1/purchase/suppliers', {'name': 'Tiền Phong'}, format='json').json()['id']
    assert chu.post('/api/v1/purchase/receipts', draft('r1', a1, [ONG_L]), format='json').status_code == 201
    assert chu.post('/api/v1/purchase/receipts', draft('r2', a2, [KEO_L]), format='json').status_code == 201
    Pn.objects.filter(supplier_id=a2).update(inv_date=(timezone.localdate() - timedelta(days=270)).isoformat())  # nhập keo 9 tháng trước
    n = {x['name']: x['n'] for x in chu.get('/api/v1/stock/ncc?m=6').json()}
    assert chu.get('/api/v1/stock/ncc?m=6').json()[0]['keys'] == [['ong', '21-1.6']]
    assert n == {'Bình Minh': 1, 'Tiền Phong': 0} and {x['name']: x['n'] for x in chu.get('/api/v1/stock/ncc?m=12').json()}['Tiền Phong'] == 1
    assert lan.get('/api/v1/stock/ncc').status_code == 403
    # tạo đợt: NCC Bình Minh (6 tháng) + nhóm Sơn (keo, sơn 5L); bỏ tick sơn 5L; giao Lan
    sc = {'ncc': [a1], 'm': 6, 'cats': ['son']}
    assert lan.post(A, {'sc': sc, 'who': [lid]}, format='json').status_code == 403
    assert chu.post(A, {'sc': {}, 'who': [lid]}, format='json').status_code == 400
    d = chu.post(A, {'sc': sc, 'off': [['son5', '5L']], 'who': [lid], 'note': 'nghi giao thiếu'}, format='json').json()
    assert d['no'] == 'KK000001' and [(x['pid'], x['vid']) for x in d['lines']] == [('keo', None), ('ong', '21-1.6')] and 'Bình Minh' in d['scTxt']
    # nhân viên: chỉ danh sách + lượt, không phạm vi / NCC / ghi chú / tồn máy / vốn
    ls = lan.get(A).json()
    assert ls == [{'no': 'KK000001', 'st': 'dem', 'blind': True, 'n': 2, 'done': 0}]
    j = lan.get(A + '/KK000001').json()
    assert not {'sc', 'scTxt', 'note', 'who'} & set(j) and not {'sys', 'cur', 'cost', 'val'} & set(j['lines'][0])
    assert user('Hùng', 'nv').get(A + '/KK000001').status_code == 403  # không giao cho Hùng
    # đếm: Lan gõ 100 Ø21, quét keo 2 lần (+1); Chủ đếm 3 keo ở Kho sau → cộng dồn 5
    assert lan.post(A + '/KK000001/count', {'pid': 'ong', 'vid': '21-1.6', 'q': 100}, format='json').status_code == 200
    for _ in range(2):
        lan.post(A + '/KK000001/count', {'pid': 'keo', 'add': True, 'q': 1}, format='json')
    j = chu.post(A + '/KK000001/count', {'pid': 'keo', 'q': 3, 'shelf': 'Kho sau'}, format='json').json()
    k = j['lines'][0]
    assert k['cnt'] == 5 and [t['q'] for t in k['t']] == [2, 3] and k['sys'] == 74  # 50 + 1 thùng nhập (24)
    # quét món ngoài đợt → thêm, nhãn ngoài phạm vi
    j = lan.post(A + '/KK000001/count', {'pid': 'son5', 'vid': '5L', 'add': True, 'q': 1}, format='json').json()
    assert j['lines'][-1]['ext'] and j['lines'][-1]['cnt'] == 1
    assert lan.post(A + '/KK000001/count', {'pid': 'ong', 'vid': '99', 'q': 1}, format='json').status_code == 400
    # POS bán 2 keo trong lúc đếm (không khoá)
    assert lan.post('/api/v1/sales/invoices', bill('u1', [keo(2, 48000)], 48000, {'cash': 48000}), format='json').status_code == 201
    assert lan.post(A + '/KK000001/done', format='json').json()['st'] == 'cho'
    assert lan.get(A + '/KK000001').status_code == 403 and lan.post(A + '/KK000001/act', {'a': 'duyet'}, format='json').status_code == 403
    j = chu.get(A + '/KK000001').json()
    k = j['lines'][0]
    assert (k['sys'], k['cnt'], k['d'], k['mv'], k['neu']) == (74, 5, -69, -2, 3) and j['big'] and j['nd'] == 3
    # luôn PIN; lệch lớn: Người nhà không duyệt được
    assert chu.post(A + '/KK000001/act', {'a': 'duyet'}, format='json').status_code == 403
    assert ha.post(A + '/KK000001/act', {'a': 'duyet', 'appr': pin(ha, 'Hà')}, format='json').status_code == 403
    j = chu.post(A + '/KK000001/act', {'a': 'duyet', 'appr': pin(chu, 'Chủ'), 'why': {'keo|': 'Mất / thất thoát'}}, format='json').json()
    assert j['st'] == 'duyet' and j['adj'] == 'ĐC-0002' and j['ap'] == 'Chủ' and stock('keo') == 3 and stock('ong') == 100 and stock('son5') == 1
    assert chu.post(A + '/KK000001/act', {'a': 'duyet', 'appr': pin(chu, 'Chủ')}, format='json').status_code == 400
    # đợt nhỏ không lệch lớn: Người nhà duyệt được; món chưa đếm "coi là 0"
    d = ha.post(A, {'sc': {'picks': [['ong', '']]}, 'who': [lid]}, format='json').json()
    assert [x['vid'] for x in d['lines']] == ['21-1.6', '27-1.8']
    ha.post(A + '/KK000002/count', {'pid': 'ong', 'vid': '21-1.6', 'q': 100}, format='json')
    assert ha.post(A + '/KK000002/done', format='json').status_code == 200
    j = ha.post(A + '/KK000002/act', {'a': 'duyet', 'appr': pin(ha, 'Hà'), 'z': [['ong', '27-1.8']]}, format='json').json()
    assert j['st'] == 'duyet' and j['adj'] == '' and j['ap'] == 'Hà'  # không món nào lệch
    # xuất huỷ: 1 thùng keo = 24 lon? còn 3 lon → xuất 1 lon (vượt tồn vẫn được)
    assert lan.post('/api/v1/stock/xh', {}, format='json').status_code == 403
    assert chu.post('/api/v1/stock/xh', {'kind': 'xh', 'why': '', 'lines': [{'pid': 'keo', 'unit': 'lon', 'qty': 1}]}, format='json').status_code == 400
    r = chu.post('/api/v1/stock/xh', {'kind': 'xh', 'why': 'Hỏng', 'note': 'móp', 'lines': [{'pid': 'keo', 'unit': 'lon', 'qty': 1}]}, format='json').json()
    assert r['no'] == 'XH000001' and stock('keo') == 2 and r['list'][0]['val'] == 20000 and r['list'][0]['why'] == 'Hỏng · móp'
    assert chu.post('/api/v1/stock/xh/XH000001/undo', {}, format='json').status_code == 403  # luôn PIN Chủ
    assert ha.post('/api/v1/stock/xh/XH000001/undo', {'appr': pin(ha, 'Hà')}, format='json').status_code == 403
    r = chu.post('/api/v1/stock/xh/XH000001/undo', {'appr': pin(chu, 'Chủ')}, format='json').json()
    assert r['no'] == 'XH000002' and stock('keo') == 3 and r['list'][1]['undo'] == 'XH000002' and r['list'][0]['rev'] == 'XH000001'
    assert chu.post('/api/v1/stock/xh/XH000001/undo', {'appr': pin(chu, 'Chủ')}, format='json').status_code == 400
    # thẻ kho: đầu + nhập − xuất = cuối = tồn
    c = chu.get('/api/v1/stock/card?pid=keo').json()
    assert c['open'] + c['tin'] - c['tout'] == c['close'] == 3 and [x['k'] for x in c['rows']][-3:] == ['Kiểm kho', 'Xuất huỷ', 'Huỷ phiếu xuất']
    assert c['rows'][-1]['bal'] == 3 and 'cost' in c['rows'][-1]
    assert lan.get('/api/v1/stock/card?pid=keo').status_code == 403
    # sổ chứng từ thấy phiếu xuất
    rows = chu.get('/api/v1/books?types=kho').json()['rows']
    assert any(x['no'] == 'XH000001' for x in rows)


def test_mon_o_dot_khac_kk1(shop):  # noqa: F811
    """KK-1 ("đồng ý KK-C1"): món đang ở đợt khác chưa duyệt → mọi vai trò thấy số đợt + trạng thái + tên người đếm (không thêm tồn / vốn cho nhân viên)."""
    chu, lan = shop
    lid, cid = User.objects.get(name='Lan').id, User.objects.get(name='Chủ').id
    a = chu.post(A, {'sc': {'picks': [['keo', ''], ['ong', '']]}, 'who': [lid]}, format='json').json()['no']
    b = chu.post(A, {'sc': {'picks': [['keo', '']]}, 'who': [cid]}, format='json').json()['no']
    j = lan.get(f'{A}/{a}').json()
    keo = next(x for x in j['lines'] if x['pid'] == 'keo')
    assert keo['other'] == [b] and j['others'] == {b: {'st': 'dem', 'who': ['Chủ']}}
    assert not {'sys', 'cur', 'cost', 'val'} & set(keo) and all('other' not in x for x in j['lines'] if x['pid'] != 'keo')
    assert chu.get(f'{A}/{b}').json()['others'] == {a: {'st': 'dem', 'who': ['Lan']}}
    chu.post(f'{A}/{b}/act', {'a': 'huy'}, format='json')
    assert lan.get(f'{A}/{a}').json()['others'] == {}  # đợt kia huỷ → hết nhãn


def test_duyet_tung_phan_kk3(shop):  # noqa: F811
    """KK-3 ("đồng ý KK-C3"): đếm tới đâu duyệt tới đó — duyệt các món đã chọn ra phiếu ngay, món đó khoá (không đếm lại, không tính lệch nữa);
    duyệt phần còn lại → Đã duyệt, đủ các phiếu điều chỉnh."""
    chu, lan = shop
    lid = User.objects.get(name='Lan').id
    no = chu.post(A, {'sc': {'picks': [['keo', ''], ['ong', '21-1.6']]}, 'who': [lid]}, format='json').json()['no']
    lan.post(f'{A}/{no}/count', {'pid': 'keo', 'q': 45}, format='json')
    lan.post(f'{A}/{no}/done', format='json')
    k0 = stock('keo')
    assert chu.post(f'{A}/{no}/act', {'a': 'duyet', 'keys': [['ong', '21-1.6']], 'appr': pin(chu, 'Chủ')}, format='json').status_code == 400  # chưa đếm
    j = chu.post(f'{A}/{no}/act', {'a': 'duyet', 'keys': [['keo', '']], 'appr': pin(chu, 'Chủ')}, format='json').json()
    keo = next(x for x in j['lines'] if x['pid'] == 'keo')
    assert j['st'] == 'cho' and keo['dn'].startswith('ĐC') and 'val' not in keo and j['adjs'] == [keo['dn']] and stock('keo') == 45 != k0
    assert j['nd'] == 0  # tổng lệch chỉ phần chưa duyệt
    chu.post(f'{A}/{no}/act', {'a': 'lai'}, format='json')
    r = lan.post(f'{A}/{no}/count', {'pid': 'keo', 'q': 1}, format='json')
    assert r.status_code == 400 and 'đã duyệt' in r.json()['message']
    lan.post(f'{A}/{no}/count', {'pid': 'ong', 'vid': '21-1.6', 'q': 3}, format='json')
    lan.post(f'{A}/{no}/done', format='json')
    j = chu.post(f'{A}/{no}/act', {'a': 'duyet', 'appr': pin(chu, 'Chủ')}, format='json').json()
    assert j['st'] == 'duyet' and len(j['adjs']) == 2 and stock('keo') == 45
