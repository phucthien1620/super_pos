"""RLN-1 C1/C2 (2026-12-23): hoá đơn trả về chữ lượng quầy gõ (as) · kiểm kho đếm lít lon sơn đang khui (ngoài sổ kho, duyệt thì ghi vào hàng)."""
from catalog.models import Product
from core.models import AuditLog, User
from sales.tests import bill, shop  # noqa: F401 — fixture shop
from stock.tests import pin

A = '/api/v1/stock/audits'


def test_hoa_don_tra_chu_luong(shop):  # noqa: F811
    chu, _ = shop
    line = {'pid': 'son5', 'vid': '5L', 'unit': 'lít', 'qty': 0.25, 'total': 30000, 'pour': {'size': 5}, 'as': '1 xị'}
    assert chu.post('/api/v1/sales/invoices', {**bill('a1', [line], 30000, {'cash': 30000}), 'cid': 'walk'}, format='json').status_code == 201
    ln = chu.get('/api/v1/sales/invoices').json()['invoices'][-1]['lines'][0]
    assert (ln['as'], ln['unit'], ln['qty']) == ('1 xị', 'lít', 0.25)


def test_kiem_kho_lon_dang_khui(shop):  # noqa: F811
    chu, _ = shop
    me = User.objects.get(name='Chủ')
    p = Product.objects.get(pk='son5')
    p.pour['open'] = {'5L': 2.0}
    p.save(update_fields=['pour'])
    d = chu.post(A, {'sc': {'picks': [['son5', '5L']]}, 'who': [me.id]}, format='json').json()
    no = d['no']
    x = next(x for x in d['lines'] if x['pid'] == 'son5')
    assert (x['size'], x['olSys']) == (5, 2) and 'ol' not in x
    c = lambda b: chu.post(f'{A}/{no}/count', {'pid': 'son5', 'vid': '5L', **b}, format='json')  # noqa: E731
    assert 'lon nguyên trước' in c({'ol': 1}).json()['message']
    assert c({'q': x['cur']}).status_code == 200
    assert 'dưới 5 lít' in c({'ol': 5}).json()['message']
    assert chu.post(f'{A}/{no}/count', {'pid': 'keo', 'vid': '', 'q': 1, 'ol': 1}, format='json').status_code == 400  # không đong lẻ
    x = next(x for x in c({'ol': '1.5'}).json()['lines'] if x['pid'] == 'son5')
    assert x['ol'] == 1.5 and x['t'][0]['ol'] == 1.5
    chu.post(f'{A}/{no}/done', format='json')
    r = chu.post(f'{A}/{no}/act', {'a': 'duyet', 'appr': pin(chu, 'Chủ'), 'keys': [['son5', '5L']]}, format='json')
    assert r.status_code == 200, r.json()
    assert Product.objects.get(pk='son5').pour['open'] == {'5L': 1.5}
    assert AuditLog.objects.filter(action='kk_ol', obj=no).exists()
