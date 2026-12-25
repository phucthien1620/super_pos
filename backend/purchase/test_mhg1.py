"""MHG-1 A1 ("đồng ý MHG-1" 2026-11-25): nhập kho trả thêm vốn cũ → mới (đơn vị chính) theo máy chủ để máy dựng gợi ý giá bán;
sửa vốn trong hồ sơ trước khi nhập → vốn cũ là số vừa sửa (không phải số máy còn nhớ). Nhân viên không nhận vốn."""
from catalog.models import Product
from purchase.tests import KEO_L, ONG_L, draft, shop  # noqa: F401

RC = '/api/v1/purchase/receipts'


def test_nhap_tra_von_cu_moi(shop):  # noqa: F811
    chu, lan, sid = shop
    p = Product.objects.get(pk='keo')
    p.cost_fix = 15000  # Chủ vừa sửa vốn trong hồ sơ
    p.save(update_fields=['cost_fix'])
    j = chu.post(RC, draft('m1', sid, [KEO_L, ONG_L]), format='json').json()
    cs = {(c['pid'], c['vid']): c for c in j['cost']}
    assert cs[('keo', None)]['oc'] == 15000 and cs[('keo', None)]['nc'] == Product.objects.get(pk='keo').cost_fix == 20000
    assert cs[('ong', '21-1.6')]['oc'] > 0 and cs[('ong', '21-1.6')]['nc'] != cs[('ong', '21-1.6')]['oc']
    # dòng không cập nhật vốn → không có trong danh sách
    j = chu.post(RC, draft('m2', sid, [{**KEO_L, 'upd': False}]), format='json').json()
    assert j['cost'] == []
    # nhân viên: phiếu chờ nhập giá, không có vốn
    j = lan.post(RC, draft('m3', sid, [KEO_L]), format='json').json()
    assert 'cost' not in j
