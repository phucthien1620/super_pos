"""KH khách hỏi · chưa có ("đồng ý KH-1…KH-6"): +1 không cần khách, gộp cùng món (loại / tên không dấu), hoàn tác / sửa của người ghi trong 10 phút,
lọc 7 / 30 ngày, quyền Chủ quyết, loại khai ở hồ sơ → tự "đã thêm" + Cần mua, hàng mới tạo kèm mã món hỏi → nối, báo khách khi có hàng (chỉ có SĐT)."""
from datetime import timedelta

from django.utils import timezone

from catalog.tests import user
from purchase.asks import nk
from purchase.models import AskEv, Board
from sales.tests import shop  # noqa: F401 — fixture shop

A = '/api/v1/purchase/asks'


def test_nk():
    assert nk('  Ống  luồn Dây ĐIỆN  ') == nk('ong luon day dien') == 'ong luon day dien'
    assert nk('Ø20') == 'o20'


def test_khach_hoi(shop):  # noqa: F811
    chu, lan = shop
    ha = user('Hà', 'nha')
    # loại chưa có: +1 không khách; lần 2 có SĐT → gộp
    r = lan.post(A, {'kind': 'v', 'pid': 'ong', 'vk': '27-2.0', 'name': 'Ống PVC Bình Minh Ø27/2.0'}, format='json')
    assert r.status_code == 201 and r.json()['row']['n'] == 1
    r = lan.post(A, {'kind': 'v', 'pid': 'ong', 'vk': '27-2.0', 'who': 'Anh Tùng', 'phone': '0903 000 412', 'qty': 20}, format='json').json()
    v_id = r['row']['id']
    assert r['row']['n'] == 2 and r['row']['phones'] == 1
    assert lan.post(A, {'kind': 'v', 'pid': 'ong', 'vk': '21-1.6'}, format='json').status_code == 400  # loại đã có
    assert lan.post(A, {'kind': 'v', 'pid': 'ong', 'vk': '27'}, format='json').status_code == 400  # thiếu thuộc tính
    # hàng chưa có: gộp theo tên không dấu
    t1 = lan.post(A, {'kind': 't', 'name': 'Ống luồn dây điện đàn hồi Ø20'}, format='json').json()
    t2 = chu.post(A, {'kind': 't', 'name': 'ong luon  day dien dan hoi ø20'}, format='json').json()
    assert t1['row']['id'] == t2['row']['id'] and t2['row']['n'] == 2
    # hoàn tác / sửa: người ghi trong 10 phút; người khác (nhân viên) không
    hung = user('Hùng', 'nv')
    assert hung.delete(f'{A}/ev/{t1["ev"]}').status_code == 403
    assert lan.patch(f'{A}/ev/{t1["ev"]}', {'who': 'Cô Ba', 'phone': '0909'}, format='json').json()['row']['phones'] == 1
    assert lan.delete(f'{A}/ev/{t1["ev"]}').json()['row']['n'] == 1
    AskEv.objects.filter(pk=t2['ev']).update(at=timezone.now() - timedelta(days=12))
    assert lan.delete(f'{A}/ev/{t2["ev"]}').status_code == 403  # quá 10 phút
    # lọc: 7 ngày không thấy lần hỏi 12 ngày trước; 30 ngày thấy; xếp theo số lần hỏi
    ls = {x['id']: x for x in lan.get(A + '?days=7').json()}
    assert ls[t2['row']['id']]['n'] == 0 and ls[v_id]['n'] == 2
    assert [x['id'] for x in lan.get(A + '?days=30').json()][:2] == [v_id, t2['row']['id']]
    assert len(lan.get(f'{A}/{v_id}').json()['ev']) == 2
    # Chủ quyết: nhân viên không
    assert lan.post(f'{A}/{t2["row"]["id"]}/act', {'a': 'bo', 'why': 'x'}, format='json').status_code == 403
    # loại khai ở hồ sơ hàng → tự "đã thêm" + Cần mua (gộp lần hỏi)
    p = chu.get('/api/v1/catalog/products?ids=ong').json()[0]
    p['variants']['attrs'][1]['values'].append('2.0')
    p['variants']['price']['27-2.0'] = 60000
    p['variants']['stock']['27-2.0'] = 0
    assert chu.put('/api/v1/catalog/products/ong', p, format='json').status_code == 200
    r = {x['id']: x for x in lan.get(A).json()}[v_id]
    assert r['st'] == 'them'
    need = Board.objects.get(pk='need').value
    assert any(x['pid'] == 'ong' and x['vid'] == '27-2.0' and x['asks'] == 2 and x['qty'] == 20 for x in need)
    # chưa có tồn → chưa nhắc; nhập tồn → nhắc lần hỏi có SĐT (Anh Tùng), không nhắc khách lẻ
    assert lan.get(A + '/remind').json() == []
    chu.post('/api/v1/inventory/adjust', {'why': 'Nhập', 'lines': [{'pid': 'ong', 'vid': '27-2.0', 'v': 30}]}, format='json')
    rm = lan.get(A + '/remind').json()
    assert [(x['who'], x['phone']) for x in rm] == [('Anh Tùng', '0903 000 412')]
    assert lan.post(A + '/remind', {'id': rm[0]['id']}, format='json').json() == []
    # hàng mới tạo kèm mã món hỏi (Thêm thành hàng mới) → nối + Cần mua
    tid = t2['row']['id']
    np = {'id': 'luon20', 'code': 'OL-20', 'name': 'Ống luồn đàn hồi Ø20', 'cat': 'son', 'units': [{'n': 'cuộn', 'f': 1}], 'saleUnit': 'cuộn',
          'buyUnit': 'cuộn', 'base': 90000, 'ask': str(tid)}
    assert chu.post('/api/v1/catalog/products', np, format='json').status_code == 201
    r = {x['id']: x for x in lan.get(A).json()}[tid]
    assert r['st'] == 'them' and r['pid'] == 'luon20'
    assert any(x['pid'] == 'luon20' and x['asks'] == 1 for x in Board.objects.get(pk='need').value)
    # bỏ qua (Người nhà)
    k = lan.post(A, {'kind': 't', 'name': 'Keo AB'}, format='json').json()['row']['id']
    assert ha.post(f'{A}/{k}/act', {'a': 'bo', 'why': 'Không bán'}, format='json').json()['st'] == 'bo'
    assert ha.post(f'{A}/{k}/act', {'a': 'bo'}, format='json').status_code == 400
