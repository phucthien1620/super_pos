"""NH-1 ("đồng ý NH-1" 2026-11-19): phiếu nhập có nhiều dòng cùng món → vốn tính CHUNG (trước: dòng sau ghi đè dòng trước);
hàng tặng (0đ) cùng món chia vào vốn khi phiếu có dòng mua món đó (mua 10 tặng 1 = 11 cái chia tiền 10 cái); chỉ có hàng tặng → vốn giữ;
điều chỉnh phiếu (ĐCN) nhiều dòng cùng món: dòng sau tính tiếp từ kết quả dòng trước."""
from catalog.tests import KEO
from purchase.models import Pn
from purchase.tests import draft, shop  # noqa: F401 (fixture)

R = '/api/v1/purchase/receipts'


def L(q, p, dv=0, **k):
    return {'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': q, 'price': p, 'dT': '%', 'dV': dv, 'upd': True, **k}


def cost(c):
    return c.get('/api/v1/catalog/products?ids=keo').json()[0]['costFix']


def recv(c, sid, uid, lines):
    r = c.post(R, draft(uid, sid, lines), format='json')
    assert r.status_code in (200, 201), r.json()
    return r.data['no']


def test_von_nhieu_dong_hang_tang(shop):  # noqa: F811
    chu, _, sid = shop
    chu.put('/api/v1/catalog/products/keo', {**KEO, 'costMode': 'bq', 'costFix': 20000}, format='json')
    chu.post('/api/v1/inventory/adjust', {'why': 'x', 'lines': [{'pid': 'keo', 'v': 10}]}, format='json')
    # mua 10 × 10.000 tặng 1: (10 × 20.000 + 100.000) / 21
    recv(chu, sid, 'a', [L(10, 10000), L(1, 0, km='mua 10 tặng 1')])
    c1 = round((200000 + 100000) / 21)
    assert cost(chu) == c1
    # chỉ hàng tặng → vốn giữ
    recv(chu, sid, 'g', [L(2, 0, km='tặng')])
    assert cost(chu) == c1
    # 10 cái giảm 10% + 10 cái giảm 20% (tồn 23): cả 20 cái vào bình quân
    no = recv(chu, sid, 'c', [L(10, 10000, 10), L(10, 10000, 20)])
    c2 = round((c1 * 23 + 90000 + 80000) / 43)
    assert cost(chu) == c2
    # ĐCN cả hai dòng: giá 10.000 → 8.000 (thực −18.000 và −16.000), dòng sau tính tiếp từ dòng trước
    r = chu.post(f'{R}/{no}/dcn', {'why': 'NCC sửa giá', 'lines': [{'i': 0, 'price': 8000}, {'i': 1, 'price': 8000}]}, format='json')
    assert r.status_code == 201, r.data
    a = round((c2 * 43 - 18000) / 43)
    assert cost(chu) == round((a * 43 - 16000) / 43)
    assert Pn.objects.get(no=no).lines[1]['price'] == 8000


def test_von_co_dinh_nhieu_dong(shop):  # noqa: F811
    chu, _, sid = shop
    chu.put('/api/v1/catalog/products/keo', {**KEO, 'costMode': 'cd', 'costFix': 20000}, format='json')
    recv(chu, sid, 'f', [L(10, 9000), L(10, 8000), L(5, 0, km='tặng')])
    assert cost(chu) == round(170000 / 25)  # cố định: tiền thực các dòng ÷ tổng số cái (cả hàng tặng)
