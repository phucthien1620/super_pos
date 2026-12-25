"""MH-15 đợt 2 (DUYỆT WIREFRAME mh-15b.html, "ok" 2026-12-14): cách xử lý Trả / NCC đổi / NCC sửa · đổi / sửa giao xong dừng ở Đang ở NCC ·
Nhận hàng về nhiều lần (cộng kho, chặn quá SL còn) · phần còn lại: chờ / trừ nợ / hoàn tiền / bỏ · phí sửa ghi nợ / phiếu chi · Việc cần làm › Đang ở NCC."""
from cash.models import Cash
from purchase.services import debts
from purchase.tests import shop, stock  # noqa: F401

T = '/api/v1/purchase/tns'
ONG = {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây'}


def test_ncc_doi(shop):  # noqa: F811
    chu, lan, sid = shop
    t = lan.post(T, {'sid': sid, 'kind': 'doi', 'items': [{**ONG, 'qty': 3}]}, format='json').json()['tn']
    assert t['kind'] == 'doi' and t['st'] == 'gom'
    t = chu.post(T, {'no': t['no'], 'sid': sid, 'kind': 'tra', 'items': [{**ONG, 'qty': 3}]}, format='json').json()['tn']
    assert t['kind'] == 'tra'  # đổi được cách xử lý khi Đang gom
    no = t['no']
    chu.post(T, {'no': no, 'sid': sid, 'kind': 'doi', 'items': [{**ONG, 'qty': 3}]}, format='json')
    for to in ('goi', 'giao'):
        assert chu.post(f'{T}/{no}', {'do': to}, format='json').status_code == 200
    assert stock('ong', '21-1.6') == 57
    assert 'Nhận hàng về' in chu.post(f'{T}/{no}', {'do': 'xong'}, format='json').json()['message']
    assert lan.post(f'{T}/{no}', {'do': 've', 'back': [1]}, format='json').status_code == 403
    a = lan.get(T + '?away=1').json()
    assert [(x['no'], x['kind'], x['left']) for x in a] == [(no, 'doi', 3)] and 'val' not in a[0]
    assert no not in [x['no'] for x in chu.get(T).json()]  # không lặp ở "dừng quá 7 ngày"
    t = chu.post(f'{T}/{no}', {'do': 've', 'back': [1]}, format='json').json()['tn']
    assert t['st'] == 'giao' and t['lines'][0]['back'] == 1 and stock('ong', '21-1.6') == 58
    assert 'từ 0 tới 2' in chu.post(f'{T}/{no}', {'do': 've', 'back': [5]}, format='json').json()['message']
    assert 'Phí sửa' in chu.post(f'{T}/{no}', {'do': 've', 'back': [1], 'fee': 1000}, format='json').json()['message']
    d0 = debts().get(sid, 0)
    t = chu.post(f'{T}/{no}', {'do': 've', 'back': [1], 'rest': 'debt'}, format='json').json()['tn']
    assert t['st'] == 'xong' and t['how'] == 'debt' and t['val'] == 30600 and stock('ong', '21-1.6') == 59
    assert debts().get(sid, 0) == d0 - 30600 and chu.get(T + '?away=1').json() == []


def test_ncc_sua_phi(shop):  # noqa: F811
    chu, lan, sid = shop
    t = chu.post(T, {'sid': sid, 'kind': 'sua', 'items': [{**ONG, 'qty': 2}], 'now': {}}, format='json').json()['tn']
    no = t['no']
    assert t['st'] == 'giao' and t['kind'] == 'sua' and stock('ong', '21-1.6') == 58  # giao ngay: dừng ở Đang ở NCC
    d0 = debts().get(sid, 0)
    t = chu.post(f'{T}/{no}', {'do': 've', 'back': [2], 'fee': 50000, 'feeHow': 'debt'}, format='json').json()['tn']
    assert t['st'] == 'xong' and t['how'] == 'none' and t['fee'] == 50000 and stock('ong', '21-1.6') == 60
    assert debts().get(sid, 0) == d0 + 50000
    t = chu.post(T, {'sid': sid, 'kind': 'sua', 'items': [{**ONG, 'qty': 1}], 'now': {}}, format='json').json()['tn']
    t = chu.post(f'{T}/{t["no"]}', {'do': 've', 'back': [0], 'rest': 'bo', 'fee': 20000, 'feeHow': 'cash'}, format='json').json()['tn']
    assert t['st'] == 'xong' and t['how'] == 'none' and t['val'] == 0 and stock('ong', '21-1.6') == 59
    assert Cash.objects.filter(cat='Phí sửa hàng NCC', amt=-20000).count() == 1
    # phiếu trả thường không có bước nhận về
    t = chu.post(T, {'sid': sid, 'items': [{**ONG, 'qty': 1}], 'now': {'how': 'debt'}}, format='json').json()['tn']
    assert t['kind'] == 'tra' and t['st'] == 'xong'
