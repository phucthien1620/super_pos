import pytest
from rest_framework.test import APIClient

from catalog.models import CostLog, StockMove
from core.models import AuditLog, User

CATS = [{'id': 'dn', 'name': 'Điện nước', 'children': [{'id': 'dn-ong', 'name': 'Ống nhựa', 'cfg': {'pre': 'phi|Ống PVC'}}]}, {'id': 'son', 'name': 'Sơn', 'cfg': {'cost': 'cd'}}]
KEO = {'id': 'keo', 'code': 'KEO-100', 'name': 'Keo dán ống', 'cat': 'son', 'barcode': '0893100001', 'base': 24000, 'floor': 22000,
       'units': [{'n': 'lon', 'f': 1}, {'n': 'thùng', 'f': 24}], 'saleUnit': 'lon', 'buyUnit': 'thùng', 'costFix': 17300, 'gp': {'Thợ': {'p': 22800}}}
ONG = {'id': 'ong', 'code': 'PVC-BM', 'name': 'Ống PVC Bình Minh', 'cat': 'dn-ong', 'units': [{'n': 'cây', 'f': 1}, {'n': 'thùng', 'f': 60}], 'saleUnit': 'cây', 'buyUnit': 'thùng',
       'variants': {'attrs': [{'key': 'phi', 'label': 'Ø', 'values': ['21', '27']}, {'key': 'day', 'label': 'Dày', 'values': ['1.6', '1.8']}],
                    'price': {'21-1.6': 38000, '27-1.8': 52000}, 'cost': {'21-1.6': 30600}}}


def user(name, role, perms=()):
    u = User(name=name, role=role, perms=list(perms))
    u.set_pin('204816')
    u.save()
    c = APIClient()
    c.force_authenticate(u)
    return c


@pytest.fixture
def chu(db):
    c = user('Chủ', 'chu')
    assert c.put('/api/v1/catalog/cats', CATS, format='json').status_code == 200
    return c


def test_tree_rules(chu):
    deep = [{'id': 'a', 'name': 'A', 'children': [{'id': 'b', 'name': 'B', 'children': [{'id': 'c', 'name': 'C', 'children': [{'id': 'd', 'name': 'D'}]}]}]}]
    assert chu.put('/api/v1/catalog/cats', deep, format='json').json()['message'] == 'Nhóm hàng tối đa 3 cấp'
    r = chu.post('/api/v1/catalog/products', {**KEO, 'cat': 'dn'}, format='json')
    assert r.status_code == 400 and 'nhóm lá' in r.json()['message']
    assert chu.post('/api/v1/catalog/products', KEO, format='json').status_code == 201
    r = chu.put('/api/v1/catalog/cats', [{'id': 'son', 'name': 'Sơn', 'children': [{'id': 'son-x', 'name': 'X'}]}, CATS[0]], format='json')
    assert r.status_code == 400 and 'đang có hàng' in r.json()['message']
    assert chu.put('/api/v1/catalog/cats', [CATS[0]], format='json').json()['code'] == 'in_use'


def test_product_roundtrip_and_validation(chu):
    assert chu.post('/api/v1/catalog/products', KEO, format='json').status_code == 201
    assert chu.post('/api/v1/catalog/products', ONG, format='json').status_code == 201
    cat = chu.get('/api/v1/catalog').json()
    keo = next(p for p in cat['products'] if p['id'] == 'keo')
    assert keo['barcode'] == '0893100001' and keo['costFix'] == 17300 and keo['units'][1] == {'n': 'thùng', 'f': 24} and keo['stock'] == 0
    ong = next(p for p in cat['products'] if p['id'] == 'ong')
    assert ong['variants']['price'] == {'21-1.6': 38000, '27-1.8': 52000} and ong['variants']['stock'] == {'21-1.6': 0, '27-1.8': 0}
    assert cat['cats'][0]['children'][0]['cfg'] == {'pre': 'phi|Ống PVC'}
    r = chu.post('/api/v1/catalog/products', {**KEO, 'id': 'keo2', 'barcode': '0893100001', 'code': 'K2'}, format='json')
    assert r.json()['code'] == 'duplicate' and r.json()['details'] == {'field': 'barcode'}
    r = chu.put('/api/v1/catalog/products/ong', {**ONG, 'variants': {**ONG['variants'], 'price': {'21-2.0': 1}}}, format='json')
    assert r.json()['details']['key'] == '21-2.0'
    assert chu.put('/api/v1/catalog/products/keo', {**KEO, 'units': [{'n': 'lon', 'f': 0}]}, format='json').status_code == 400


def test_staff_no_cost_and_pending(chu):
    chu.post('/api/v1/catalog/products', KEO, format='json')
    chu.post('/api/v1/catalog/products', ONG, format='json')
    nv = user('Hùng', 'nv')
    ps = nv.get('/api/v1/catalog').json()['products']
    assert all('costFix' not in p and 'cost' not in p.get('variants', {}) for p in ps)
    assert nv.put('/api/v1/catalog/products/keo', KEO, format='json').status_code == 403
    r = nv.post('/api/v1/catalog/products', {**KEO, 'id': 'moi', 'code': 'MOI', 'barcode': '', 'costFix': 1}, format='json')
    assert r.status_code == 201 and r.json()['st'] == 'cho' and r.json()['by'] == 'Hùng' and 'costFix' not in r.json()
    assert nv.post('/api/v1/inventory/adjust', {'why': 'x', 'lines': []}, format='json').status_code == 403
    assert nv.put('/api/v1/catalog/settings/shop', {'cost': 'cd'}, format='json').status_code == 403
    nha = user('Mẹ', 'nha')
    assert nha.put('/api/v1/catalog/settings/groups', [{'n': 'Thợ', 'k': 0.95}], format='json').status_code == 403  # nhóm giá: chỉ Chủ
    assert chu.put('/api/v1/catalog/settings/groups', [{'n': 'Thợ', 'k': 0.95}], format='json').status_code == 200


def test_stock_ledger_append_only(chu):
    chu.post('/api/v1/catalog/products', KEO, format='json')
    chu.post('/api/v1/catalog/products', ONG, format='json')
    assert chu.post('/api/v1/inventory/adjust', {'why': '', 'lines': [{'pid': 'keo', 'v': 5}]}, format='json').json()['details'] == {'field': 'why'}
    r = chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kho', 'lines': [{'pid': 'keo', 'v': 36}, {'pid': 'ong', 'vid': '21-1.6', 'v': 120}]}, format='json')
    assert r.json() == {'no': 'ĐC-0001'}
    r = chu.post('/api/v1/inventory/adjust', {'why': 'Hư hỏng', 'lines': [{'pid': 'keo', 'v': 30}, {'pid': 'ong', 'vid': '21-1.6', 'v': 120}]}, format='json')
    assert r.json() == {'no': 'ĐC-0002'}
    assert [str(m.qty) for m in StockMove.objects.order_by('id')] == ['36.0000', '120.0000', '-6.0000']  # dòng không đổi không ghi
    ps = {p['id']: p for p in chu.get('/api/v1/catalog').json()['products']}
    assert ps['keo']['stock'] == 30 and ps['ong']['variants']['stock']['21-1.6'] == 120
    assert chu.post('/api/v1/inventory/adjust', {'why': 'x', 'lines': [{'pid': 'ong', 'vid': '99-9', 'v': 1}]}, format='json').status_code == 400
    m = StockMove.objects.first()
    with pytest.raises(ValueError):
        m.save()
    with pytest.raises(ValueError):
        m.delete()
    r = chu.put('/api/v1/catalog/products/ong', {**ONG, 'variants': {**ONG['variants'], 'price': {'27-1.8': 52000}}}, format='json')
    assert r.json()['code'] == 'in_use'  # bỏ loại đã có tồn → không cho


def test_cost_log_and_audit(chu):
    chu.post('/api/v1/catalog/products', KEO, format='json')
    chu.post('/api/v1/catalog/products', ONG, format='json')
    chu.put('/api/v1/catalog/products/keo', {**KEO, 'costFix': 18000}, format='json')
    chu.put('/api/v1/catalog/products/ong', {**ONG, 'variants': {**ONG['variants'], 'cost': {'21-1.6': 31000}}}, format='json')
    assert [(c.product_id, c.key, int(c.o), int(c.v), c.by.name) for c in CostLog.objects.exclude(src='Tạo hàng').order_by('id')] == [('keo', '', 17300, 18000, 'Chủ'), ('ong', '21-1.6', 30600, 31000, 'Chủ')]
    a = AuditLog.objects.filter(action='product_update', obj='keo').last()
    assert a.before['costFix'] == 17300 and a.after['costFix'] == 18000


def test_small_anchors_and_pour(chu):
    """UOM-16 mốc dưới (riêng hàng / nhóm hàng) + VAR-10 đong lẻ: lưu, đọc lại; mốc ≥ 1 đơn vị bị chặn; lít đang khui không nhận từ máy khách."""
    xang = {**KEO, 'id': 'xang', 'code': 'XT-20', 'barcode': '', 'units': [{'n': 'lít', 'f': 1}], 'saleUnit': 'lít', 'buyUnit': 'lít',
            'small': [{'at': 0.5, 'pct': 33.333333}, {'at': 0.25, 'pct': 48.148148, 'g': {'Thợ': 40}}],
            'pour': {'key': 'co', 'size': {'18L': 18, '1L': 1}, 'on': ['18L'], 'open': {'Đỏ-18L': 99}}}
    assert chu.post('/api/v1/catalog/products', xang, format='json').status_code == 201
    p = next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'xang')
    assert p['small'] == [{'at': 0.25, 'pct': 48.148148, 'g': {'Thợ': 40.0}}, {'at': 0.5, 'pct': 33.333333}]  # xếp theo lượng, % giữ nguyên (UOM-11)
    assert p['pour'] == {'key': 'co', 'size': {'18L': 18.0, '1L': 1.0}, 'on': ['18L']}
    bad = chu.put('/api/v1/catalog/products/xang', {**xang, 'small': [{'at': 1, 'pct': 0}]}, format='json')
    assert bad.status_code == 400 and 'dưới 1' in bad.json()['message']
    cats = [{**CATS[1], 'cfg': {'cost': 'cd', 'small': [{'at': 0.1, 'pct': 40}]}}, CATS[0]]
    assert chu.put('/api/v1/catalog/cats', cats, format='json').status_code == 200
    son = next(c for c in chu.get('/api/v1/catalog').json()['cats'] if c['id'] == 'son')
    assert son['cfg']['small'] == [{'at': 0.1, 'pct': 40.0}]
    assert chu.put('/api/v1/catalog/cats', [{**CATS[1], 'cfg': {'small': [{'at': 2, 'pct': 1}]}}, CATS[0]], format='json').status_code == 400


def test_variant_min(chu):
    """VAR-09: tối thiểu riêng từng loại lưu / đọc lại; loại để trống không có khoá (theo mức chung của hàng)."""
    assert chu.post('/api/v1/catalog/products', {**ONG, 'min': 10, 'variants': {**ONG['variants'], 'min': {'21-1.6': 50}}}, format='json').status_code == 201
    ong = next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'ong')
    assert ong['min'] == 10 and ong['variants']['min'] == {'21-1.6': 50}
    assert chu.put('/api/v1/catalog/products/ong', {**ONG, 'variants': {**ONG['variants'], 'min': {'21-1.6': -1}}}, format='json').status_code == 400


def test_cost_code_staff(chu):
    """P23: bảng mã chỉ gửi cho Chủ / Người nhà; Chủ cho nhân viên ngoài xem vốn dạng chữ → nhân viên nhận chuỗi chữ, không nhận số."""
    cc = {'codes': ['UDTQCXSHNO', 'FLKBVREGPZ'], 'use': 1, 'round': 'k1', 'nv': False}
    assert chu.put('/api/v1/catalog/settings/shop', {'cost': 'cd', 'war': 'Không', 'cc': cc}, format='json').status_code == 200
    assert chu.post('/api/v1/catalog/products', {**KEO, 'costFix': 315567}, format='json').status_code == 201
    assert chu.get('/api/v1/catalog').json()['shop']['cc'] == cc
    nv = user('Hùng', 'nv')
    c = nv.get('/api/v1/catalog').json()
    keo = next(p for p in c['products'] if p['id'] == 'keo')
    assert 'cc' not in c['shop'] and 'costFix' not in keo and 'costCode' not in keo
    chu.put('/api/v1/catalog/settings/shop', {'cost': 'cd', 'war': 'Không', 'cc': {**cc, 'nv': True}}, format='json')
    keo = next(p for p in nv.get('/api/v1/catalog').json()['products'] if p['id'] == 'keo')
    assert keo['costCode'] == {'': 'KFV.R'} and 'costFix' not in keo


def test_cost_code_only_owner(chu):
    """P23: Người nhà sửa được cấu hình khác của cửa hàng nhưng không đổi được bảng mã / hạn đổi trả; bảng mã sai bị chặn."""
    cc = {'codes': ['UDTQCXSHNO', 'FLKBVREGPZ'], 'use': 0, 'round': 'k1', 'nv': False}
    assert chu.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'war': 'Không', 'cc': cc, 'retDays': 7}, format='json').status_code == 200
    nha = user('Mai', 'nha')
    assert nha.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'war': '12 tháng', 'cc': cc, 'retDays': 7}, format='json').status_code == 200
    assert nha.put('/api/v1/catalog/settings/shop', {'cost': 'cd', 'war': 'Không', 'cc': cc, 'retDays': 7}, format='json').status_code == 403  # B9 vốn mặc định: Chủ
    assert chu.put('/api/v1/catalog/settings/shop', {'cost': 'x', 'war': 'Không', 'cc': cc, 'retDays': 7}, format='json').status_code == 400
    assert nha.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'war': 'Không', 'cc': {**cc, 'use': 1}, 'retDays': 7}, format='json').status_code == 403
    assert nha.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'war': 'Không', 'cc': cc, 'retDays': 30}, format='json').status_code == 403
    assert chu.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'war': 'Không', 'cc': {**cc, 'codes': ['ABCDEFGHIA', 'FLKBVREGPZ']}}, format='json').status_code == 400


def test_default_category_always_exists(chu):
    """A6: nhóm "Chưa phân loại" (khac) luôn có: tự tạo khi chưa có, gửi cây thiếu nhóm này vẫn giữ lại (không xoá được)."""
    names = lambda r: [c['name'] for c in r.json()]  # noqa: E731
    from catalog.services import cat_tree
    assert 'Chưa phân loại' in [c['name'] for c in cat_tree()]
    r = chu.put('/api/v1/catalog/cats', [{'id': 'son', 'name': 'Sơn'}], format='json')
    assert r.status_code == 200 and names(r) == ['Sơn', 'Chưa phân loại']
    assert chu.put('/api/v1/catalog/cats', [{'id': 'khac', 'name': 'Hàng khác'}], format='json').json()[0]['name'] == 'Hàng khác'


def test_brand_chips_chi_chu(db):
    """Lát P · P-2: chip Thương hiệu ở POS bật / tắt trong Thiết lập chung — chỉ Chủ, chỉ nhận đúng / sai"""
    chu, nha = user('Chủ', 'chu'), user('Cô Hoa', 'nha')
    assert nha.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'war': 'Không', 'brandChips': False}, format='json').status_code == 403
    assert chu.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'war': 'Không', 'brandChips': 'tắt'}, format='json').status_code == 400
    assert chu.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'war': 'Không', 'brandChips': False}, format='json').status_code == 200
    assert nha.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'war': 'Không', 'brandChips': False}, format='json').status_code == 200  # không đổi thì Người nhà lưu được phần khác


def test_bo_so_gia(db):
    """Lát P · P-3 / A2: bộ so giá — chỉ Chủ; ≥ 2 dòng hàng; các dòng có chung thuộc tính; dòng chưa có hàng vẫn giữ (T-3); có trong danh mục"""
    chu, nha = user('Chủ', 'chu'), user('Cô Hoa', 'nha')
    assert chu.put('/api/v1/catalog/cats', CATS, format='json').status_code == 200
    co = {**ONG, 'id': 'co', 'code': 'CO-BM', 'name': 'Co PVC Bình Minh', 'line': 'Co PVC', 'barcode': '',
          'variants': {'attrs': [{'key': 'phi', 'label': 'Ø', 'values': ['21']}], 'price': {'21': 3000}}}
    keo = {**KEO, 'line': 'Keo dán'}
    for p in ({**ONG, 'line': 'Ống PVC'}, co, keo):
        assert chu.post('/api/v1/catalog/products', p, format='json').status_code == 201
    U = '/api/v1/catalog/settings/cmpSets'
    ok = [{'n': 'Phụ kiện PVC', 'lines': ['Ống PVC', 'Co PVC']}]
    assert nha.put(U, ok, format='json').status_code == 403
    assert chu.put(U, [{'n': 'Một dòng', 'lines': ['Ống PVC']}], format='json').status_code == 400
    assert chu.put(U, ok + [{'n': 'Phụ kiện PVC', 'lines': ['Ống PVC', 'Chưa có']}], format='json').status_code == 400  # trùng tên
    r = chu.put(U, ok + [{'n': 'Tên khác', 'lines': ['Co PVC', 'Ống PVC']}], format='json')  # O-5: trùng tập dòng (khác thứ tự) với bộ đã có
    assert r.status_code == 400 and 'trùng các dòng hàng với bộ Phụ kiện PVC' in r.json()['message']
    r = chu.put(U, [{'n': 'Ống + keo', 'lines': ['Ống PVC', 'Keo dán']}], format='json')  # keo không có thuộc tính: dòng không tính
    assert r.status_code == 200
    co2 = {**co, 'id': 'co2', 'code': 'CO-X', 'line': 'Co lạ', 'variants': {'attrs': [{'key': 'mau', 'label': 'Màu', 'values': ['Đỏ']}], 'price': {'Đỏ': 1}}}
    assert chu.post('/api/v1/catalog/products', co2, format='json').status_code == 201
    r = chu.put(U, [{'n': 'Lạ', 'lines': ['Ống PVC', 'Co lạ']}], format='json')
    assert r.status_code == 400 and 'không có thuộc tính chung' in r.json()['message']
    assert chu.put(U, ok + [{'n': 'Dòng trống', 'lines': ['Ống PVC', 'Chưa có hàng']}], format='json').status_code == 200
    assert [s['n'] for s in nha.get('/api/v1/catalog').json()['cmpSets']] == ['Phụ kiện PVC', 'Dòng trống']


def test_logo_co_chu(db):
    """Mẫu in · cỡ chữ + logo ("đồng ý LG-1…LG-4"): Chủ lưu logo PNG + cỡ logo + cỡ chữ; máy chủ chặn ảnh không phải PNG / quá 300 KB, cỡ lạ; Người nhà không đổi được."""
    import base64
    chu, nha = user('Chủ', 'chu'), user('Cô Hoa', 'nha')
    png = 'data:image/png;base64,' + base64.b64encode(b'\x89PNG\r\n\x1a\n' + b'\0' * 100).decode()
    st = {'name': 'Tiệm', 'addr': '', 'phone': '', 'foot': '', 'banks': [], 'logo': png, 'logoW': 'l', 'fz': {'K80': 1.3, 'A5': 1, 'A4': 0.9}}
    put = lambda c, x: c.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'store': x}, format='json').status_code  # noqa: E731
    assert put(chu, st) == 200
    got = chu.get('/api/v1/catalog').json()['shop']['store']
    assert got['logo'] == png and got['logoW'] == 'l' and got['fz']['K80'] == 1.3
    jpg = 'data:image/png;base64,' + base64.b64encode(b'\xff\xd8\xff' + b'\0' * 50).decode()
    big = 'data:image/png;base64,' + base64.b64encode(b'\x89PNG\r\n\x1a\n' + b'\0' * (300 * 1024)).decode()
    for bad in ({'logo': jpg}, {'logo': big}, {'logo': 'data:image/png;base64,@@'}, {'logo': 'https://x/a.png'}, {'logoW': 'xl'}, {'fz': {'K80': 2}}, {'fz': {'A3': 1}}, {'fz': {'K80': True}}):
        assert put(chu, {**st, **bad}) == 400, bad
    assert put(nha, {**st, 'fz': {'K80': 1}}) == 403  # chỉ Chủ đổi thông tin cửa hàng (gồm logo, cỡ chữ)
    assert put(nha, {**st, 'logo': ''}) == 403
    assert put(chu, {**st, 'logo': ''}) == 200  # xoá logo


def test_phong_chu_va_nhieu_sdt(db):
    """IN-C3 / IN-C4: ô SĐT cửa hàng ≤ 60 ký tự (nhiều số); phông phiếu in chỉ nhận phông trong danh sách."""
    chu = user('Chủ', 'chu')
    st = {'name': 'Tiệm', 'addr': '', 'phone': '0900 000 000, 0918 333 444 - 028 3812 3456', 'foot': '', 'banks': [], 'font': 'Tahoma'}
    put = lambda x: chu.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'store': x}, format='json').status_code  # noqa: E731
    assert put(st) == 200 and chu.get('/api/v1/catalog').json()['shop']['store']['font'] == 'Tahoma'
    assert put({**st, 'font': ''}) == 200  # như cũ
    for bad in ({'font': 'Comic Sans'}, {'font': None}, {'phone': '0' * 61}):
        assert put({**st, **bad}) == 400, bad


def test_stk_co_chu(db):
    """STK tài khoản ảo của loa thanh toán có chữ (V3SMS26012209683122): nhận 6–19 chữ hoa / số; chữ thường, ký tự lạ, quá dài bị chặn."""
    chu = user('Chủ', 'chu')
    bk = {'bank': 'Vietcombank', 'name': 'NGUYEN VAN A', 'def': True}
    put = lambda no: chu.put('/api/v1/catalog/settings/shop', {'cost': 'bq', 'store': {'name': 'Tiệm', 'addr': '', 'phone': '', 'foot': '', 'banks': [{**bk, 'no': no}]}}, format='json').status_code  # noqa: E731
    assert put('V3SMS26012209683122') == 200 and put('0071 0012 34567') == 200
    for bad in ('v3sms260122', 'V3SMS-2601', 'A' * 20, '12ab'):
        assert put(bad) == 400, bad
