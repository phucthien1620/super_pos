"""NKG-1 ("duyệt cả 2 và code thẳng" 2026-12-17): hàng NCC tính tiền theo kg — dòng phiếu nhập kg × giá/kg = thành tiền, đơn giá = thành tiền ÷ SL;
thiếu một trong hai / thành tiền lệch → 400; nhân viên không thấy giá/kg, thành tiền; nhớ giá/kg lần trước (lastBuy). Cờ nkg luôn ở đơn vị chính. Số là ví dụ."""
from catalog.models import Product
from catalog.tests import KEO
from purchase.models import Pn
from purchase.services import _pn_front
from purchase.tests import KEO_L, draft, shop  # noqa: F401

R = '/api/v1/purchase/receipts'


def _l(**kw):
    return {**KEO_L, 'unit': 'lon', 'qty': 10, 'price': 0, **kw}


def test_nhap_theo_can(shop):  # noqa: F811
    chu, _, sid = shop
    r = chu.post(R, draft('k1', sid, [_l(kg=51, pk=30000)]), format='json')
    assert r.status_code == 201, r.data
    rc = r.data['pur']['rc'][0]
    ln = rc['lines'][0]
    assert ln['kg'] == 51 and ln['pk'] == 30000 and ln['tt'] == 1530000 and ln['price'] == 153000 and ln['dV'] == 0
    assert rc['goods'] == 1530000 and rc['payable'] == 1530000
    lb = chu.get('/api/v1/purchase').json()['lastBuy']['keo|']
    assert lb['pk'] == 30000 and lb['kpu'] == 5.1
    # nhân viên: không thấy giá/kg, thành tiền
    x = _pn_front(Pn.objects.get(no=r.data['no']), 0, {}, False)['lines'][0]  # danh sách nhân viên không có phiếu: kiểm thẳng hàm dựng phiếu
    assert 'pk' not in x and 'tt' not in x and x['price'] == 0


def test_kiem_loi(shop):  # noqa: F811
    chu, _, sid = shop
    assert 'kg và giá/kg' in chu.post(R, draft('k2', sid, [_l(kg=51)]), format='json').data['message']
    assert 'kg × giá/kg' in chu.post(R, draft('k3', sid, [_l(kg=51, pk=30000, tt=1500000)]), format='json').data['message']
    assert chu.post(R, draft('k4', sid, [_l(kg=51, pk=30000, tt=1530000)]), format='json').status_code == 201


def test_co_nkg_don_vi_chinh(shop):  # noqa: F811
    chu, _, _ = shop
    us = [{'n': 'lon', 'f': 1}, {'n': 'thùng', 'f': 24, 'nkg': True}]
    assert chu.put('/api/v1/catalog/products/keo', {**KEO, 'units': us}, format='json').status_code == 200
    assert [u.get('nkg') for u in Product.objects.get(pk='keo').units] == [True, None]
