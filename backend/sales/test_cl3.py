"""CL-3 ("đồng ý CL-3C1…C5", 2026-11-10): lấy từ nhiều đoạn dở, tự chọn cắt bao nhiêu mỗi đoạn — mở được cả khi có một đoạn đủ dài,
mỗi đoạn trừ đúng số đã chọn, giữ mã đoạn cũ · máy chủ kiểm từng đoạn (> 0, không quá độ dài đoạn, tổng khớp)."""
from sales.test_cut import DAY, cut, sell
from sales.tests import shop  # noqa: F401 — fixture shop


def test_cl3(shop):  # noqa: F811
    chu, lan = shop
    assert chu.post('/api/v1/catalog/products', DAY, format='json').status_code == 201
    chu.post('/api/v1/inventory/adjust', {'why': 'Tồn đầu', 'lines': [{'pid': 'day', 'v': 250.5}]}, format='json')
    assert sell(lan, 'a', 30, {'mode': 'roll', 'n': 1}).status_code == 201  # #R-ĐK 50,5 · #R-0001 70
    use = lambda *t: {'mode': 'join', 'use': [{'id': '#R-ĐK', 't': t[0]}, {'id': '#R-0001', 't': t[1]}]}  # noqa: E731
    assert sell(lan, 'b', 40, use(20, 20)).status_code == 201  # có đoạn đủ dài vẫn lấy 2 khúc
    assert cut(chu)['rem'] == [{'id': '#R-ĐK', 'len': 30.5}, {'id': '#R-0001', 'len': 50.0}]  # giữ mã cũ, không ghép đoạn mới
    assert sell(lan, 'c', 40, use(40, 0)).status_code == 400  # đoạn cắt 0 m
    assert sell(lan, 'd', 40, use(35, 5)).status_code == 409  # quá độ dài #R-ĐK (30,5 m)
    assert sell(lan, 'e', 40, use(20, 10)).status_code == 400  # tổng không khớp
    assert cut(chu)['rem'] == [{'id': '#R-ĐK', 'len': 30.5}, {'id': '#R-0001', 'len': 50.0}]
