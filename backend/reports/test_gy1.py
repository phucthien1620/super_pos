"""GY-C2 Báo cáo ("đồng ý GY-C1…C4", wireframe gop-y-1.html phần 2 + 6): mốc tháng (cuts) · chia theo khách / nhóm khách (khách mua nhanh gộp,
Cộng = thẻ, nợ hiện tại) · tab Mua hàng: phiếu nhập − trả NCC đã chốt, đã trả, nợ, Mua lẻ, chia theo nhóm hàng (Cộng = thẻ) · Excel · nhân viên 403."""
from datetime import timedelta

from django.utils import timezone

from catalog.tests import user
from purchase.services import debts
from purchase.tests import KEO_L, ONG_L, draft, shop  # noqa: F401
from reports.test_r1 import inv

R = '/api/v1/reports/'


def test_gy1_bao_cao(shop):  # noqa: F811
    chu, lan, sid = shop
    t = timezone.localdate()
    # mua: PN1 NCC 480.000 + 2 × 1.800.000 × 97% = 3.972.000 · PN2 mua lẻ trả đủ · trả NCC 1 thùng keo 480.000 · trả nợ 1.000.000
    assert chu.post('/api/v1/purchase/receipts', draft('g1', sid, [KEO_L, ONG_L]), format='json').status_code == 201
    r = chu.post('/api/v1/purchase/receipts', draft('g2', None, [{**KEO_L, 'price': 450000}], place='Chợ', pay=450000, noSup=True), format='json')
    assert r.status_code == 201, r.data
    chu.post('/api/v1/purchase/returns', {'no': 'PN000001', 'qtys': [1, 0], 'how': 'debt', 'why': 'Hàng lỗi'}, format='json')
    chu.post('/api/v1/purchase/pays', {'sid': sid, 'amt': 1000000, 'm': 'Tiền mặt'}, format='json')
    b = chu.get(R + 'buy').json()
    assert b['cards'] == {'mua': 3972000 + 450000, 'tra': 480000, 'paid': 1000000, 'no': float(debts()[sid]), 'pn': 2}
    rs = {x['k']: x for x in b['rows']}
    assert rs['Bình Minh đại lý']['thuan'] == 3492000 and rs['Bình Minh đại lý']['no'] == 3972000 - 480000 - 1000000
    assert rs['Mua lẻ']['le'] and 'no' not in rs['Mua lẻ'] and b['rows'][0]['k'] == 'Bình Minh đại lý'  # xếp mua thuần giảm dần
    nh = chu.get(R + 'buy', {'by': 'nhom'}).json()['rows']
    assert round(sum(x['mua'] for x in nh)) == b['cards']['mua'] and round(sum(x['tra'] for x in nh)) == 480000 and len(nh) == 2
    keo = next(x for x in nh if x['tra'])  # trả hàng vào đúng nhóm của keo
    assert round(keo['mua']) == 480000 + 450000 and keo['pn'] == 2
    # bán: khách Thầu 2 HĐ (1 còn nợ) + khách mua nhanh 1 HĐ
    k = chu.post('/api/v1/sales/customers', {'name': 'Anh Tư', 'group': 'Thầu', 'limit': 1000000}, format='json').json()['id']
    inv(chu, 'g3', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'total': 48000}], 48000, {'cash': 48000}, cid=k)
    inv(chu, 'g4', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000}], 24000, {'debt': 24000}, cid=k)
    inv(chu, 'g5', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000}], 24000, {'cash': 24000})
    s = chu.get(R + 'sales', {'by': 'khach'}).json()
    kh = {x['k']: x for x in s['rows']}
    assert kh['Anh Tư']['dt'] == 72000 and kh['Anh Tư']['hd'] == 2 and kh['Anh Tư']['grp'] == 'Thầu' and kh['Anh Tư']['no'] == 24000
    assert kh['Khách mua nhanh']['walk'] and kh['Khách mua nhanh']['dt'] == 24000 and sum(x['dt'] for x in s['rows']) == s['cards']['dt'] == 96000
    g = {x['k']: x for x in chu.get(R + 'sales', {'by': 'nhomk'}).json()['rows']}
    assert g['Thầu']['n'] == 1 and g['Thầu']['dt'] == 72000 and g['Thầu']['no'] == 24000 and g['Khách mua nhanh']['n'] == 0 and 'no' not in g['Khách mua nhanh']
    # mốc tháng: 2 mốc trong kỳ 6 ngày → 2 cột, số hôm nay ở mốc sau
    a, m = (t - timedelta(days=5)).isoformat(), (t - timedelta(days=2)).isoformat()
    c = chu.get(R + 'sales', {'from': a, 'to': t.isoformat(), 'cuts': f'{a},{m}'}).json()
    assert c['cuts'] and [x['d'] for x in c['days']] == [a, m] and c['days'][1]['dt'] == 96000 and c['days'][0]['dt'] == 0
    assert chu.get(R + 'sales', {'from': a, 'to': t.isoformat(), 'cuts': m}).status_code == 400  # mốc đầu phải = từ
    mo = chu.get(R + 'sales', {'from': a, 'to': t.isoformat(), 'cuts': f'{a},{m}', 'by': 'ngay'}).json()['rows']
    assert [(x['k'], x['dt']) for x in mo] == [(m, 96000)]  # bảng theo tháng
    assert [x['mua'] for x in chu.get(R + 'buy', {'from': a, 'to': t.isoformat(), 'cuts': f'{a},{m}'}).json()['days']] == [0, 4422000]
    # Excel + quyền
    for tab, by in (('buy', 'nhom'), ('buy', 'ncc'), ('sales', 'khach'), ('sales', 'nhomk')):
        assert chu.post(R + 'xlsx', {'tab': tab, 'by': by, 'kyl': 'Năm 2026'}, format='json').status_code == 200
    assert lan.get(R + 'buy').status_code == 403
    assert user('Hoa', 'nha').get(R + 'buy').status_code == 200
