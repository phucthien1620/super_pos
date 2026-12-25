"""KH-1 ("đồng ý KH-1"): người mua hộ / giới thiệu — mỗi người một vai · bên chịu nợ (sổ nợ đi theo) · bên nhận điểm (chỉ thành viên) ·
hoa hồng % chốt lúc bán trên tiền hàng sau giảm, trả hàng trừ theo phần trả · trả hoa hồng chỉ Chủ (trừ nợ / tiền mặt) · nhân viên ngoài không thấy số tiền."""
from cash.models import Cash
from catalog.tests import user
from sales.models import Invoice
from sales.tests import bill, keo, shop  # noqa: F401

HUNG = {'id': 'c2', 'name': 'Anh Hùng thầu', 'type': 'than', 'member': False, 'group': 'Lẻ', 'phone': '0903000777', 'limit': 500000}
BA = {'id': 'c3', 'name': 'Chú Ba', 'type': 'than', 'member': True, 'group': 'Lẻ', 'phone': '0903000888', 'limit': 0}


def _bal(c, cid):
    return next(x for x in c.get('/api/v1/sales/customers').json() if x['id'] == cid)


def test_kh1_roles_payer_points_commission(shop):  # noqa: F811
    chu, lan = shop
    for x in (HUNG, BA):
        assert chu.post('/api/v1/sales/customers', x, format='json').status_code == 201
    post = lambda c, b: c.post('/api/v1/sales/invoices', b, format='json')  # noqa: E731
    # mỗi người một vai
    r = post(lan, bill('k0', [keo(1, 24000)], 24000, {'cash': 24000}, buyer='c1'))
    assert r.status_code == 400 and 'một vai' in r.json()['message']
    assert post(lan, bill('k0b', [keo(1, 24000)], 24000, {'cash': 24000}, ref='walk')).status_code == 400
    # C2 bên chịu nợ = người mua hộ: nợ vào sổ c2, khách hàng c1 không nợ; C3 điểm chuyển sang c1 (thành viên)
    r = post(lan, bill('k1', [keo(2, 48000)], 48000, {'debt': 48000}, buyer='c2', payer='buyer', ptsTo='other'))
    assert r.status_code == 201, r.json()
    inv = Invoice.objects.get(no=r.json()['no'])
    assert inv.customer_id == 'c2' and inv.khach_id == 'c1' and inv.buyer_id == 'c2' and inv.hh == 0
    assert _bal(chu, 'c2')['debt'] == 48000 and _bal(chu, 'c1')['debt'] == 0
    assert post(lan, bill('k1b', [keo(1, 24000)], 24000, {'cash': 24000}, buyer='c2', payer='buyer', ptsTo='other', cid='c3')).status_code == 201
    r = post(lan, bill('k1c', [keo(1, 24000)], 24000, {'cash': 24000}, cid='c3', buyer='c2', ptsTo='other'))  # bên kia (c2) không là thành viên
    assert r.status_code == 400 and r.json()['details']['field'] == 'ptsTo'
    # C5 % chỉ Chủ đổi; HĐ trước khi bật không có hoa hồng
    shop_ = chu.get('/api/v1/catalog').json()['shop']
    nha = user('Cô Hoa', 'nha')
    assert nha.put('/api/v1/catalog/settings/shop', {**shop_, 'hh': 5}, format='json').status_code == 403
    assert chu.put('/api/v1/catalog/settings/shop', {**shop_, 'hh': 101}, format='json').status_code == 400
    assert chu.put('/api/v1/catalog/settings/shop', {**shop_, 'hh': 5}, format='json').status_code == 200
    r = post(lan, bill('k2', [keo(4, 96000)], 86000, {'cash': 86000}, ref='c3', discount={'type': 'vnd', 'val': 10000}))
    no = r.json()['no']
    assert Invoice.objects.get(no=no).hh == 4300  # 5% × (96.000 − 10.000)
    chu.put('/api/v1/catalog/settings/shop', {**shop_, 'hh': 10}, format='json')
    assert Invoice.objects.get(no=no).hh == 4300  # % chốt lúc bán
    # trả 1/4 hàng → hoa hồng trừ theo phần trả
    rb = {'hd': no, 'rq': [1], 'reason': 'thừa', 'back': 'kho', 'how': 'Tiền mặt', 'rows': [{'i': 0, 'qty': 1, 'refund': 21500}]}
    rt = lan.post('/api/v1/sales/returns', rb, format='json')
    assert rt.status_code in (200, 201), rt.json()
    ro = chu.get('/api/v1/sales/customers/c3/roles').json()
    g = next(x for x in ro['groups'] if x['g'] == 'ref:c1')  # MHH-1 A1: gom theo người
    assert g['hh'] == 3225 and ro['left'] == 3225
    row = next(x for x in chu.get('/api/v1/sales/customers/c3/roles/inv', {'g': 'ref:c1'}).json()['rows'] if x['no'] == no)
    assert row['hh'] == 4300 and row['back'] == 1075
    # nhân viên ngoài: thấy HĐ, không thấy tiền hoa hồng
    rl = lan.get('/api/v1/sales/customers/c3/roles').json()
    assert 'hh' not in rl and 'hh' not in rl['groups'][0]
    assert 'hh' not in lan.get('/api/v1/sales/customers/c3/roles/inv', {'g': 'ref:c1'}).json()['rows'][0]
    assert lan.get('/api/v1/sales/hh').status_code == 403
    assert chu.get('/api/v1/sales/hh').json()['rows'][0] == {'cid': 'c3', 'name': 'Chú Ba', 'n': 1, 'goods': 86000, 'hh': 3225, 'paid': 0, 'left': 3225}
    # trả hoa hồng: chỉ Chủ, không quá số còn; tiền mặt → phiếu chi Sổ quỹ
    assert lan.post('/api/v1/sales/hh/pay', {'cid': 'c3', 'amt': 1000, 'how': 'tm'}, format='json').status_code == 403
    assert chu.post('/api/v1/sales/hh/pay', {'cid': 'c3', 'amt': 4000, 'how': 'tm'}, format='json').json()['details']['field'] == 'amt'
    p = chu.post('/api/v1/sales/hh/pay', {'cid': 'c3', 'amt': 1225, 'how': 'tm'}, format='json').json()
    assert p['left'] == 2000 and Cash.objects.get(no=p['no']).amt == -1225
    # trừ vào nợ: c3 hạn mức 0 → không trừ quá nợ đang có
    assert chu.post('/api/v1/sales/hh/pay', {'cid': 'c3', 'amt': 2000, 'how': 'no'}, format='json').status_code == 400
    # lịch sử HĐ ghi đủ vai trò (in lại)
    h = next(x for x in chu.get('/api/v1/sales/invoices').json()['invoices'] if x['no'] == Invoice.objects.get(uid='k1').no)
    assert h['roles'] == {'khach': 'Anh Tùng', 'buyer': 'Anh Hùng thầu', 'payer': 'buyer'}
