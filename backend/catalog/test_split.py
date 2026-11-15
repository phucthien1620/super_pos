"""Hồ sơ v3 · GĐ4: rã / tách loại ra hàng thường, hoàn tác, chuyển hàng thường thành nhiều loại (phiếu Rã hàng / Chuyển loại).
Hàng mẫu chỉ là ví dụ; cách làm dùng chung cho mọi hàng."""
import pytest

from catalog.models import Product, Split, StockDoc
from catalog.tests import CATS, KEO, ONG, user
from core.models import AuditLog, Draft

U = '/api/v1/catalog/products/'


def plain(name, code, base, cost=None):
    """hồ sơ hàng thường do máy khách dựng (đúng giá như POS đang tính)"""
    return {'name': name, 'code': code, 'cat': 'dn-ong', 'units': [{'n': 'cây', 'f': 1}, {'n': 'thùng', 'f': 60, 'fixed': base * 55}],
            'saleUnit': 'cây', 'buyUnit': 'thùng',
            'base': base, 'gp': {'Thợ': {'p': base - 2000}}, 'alias': 'ống', 'tiers': {'Lẻ': {'cây': [{'min': 20, 'v': 5, 't': '%'}]}}, 'costFix': cost}


@pytest.fixture
def shop(db):
    chu = user('Chủ', 'chu')
    assert chu.put('/api/v1/catalog/cats', CATS, format='json').status_code == 200
    assert chu.put('/api/v1/catalog/settings/groups', [{'n': 'Thợ', 'k': 0.95}], format='json').status_code == 200
    for p in (KEO, ONG):
        assert chu.post(U[:-1], p, format='json').status_code == 201
    lines = [{'pid': 'ong', 'vid': '21-1.6', 'v': 120}, {'pid': 'ong', 'vid': '27-1.8', 'v': 40}, {'pid': 'keo', 'vid': None, 'v': 34}]
    assert chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': lines}, format='json').status_code == 200
    return chu


def front(c, pid):
    return next((p for p in c.get('/api/v1/catalog').json()['products'] if p['id'] == pid), None)


def body(keys):
    nm = {'21-1.6': ('Ống PVC Bình Minh Ø21/1.6', 'PVC-BM-21-16', 38000), '27-1.8': ('Ống PVC Bình Minh Ø27/1.8', 'PVC-BM-27-18', 52000)}
    return {'keys': keys, 'news': {k: plain(*nm[k]) for k in keys}}


def test_ra_het(shop):
    r = shop.post(U + 'ong/split', body(['21-1.6', '27-1.8']), format='json')
    assert r.status_code == 200, r.json()
    j = r.json()
    assert j['all'] and j['no'].startswith('RH-') and j['src']['st'] == 'luu' and j['src']['variants']['price'] == {}  # hàng cũ lưu trữ, không còn loại hiện
    n1 = next(p for p in j['news'] if p['code'] == 'PVC-BM-21-16')
    assert n1['stock'] == 120 and n1['costFix'] == 30600 and n1['base'] == 38000 and n1['tiers'] == {'Lẻ': {'cây': [{'min': 20, 'v': 5, 't': '%'}]}}
    assert front(shop, 'ong')['variants']['stock'] == {} and StockDoc.objects.get(no=j['no']).kind == 'ra'
    assert AuditLog.objects.filter(action='product_split', obj='ong').exists()


def test_tach_mot_loai_va_them_lai(shop):
    r = shop.post(U + 'ong/split', body(['21-1.6']), format='json')
    assert r.status_code == 200 and not r.json()['all']
    src = front(shop, 'ong')
    assert list(src['variants']['price']) == ['27-1.8'] and src['st'] == 'ban'
    assert [a['values'] for a in src['variants']['attrs']] == [['27'], ['1.8']]  # thuộc tính chỉ còn giá trị của loại đang có
    # thêm lại Ø21/1.6 sau khi tách: dùng lại dòng loại cũ (tồn đã chuyển hết)
    back = {**ONG, 'variants': {**ONG['variants'], 'price': {'21-1.6': 39000, '27-1.8': 52000}}}
    assert shop.put(U + 'ong', back, format='json').status_code == 200
    assert front(shop, 'ong')['variants']['stock'] == {'21-1.6': 0, '27-1.8': 40}


def test_chan_chung_tu_mo_va_chi_chu(shop):
    Draft.objects.create(id='pos-bills-m1', kind='bills', title='Bill 2 · máy quầy', data={'bills': [{'lines': [{'pid': 'ong', 'vid': '21-1.6', 'qty': 1}]}]},
                         by='Lan', at='2026-10-18T00:00:00Z')
    assert shop.get(U + 'ong/split?keys=21-1.6').json()['refs'] == ['Bill 2 · máy quầy (bill đang giữ)']
    r = shop.post(U + 'ong/split', body(['21-1.6']), format='json')
    assert r.status_code == 400 and r.json()['code'] == 'in_use' and 'bill đang giữ' in r.json()['message']
    assert shop.post(U + 'ong/split', body(['27-1.8']), format='json').status_code == 200  # loại khác không vướng
    nha = user('Cô Hoa', 'nha')
    assert nha.post(U + 'ong/split', body(['21-1.6']), format='json').status_code == 403


def test_hoan_tac(shop):
    no = shop.post(U + 'ong/split', body(['21-1.6', '27-1.8']), format='json').json()['no']
    nid = Split.objects.get(no=no).news['21-1.6']
    r = shop.post(f'/api/v1/catalog/split/{no}/undo', format='json')
    assert r.status_code == 200, r.json()
    src = front(shop, 'ong')
    assert src['st'] == 'ban' and src['variants']['stock'] == {'21-1.6': 120, '27-1.8': 40}
    assert Product.objects.get(pk=nid).st == 'luu' and front(shop, nid)['stock'] == 0
    assert shop.post(f'/api/v1/catalog/split/{no}/undo', format='json').status_code == 400  # đã hoàn tác
    # rã lại (mã cũ đã có hàng lưu trữ → mã mới có hậu tố), hàng mới có giao dịch → không hoàn tác được
    no2 = shop.post(U + 'ong/split', body(['21-1.6']), format='json').json()['no']
    n2 = Split.objects.get(no=no2).news['21-1.6']
    assert Product.objects.get(pk=n2).code == 'PVC-BM-21-16-2'
    assert shop.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': n2, 'vid': None, 'v': 100}]}, format='json').status_code == 200
    r = shop.post(f'/api/v1/catalog/split/{no2}/undo', format='json')
    assert r.status_code == 400 and 'đã có giao dịch' in r.json()['message']


def test_chuyen_thanh_nhieu_loai(shop):
    d = {**KEO, 'base': 0, 'ch': {}, 'gp': {'Thợ': {'pct': 5}}, 'units': [{'n': 'lon', 'f': 1}, {'n': 'thùng', 'f': 24, 'disc': 8}],
         'variants': {'attrs': [{'key': 'dt', 'label': 'Dung tích', 'values': ['200g']}], 'price': {'200g': 24000}, 'stock': {'200g': 0}}}
    r = shop.post(U + 'keo/to-multi', {'product': d, 'key': '200g'}, format='json')
    assert r.status_code == 200, r.json()
    j = r.json()
    assert j['no'].startswith('CL-') and j['src']['variants']['stock'] == {'200g': 34} and j['src']['variants']['cost'] == {'200g': 17300}
    assert front(shop, 'keo')['stock'] == 0  # tồn của hàng một loại đã chuyển hết vào loại đầu tiên
    assert shop.post(U + 'keo/to-multi', {'product': d, 'key': '200g'}, format='json').status_code == 400  # đã là hàng nhiều loại


def test_bo_loai_chan_chung_tu_mo(shop):
    """A · lưới tổ hợp: bỏ loại khỏi hồ sơ bị chặn khi loại còn trong chứng từ đang mở (máy chủ kiểm, không tin máy khách)"""
    three = {**ONG, 'variants': {**ONG['variants'], 'price': {**ONG['variants']['price'], '27-1.6': 50000}}}
    assert shop.put(U + 'ong', three, format='json').status_code == 200
    Draft.objects.create(id='pos-bills-m2', kind='bills', title='Bill 3 · máy quầy', data={'bills': [{'lines': [{'pid': 'ong', 'vid': '27-1.6', 'qty': 1}]}]},
                         by='Lan', at='2026-10-18T00:00:00Z')
    r = shop.put(U + 'ong', ONG, format='json')
    assert r.status_code == 400 and r.json()['code'] == 'in_use' and 'Bill 3' in r.json()['message']
    Draft.objects.all().delete()
    assert shop.put(U + 'ong', ONG, format='json').status_code == 200  # hết chứng từ mở → bỏ được
