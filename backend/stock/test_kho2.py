"""KHO-2 ("đồng ý" 2026-12-02, wireframe kho-2.html): Tổng quan kho (chỉ Chủ / Người nhà) — âm tồn, dưới tối thiểu, bán nhiều 7 ngày, kệ chưa kiểm,
lệch lần trước, giá trị tồn, danh sách theo ô; tạo đợt kiểm từ Chọn nhanh (sc.q, món chốt lúc tạo); đếm xong kệ hết "chưa kiểm"."""
from catalog.models import Product, StockDoc, StockMove, Variant
from core.models import User
from purchase.models import Count
from sales.tests import bill, keo, shop  # noqa: F401 — fixture shop
from stock.models import Audit, Turn

O = '/api/v1/stock/overview'


def test_tong_quan_kho(shop):  # noqa: F811
    chu, lan = shop
    assert lan.get(O).status_code == 403  # nhân viên ngoài không thấy vốn / tồn máy
    assert lan.post('/api/v1/sales/invoices', bill('k1', [keo(2, 48000)], 48000, {'cash': 48000}), format='json').status_code == 201  # keo 48, bán hôm nay
    StockMove.objects.create(doc=StockDoc.objects.first(), product_id='son5', variant=Variant.objects.get(product_id='son5', key='5L'), qty=-5)  # 2 − 5 = −3
    Product.objects.filter(pk='keo').update(shelf='B2', min=60, cost_fix=17000)
    o = chu.get(O).json()
    assert (o['am'], o['min'], o['ke'], o['lech'], o['th']) == (1, 1, {'n': 1, 'items': 1}, 0, {'ke': 30, 'ngu': 90})
    assert o['ban7'] == 1 and o['val']['v'] == 48 * 17000 and o['ngu']['n'] == 0
    assert [(r['pid'], r['vid'], r['q']) for r in chu.get(O + '?k=am').json()['rows']] == [('son5', '5L', -3)]
    assert chu.get(O + '?k=ke').json()['rows'] == [{'shelf': 'B2', 'n': 1, 'chk': None}]
    assert chu.get(O + '?k=val').json()['rows'][0]['val'] == 48 * 17000
    # Chọn nhanh: âm tồn + kệ chưa kiểm → son5 5L + keo; nhãn phạm vi
    me = User.objects.get(name='Chủ')
    d = chu.post('/api/v1/stock/audits', {'sc': {'q': ['am', 'ke', 'xx']}, 'who': [me.id]}, format='json').json()
    assert {(x['pid'], x['vid']) for x in d['lines']} == {('son5', '5L'), ('keo', None)} and 'Nhanh: Âm tồn, Kệ chưa kiểm > 30 ngày' in d['scTxt']
    a = Audit.objects.get(no=d['no'])
    Turn.objects.create(audit=a, product_id='keo', vid='', by=me, shelf='B2', q=47, sys=48)
    Count.objects.create(no='BK000009', product_id='keo', vid='', sys=48, cnt=47, src='het', st='duyet', by=me)
    o = chu.get(O + '?ke=60').json()
    assert o['ke'] == {'n': 0, 'items': 0} and o['lech'] == 1 and o['th']['ke'] == 60 and o['dot']['open'] == 1
