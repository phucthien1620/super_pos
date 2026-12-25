"""CN-1: lệnh ghi thành công tăng số phiên bản mảng (kèm mảng liên quan), GET / lỗi không tăng; mm/sync trả ver;
hàng / HĐ đổi sau thời điểm (since) để máy khác chỉ tải phần đổi."""
from django.utils import timezone

from sales.tests import bill, keo, shop  # noqa: F401


def test_ver(shop):  # noqa: F811
    chu, lan = shop
    v = lambda: chu.post('/api/v1/mm/sync', {'may': 'm1'}, format='json').json()['ver']  # noqa: E731
    v0 = v()
    t0 = timezone.now().isoformat()
    lan.get('/api/v1/sales/invoices')
    assert v() == v0  # GET không tăng
    assert lan.post('/api/v1/sales/invoices', {'uid': 'bad'}, format='json').status_code >= 400
    assert v() == v0  # lỗi không tăng
    assert lan.post('/api/v1/sales/invoices', bill('cn1', [keo(1, 24000)], 24000, {'cash': 24000}), format='json').status_code == 201
    v1 = v()
    for k in ('hd', 'hang', 'quy'):  # bán: đổi HĐ + tồn + quỹ
        assert v1[k][0] == v0.get(k, [0])[0] + 1 and v1[k][1] == 'Lan'
    assert v1.get('sc') == v0.get('sc')
    ps = chu.get('/api/v1/catalog/products', {'since': t0}).json()
    assert [p['id'] for p in ps] == ['keo']  # chỉ hàng có biến động kho
    iv = lan.get('/api/v1/sales/invoices', {'since': t0}).json()['invoices']
    assert len(iv) == 1
    assert chu.get('/api/v1/catalog/products', {'since': timezone.now().isoformat()}).json() == []
    assert chu.get('/api/v1/catalog/products', {'since': 'x'}).status_code == 400


def test_rt1_mang_tach_nho():
    """RT-1: đếm kiểm kho chỉ đổi mảng kk (máy khác không tải lại danh mục mỗi lần đếm); duyệt kiểm kho đổi cả tồn;
    Print Agent hỏi việc liên tục không tính là thay đổi; lệnh in / quyền nhân viên có mảng riêng (bỏ hỏi định kỳ)."""
    from core.ver import area
    p = lambda x: area('/api/v1/' + x)  # noqa: E731
    assert p('stock/audits/KK000001/count') == ('kk',) and p('stock/audits') == ('kk',)
    assert p('stock/audits/KK000001/act') == ('kk', 'hang') and p('stock/xh') == ('hang',)
    assert p('print/agent/next') == () and p('print/agent/7') == ('in',) and p('print/jobs') == ('in',)
    assert p('auth/staff/3') == ('nv',) and p('auth/pin') == () and p('mm/sync') == () and p('sd/draft') == ()
    assert p('sales/invoices') == ('hd', 'hang', 'quy') and p('sales/ships/GH1') == ('gn', 'quy', 'hd') and p('svc/sc') == ('sc', 'hang', 'quy')
    assert p('purchase/receipts') == ('mua', 'hang', 'quy') and p('catalog/products') == ('hang',) and p('docs') == ('bg',)
