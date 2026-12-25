"""CM-1 ("đồng ý" 2026-11-22, wireframe cm-1.html): thêm hàng cần mua tại POS — gộp giữ số lớn hơn / cộng thêm, nhân viên thêm được,
tồn đếm tuỳ ý (có thì ghi kiểm như Báo kho), hoàn tác, gợi ý bán 30 ngày không có vốn."""
from catalog.models import Product, StockDoc, StockMove
from purchase.models import Board, Count
from purchase.tests import shop  # noqa: F401

A, H = '/api/v1/purchase/need/add', '/api/v1/purchase/need/hint'


def test_cm1(shop):  # noqa: F811
    chu, lan, _ = shop
    j = lan.post(A, {'pid': 'keo', 'qty': 24, 'why': 'du', 'note': 'mùa mưa'}, format='json').json()
    assert j['prev'] is None and j['row']['src'] == 'POS · Lan · Dự trữ / mùa' and j['row']['by'] == 'Lan'
    assert [x['pid'] for x in j['pur']['need']] == ['keo'] and j['pur']['need'][0]['note'] == 'mùa mưa'
    # đã có: giữ số lớn hơn · cộng thêm · khách hỏi +1
    assert chu.post(A, {'pid': 'keo', 'qty': 10, 'why': 'sap'}, format='json').json()['row']['qty'] == 24
    j = chu.post(A, {'pid': 'keo', 'qty': 6, 'why': 'hoi', 'add': True, 'note': 'Tùng'}, format='json').json()
    assert j['row']['qty'] == 30 and j['row']['asks'] == 1 and j['row']['note'] == 'mùa mưa · Tùng' and j['prev']['qty'] == 24
    # hoàn tác về như trước
    j = chu.post(A, {'undo': {'pid': 'keo', 'vid': None, 'prev': j['prev']}}, format='json').json()
    assert j['pur']['need'][0]['qty'] == 24
    # hàng nhiều loại: thiếu loại → lỗi; có tồn đếm lệch → chờ duyệt, Cần mua vẫn thêm
    assert lan.post(A, {'pid': 'ong', 'qty': 5}, format='json').status_code == 400
    assert lan.post(A, {'pid': 'keo', 'qty': 0}, format='json').status_code == 400
    j = lan.post(A, {'pid': 'ong', 'vid': '21-1.6', 'qty': 30, 'why': 'sap', 'cnt': 50}, format='json').json()
    c = Count.objects.get(product_id='ong', vid='21-1.6')
    assert c.st == 'cho' and c.cnt == 50 and c.need == 0 and any(x['pid'] == 'ong' and x['qty'] == 30 for x in j['pur']['need'])
    # hoàn tác dòng mới (prev null) → bỏ dòng; nhân viên khác không bỏ được dòng của người khác
    hung = __import__('catalog.tests', fromlist=['user']).user('Hùng', 'nv')
    assert hung.post(A, {'undo': {'pid': 'ong', 'vid': '21-1.6', 'prev': None}}, format='json').status_code == 403
    j = lan.post(A, {'undo': {'pid': 'ong', 'vid': '21-1.6', 'prev': None}}, format='json').json()
    assert [x['pid'] for x in j['pur']['need']] == ['keo']
    assert lan.get(H + '?pid=keo').json()['sold30'] == 0  # chưa bán
    # gợi ý: bán 30 ngày (trừ trả hàng), dòng đang có; không có vốn
    from django.contrib.auth import get_user_model
    me = get_user_model().objects.get(name='Chủ')
    keo = Product.objects.get(pk='keo')
    for kind, q in (('bh', -12), ('bh', -5), ('th', 2)):
        StockMove.objects.create(doc=StockDoc.objects.create(no='T' + kind + str(q), kind=kind, by=me), product=keo, qty=q)
    h = lan.get(H + '?pid=keo').json()
    assert h['sold30'] == 15 and h['have']['qty'] == 24 and 'price' not in str(h) and 'cost' not in str(h)
    assert Board.objects.get(pk='need').value[0]['pid'] == 'keo'


def test_cm2_batch(shop):  # noqa: F811
    """CM-2: cả lượt một giao dịch (lỗi một món → không ghi gì), tồn đếm một phiếu, hoàn tác cả lượt, gợi ý nhiều mã, giới hạn 100."""
    chu, lan, _ = shop
    lan.post(A, {'pid': 'keo', 'qty': 20, 'why': 'sap'}, format='json')
    bad = lan.post(A, {'items': [{'pid': 'keo', 'qty': 5}, {'pid': 'ong', 'qty': 5}]}, format='json')
    assert bad.status_code == 400 and bad.json()['details']['row'] == 1 and 'Dòng 2' in bad.json()['message']
    assert lan.post(A, {'items': [{'pid': 'keo', 'qty': 0}]}, format='json').status_code == 400
    assert lan.post(A, {'items': [{'pid': 'keo', 'qty': 1}, {'pid': 'keo', 'qty': 2}]}, format='json').status_code == 400  # trùng
    assert lan.post(A, {'items': []}, format='json').status_code == 400
    assert lan.post(A, {'items': [{'pid': 'keo', 'qty': 1}] * 101}, format='json').status_code == 400
    assert Board.objects.get(pk='need').value[0]['qty'] == 20 and len(Board.objects.get(pk='need').value) == 1  # không ghi gì
    j = lan.post(A, {'items': [{'pid': 'keo', 'qty': 5, 'why': 'hoi'}, {'pid': 'ong', 'vid': '21-1.6', 'qty': 30, 'cnt': 50, 'add': True}]}, format='json').json()
    assert [r['row']['qty'] for r in j['res']] == [20, 30] and j['res'][0]['prev']['qty'] == 20 and j['res'][1]['prev'] is None
    assert Count.objects.filter(product_id='ong').count() == 1
    h = lan.get(H + '?ids=keo|,ong|21-1.6,mat|').json()['items']
    assert set(h) == {'keo|', 'ong|21-1.6'} and h['ong|21-1.6']['have']['qty'] == 30
    # nhân viên khác không hoàn tác được cả lượt có dòng mới của Lan → không đổi gì
    hung = __import__('catalog.tests', fromlist=['user']).user('Hùng', 'nv')
    und = [{'pid': r['row']['pid'], 'vid': r['row']['vid'], 'prev': r['prev']} for r in j['res']]
    assert hung.post(A, {'undo': und}, format='json').status_code == 403
    assert len(Board.objects.get(pk='need').value) == 2
    j = lan.post(A, {'undo': und}, format='json').json()
    assert [(x['pid'], x['qty']) for x in j['pur']['need']] == [('keo', 20)]
