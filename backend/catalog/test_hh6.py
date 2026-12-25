"""HH-6 ("đồng ý HH-6C1…C5"): nhật ký giá bán + mốc trong danh mục, Không bán ở POS, Bỏ qua tem, chuyển / đổi tên / gộp kệ, hàng tạm thành hàng bán."""
from catalog.models import Barcode, PriceLog, Product
from catalog.test_hh5 import P, shop  # noqa: F401 (fixture)
from catalog.tests import KEO, ONG, user

C = '/api/v1/catalog'


def prod(cli, pid):
    return next(x for x in cli.get(C).json()['products'] if x['id'] == pid)


def test_nhat_ky_gia(shop):  # noqa: F811
    chu, lan = shop
    assert PriceLog.objects.filter(product_id='keo', o=None).count() == 1  # thêm hàng = mốc đầu
    assert PriceLog.objects.filter(product_id='ong').count() == 2  # mỗi loại một mốc
    chu.put(f'{P}/keo', {**KEO, 'spec': 'đổi thông số'}, format='json')
    assert PriceLog.objects.filter(product_id='keo').count() == 1  # không đổi giá → không ghi
    u0 = {**KEO['units'][0], 'kg': 0.5, 'no': ['HH-X']}  # lỗi 2026-12-05: cân nặng / Mã số đơn vị đổi → không phải đổi giá
    chu.put(f'{P}/keo', {**KEO, 'units': [u0, *KEO['units'][1:]]}, format='json')
    assert PriceLog.objects.filter(product_id='keo').count() == 1
    chu.put(f'{P}/keo', {**KEO, 'base': 25000}, format='json')
    chu.put(f'{P}/keo', {**KEO, 'base': 25000, 'gp': {'Thợ': {'p': 23000}}}, format='json')
    h = chu.get(f'{P}/keo/prices').json()
    assert [(x['o'], x['v'], x['what'], x['by']) for x in h[:2]] == [(25000, 25000, 'giá nhóm / đơn vị', 'Chủ'), (24000, 25000, '', 'Chủ')]
    chu.put(f'{P}/ong', {**ONG, 'variants': {**ONG['variants'], 'price': {'21-1.6': 39000, '27-1.8': 52000}}}, format='json')
    assert list(PriceLog.objects.filter(product_id='ong').order_by('-id').values_list('key', flat=True))[:1] == ['21-1.6']
    k = prod(chu, 'keo')
    assert k['pAt'] and k['made'] and 'inAt' not in k
    assert 'pAt' not in prod(lan, 'keo')  # nhân viên ngoài không nhận mốc giá
    assert lan.get(f'{P}/keo/prices').status_code == 403


def test_khong_ban_pos_va_tem(shop):  # noqa: F811
    chu, lan = shop
    chu.put(f'{P}/keo', {**KEO, 'nopos': True}, format='json')
    assert prod(lan, 'keo')['nopos']
    chu.put(f'{P}/keo', {**KEO, 'base': 26000}, format='json')  # máy khách cũ không gửi nopos → giữ
    assert Product.objects.get(pk='keo').nopos
    rp = chu.get(C).json()['reprint']
    assert 'keo|' in rp
    assert lan.post(f'{C}/tem-skip', {'keys': ['keo|']}, format='json').status_code == 403
    assert chu.post(f'{C}/tem-skip', {'keys': 'keo'}, format='json').status_code == 400
    assert 'keo|' not in chu.post(f'{C}/tem-skip', {'keys': ['keo|']}, format='json').json()['reprint']
    chu.put(f'{P}/keo', {**KEO, 'base': 27000}, format='json')  # đổi giá lần sau → lại vào danh sách
    assert 'keo|' in chu.get(C).json()['reprint']


def test_ke(shop):  # noqa: F811
    chu, lan = shop
    chu.post(f'{C}/tem-skip', {'keys': chu.get(C).json()['reprint'] or ['x|']}, format='json')
    r = lan.post(f'{C}/shelf/move', {'ids': ['keo', 'ong'], 'shelf': 'Kệ A1'}, format='json').json()  # nhân viên chuyển kệ được
    assert {p['id']: p['shelf'] for p in r['products']} == {'keo': 'Kệ A1', 'ong': 'Kệ A1'} and 'costFix' not in r['products'][0]
    assert {'keo|', 'ong|21-1.6', 'ong|27-1.8'} <= set(r['reprint'])  # tem kệ in tên kệ
    assert lan.post(f'{C}/shelf/rename', {'old': 'Kệ A1', 'new': 'Kệ A01'}, format='json').status_code == 403
    chu.put(f'{P}/keo', {**KEO, 'shelf': 'Kệ B1'}, format='json')
    r = chu.post(f'{C}/shelf/rename', {'old': 'Kệ A1', 'new': 'Kệ B1'}, format='json').json()
    assert r['n'] == 1 and r['merged'] and set(Product.objects.values_list('shelf', flat=True)) == {'Kệ B1'}
    assert chu.post(f'{C}/shelf/rename', {'old': 'Kệ Z', 'new': 'Kệ Y'}, format='json').status_code == 404
    assert chu.post(f'{C}/shelf/move', {'ids': ['keo'], 'shelf': 'x' * 41}, format='json').status_code == 400


def test_hang_tam_thanh_hang_ban(shop):  # noqa: F811
    chu, lan = shop
    Product.objects.create(id='tmp000004', code='TMP000004', name='Keo 502 loại lớn', cat_id='son', units=[{'n': 'chai', 'f': 1}], sale_unit='chai',
                           buy_unit='chai', base=15000, st='tam')
    t = prod(chu, 'tmp000004')
    assert t['st'] == 'tam' and not t['no']
    # sửa hồ sơ hàng tạm không cấp mã số / mã vạch
    chu.put(f'{P}/tmp000004', {**t, 'st': 'tam', 'base': 16000}, format='json')
    assert not Product.objects.get(pk='tmp000004').no and not Barcode.objects.filter(product_id='tmp000004').exists()
    d = {**t, 'code': 'KEO-502', 'cat': 'son', 'base': 16000}
    assert lan.post(f'{P}/tmp000004/promote', d, format='json').status_code == 403
    assert chu.post(f'{P}/keo/promote', {**KEO}, format='json').status_code == 400  # chỉ hàng tạm
    j = chu.post(f'{P}/tmp000004/promote', d, format='json').json()
    assert j['st'] == 'ban' and j['code'] == 'KEO-502' and j['no'] and j['barcode']
    assert j['id'] == 'tmp000004'  # giữ nguyên hàng: sổ kho / HĐ cũ tự về hàng mới
    assert PriceLog.objects.filter(product_id='tmp000004').exists()
    assert user  # noqa: B018


def test_da_duyet_gia(shop):  # noqa: F811  HHG-1 W1: không đổi giá, ghi nhật ký, mốc pAt mới, tA[k][2]; nhân viên ngoài bị chặn
    chu, lan = shop
    PriceLog.objects.filter(product_id__in=['keo', 'ong']).update(at='2025-01-01T00:00:00Z')
    assert lan.post(f'{C}/price-ok', {'items': [{'pid': 'keo'}]}, format='json').status_code == 403
    assert chu.post(f'{C}/price-ok', {'items': []}, format='json').status_code == 400
    r = chu.post(f'{C}/price-ok', {'items': [{'pid': 'keo'}, {'pid': 'ong', 'key': '21-1.6'}]}, format='json').json()
    assert r['n'] == 2 and {p['id'] for p in r['products']} == {'keo', 'ong'}
    k, o = prod(chu, 'keo'), prod(chu, 'ong')
    assert k['base'] == 24000 and k['pAt'] > '2026' and k['tA'][''][2] > '2026' and k['tA'][''][0] < '2026'
    assert o['tA']['21-1.6'][2] > '2026' and len(o['tA']['27-1.8']) == 2 and o['pAt'] < '2026'  # loại kia chưa duyệt → mốc cũ nhất vẫn cũ
    assert chu.get(f'{P}/keo/prices').json()[0]['what'] == 'Đã duyệt giá'
    chu.post(f'{C}/price-ok', {'items': [{'pid': 'ong'}]}, format='json')
    assert prod(chu, 'ong')['pAt'] > '2026'  # cả hàng: mọi loại
