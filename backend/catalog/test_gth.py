"""GTH-1 ("đồng ý" 2026-11-24): gộp / đổi tên / xoá thương hiệu một lượt trên máy chủ, hoàn tác, chỉ Chủ / Người nhà, danh sách "Không trùng"."""
from catalog.models import Product
from core.models import AuditLog
from purchase.tests import shop  # noqa: F401 (fixture)

M, U = '/api/v1/catalog/brands/merge', '/api/v1/catalog/brands/undo'


def test_gop_nhieu_va_hoan_tac(shop):  # noqa: F811
    chu, lan, _ = shop
    ids = list(Product.objects.order_by('pk').values_list('id', flat=True)[:2])
    for i, b in zip(ids, ['BM', 'Nhựa BM']):
        Product.objects.filter(pk=i).update(brand=b)
    assert lan.post(M, {'from': ['BM'], 'to': 'Bình Minh'}, format='json').status_code == 403  # R3 a
    r = chu.post(M, {'from': ['BM', 'Nhựa BM', 'Bình Minh'], 'to': 'Bình Minh'}, format='json')
    assert r.status_code == 200 and r.json()['n'] == 2  # tên đích nằm trong danh sách: bỏ qua
    assert set(Product.objects.filter(pk__in=ids).values_list('brand', flat=True)) == {'Bình Minh'}
    assert AuditLog.objects.filter(action='brand_merge').exists()
    Product.objects.filter(pk=ids[1]).update(brand='Sửa tay')  # sửa sau khi gộp → hoàn tác không đè
    assert chu.post(U, {'to': 'Bình Minh', 'items': r.json()['undo']}, format='json').json()['n'] == 1
    assert list(Product.objects.filter(pk__in=ids).order_by('pk').values_list('brand', flat=True)) == ['BM', 'Sửa tay']


def test_doi_ten_xoa_va_loi(shop):  # noqa: F811
    chu, _, _ = shop
    pid = Product.objects.values_list('id', flat=True).first()
    Product.objects.filter(pk=pid).update(brand='Tien Phong')
    assert chu.post(M, {'from': ['Tien Phong'], 'to': '  Tiền Phong '}, format='json').json()['to'] == 'Tiền Phong'
    assert chu.post(M, {'from': ['Tiền Phong'], 'to': ''}, format='json').json()['n'] == 1  # xoá: hàng giữ, không còn thương hiệu
    assert Product.objects.get(pk=pid).brand == ''
    assert chu.post(M, {'from': ['Không có'], 'to': 'X'}, format='json').status_code == 404
    assert chu.post(M, {'from': [], 'to': 'X'}, format='json').status_code == 400
    assert chu.post(M, {'from': ['A'], 'to': 'x' * 81}, format='json').status_code == 400


def test_khong_trung(shop):  # noqa: F811
    chu, _, _ = shop
    assert chu.put('/api/v1/catalog/settings/brNo', ['binhminh'], format='json').status_code == 200
    assert chu.get('/api/v1/catalog').json()['brNo'] == ['binhminh']
    assert chu.put('/api/v1/catalog/settings/brNo', {'x': 1}, format='json').status_code == 400
