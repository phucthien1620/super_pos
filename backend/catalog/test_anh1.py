"""ANH-1 Thêm ảnh nhanh ("đồng ý", wireframe anh-1.html): danh sách phân trang ở máy chủ — Chưa có ảnh / Loại chưa có ảnh / Tất cả, nhóm gồm nhóm con,
tìm không dấu mọi từ, xếp số bán 90 ngày, đếm còn thiếu + đã thêm hôm nay; thêm ảnh sửa bảng tại chỗ; nhân viên kỹ thuật bị chặn."""
from catalog import pics
from catalog.models import Product, Variant
from catalog.test_hh7 import up
from sales.tests import bill, keo, shop  # noqa: F401 (fixture)

T = '/api/v1/catalog/pics/todo'


def _reset():
    pics._IDX['key'], pics._SOLD['at'] = None, 0.0


def test_danh_sach_them_anh(shop, settings, tmp_path):  # noqa: F811
    settings.MEDIA_ROOT = str(tmp_path)
    _reset()
    chu, lan = shop
    ids = lambda j: [r['id'] for r in j['rows']]  # noqa: E731
    j = lan.get(T).json()
    assert set(ids(j)) == {'keo', 'ong', 'son5'} and j['left'] == 3 and j['today'] == 0 and not j['more']
    assert chu.post('/api/v1/sales/invoices', bill('a1', [keo(1, 24000)], 24000, {'cash': 24000}), format='json').status_code == 201
    _reset()
    assert ids(lan.get(T).json())[0] == 'keo'  # bán nhiều 90 ngày lên đầu
    assert ids(lan.get(T, {'cat': 'dn'}).json()) == ['ong']  # nhóm cha gồm nhóm con
    assert ids(lan.get(T, {'q': 'ong binh'}).json()) == ['ong'] and ids(lan.get(T, {'q': 'keo dan'}).json()) == ['keo']  # không dấu, mọi từ
    assert ids(lan.get(T, {'q': '0893100001'}).json()) == ['keo']  # mã vạch
    assert up(lan, 'keo').status_code == 201
    j = lan.get(T).json()
    assert 'keo' not in ids(j) and j['left'] == 2 and j['today'] == 1  # thêm ảnh: bảng sửa tại chỗ
    assert 'keo' in ids(lan.get(T, {'f': 'all'}).json())
    v = Variant.objects.get(product_id='ong', key='21-1.6')
    v.ov = {**v.ov, 'img': True}
    v.save()
    Product.objects.get(pk='ong').save()  # đổi hồ sơ → bảng dựng lại
    r = lan.get(T, {'f': 'var'}).json()['rows']
    assert [x['id'] for x in r] == ['ong'] and r[0]['miss'] == ['21-1.6']
    assert up(lan, 'ong', v='21-1.6').status_code == 201
    assert lan.get(T, {'f': 'var'}).json()['rows'] == []


def test_phan_trang_va_ky_thuat(shop):  # noqa: F811
    _reset()
    chu, lan = shop
    from catalog.models import Category
    Product.objects.bulk_create([Product(id=f'p{i}', code=f'P{i:04}', name=f'Hàng thử {i}', cat=Category.objects.get(pk='son'), units=[{'n': 'cái', 'f': 1}],
                                         sale_unit='cái', buy_unit='cái') for i in range(130)])
    a = lan.get(T, {'q': 'hang thu'}).json()
    b = lan.get(T, {'q': 'hang thu', 'o': 60}).json()
    c = lan.get(T, {'q': 'hang thu', 'o': 120}).json()
    assert a['total'] == 130 and len(a['rows']) == 60 and a['more'] and len(b['rows']) == 60 and len(c['rows']) == 10 and not c['more']
    assert not {r['id'] for r in a['rows']} & {r['id'] for r in b['rows']}
    from core.models import User
    u = User.objects.get(name='Lan')
    u.kt = True
    u.save()
    lan.force_authenticate(u)
    assert lan.get(T).status_code == 403  # NV-5 Q4 / ANH-1 Q4: kỹ thuật không vào


def test_do_50k(shop):  # noqa: F811
    """ANH-1 đo (chạy khi PERF=1): 50.000 mã + 100.000 loại — lần đầu dựng bảng, các lần sau (lọc / nhóm / tìm / trang) phải nhanh."""
    import os
    import time

    import pytest
    if not os.environ.get('PERF'):
        pytest.skip('đo hiệu năng: PERF=1')
    from catalog.models import Category
    _reset()
    _, lan = shop
    c = Category.objects.get(pk='son')
    Product.objects.bulk_create([Product(id=f'z{i}', code=f'Z{i:06}', name=f'Hàng đo {i} ống nhựa', cat=c, units=[{'n': 'cái', 'f': 1}], sale_unit='cái', buy_unit='cái',
                                         attrs=[{'key': 'co', 'label': 'Cỡ', 'values': ['a', 'b']}] if i % 2 else None) for i in range(50000)], batch_size=2000)
    Variant.objects.bulk_create([Variant(product_id=f'z{i}', key=k, ov={'img': True} if k == 'a' else {}) for i in range(1, 50000, 2) for k in ('a', 'b')], batch_size=5000)
    Variant.objects.bulk_create([Variant(product_id=f'z{i}', key=k) for i in range(1, 50000, 2) for k in ('c', 'd')], batch_size=5000)  # 25.000 × 4 = 100.000 loại
    t = time.perf_counter()
    lan.get(T)
    t0 = time.perf_counter() - t
    ts = []
    for p in ({}, {'f': 'var'}, {'f': 'all', 'q': 'ong nhua 4999'}, {'cat': 'dn'}, {'o': 600}, {'q': 'Z012345'}):
        t = time.perf_counter()
        r = lan.get(T, p)
        ts.append(time.perf_counter() - t)
        assert r.status_code == 200
    print(f'\nANH-1 50k mã + 100k loại: lần đầu {t0:.2f}s · sau đó {[round(x, 3) for x in ts]}s')
    assert t0 < 8 and max(ts) < 0.5
