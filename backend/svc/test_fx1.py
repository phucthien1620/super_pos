"""FX-1: linh kiện báo giá sửa chỉ hàng đang bán (hàng lưu trữ làm bill trả sửa bị từ chối) · lỗi bán ghi rõ tên hàng."""
from catalog.models import Product
from catalog.test_hh5 import bill, shop  # noqa: F401 (fixture)

S = '/api/v1/svc/sc'


def test_linh_kien_dang_ban(shop):  # noqa: F811
    chu, lan = shop
    its = [{'name': 'Máy khoan', 'kind': 'sc', 'tt': 'Trầy'}]
    s = lan.post(S, {'name': 'Chị Mai', 'phone': '0912 555 777', 'hen': '2099-01-01', 'items': its}, format='json').json()
    lan.post(f'{S}/{s["no"]}/step', {'i': 0, 'a': 'kiem'}, format='json')
    Product.objects.filter(pk='keo').update(st='luu')
    r = chu.post(f'{S}/{s["no"]}/step', {'i': 0, 'a': 'bg', 'cong': 50000, 'lk': [{'pid': 'keo', 'unit': 'lon', 'q': 1}], 'amts': [24000]}, format='json')
    assert r.status_code == 400 and 'đang lưu trữ' in r.json()['message']
    b = chu.post('/api/v1/sales/invoices', bill('fx1', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000}], 24000), format='json')
    assert b.status_code == 400 and b.json()['message'] == 'Dòng 1: Keo dán ống đang lưu trữ, không bán được'
    Product.objects.filter(pk='keo').update(st='ban')
    r = chu.post(f'{S}/{s["no"]}/step', {'i': 0, 'a': 'bg', 'cong': 50000, 'lk': [{'pid': 'keo', 'unit': 'lon', 'q': 1}], 'amts': [24000]}, format='json')
    assert r.status_code == 200 and r.json()['items'][0]['lk'][0]['pid'] == 'keo'


def test_doc_lai_mot_khach(shop):  # noqa: F811
    """FX-2: POS đọc lại khách khi mở Thanh toán (nhân viên đọc được, không nhận giá cũ / vốn)."""
    chu, lan = shop
    chu.post('/api/v1/sales/customers', {'id': 'cf2', 'name': 'Khách F2', 'type': 'than', 'group': 'Lẻ', 'limit': 300000}, format='json')
    j = lan.get('/api/v1/sales/customers/cf2').json()
    assert j['limit'] == 300000 and j['debt'] == 0 and not j.get('pm')
    assert lan.get('/api/v1/sales/customers/khong-co').status_code == 404
