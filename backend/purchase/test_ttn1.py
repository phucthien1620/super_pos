"""TTN-1: gõ thành tiền dòng phiếu nhập → lưu thành tiền chốt `tt`; tiền hàng / nợ NCC đúng số đó (không lệch do làm tròn giá sau CK × SL).
tt không khớp đơn giá × SL (quá phần làm tròn) → bỏ qua, tính như cũ."""
from purchase.tests import KEO_L, draft, shop  # noqa: F401


def _l(**kw):
    return {**KEO_L, 'unit': 'thùng', 'qty': 7, 'price': 28000, 'dT': 'đ', 'dV': 28000 - 190000 / 7, **kw}


def test_tt_chot(shop):  # noqa: F811
    chu, _, sid = shop
    r = chu.post('/api/v1/purchase/receipts', draft('t0', sid, [_l()]), format='json')
    assert r.status_code == 201, r.data
    assert r.data['pur']['rc'][0]['goods'] == 190001  # cũ: 27.143 × 7
    r = chu.post('/api/v1/purchase/receipts', draft('t1', sid, [_l(tt=190000)]), format='json')
    rc = r.data['pur']['rc'][0]
    assert rc['goods'] == 190000 and rc['payable'] == 190000 and rc['lines'][0]['tt'] == 190000
    r = chu.post('/api/v1/purchase/receipts', draft('t2', sid, [_l(tt=150000)]), format='json')  # không khớp → bỏ qua
    assert r.data['pur']['rc'][0]['goods'] == 190001


def test_tt_dcn(shop):  # noqa: F811  TTN-1 đợt 2: điều chỉnh giá nhập gõ thành tiền → nợ NCC đúng số đó; sửa giá không kèm tt → bỏ tt cũ
    chu, _, sid = shop
    no = chu.post('/api/v1/purchase/receipts', draft('d0', sid, [{**KEO_L, 'qty': 7, 'price': 30000}]), format='json').data['no']
    r = chu.post(f'/api/v1/purchase/receipts/{no}/dcn', {'lines': [{'i': 0, 'price': 28000, 'dT': 'đ', 'dV': 28000 - 190000 / 7, 'tt': 190000}], 'why': 'HĐ NCC 190.000'}, format='json')
    assert r.status_code == 201 and r.data['dn'] == -20000, r.data
    rc = next(x for x in chu.get('/api/v1/purchase').json()['rc'] if x['no'] == no)
    assert rc['payable'] == 190000 and rc['lines'][0]['tt'] == 190000
    chu.post(f'/api/v1/purchase/receipts/{no}/dcn', {'lines': [{'i': 0, 'price': 29000, 'dT': '%', 'dV': 0}], 'why': 'đổi giá'}, format='json')
    rc = next(x for x in chu.get('/api/v1/purchase').json()['rc'] if x['no'] == no)
    assert rc['payable'] == 203000 and 'tt' not in rc['lines'][0]
