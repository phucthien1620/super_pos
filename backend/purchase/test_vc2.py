"""VC-2 (DUYỆT WIREFRAME hd-dk1.html 2026-12-12): Việc cần làm › Trả trước NCC › Đã gọi NCC → ghi chú vào đơn mua + ngày nhắc lại (ngày cần hàng mới)."""
from datetime import timedelta

from django.utils import timezone

from purchase.tests import KEO_L, shop  # noqa: F401

OR = '/api/v1/purchase/orders'


def test_vc2_goi_ncc(shop):  # noqa: F811
    chu, lan, sid = shop
    no = chu.post(OR, {'orders': [{'sid': sid, 'lines': [KEO_L]}], 'need': []}, format='json').data['nos'][0]
    t = timezone.localdate()
    assert lan.put(f'{OR}/{no}', {'hen': t.isoformat()}, format='json').status_code == 403  # chỉ Chủ / Người nhà
    assert chu.put(f'{OR}/{no}', {'hen': (t - timedelta(days=1)).isoformat()}, format='json').status_code == 400
    assert chu.put(f'{OR}/{no}', {'hen': 'x'}, format='json').status_code == 400
    r = chu.put(f'{OR}/{no}', {'hen': (t + timedelta(days=1)).isoformat(), 'note': 'thứ 2 gửi xe'}, format='json')
    assert r.status_code == 200, r.json()
    po = next(x for x in r.data['pur']['po'] if x['no'] == no)
    assert po['expOff'] == 1 and po['st'] == 'Đã gửi' and po['log'][-1]['by'] == 'Chủ' and 'thứ 2 gửi xe' in po['log'][-1]['t']
