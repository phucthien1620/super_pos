"""MH-15 đợt 1 (DUYỆT WIREFRAME mh-15.html): trả NCC cả hàng chưa có phiếu nhập — SL chia vào phiếu nhập cũ (mới trước), phần thiếu = dòng
không gắn phiếu (giá vốn hiện tại, Chủ / Người nhà sửa, chặn ≤ 0 / > 3 lần vốn) · xem trước giá (chỉ Chủ / Người nhà) · phần không phiếu không tính "đã trả" của phiếu nào."""
from purchase.services import debts
from purchase.tests import KEO_L, draft, shop, stock  # noqa: F401

T = '/api/v1/purchase/tns'
ONG = {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây'}
KEO = {'pid': 'keo', 'vid': None, 'unit': 'thùng'}


def test_tra_hang_chua_co_phieu_nhap(shop):  # noqa: F811
    chu, lan, sid = shop
    # nhân viên gom được hàng chưa từng nhập của NCC (không thấy giá, không gửi giá được)
    r = lan.post(T, {'sid': sid, 'items': [{**ONG, 'qty': 5, 'np': 1}]}, format='json')
    assert r.status_code == 201 and 'val' not in r.data['tn'] and 'np' not in r.data['tn']['items'][0]
    assert lan.post(T, {'preview': 1, 'sid': sid, 'items': [{**ONG, 'qty': 5}]}, format='json').status_code == 403
    p = chu.post(T, {'preview': 1, 'sid': sid, 'items': [{**ONG, 'qty': 5}, {**KEO, 'qty': 0}]}, format='json').json()
    assert p['rows'][0] == {'pcs': [], 'miss': 5, 'np': 30600} and p['rows'][1]['miss'] == 0 and p['val'] == 153000  # giá vốn hiện tại
    assert 'phải > 0' in chu.post(T, {'sid': sid, 'items': [{**ONG, 'qty': 5, 'np': 0}]}, format='json').json()['message']
    assert 'gấp hơn 3 lần' in chu.post(T, {'sid': sid, 'items': [{**ONG, 'qty': 5, 'np': 92000}]}, format='json').json()['message']
    # keo: 1 thùng có phiếu nhập PN000001 (480.000), thùng thứ 2 không phiếu
    chu.post('/api/v1/purchase/receipts', draft('m1', sid, [KEO_L]), format='json')
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm', 'lines': [{'pid': 'keo', 'v': 48}]}, format='json')
    p = chu.post(T, {'preview': 1, 'sid': sid, 'items': [{**KEO, 'qty': 2}]}, format='json').json()['rows'][0]
    assert p['pcs'] == [{'pno': 'PN000001', 'qty': 1, 'price': 480000}] and p['miss'] == 1 and p['np'] > 0
    d0 = debts()[sid]
    t = chu.post(T, {'sid': sid, 'items': [{**ONG, 'qty': 5, 'np': 32000}, {**KEO, 'qty': 2, 'np': 470000}], 'now': {'how': 'debt'}}, format='json').json()['tn']
    assert [(x['pid'], x['qty'], x['price'], x['src']) for x in t['lines']] == [('ong', 5, 32000, 'chưa có phiếu nhập'), ('keo', 1, 480000, 'PN000001'), ('keo', 1, 470000, 'chưa có phiếu nhập')]
    assert t['st'] == 'xong' and t['val'] == 160000 + 950000 and t['from'] == 'PN000001'
    assert debts()[sid] == d0 - 1110000 and stock('ong', '21-1.6') == 55 and stock('keo') == 0
    rl = {x['no']: x['lines'][0].get('ret') for x in chu.get('/api/v1/purchase').json()['rc']}
    assert rl['PN000001'] == 1  # chỉ phần có phiếu tính "đã trả"
    p = chu.post(T, {'preview': 1, 'sid': sid, 'items': [{**KEO, 'qty': 1}]}, format='json').json()['rows'][0]
    assert p['pcs'] == [] and p['miss'] == 1  # phiếu đã trả hết → phần sau không gắn phiếu
