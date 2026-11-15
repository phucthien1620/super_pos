"""Bước 7d · G7 kho nháp dùng chung: máy nào cũng thấy; nhân viên ngoài không nhận nháp phiếu nhập Chủ lập (giá nhập); hạn nháp chỉ Chủ đổi."""
from datetime import timedelta

from django.utils import timezone

from catalog.tests import user
from core.models import Draft


def test_drafts_shared(db):
    chu, lan = user('Chủ', 'chu'), user('Lan', 'nv')
    pn1 = {'kind': 'pn', 'title': 'NCC A · 2 dòng', 'data': {'lines': [{'price': 17000}]}, 'quay': 'Quầy 1'}
    assert chu.put('/api/v1/drafts/pn-1', pn1, format='json').status_code == 200
    assert lan.put('/api/v1/drafts/pn-2', {'kind': 'pn', 'title': 'Lan đếm', 'data': {'lines': []}}, format='json').status_code == 200
    assert lan.put('/api/v1/drafts/pos-bills-m2', {'kind': 'pos', 'title': '1 bill', 'data': {'bills': []}, 'quay': 'Quầy 2'}, format='json').status_code == 200
    assert sorted(d['id'] for d in chu.get('/api/v1/drafts').json()) == ['pn-1', 'pn-2', 'pos-bills-m2']
    assert sorted(d['id'] for d in lan.get('/api/v1/drafts').json()) == ['pn-2', 'pos-bills-m2']  # không nhận nháp có giá nhập
    assert lan.put('/api/v1/drafts/pn-1', {'kind': 'pn', 'title': 'x', 'data': {}}, format='json').status_code == 403
    assert lan.delete('/api/v1/drafts/pn-1').status_code == 403
    r = chu.put('/api/v1/drafts/pn-2', {'kind': 'pn', 'title': 'Chủ sửa tiếp', 'data': {'lines': [1]}}, format='json').json()
    assert r['by'] == 'Lan'  # người lập giữ nguyên
    assert lan.delete('/api/v1/drafts/pn-2').status_code == 204
    # hết hạn (30 ngày mặc định) → xoá khi đọc; hạn nháp chỉ Chủ đổi
    Draft.objects.filter(pk='pn-1').update(at=timezone.now() - timedelta(days=31))
    assert [d['id'] for d in chu.get('/api/v1/drafts').json()] == ['pos-bills-m2']
    nha = user('Hà', 'nha')
    assert nha.put('/api/v1/catalog/settings/shop', {'drfDays': 60}, format='json').status_code == 403
