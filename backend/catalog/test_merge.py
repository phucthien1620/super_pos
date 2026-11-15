"""Gộp hàng G1 ("đồng ý GH-1…GH-4"): A vào hàng nhiều loại có sẵn · B hàng nhiều loại mới · C gộp trùng; chặn; PIN Chủ; tồn / vốn / mã vạch;
không sửa chứng từ (nối khi đọc); ghim đổi sang đích; hoàn tác."""
from catalog.models import Barcode, Product, Setting, StockMove
from catalog.tests import CATS, KEO, ONG, chu, user  # noqa: F401
from django.utils import timezone

from core.models import Draft, User

C = '/api/v1/catalog'
def L(i, n, **o):
    su = o.pop('su', 'cây')
    return {'id': i, 'code': i.upper(), 'name': n, 'cat': o.pop('cat', 'dn-ong'), 'units': [{'n': o.pop('u', 'cây'), 'f': 1}],
            'saleUnit': su, 'buyUnit': su, 'gp': {}, **o}


def pin(c, who='Chủ'):
    return c.post('/api/v1/auth/approve', {'user': User.objects.get(name=who).id, 'pin': '204816', 'why': 'Duyệt'}, format='json').json()['tok']


def prod(c, pid):
    return next(p for p in c.get(C).json()['products'] if p['id'] == pid)


def st(c, pid, k=None):
    p = prod(c, pid)
    return p['variants']['stock'][k] if k else p['stock']


def seed(c):
    assert c.post(C + '/products', ONG, format='json').status_code == 201
    for d in (L('l1', 'Ống BM phi 27 dày 2.0', base=61000, costFix=45000, barcode='8931000270201'), L('l2', 'Ống Bình Minh 27x2.0', base=60000, costFix=44000),
              L('l3', 'Ống BM 21 dày 1.6', base=39000, costFix=28000), L('l6', 'Ống BM phi 49 (hộp)', u='hộp', su='hộp', base=450000, costFix=330000)):
        assert c.post(C + '/products', d, format='json').status_code == 201, d
    ls = [{'pid': 'l1', 'v': 12}, {'pid': 'l2', 'v': 5}, {'pid': 'l3', 'v': 16}, {'pid': 'ong', 'vid': '21-1.6', 'v': 64}]
    c.post('/api/v1/inventory/adjust', {'why': 'Tồn đầu', 'lines': ls}, format='json')


def target(c):
    """hồ sơ Ống PVC Bình Minh + loại mới 27-2.0 (máy khách dựng)"""
    o = prod(c, 'ong')
    o['variants']['attrs'][1]['values'] = ['1.6', '1.8', '2.0']
    o['variants']['price']['27-2.0'] = 61000
    return o


def test_merge_a_check_pin_stock_cost_bars_pin_undo(chu):  # noqa: F811
    seed(chu)
    Setting.objects.update_or_create(key='pinned', defaults={'value': [{'id': 'mua', 'name': 'Mùa mưa', 'enabled': True, 'items': ['p:l1', 'p:keo']}]})
    body = {'kind': 'A', 'src': ['l1', 'l2', 'l3'], 'rows': {'l1': '27-2.0', 'l2': '27-2.0', 'l3': '21-1.6'}, 'product': target(chu)}
    r = chu.post(C + '/merge/check', body, format='json').json()
    assert r['ok'] and any(i[0] == 'trùng' for i in r['rows'][1]['issues']), r
    assert chu.post(C + '/merge', body, format='json').json()['code'] == 'need_approval'  # luôn PIN Chủ, kể cả Chủ đang đăng nhập
    nv = user('Lan', 'nv')
    assert nv.post(C + '/merge/check', body, format='json').status_code == 403
    j = chu.post(C + '/merge', {**body, 'appr': pin(chu)}, format='json').json()
    assert j['no'] == 'GH-0001', j
    assert st(chu, 'ong', '27-2.0') == 17 and st(chu, 'ong', '21-1.6') == 80 and st(chu, 'l1') == 0
    o = prod(chu, 'ong')
    assert abs(o['variants']['cost']['27-2.0'] - (45000 * 12 + 44000 * 5) / 17) < 0.01  # bình quân theo tồn
    l1 = prod(chu, 'l1')
    assert l1['st'] == 'luu' and l1['merged'] == {'pid': 'ong', 'k': '27-2.0', 'no': 'GH-0001'}
    b = Barcode.objects.get(code='8931000270201')
    assert b.product_id == 'ong' and b.variant.key == '27-2.0'
    assert Setting.objects.get(pk='pinned').value[0]['items'] == ['v:ong|27-2.0', 'p:keo']  # ghim đổi sang loại đích
    assert StockMove.objects.filter(doc__no='GH-0001').count() == 6  # 3 ra + 3 vào, sổ chỉ ghi thêm
    from catalog.merge import follower
    assert follower()('l2') == ('ong', '27-2.0') and follower()('keo') == ('keo', '')
    # hoàn tác: bill đang giữ có loại có từ trước (21-1.6) không chặn; có loại mới (27-2.0) thì chặn
    d = Draft.objects.create(id='pos-bills-9', kind='pos', title='B9', at=timezone.now(), data={'lines': [{'pid': 'ong', 'vid': '27-2.0', 'qty': 1}]})
    assert chu.post(C + '/merge/GH-0001/undo', {'appr': pin(chu)}, format='json').json()['code'] == 'in_use'
    d.data = {'lines': [{'pid': 'ong', 'vid': '21-1.6', 'qty': 1}]}
    d.save()
    assert chu.post(C + '/merge/GH-0001/undo', {}, format='json').json()['code'] == 'need_approval'
    u = chu.post(C + '/merge/GH-0001/undo', {'appr': pin(chu)}, format='json').json()
    assert u['no'] == 'GH-0001-H', u
    assert st(chu, 'l1') == 12 and st(chu, 'ong', '21-1.6') == 64 and '27-2.0' not in prod(chu, 'ong')['variants']['price']
    assert prod(chu, 'l1')['st'] == 'ban' and 'merged' not in prod(chu, 'l1')
    assert Barcode.objects.get(code='8931000270201').product_id == 'l1'
    assert Setting.objects.get(pk='pinned').value[0]['items'] == ['p:l1', 'p:keo']
    assert chu.post(C + '/merge/GH-0001/undo', {'appr': pin(chu)}, format='json').status_code == 400  # đã hoàn tác


def test_merge_blocked(chu):  # noqa: F811
    seed(chu)
    Draft.objects.create(id='pos-bills-1', kind='pos', title='B1', at=timezone.now(), data={'lines': [{'pid': 'l2', 'vid': None, 'qty': 1}]})
    body = {'kind': 'A', 'src': ['l1', 'l2', 'l6'], 'rows': {'l1': '27-2.0', 'l2': '27-2.0', 'l6': '27-2.0'}, 'product': target(chu)}
    r = chu.post(C + '/merge/check', body, format='json').json()
    iss = {x['pid']: ' '.join(i[1] for i in x['issues']) for x in r['rows']}
    assert not r['ok'] and 'bill đang giữ' in iss['l2'] and 'đơn vị "hộp"' in iss['l6'] and not iss['l1']
    j = chu.post(C + '/merge', {**body, 'appr': pin(chu)}, format='json').json()
    assert j['code'] == 'invalid' and 'Chưa gộp được' in j['message']
    assert prod(chu, 'l1')['st'] == 'ban'  # không ghi gì
    body2 = {**body, 'src': ['l1'], 'rows': {'l1': '99-9'}}
    assert 'chưa chọn loại đích' in str(chu.post(C + '/merge/check', body2, format='json').json())
    o = target(chu)
    del o['variants']['price']['21-1.6']
    assert 'thiếu loại đang có' in chu.post(C + '/merge/check', {**body, 'product': o}, format='json').json()['message']


def test_merge_b_and_c_and_undo_blocked(chu):  # noqa: F811
    for d in (L('b0', 'Bạc đạn 6200', cat='son', u='vòng', su='vòng', base=21000, costFix=14000),
              L('b1', 'Bạc đạn 6201', cat='son', u='vòng', su='vòng', base=23000, costFix=15500)):
        chu.post(C + '/products', d, format='json')
    chu.post('/api/v1/inventory/adjust', {'why': 'Tồn đầu', 'lines': [{'pid': 'b0', 'v': 20}, {'pid': 'b1', 'v': 15}]}, format='json')
    new = {'id': '', 'code': '', 'name': 'Bạc đạn 62xx', 'cat': 'son', 'units': [{'n': 'vòng', 'f': 1}], 'saleUnit': 'vòng', 'buyUnit': 'vòng', 'gp': {},
           'variants': {'attrs': [{'key': 'ma', 'label': 'Mã', 'values': ['6200', '6201']}], 'price': {'6200': 21000, '6201': 23000}}}
    j = chu.post(C + '/merge', {'kind': 'B', 'src': ['b0', 'b1'], 'rows': {'b0': '6200', 'b1': '6201'}, 'product': new, 'appr': pin(chu)}, format='json').json()
    d = j['dst']
    assert d['code'], d  # máy khách để trống mã → máy cấp mã gợi nhớ
    assert d['name'] == 'Bạc đạn 62xx' and d['variants']['stock'] == {'6200': 20, '6201': 15} and d['variants']['cost'] == {'6200': 14000, '6201': 15500}, d
    # C gộp trùng
    chu.post(C + '/products', KEO, format='json')
    chu.post(C + '/products', {**KEO, 'id': 'keo2', 'code': 'KEO-2', 'name': 'Keo dán ống PVC', 'barcode': '0893100002', 'costFix': 18300}, format='json')
    chu.post('/api/v1/inventory/adjust', {'why': 'Tồn đầu', 'lines': [{'pid': 'keo', 'v': 30}, {'pid': 'keo2', 'v': 10}]}, format='json')
    j = chu.post(C + '/merge', {'kind': 'C', 'src': ['keo', 'keo2'], 'keep': 'keo', 'appr': pin(chu)}, format='json').json()
    k = j['dst']
    assert k['id'] == 'keo' and k['stock'] == 40 and abs(k['costFix'] - (17300 * 30 + 18300 * 10) / 40) < 0.01 and prod(chu, 'keo2')['st'] == 'luu'
    assert Barcode.objects.get(code='0893100002').product_id == 'keo'
    chu.post('/api/v1/inventory/adjust', {'why': 'Bán thử', 'lines': [{'pid': 'keo', 'v': 39}]}, format='json')  # giao dịch mới sau lúc gộp
    r = chu.post(C + f'/merge/{j["no"]}/undo', {'appr': pin(chu)}, format='json').json()
    assert r['code'] == 'in_use' and 'đã có giao dịch' in r['message']
    assert Product.objects.get(pk='keo2').st == 'luu'
