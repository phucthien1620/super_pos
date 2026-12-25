"""PTT-1 ("đồng ý PTT-1" 2026-11-24): trả trước NCC gắn đơn mua (R1 a, chưa có đơn → đơn nhanh) · phiếu nhập từ đơn tự trừ phần đã trả ·
đơn đóng còn dư → NCC đang giữ tiền, tự trừ phiếu nhập sau (R2 a) · nhà xe: hẹn tới, đã nhận ở nhà xe (người lấy, số kiện)."""
from cash.models import Cash
from purchase.models import Po
from purchase.tests import KEO_L, draft, shop, stock  # noqa: F401

OR, PP, RC = '/api/v1/purchase/orders', '/api/v1/purchase/prepay', '/api/v1/purchase/receipts'


def _st(c):
    return c.get('/api/v1/purchase').json()


def _po(j, no):
    return next(p for p in j['po'] if p['no'] == no)


def _rc(j, no):
    return next(p for p in j['rc'] if p['no'] == no)


def test_tra_truoc_tru_dan_va_du(shop):  # noqa: F811
    chu, lan, sid = shop
    no = chu.post(OR, {'orders': [{'sid': sid, 'lines': [{**KEO_L, 'qty': 2}]}]}, format='json').json()['nos'][0]
    assert lan.post(PP, {'po': no, 'amt': 1000000}, format='json').status_code == 403  # chỉ Chủ / Người nhà
    assert chu.post(PP, {'po': no, 'amt': 0}, format='json').status_code == 400
    j = chu.post(PP, {'po': no, 'amt': 1000000, 'm': 'Chuyển khoản', 'note': 'cọc'}, format='json').json()
    assert j['po'] == no and _po(j['pur'], no)['pre'] == [1000000, 0] and j['pur']['pre']['w'] == {sid: 1000000}
    assert [c.amt for c in Cash.objects.filter(cat='Trả trước NCC')] == [-1000000]
    assert 'pre' not in _po(_st(lan), no)  # nhân viên không thấy tiền trả trước
    # nhận 1 thùng (480.000): tự trừ, không cho trả ngay thêm
    bad = chu.post(RC, draft('p0', sid, [{**KEO_L, 'qty': 1}], pay=1, **{'from': no}), format='json')
    assert bad.status_code == 400 and 'trả trước' in bad.json()['message']
    pn1 = chu.post(RC, draft('p1', sid, [{**KEO_L, 'qty': 1}], **{'from': no}), format='json').json()['no']
    j = _st(chu)
    assert _rc(j, pn1)['paid'] == 480000 and _po(j, no)['pre'] == [1000000, 480000] and j['pre']['w'] == {sid: 520000}
    # đóng đơn (thiếu 1 thùng) bằng phiếu nhập kế: 480.000 nữa → dư 40.000 NCC giữ
    pn2 = chu.post(RC, draft('p2', sid, [{**KEO_L, 'qty': 0.5, 'price': 960000}], short='close', **{'from': no}), format='json').json()['no']
    j = _st(chu)
    assert _po(j, no)['st'] == 'Hoàn tất (thiếu)' and _rc(j, pn2)['paid'] == 480000 and j['pre'] == {'w': {}, 'h': {sid: 40000}}
    # phiếu nhập sau của NCC (không theo đơn) tự trừ phần NCC giữ
    pn3 = chu.post(RC, draft('p3', sid, [{**KEO_L, 'qty': 1}]), format='json').json()['no']
    j = _st(chu)
    assert _rc(j, pn3)['paid'] == 40000 and j['pre']['h'] == {}
    assert stock('keo') > 0


def test_don_nhanh_va_nha_xe(shop):  # noqa: F811
    chu, _, sid = shop
    j = chu.post(PP, {'sid': sid, 'amt': 300000, 'note': 'lô ống tháng 12'}, format='json').json()
    po = Po.objects.get(no=j['po'])
    assert po.lines == [] and po.st == 'Đã gửi' and _po(j['pur'], po.no)['pre'] == [300000, 0]
    x = chu.post('/api/v1/sales/drivers', {'name': 'Xe Phương Nam', 'phone': '0907000111', 'kind': 'nx'}, format='json').json()['id']
    assert chu.post(f'{OR}/{po.no}/xe', {'xe': x, 'd': '2026-01-10', 'hen': '2026-01-09'}, format='json').json()['message'] == 'Ngày hẹn tới trước ngày gửi'
    o = _po(chu.post(f'{OR}/{po.no}/xe', {'xe': x, 'k': 3, 'd': '2026-01-10', 'hen': '2026-01-12', 'cuoc': 120000}, format='json').json()['pur'], po.no)
    assert o['xe']['hen'] == '2026-01-12' and o['st'] == 'Hàng ở nhà xe'
    o = _po(chu.post(f'{OR}/{po.no}/xe', {'lay': {'by': 'Tâm', 'k': 3}}, format='json').json()['pur'], po.no)
    assert o['xe']['lay'] is True and (o['xe']['layBy'], o['xe']['layK']) == ('Tâm', 3)
    assert chu.post(f'{OR}/{po.no}/xe', {'lay': {'k': 3}}, format='json').status_code == 400  # đã nhận rồi
