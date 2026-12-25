"""Lỗi người dùng 2026-11-24: nhập kho từ phiếu lưu tạm (nháp) → máy chủ xoá nháp cùng giao dịch; lỗi phiếu thì nháp giữ; nhân viên không xoá được nháp của Chủ."""
from core.models import Draft
from purchase.tests import KEO_L, draft, shop  # noqa: F401 (fixture)

D = '/api/v1/drafts/'


def test_nhap_xong_xoa_nhap(shop):  # noqa: F811
    chu, lan, sid = shop
    assert chu.put(D + 'pn-a', {'kind': 'pn', 'title': 'NCC A', 'data': {}}, format='json').status_code == 200
    assert chu.post('/api/v1/purchase/receipts', {**draft('d1', sid, []), 'drf': 'pn-a'}, format='json').status_code == 400  # phiếu lỗi → nháp còn
    assert Draft.objects.filter(pk='pn-a').exists()
    assert chu.post('/api/v1/purchase/receipts', {**draft('d2', sid, [KEO_L]), 'drf': 'pn-a'}, format='json').status_code == 201
    assert not Draft.objects.filter(pk='pn-a').exists()
    chu.put(D + 'pn-b', {'kind': 'pn', 'title': 'NCC B', 'data': {}}, format='json')
    lan.post('/api/v1/purchase/receipts', {**draft('d3', sid, [KEO_L]), 'drf': 'pn-b'}, format='json')
    assert Draft.objects.filter(pk='pn-b').exists()  # nhân viên không xoá nháp của Chủ
