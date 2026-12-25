"""GP-1 ("DUYỆT WIREFRAME GP-1" + "đồng ý" 2026-11-19): sửa vốn / giá tại POS (nhật ký nguồn "POS: lý do"; đặt lại vốn → phiếu nhập
bình quân tiếp từ vốn mới) · ghi MỘT báo giá NCC (ngày báo + người ghi do máy chủ, hạn mặc định 30 ngày, cùng NCC + hàng + ĐV thay cũ,
hai máy ghi không đè nhau) · báo giá vào Lịch sử giá nhưng không tính là đổi giá bán · nhân viên ngoài không ghi / không thấy."""
from datetime import timedelta

from django.utils import timezone

from catalog.models import CostLog, PriceLog
from catalog.tests import KEO
from purchase.tests import draft, shop  # noqa: F401 (fixture)

P, Q = '/api/v1/catalog/products/keo', '/api/v1/purchase/quote'


def test_von_tai_pos_binh_quan_tiep(shop):  # noqa: F811
    chu, lan, sid = shop
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': 'keo', 'v': 24}]}, format='json')
    r = chu.put(P + '?pos=NCC  tăng giá', {**KEO, 'costFix': 20000, 'base': 26000, 'costMode': 'bq'}, format='json')
    assert r.status_code == 200 and r.json()['costFix'] == 20000
    c = CostLog.objects.filter(product_id='keo').latest('id')
    assert (c.o, c.v, c.src) == (17300, 20000, 'POS: NCC tăng giá')
    assert PriceLog.objects.filter(product_id='keo').latest('id').src == 'POS: NCC tăng giá'
    assert chu.put(P + '?pos=', {**KEO, 'costFix': 20000, 'base': 27000, 'costMode': 'bq'}, format='json').status_code == 200
    assert PriceLog.objects.filter(product_id='keo').latest('id').src == 'POS'
    assert lan.put(P + '?pos=x', {**KEO, 'costFix': 1}, format='json').status_code == 403  # nhân viên ngoài
    # đặt lại vốn hiện tại (Q1 a) → phiếu nhập tính bình quân từ vốn mới: (24 × 20.000 + 24 × 24.000) / 48 = 22.000
    line = {'pid': 'keo', 'vid': None, 'unit': 'thùng', 'qty': 1, 'price': 576000, 'dT': '%', 'dV': 0, 'upd': True}
    assert chu.post('/api/v1/purchase/receipts', draft('gp1', sid, [line]), format='json').status_code in (200, 201)
    assert chu.get('/api/v1/catalog/products?ids=keo').json()[0]['costFix'] == 22000


def test_bao_gia_mot_dong(shop):  # noqa: F811
    chu, lan, sid = shop
    t = timezone.localdate()
    q = {'sid': sid, 'pid': 'keo', 'vid': None, 'unit': 'lon', 'price': 18000}
    assert lan.post(Q, q, format='json').status_code == 403
    r = chu.post(Q, q, format='json')
    assert r.status_code == 200
    a = [x for x in r.json() if x['pid'] == 'keo']
    assert len(a) == 1 and a[0]['by'] == 'Chủ' and a[0]['off'] == 0 and a[0]['exp'] == 30 and a[0]['price'] == 18000
    # cùng NCC + hàng + ĐV: thay cũ; khác ĐV: dòng riêng; báo giá cả bảng cũ (Cần mua) không mất dòng vừa ghi
    chu.post(Q, {**q, 'price': 19000, 'exp': 7}, format='json')
    r = chu.post(Q, {**q, 'unit': 'thùng', 'price': 430000}, format='json').json()
    ks = sorted((x['unit'], x['price'], x['exp']) for x in r if x['pid'] == 'keo')
    assert ks == [('lon', 19000, 7), ('thùng', 430000, 30)]
    from purchase.models import Board
    b = Board.objects.get(pk='quotes').value
    assert {x['at'] for x in b} == {t.isoformat()} and (t + timedelta(days=7)).isoformat() in {x['expAt'] for x in b}
    # Lịch sử giá: có dòng báo giá, nhưng mốc đổi giá bán (pAt) không đổi theo
    pl = PriceLog.objects.filter(product_id='keo', what__startswith='báo giá NCC').order_by('id')
    assert [(x.o, x.v) for x in pl] == [(None, 18000), (18000, 19000), (None, 430000)] and pl[2].what.endswith('/thùng')
    pat = chu.get('/api/v1/catalog/products?ids=keo').json()[0].get('pAt')
    PriceLog.objects.filter(what__startswith='báo giá NCC').update(at=timezone.now() + timedelta(days=3))
    assert chu.get('/api/v1/catalog/products?ids=keo').json()[0].get('pAt') == pat
    # sai dữ liệu
    for bad, f in [({**q, 'price': 0}, 'price'), ({**q, 'sid': 'x'}, 'sid'), ({**q, 'vid': '99'}, 'vid'), ({**q, 'exp': 400}, 'exp'), ({**q, 'unit': ''}, 'unit')]:
        e = chu.post(Q, bad, format='json')
        assert e.status_code == 400 and e.json()['details']['field'] == f, (bad, e.json())
    # nhân viên ngoài không nhận báo giá (giá nhập)
    assert not lan.get('/api/v1/purchase').json().get('quotes')
