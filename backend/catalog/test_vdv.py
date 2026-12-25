"""VDV-1 ("đồng ý" 2026-11-24): vốn gõ theo đơn vị mua / bán — máy khách quy về đơn vị chính (2 số lẻ) và gửi kèm ?cu=… →
nhật ký VỐN ghi cách nhập ("Sửa tay · 310.000/thùng"), nhật ký giá bán giữ nguồn gốc; vốn lẻ 2 số lưu đúng."""
from catalog.models import CostLog, PriceLog
from catalog.tests import KEO
from purchase.tests import shop  # noqa: F401 (fixture)

P = '/api/v1/catalog/products/keo'


def test_nhat_ky_von_ghi_cach_nhap(shop):  # noqa: F811
    chu, lan, _ = shop
    r = chu.put(P + '?cu=310.000/th%C3%B9ng', {**KEO, 'costFix': 12916.67, 'base': 26000, 'costMode': 'cd'}, format='json')
    assert r.status_code == 200 and r.json()['costFix'] == 12916.67
    assert CostLog.objects.filter(product_id='keo').latest('id').src == 'Sửa tay · 310.000/thùng'
    assert PriceLog.objects.filter(product_id='keo').latest('id').src == 'Sửa tay'  # giá bán không mang ghi chú vốn
    chu.put(P + '?pos=NCC tăng&cu=' + 'x' * 60, {**KEO, 'costFix': 13000, 'base': 26000, 'costMode': 'cd'}, format='json')
    c = CostLog.objects.filter(product_id='keo').latest('id').src
    assert c.startswith('POS: NCC tăng · xxx') and len(c) == 40
    assert lan.put(P + '?cu=1/thùng', {**KEO, 'costFix': 1}, format='json').status_code == 403  # nhân viên ngoài
