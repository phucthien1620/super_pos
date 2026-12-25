"""DT-4 ("đồng ý" 2026-12-07, wireframe dt-4.html): đổi loại Xe ngoài ⇄ Nhà xe ở Đối tác — cùng đối tác, phiếu cũ giữ, ô loại cũ giữ (ẩn),
kiểm trùng theo loại mới, thợ ngoài không đổi, chỉ Chủ / Người nhà."""
from core.models import AuditLog
from sales.models import Driver, Invoice, Ship
from sales.tests import bill, keo, shop  # noqa: F401 (fixture)

D = '/api/v1/sales/drivers'


def test_doi_loai(shop):  # noqa: F811
    chu, lan = shop
    add = lambda **k: chu.post(D + '?dt=1', k, format='json').json()['id']  # noqa: E731
    xe = add(kind='xe', name='Chú Tư xe tải', phone='0909 123 456', plate='51C-123.45')
    nx = add(kind='nx', name='Chành Út Hiền', phone='0912 000 222', ben='Miền Tây')
    th = add(kind='th', name='Thợ Bảy', phone='0903 111 222')
    one = lambda i: next(d for d in chu.get(D).json() if d['id'] == i)  # noqa: E731
    put = lambda c, i, **k: c.put(f'{D}/{i}', k, format='json')  # noqa: E731
    # phiếu giao đang chờ của xe: đổi loại vẫn được, phiếu giữ người giao
    assert lan.post('/api/v1/sales/invoices', bill('d4', [keo(1, 24000)], 24000, {'cash': 24000}), format='json').status_code == 201
    Ship.objects.create(no='PG9', inv=Invoice.objects.get(no='HD000001'), src='HD000001', name='A', drv=xe, st='cho')
    assert put(lan, xe, kind='nx').status_code == 403  # nhân viên
    r = put(chu, xe, kind='nx', ben='Bến Miền Đông', tuyen='SG – Cần Thơ')
    assert r.status_code == 200, r.json()
    x = one(xe)
    assert x['kind'] == 'nx' and x['ben'] == 'Bến Miền Đông' and x['plate'] == '51C-123.45' and x['mo'] == 1  # biển số giữ (ẩn)
    assert Ship.objects.get(no='PG9').drv == xe
    log = AuditLog.objects.filter(action='driver_edit', obj=xe).last()
    assert log.before['kind'] == 'xe' and log.after['kind'] == 'nx'
    assert put(chu, xe, kind='xe').status_code == 200 and one(xe)['kind'] == 'xe' and one(xe)['plate'] == '51C-123.45'  # đổi lại
    # trùng SĐT với nhà xe khác (theo loại mới) → chặn, không đổi
    r = put(chu, xe, kind='nx', phone='0912000222')
    assert r.status_code == 400 and 'SĐT trùng nhà xe "Chành Út Hiền"' in r.json()['message'] and Driver.objects.get(pk=xe[2:]).kind == 'xe'
    # thợ ngoài không đổi; loại lạ báo lỗi
    for i, k in ((th, 'xe'), (nx, 'th'), (nx, 'zz')):
        r = put(chu, i, kind=k)
        assert r.status_code == 400 and r.json()['message'] == ('Loại không hợp lệ' if k == 'zz' else 'Thợ ngoài không đổi loại')
    assert put(chu, th, kind='th', note='ok').status_code == 200  # gửi đúng loại cũ: sửa thường
