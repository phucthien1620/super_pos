"""NL-1C1…C3 ("đồng ý NL-1C1…C3"): danh sách người lấy (Chủ / Người nhà sửa, trùng SĐT chặn, ngưng không xoá) · bán: ghi nợ phải chọn người lấy;
người chỉ lấy hàng đã trả / người lạ khi bật "chỉ người trong danh sách" → cần PIN; vượt hạn mức mỗi lần → PIN;
người lạ xác nhận gọi phải ghi tên người xác nhận ·
HĐ ghi người lấy (in lại, hồ sơ khách)."""
from core.auth import appr_token
from core.models import User
from sales.tests import bill, keo, shop  # noqa: F401

P = '/api/v1/sales/customers/c1/pick'


def test_nl1(shop):  # noqa: F811
    chu, lan = shop
    assert lan.post(P, {'op': 'add', 'n': 'Anh Toàn', 'p': '0912345456'}, format='json').status_code == 403
    c = chu.post(P, {'op': 'add', 'n': 'Anh Toàn', 'p': '0912 345 456', 'g': 'Tài xế', 'q': 'no', 'hm': 30000}, format='json').json()
    assert c['pick']['only'] is True and c['pick']['ls'][0]['id'] == 'p1'  # khách có hạn mức → mặc định bật
    assert chu.post(P, {'op': 'add', 'n': 'Trùng', 'p': '0912345456'}, format='json').status_code == 400
    chu.post(P, {'op': 'add', 'n': 'Em Phúc', 'p': '0987654321', 'q': 'tra'}, format='json')
    chu.post(P, {'op': 'add', 'n': 'Anh Dũng', 'p': '0977000555', 'q': 'no'}, format='json')
    assert len(chu.post(P, {'op': 'off', 'id': 'p3'}, format='json').json()['pick']['ls']) == 3  # ngưng: không xoá
    S = '/api/v1/sales/invoices'
    def sell(u, pk=None, n=1, **k):
        return lan.post(S, bill(u, [keo(n, 24000 * n)], 24000 * n, {'debt': 24000 * n}, **({'pick': pk} if pk else {}), **k), format='json')
    r = sell('a')
    assert r.status_code == 400 and 'chọn người lấy' in r.json()['message']
    assert sell('b', {'k': 'ls', 'id': 'p3'}).status_code == 400  # đã ngưng
    r = sell('c', {'k': 'ls', 'id': 'p2'})
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'  # chỉ lấy hàng đã trả
    u = User.objects.get(name='Chủ')
    lu = User.objects.get(name='Lan')
    assert sell('c', {'k': 'ls', 'id': 'p2'}, pickAppr=appr_token(u, lu)).status_code == 201
    assert sell('d', {'k': 'ls', 'id': 'p1'}).status_code == 201  # trong hạn mức mỗi lần
    assert sell('e', {'k': 'ls', 'id': 'p1'}, n=2).status_code == 403  # 48.000 > 30.000 mỗi lần
    nw = {'k': 'new', 'n': 'Anh Hải', 'p': '0911000222', 'how': 'goi'}
    assert sell('f', nw).status_code == 400  # thiếu người xác nhận
    assert sell('f', {**nw, 'w': 'chị Hạnh'}).status_code == 403  # bật "chỉ người trong danh sách" → ghi nợ cần PIN
    ok = lan.post(S, bill('g', [keo(1, 24000)], 24000, {'cash': 24000}, pick={**nw, 'w': 'chị Hạnh', 'add': True}), format='json')
    assert ok.status_code == 201  # trả đủ: không cần PIN, thêm vào danh sách (chỉ lấy hàng đã trả)
    ls = chu.get('/api/v1/sales/customers').json()
    c1 = next(x for x in ls if x['id'] == 'c1')
    assert c1['pick']['ls'][-1]['n'] == 'Anh Hải' and c1['pick']['ls'][-1]['q'] == 'tra'
    inv = next(i for i in lan.get(S).json()['invoices'] if i['no'] == ok.json()['no'])
    assert inv['pick']['n'] == 'Anh Hải' and 'chị Hạnh' in inv['pick']['how']
    assert any(x['pick'] == 'Anh Hải' for x in chu.get('/api/v1/sales/customers/c1/card').json()['hd'])  # C3 hồ sơ có cột người lấy
    # khách không có danh sách: không hỏi
    assert lan.post(S, bill('h', [keo(1, 24000)], 24000, {'cash': 24000}, cid='walk'), format='json').status_code == 201


def test_nl1_po(shop):  # noqa: F811
    """NL-1C4: khách bật "bắt buộc Số đơn khách" → thiếu số đơn không lưu; có thì HĐ ghi số đơn."""
    chu, lan = shop
    assert lan.post(P, {'op': 'po', 'v': True}, format='json').status_code == 403
    assert chu.post(P, {'op': 'po', 'v': True}, format='json').json()['pick']['po'] is True
    S = '/api/v1/sales/invoices'
    r = lan.post(S, bill('p1', [keo(1, 24000)], 24000, {'cash': 24000}), format='json')
    assert r.status_code == 400 and 'Số đơn khách' in r.json()['message']
    r = lan.post(S, bill('p2', [keo(1, 24000)], 24000, {'cash': 24000}, po='PO-2026-118'), format='json')
    assert r.status_code == 201
    assert next(i for i in lan.get(S).json()['invoices'] if i['no'] == r.json()['no'])['po'] == 'PO-2026-118'
