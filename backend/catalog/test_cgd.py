"""Chống ghi đè ("đồng ý" 2026-12-06): máy gửi kèm bản gốc (base0) → máy chủ ghép từng ô với hồ sơ thật, không để bản cũ đè giá / vốn máy khác vừa đổi."""
from catalog.models import PriceLog, Product, Variant
from catalog.services import merge3
from catalog.test_hh5 import P, shop  # noqa: F401 (fixture)


def get(c, pid):
    return c.get(f'{P}?ids={pid}').json()[0]


def put(c, g, **kw):
    return c.put(f'{P}/{g["id"]}', {**g, **kw, 'base0': g}, format='json')


def test_sua_o_khac_giu_ca_hai(shop):  # noqa: F811
    chu, _ = shop
    g = get(chu, 'keo')  # máy A mở hồ sơ
    assert put(chu, g, base=30000, costFix=20000).status_code == 200  # máy B đổi giá + vốn
    r = put(chu, g, shelf='K9')  # A chỉ sửa Kệ, bản A còn giá / vốn cũ
    assert r.status_code == 200 and 'lost' not in r.json()
    p = get(chu, 'keo')
    assert (p['base'], p['costFix'], p['shelf']) == (30000, 20000, 'K9')


def test_trung_o_giu_ban_may_khac(shop):  # noqa: F811
    chu, _ = shop
    g = get(chu, 'keo')
    put(chu, g, base=30000)
    r = put(chu, g, base=31000, shelf='K1')
    assert r.status_code == 200 and r.json()['lost'] == [['base']]
    p = get(chu, 'keo')
    assert (p['base'], p['shelf']) == (30000, 'K1')


def test_khong_khac_gi_khong_ghi(shop):  # noqa: F811
    chu, _ = shop
    g = get(chu, 'keo')
    put(chu, g, base=30000)
    n = PriceLog.objects.count()
    r = put(chu, g)  # máy tưởng sửa dở (lỗi 2026-12-05) gửi bản cũ y nguyên
    assert r.status_code == 200 and r.json()['base'] == 30000 and PriceLog.objects.count() == n


def test_may_chua_f5_bi_chan(shop):  # noqa: F811
    chu, _ = shop
    g = get(chu, 'keo')
    r = chu.put(f'{P}/keo', {**g, 'base': 1}, format='json', HTTP_SEC_FETCH_MODE='cors')  # trình duyệt, thiếu bản gốc
    assert r.status_code == 409 and 'F5' in r.json()['message'] and get(chu, 'keo')['base'] == 24000


def test_von_phieu_nhap_khong_bi_de(shop):  # noqa: F811
    chu, _ = shop
    g = get(chu, 'keo')
    p = Product.objects.get(pk='keo')
    p.cost_fix = 19999
    p.save(update_fields=['cost_fix'])  # như phiếu nhập ghi vốn (purchase/services.py)
    assert put(chu, g, shelf='K2').status_code == 200
    assert float(Product.objects.get(pk='keo').cost_fix) == 19999


def test_von_loai_ghep_theo_loai(shop):  # noqa: F811
    chu, _ = shop
    g = get(chu, 'ong')
    Variant.objects.filter(product_id='ong', key='21-1.6').update(cost=31000)  # máy khác đổi vốn loại 21
    v = {**g['variants'], 'cost': {**g['variants']['cost'], '27-1.8': 40000}, 'price': {**g['variants']['price'], '27-1.8': 55000}}
    r = put(chu, g, variants=v)  # máy này khai vốn + giá loại 27
    assert r.status_code == 200 and 'lost' not in r.json()
    p = get(chu, 'ong')['variants']
    assert (p['cost'], p['price']['27-1.8']) == ({'21-1.6': 31000, '27-1.8': 40000}, 55000)


def test_merge3():
    b = {'a': 1, 'v': {'x': 1, 'y': 2}, 'stock': 5, 'l': [1]}
    m, lost = merge3(b, {**b, 'a': 2, 'v': {'x': 1, 'y': 3}, 'stock': 9}, {**b, 'v': {'x': 4, 'y': 2}, 'stock': 7, 'l': []})
    assert m == {'a': 2, 'v': {'x': 4, 'y': 3}, 'stock': 7, 'l': []} and lost == []
    m, lost = merge3({'a': 1}, {}, {'a': 1})  # máy này xoá ô
    assert m == {} and lost == []
    assert merge3({'a': 1}, {'a': 2}, {'a': 3}) == ({'a': 3}, [['a']])
