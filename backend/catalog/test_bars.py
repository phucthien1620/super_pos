"""H7 Mã số + H8 mã vạch ("đồng ý T-1…T-6"): cấp số không sửa / không dùng lại, mã tự sinh theo Mã số, mã hãng theo loại + đơn vị,
chặn trùng, tiền tố chỉ Chủ đổi và chỉ áp cho mã cấp sau, nâng cấp dữ liệu cũ giữ mã vạch đã in."""
import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

from catalog.bars import auto_bar, ean
from catalog.tests import KEO, ONG, user
from catalog.tests import chu  # noqa: F401 · fixture

P = '/api/v1/catalog/products'


def test_ean():
    assert ean('400638133393') == '4006381333931'  # EAN-13 thật (số kiểm tra đúng)
    assert auto_bar('828', 'HH00001') == ean('828000010000') and auto_bar('828', 'HH00012', 3) == ean('828000120030')
    assert auto_bar('2828', 'SP00007', 1) == ean('282800007001') and len(auto_bar('20', 'HH00001')) == 13


def prod(c, pid):
    return next(p for p in c.get('/api/v1/catalog').json()['products'] if p['id'] == pid)


def test_cap_ma_so_va_ma_tu_sinh(chu):  # noqa: F811
    assert chu.post(P, {**KEO, 'barcode': ''}, format='json').status_code == 201
    assert chu.post(P, ONG, format='json').status_code == 201
    keo, ong = prod(chu, 'keo'), prod(chu, 'ong')
    assert keo['no'] == 'HH00001' and keo['bars'] == [{'c': auto_bar('20', 'HH00001'), 'u': 'lon', 'k': '', 'src': 'auto'}]
    assert keo['barcode'] == keo['bars'][0]['c']
    assert ong['no'] == 'HH00002' and ong['variants']['no'] == {'21-1.6': 1, '27-1.8': 2}
    assert [(b['k'], b['c']) for b in ong['bars']] == [('21-1.6', auto_bar('20', 'HH00002', 1)), ('27-1.8', auto_bar('20', 'HH00002', 2))]
    # Mã số máy khách gửi không được nhận (không sửa)
    assert chu.put(P + '/keo', {**keo, 'no': 'HH99999'}, format='json').json()['no'] == 'HH00001'


def test_ma_hang_theo_loai_don_vi_va_chan_trung(chu):  # noqa: F811
    chu.post(P, ONG, format='json')
    ong = prod(chu, 'ong')
    ong['bars'] += [{'c': '8936012345671', 'u': 'cây', 'k': '21-1.6', 'src': 'hang'}, {'c': '8936012345688', 'u': 'thùng', 'k': '21-1.6', 'src': 'hang'}]
    assert chu.put(P + '/ong', ong, format='json').status_code == 200
    ong = prod(chu, 'ong')
    assert [(b['c'], b['u'], b['src']) for b in ong['bars'] if b['k'] == '21-1.6'] == [('8936012345671', 'cây', 'hang'), ('8936012345688', 'thùng', 'hang'),
                                                                                        (auto_bar('20', 'HH00001', 1), 'cây', 'auto')]
    r = chu.post(P, {**KEO, 'barcode': '8936012345688'}, format='json')
    assert r.status_code == 400 and r.json()['details'] == {'field': 'barcode'} and 'Ống PVC Bình Minh' in r.json()['message']
    r = chu.post(P, {**KEO, 'barcode': auto_bar('20', 'HH00001', 2)}, format='json')
    assert r.status_code == 400  # trùng cả mã tự sinh của hàng khác
    # bỏ mã tự sinh khỏi danh sách máy khách gửi: máy chủ vẫn giữ (không xoá được)
    ong['bars'] = [b for b in ong['bars'] if b['src'] != 'auto' and b['c'] != '8936012345671']
    r = chu.put(P + '/ong', ong, format='json')
    assert r.status_code == 200, r.json()
    assert sorted(b['c'] for b in prod(chu, 'ong')['bars']) == sorted(['8936012345688', auto_bar('20', 'HH00001', 1), auto_bar('20', 'HH00001', 2)])


def test_so_loai_khong_dung_lai(chu):  # noqa: F811
    chu.post(P, ONG, format='json')
    ong = prod(chu, 'ong')
    v = ong['variants']
    for f in ('price', 'stock'):
        v[f].pop('27-1.8')
    v['price']['27-1.6'], v['stock']['27-1.6'] = 50000, 0
    assert chu.put(P + '/ong', ong, format='json').status_code == 200
    ong = prod(chu, 'ong')
    assert ong['variants']['no'] == {'21-1.6': 1, '27-1.6': 3} and {b['k'] for b in ong['bars']} == {'21-1.6', '27-1.6'}


def test_tien_to_chi_chu_va_ap_cho_ma_sau(chu, db):  # noqa: F811
    chu.post(P, {**KEO, 'barcode': ''}, format='json')
    nha = user('Cô Hoa', 'nha')
    assert nha.put('/api/v1/catalog/settings/codes', {'noPre': 'SP', 'barPre': '200'}, format='json').status_code == 403
    r = chu.put('/api/v1/catalog/settings/codes', {'noPre': 'x1', 'barPre': '28'}, format='json')
    assert r.status_code == 400
    r = chu.put('/api/v1/catalog/settings/codes', {'noPre': 'sp', 'barPre': '2828', 'seq': 0}, format='json')
    assert r.json() == {'noPre': 'SP', 'barPre': '2828', 'seq': 1}  # số đã cấp không nhận từ máy khách
    chu.post(P, {**KEO, 'id': 'k2', 'code': 'K2', 'barcode': ''}, format='json')
    assert prod(chu, 'keo')['no'] == 'HH00001' and prod(chu, 'keo')['barcode'] == auto_bar('20', 'HH00001')
    assert prod(chu, 'k2')['no'] == 'SP00002' and prod(chu, 'k2')['barcode'] == auto_bar('2828', 'SP00002')
    assert chu.get('/api/v1/catalog').json()['codes'] == {'noPre': 'SP', 'barPre': '2828', 'seq': 2}


def test_tach_loai_mang_ma_hang_theo(chu):  # noqa: F811
    chu.post(P, ONG, format='json')
    ong = prod(chu, 'ong')
    ong['bars'].append({'c': '8936012345671', 'u': 'cây', 'k': '27-1.8', 'src': 'hang'})
    chu.put(P + '/ong', ong, format='json')
    new = {**ONG, 'name': 'Ống PVC Bình Minh 27', 'variants': None, 'base': 52000}
    r = chu.post(P + '/ong/split', {'keys': ['27-1.8'], 'news': {'27-1.8': new}}, format='json')
    assert r.status_code == 200, r.json()
    n = r.json()['news'][0]
    assert n['no'] == 'HH00002' and [(b['c'], b['k'], b['src']) for b in n['bars']][:1] == [('8936012345671', '', 'hang')]
    assert '8936012345671' not in [b['c'] for b in prod(chu, 'ong')['bars']]
    assert chu.post(f'/api/v1/catalog/split/{r.json()["no"]}/undo', {}, format='json').status_code == 200
    assert ('8936012345671', '27-1.8') in [(b['c'], b['k']) for b in prod(chu, 'ong')['bars']]


@pytest.mark.django_db(transaction=True)
def test_nang_cap_du_lieu_cu():
    """0010: cấp Mã số theo thứ tự tạo, số loại theo thứ tự khai; mã hãng cũ giữ, mã 20… máy cấp trước đây bỏ, cấp thêm mã tự sinh."""
    ex = MigrationExecutor(connection)
    old = [('catalog', '0009_lat0_giu_ma')]
    ex.migrate(old)
    apps = ex.loader.project_state(old).apps
    Cat, Pr, Va, Au = (apps.get_model(*m) for m in (('catalog', 'Category'), ('catalog', 'Product'), ('catalog', 'Variant'), ('core', 'AuditLog')))
    c = Cat.objects.create(id='son', name='Sơn')
    u = [{'n': 'lon', 'f': 1}]
    Pr.objects.create(id='b', code='B', name='Hàng tạo sau', cat=c, barcode='2012345678901', units=u, sale_unit='lon', buy_unit='lon')
    Pr.objects.create(id='a', code='Z', name='Hàng tạo trước', cat=c, barcode='0893100001', units=u, sale_unit='lon', buy_unit='lon')
    m = Pr.objects.create(id='m', code='M', name='Nhiều loại', cat=c, units=u, sale_unit='lon', buy_unit='lon', attrs=[{'key': 'x', 'values': ['2', '1']}])
    Va.objects.create(product=m, key='2')
    Va.objects.create(product=m, key='1')
    Au.objects.create(action='product_create', obj='a')
    Au.objects.create(action='product_create', obj='b')
    ex = MigrationExecutor(connection)
    ex.loader.build_graph()
    ex.migrate(ex.loader.graph.leaf_nodes())
    from catalog.models import Barcode, Product, Setting
    no = {p.id: p.no for p in Product.objects.all()}
    assert no == {'a': 'HH00001', 'b': 'HH00002', 'm': 'HH00003'}
    got = {(b.code, b.product_id, b.variant.key if b.variant else '', b.src) for b in Barcode.objects.all()}
    assert got == {('0893100001', 'a', '', 'hang'), (auto_bar('20', 'HH00001'), 'a', '', 'auto'),
                   (auto_bar('20', 'HH00002'), 'b', '', 'auto'), (auto_bar('20', 'HH00003', 1), 'm', '2', 'auto'),
                   (auto_bar('20', 'HH00003', 2), 'm', '1', 'auto')}
    assert Setting.objects.get(key='codes').value == {'noPre': 'HH', 'barPre': '20', 'seq': 3} and Product.objects.get(pk='m').vseq == 2


def test_doi_ten_gia_tri_giu_so_loai_va_ma(chu):  # noqa: F811
    chu.post(P, ONG, format='json')
    ong = prod(chu, 'ong')
    ong['bars'].append({'c': '8936012345671', 'u': 'thùng', 'k': '21-1.6', 'src': 'hang'})
    chu.put(P + '/ong', ong, format='json')
    ong = prod(chu, 'ong')
    re = lambda m: {('22-1.6' if k == '21-1.6' else k): x for k, x in m.items()}  # noqa: E731 · máy khách đổi khoá mọi bảng của loại (VarBox.rekey)
    v = ong['variants']
    v['attrs'][0]['values'] = ['22', '27']
    for f in ('price', 'stock', 'cost', 'no'):
        v[f] = re(v[f])
    ong['bars'] = [{**b, 'k': '22-1.6' if b['k'] == '21-1.6' else b['k']} for b in ong['bars']]
    assert chu.put(P + '/ong', ong, format='json').status_code == 200
    ong = prod(chu, 'ong')
    assert ong['variants']['no'] == {'22-1.6': 1, '27-1.8': 2}
    assert {(b['c'], b['k'], b['u']) for b in ong['bars']} == {('8936012345671', '22-1.6', 'thùng'), (auto_bar('20', 'HH00001', 1), '22-1.6', 'cây'),
                                                               (auto_bar('20', 'HH00001', 2), '27-1.8', 'cây')}
