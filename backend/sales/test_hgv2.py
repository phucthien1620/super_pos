"""Hỗ trợ giá v2 (HG-1 / HG-2): mỗi dòng HĐ lưu khung giá lúc bán; máy chủ kiểm chặt (nhóm lấy từ HĐ, không chữ tự do, sai = chưa rõ khung);
lịch sử giá theo khách trả đủ ngày năm, khung, % giảm cả bill, nhóm, số HĐ; nhân viên ngoài không nhận vốn."""
from sales.models import InvoiceLine
from sales.tests import bill, cust, keo, shop  # noqa: F401 — fixture shop


def test_khung_luc_ban(shop):  # noqa: F811
    chu, lan = shop
    lines = [keo(2, 48000, kh={'t': 'nhom', 'g': 'Đại lý'}), keo(1, 23000, kh={'t': 'tay', 'lp': 24000.4}), keo(1, 23000, kh={'t': 'bac', 'min': 10}),
             keo(1, 24000, kh={'t': 'bg', 'no': 'BG-9'}), keo(1, 24000, kh={'t': '<script>', 'g': 'x'}), keo(1, 24000)]
    r = lan.post('/api/v1/sales/invoices', bill('hg1', lines, 166000 - 5000, {'cash': 161000}, discount={'type': 'vnd', 'val': 5000}), format='json')
    assert r.status_code == 201, r.json()
    ks = [x.kh for x in InvoiceLine.objects.order_by('id')]
    # nhóm lấy từ HĐ; bg không có phiếu → None; kiểu lạ → None
    assert ks == [{'t': 'nhom', 'g': 'Thợ'}, {'t': 'tay', 'g': 'Thợ', 'lp': 24000}, {'t': 'bac', 'g': 'Thợ', 'min': 10}, None, None, None]
    pm = cust(lan)['pm']['keo||lon']
    assert len(pm) == 5 and pm[0]['hd'] == r.json()['no'] and pm[0]['g'] == 'Thợ' and len(pm[0]['at']) == 10 and pm[0]['bd'] == 3.0
    assert {x['k']['t'] if x['k'] else None for x in pm} == {'nhom', 'tay', 'bac', None} and 'c' not in pm[0]  # nhân viên ngoài không nhận vốn
    assert cust(chu)['pm']['keo||lon'][0]['c'] == 17300
