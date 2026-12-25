"""MH-11 ("đồng ý" 2026-11-28): đơn mua nhận một phần → phần thiếu: chuyển Cần mua / bỏ mua (lý do mặc định) → hết chờ = Hoàn tất (thiếu); hoàn tác."""
from purchase.tests import KEO_L, draft, shop  # noqa: F401

R, OR = '/api/v1/purchase/receipts', '/api/v1/purchase/orders'


def test_mh11_phan_thieu(shop):  # noqa: F811
    chu, lan, sid = shop
    ong = {'pid': 'ong', 'vid': '21-1.6', 'unit': 'thùng', 'qty': 2, 'price': 100000}
    no = chu.post(OR, {'orders': [{'sid': sid, 'lines': [{**KEO_L, 'qty': 3}, ong]}], 'need': []}, format='json').data['nos'][0]
    chu.post(R, draft('m1', sid, [{**KEO_L, 'qty': 1, 'ord': 3}], **{'from': no, 'short': 'open'}), format='json')  # nhận 1/3 keo, giữ đơn
    S = f'{OR}/{no}/short'
    assert lan.post(S, {'lines': [{'i': 0, 'a': 'bo'}]}, format='json').status_code == 403
    r = chu.post(S, {'lines': [{'i': 0, 'a': 'need'}]}, format='json')
    assert r.status_code == 200, r.json()
    po = next(x for x in r.data['pur']['po'] if x['no'] == no)
    assert po['st'] == 'Nhận một phần' and po['lines'][0]['x'] == 2
    nd = next(x for x in r.data['pur']['need'] if x['pid'] == 'keo')
    assert nd['qty'] == 48 and nd['src'] == 'ncc' and no in nd['note'] and nd['osid'] == sid
    k = r.data['k']
    r = chu.post(S, {'lines': [{'i': 1, 'a': 'bo'}]}, format='json').data  # bỏ ống, lý do mặc định → hết chờ
    po = next(x for x in r['pur']['po'] if x['no'] == no)
    assert po['st'] == 'Hoàn tất (thiếu)' and po['lines'][1]['xs'][0]['why'] == 'NCC không có hàng'
    assert chu.post(S, {'lines': [{'i': 1, 'a': 'bo'}]}, format='json').status_code == 400  # đơn đã đóng
    r = chu.post(S, {'undo': r['k']}, format='json').data
    assert next(x for x in r['pur']['po'] if x['no'] == no)['st'] == 'Nhận một phần'
    r = chu.post(S, {'undo': k}, format='json').data  # hoàn tác chuyển Cần mua → bớt Cần mua
    assert not any(x['pid'] == 'keo' and x.get('src') == 'ncc' for x in r['pur']['need'])
    assert next(x for x in r['pur']['po'] if x['no'] == no)['lines'][0]['x'] == 0
