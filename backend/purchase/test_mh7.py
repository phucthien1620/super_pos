"""MH-7 nhận hàng NCC gửi qua nhà xe ("đồng ý MH-C7"): Chủ ghi đã gửi xe (nhà xe, kiện, cước) → "Hàng ở nhà xe", nhân viên không thấy cước ·
bỏ gửi xe về trạng thái trước · không huỷ đơn khi hàng ở xe · nhân viên đã lấy (chờ nhập giá) → hết nhắc, Chủ nhập giá thì đơn cộng đã nhận + phiếu chi cước ·
hàng gửi không theo đơn → đơn rỗng."""
from cash.models import Cash
from purchase.models import Po
from purchase.tests import KEO_L, draft, shop, stock  # noqa: F401

OR = '/api/v1/purchase/orders'


def test_nhan_hang_qua_nha_xe(shop):  # noqa: F811
    chu, lan, sid = shop
    x = chu.post('/api/v1/sales/drivers', {'name': 'Chành Hùng Thịnh', 'phone': '0907112233', 'kind': 'nx'}, format='json').json()['id']
    no = chu.post(OR, {'orders': [{'sid': sid, 'lines': [{**KEO_L, 'qty': 2}]}]}, format='json').json()['nos'][0]
    assert lan.post(f'{OR}/{no}/xe', {'xe': x}, format='json').status_code == 403  # chỉ Chủ / Người nhà
    assert chu.post(f'{OR}/{no}/xe', {}, format='json').json()['message'] == 'Chọn nhà xe'
    j = chu.post(f'{OR}/{no}/xe', {'xe': x, 'k': 3, 'bn': 'BN 0451', 'cuoc': 80000}, format='json').json()
    o = next(p for p in j['pur']['po'] if p['no'] == no)
    assert o['st'] == 'Hàng ở nhà xe' and o['xe']['xeName'] == 'Chành Hùng Thịnh'
    assert (o['xe']['k'], o['xe']['cuoc'], o['xe']['cuocBy']) == (3, 80000, 'ch')
    s = next(p for p in lan.get('/api/v1/purchase').json()['po'] if p['no'] == no)
    assert s['xe']['k'] == 3 and 'cuoc' not in s['xe'] and 'cuocBy' not in s['xe']  # nhân viên không thấy cước
    assert chu.put(f'{OR}/{no}', {'st': 'Đã huỷ'}, format='json').status_code == 400  # hàng đã ở nhà xe: không huỷ đơn
    # bỏ gửi xe (ghi nhầm) → trạng thái trước
    assert next(p for p in chu.post(f'{OR}/{no}/xe', {'off': 1}, format='json').json()['pur']['po'] if p['no'] == no)['st'] == 'Đã gửi'
    chu.post(f'{OR}/{no}/xe', {'xe': x, 'k': 3, 'cuoc': 80000}, format='json')
    # nhân viên lấy về, kiểm đếm → chờ nhập giá; hết nhắc (lay)
    pn = lan.post('/api/v1/purchase/receipts', draft('n1', sid, [{**KEO_L, 'qty': 2}], **{'from': no}), format='json').json()['no']
    assert Po.objects.get(no=no).xe['lay'] is True and stock('keo') == 0
    # Chủ nhập giá: phiếu chờ vẫn cộng vào đơn (không cần gửi lại from), cước → phiếu chi, hết gửi xe
    r = chu.post('/api/v1/purchase/receipts', draft('n2', sid, [{**KEO_L, 'qty': 2}], no=pn, fee=80000), format='json')
    assert r.status_code == 201, r.data
    po = Po.objects.get(no=no)
    assert po.st == 'Hoàn tất' and po.xe == {} and po.recs == [pn] and stock('keo') == 48
    assert [c.amt for c in Cash.objects.filter(cat='Phí vận chuyển nhập')] == [-80000]
    # gửi không theo đơn → đơn rỗng; nhận hàng tự do → Hoàn tất
    assert chu.post(f'{OR}/moi/xe', {'xe': x}, format='json').json()['message'] == 'Chọn NCC'
    j = chu.post(f'{OR}/moi/xe', {'sid': sid, 'xe': x, 'cuocBy': 'ncc', 'd': '2099-01-01'}, format='json').json()
    assert j['message'] == 'Ngày gửi sau hôm nay'
    j = chu.post(f'{OR}/moi/xe', {'sid': sid, 'xe': x, 'cuocBy': 'ncc'}, format='json').json()
    o = next(p for p in j['pur']['po'] if p['no'] == j['no'])
    assert o['lines'] == [] and o['st'] == 'Hàng ở nhà xe' and o['xe']['cuocBy'] == 'ncc'
    chu.post('/api/v1/purchase/receipts', draft('n3', sid, [KEO_L], **{'from': j['no']}), format='json')
    assert Po.objects.get(no=j['no']).st == 'Hoàn tất' and stock('keo') == 72
