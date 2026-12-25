"""MHH-1 đợt 2 ("làm đợt 2", wireframe mhh-1.html B1–B4): mức hưởng riêng hàng → nhóm (gồm nhóm con) → ngoại lệ khách → % chung ·
người giới thiệu chưa đặt dùng % chung tiệm · tính trên tiền dòng sau giảm · quầy sửa % (chỉ Chủ / Người nhà, tăng quá mức ghi duyệt) ·
Trừ ngay chỉ khi người mua hộ trả tiền / chịu nợ · trả hàng trừ theo dòng · hưởng thêm dòng / HĐ / khách / cả người · sổ một người · trả tiền."""
from cash.models import Cash
from sales.models import HhPay, Invoice
from sales.test_kh1 import BA, HUNG
from sales.tests import bill, keo, shop  # noqa: F401

ONG = {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'qty': 1, 'total': 38000}
RATE = {'how': 'sau', 'pct': 2, 'cats': {'dn': 5}, 'items': {'keo': 8}, 'per': {'c3': 1}}


def _post(c, b, code=201):
    r = c.post('/api/v1/sales/invoices', b, format='json')
    assert r.status_code == code, r.json()
    return r.json()


def test_mhh2_muc_huong_ban_tra_them_tra_tien(shop):  # noqa: F811
    chu, lan = shop
    for x in (HUNG, BA):
        assert chu.post('/api/v1/sales/customers', x, format='json').status_code == 201
    H = '/api/v1/sales/customers/c2/hhr'
    # B1 chỉ Chủ / Người nhà · kiểm %
    assert lan.put(H, RATE, format='json').status_code == 403
    assert chu.put(H, {**RATE, 'pct': 101}, format='json').status_code == 400
    assert chu.put(H, RATE, format='json').json()['items'] == {'keo': 8}
    # B2 xem trước: keo riêng hàng 8% · ống nhóm cha "dn" 5% · khách Ba ngoại lệ 1% (hàng không có mức riêng)
    Q = '/api/v1/sales/hh/quote'
    q = chu.post(Q, {'cid': 'c1', 'buyer': 'c2', 'lines': [keo(2, 48000), ONG]}, format='json').json()
    assert q['b'] == 3840 + 1900 and q['lines'][0]['b'] == [8, 3840] and q['lines'][1]['b'] == [5, 1900]
    son = {'pid': 'son5', 'vid': '5L', 'unit': 'lon', 'qty': 1, 'total': 500000}
    assert chu.post(Q, {'cid': 'c3', 'buyer': 'c2', 'lines': [son]}, format='json').json()['b'] == 5000
    assert chu.post(Q, {'cid': 'c1', 'buyer': 'c2', 'lines': [son]}, format='json').json()['b'] == 10000
    assert lan.post(Q, {'cid': 'c1', 'buyer': 'c2', 'lines': [son]}, format='json').json() == {'how': 'sau'}  # Q4 nhân viên: hưởng sau không thấy số
    assert lan.post(Q, {'cid': 'c1', 'buyer': 'c2', 'lines': [son], 'now': True}, format='json').json()['b'] == 10000
    # bán: giảm cả bill 10% chia theo tiền dòng → keo 43.200 × 8% · ống 34.200 × 5%
    r = _post(lan, bill('h1', [keo(2, 48000), ONG], 77000, {'cash': 77000}, buyer='c2', discount={'type': 'pct', 'val': 10}))
    i1 = Invoice.objects.get(no=r['no'])
    assert i1.hhb == 3456 + 1710 and [x.hh for x in i1.lines.order_by('id')] == [{'b': [8, 3456]}, {'b': [5, 1710]}]
    # quầy sửa %: nhân viên không được; Chủ tăng quá mức → ghi duyệt
    assert _post(lan, bill('h2', [keo(1, 24000)], 24000, {'cash': 24000}, buyer='c2', hhp={'0': 9}), 403)
    r = _post(chu, bill('h2b', [keo(1, 24000)], 24000, {'cash': 24000}, buyer='c2', hhp={'0': 10}))
    i2 = Invoice.objects.get(no=r['no'])
    assert i2.hhb == 2400 and any(a['why'] == 'hh' for a in i2.info['appr'])
    # Trừ ngay: chỉ khi người mua hộ chịu nợ / trả; đúng số
    assert _post(lan, bill('h3', [keo(1, 24000)], 24000, {'cash': 22080, 'hh': 1920}, buyer='c2', hhNow=True), 400)['details']['field'] == 'hhNow'
    assert _post(lan, bill('h3b', [keo(1, 24000)], 24000, {'debt': 22000, 'hh': 2000}, buyer='c2', payer='buyer', hhNow=True), 400)['details']['hh'] == 1920
    r = _post(lan, bill('h3c', [keo(1, 24000)], 24000, {'debt': 22080, 'hh': 1920}, buyer='c2', payer='buyer', hhNow=True))
    i3 = Invoice.objects.get(no=r['no'])
    assert i3.hhow == 'ngay' and i3.debt == 22080 and i3.total == 24000 and HhPay.objects.get(doc=i3.no).how == 'ng'
    assert not Cash.objects.filter(no=i3.no, amt__gt=0).exists()
    # người giới thiệu có mức riêng → không dùng % chung tiệm
    assert chu.put('/api/v1/sales/customers/c3/hhr', {'pct': 10}, format='json').status_code == 200
    r = _post(lan, bill('h4', [keo(1, 24000)], 24000, {'cash': 24000}, ref='c3'))
    assert Invoice.objects.get(no=r['no']).hh == 2400
    # trả 1 lon keo HĐ h1 (tiền trả theo giá đã giảm 21.600) → trừ 1/2 hưởng dòng keo
    rb = {'hd': i1.no, 'rq': [1], 'reason': 'thừa', 'back': 'kho', 'how': 'Tiền mặt', 'rows': [{'i': 0, 'qty': 1, 'refund': 21600}]}
    assert lan.post('/api/v1/sales/returns', rb, format='json').status_code in (200, 201)
    R = '/api/v1/sales/customers/c2/roles'
    g = {x['g']: x for x in chu.get(R).json()['groups']}
    assert g['buyer:c1']['hh'] == 5166 - 1728 + 2400 + 1920  # h1 (đã trừ trả) + h2b + h3c (Hùng chịu nợ, khách vẫn là Tùng)
    assert all('hh' not in x for x in lan.get(R).json()['groups'])
    ln = chu.get('/api/v1/sales/hh/lines', {'cid': 'c2', 'no': i1.no}).json()
    assert ln['k'] == 'b' and ln['rows'][0]['pct'] == 8 and ln['rows'][0]['back'] == 1728 and ln['rows'][1]['goods'] == 34200
    assert lan.get('/api/v1/sales/hh/lines', {'cid': 'c2', 'no': i1.no}).status_code == 403
    # B3 hưởng thêm: dòng (%), HĐ, khách, cả người, âm = điều chỉnh; lý do bắt buộc; nhân viên không
    A = '/api/v1/sales/hh/add'
    assert lan.post(A, {'cid': 'c2', 'k': 'all', 'amt': 1000, 'why': 'x'}, format='json').status_code == 403
    assert chu.post(A, {'cid': 'c2', 'k': 'all', 'amt': 1000}, format='json').status_code == 400
    assert chu.post(A, {'cid': 'c2', 'k': 'line', 'no': i1.no, 'i': 1, 'pct': 2, 'why': 'ống bán chạy'}, format='json').json()['amt'] == 684
    assert chu.post(A, {'cid': 'c2', 'k': 'inv', 'no': i2.no, 'amt': 500, 'why': 'thưởng'}, format='json').status_code == 201
    assert chu.post(A, {'cid': 'c2', 'k': 'kh', 'kh': 'c1', 'amt': -84, 'why': 'làm tròn'}, format='json').status_code == 201
    assert chu.post(A, {'cid': 'c2', 'k': 'all', 'amt': 10000, 'why': 'cuối tháng'}, format='json').status_code == 201
    assert chu.post(A, {'cid': 'c2', 'k': 'kh', 'kh': 'c9', 'amt': 1, 'why': 'x'}, format='json').status_code == 400
    ro = chu.get(R).json()
    g = {x['g']: x for x in ro['groups']}
    want = 5166 - 1728 + 2400 + 1920 + 684 + 500 - 84
    assert g['buyer:c1']['hh'] == want and len(ro['adds']) == 4
    assert ro['hh'] == want + 10000 and ro['paid'] == 1920 and ro['left'] == want + 10000 - 1920
    assert next(x for x in chu.get('/api/v1/sales/hh/lines', {'cid': 'c2', 'no': i1.no}).json()['rows'] if x['i'] == 1)['add'] == 684
    rows = {x['no']: x for x in chu.get(R + '/inv', {'g': 'buyer:c1'}).json()['rows']}
    assert rows[i3.no]['now'] and rows[i2.no]['add'] == 500 and rows[i1.no]['back'] == 1728
    rp = next(x for x in chu.get('/api/v1/sales/hh').json()['rows'] if x['cid'] == 'c2')
    assert rp['hh'] == want + 10000 and rp['left'] == want + 10000 - 1920
    # trả tiền hưởng (chỉ Chủ), không quá còn
    p = chu.post('/api/v1/sales/hh/pay', {'cid': 'c2', 'amt': want + 10000 - 1920, 'how': 'tm'}, format='json').json()
    assert p['left'] == 0 and Cash.objects.get(no=p['no']).amt == -(want + 10000 - 1920)
