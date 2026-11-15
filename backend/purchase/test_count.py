"""Bước 7d · G6 phiếu báo kho BK000001 + duyệt lệch: tồn mới = số đếm + biến động từ lúc đếm; lệch lớn chỉ Chủ; đếm lại; Cần mua gộp."""
from catalog.tests import user
from sales.tests import bill, keo, shop, stock  # noqa: F401 — fixture shop


def test_count_send_approve(shop):  # noqa: F811
    chu, lan = shop
    hc = user('Hà', 'nha')
    items = [{'pid': 'keo', 'vid': None, 'cnt': 47, 'need': 24, 'src': 'sap', 'note': ''},
             {'pid': 'son5', 'vid': '5L', 'cnt': 2, 'need': 0, 'src': 'het', 'note': ''}]
    r = lan.post('/api/v1/purchase/counts', {'shelf': 'Kệ B2', 'items': items}, format='json').json()
    assert (r['no'], r['kh'], r['ch'], r['nd']) == ('BK000001', 1, 1, 1)
    cs = r['pur']['counts']
    assert [(c['pid'], c['sys'], c['cnt'], c['st']) for c in cs] == [('keo', 50, 47, 'cho'), ('son5', 2, 2, 'khop')]
    assert r['pur']['need'][0]['qty'] == 24 and r['pur']['need'][0]['src'] == 'Sắp hết · BK000001'
    cid = cs[0]['id']
    assert lan.post('/api/v1/purchase/counts/act', {'a': 'duyet', 'ids': [cid]}, format='json').status_code == 403  # nhân viên ngoài không duyệt
    # bán 2 sau khi đếm → duyệt: tồn = 47 − 2 = 45 (không ghi đè bằng số đếm)
    assert lan.post('/api/v1/sales/invoices', bill('k1', [keo(2, 48000)], 48000, {'cash': 48000}), format='json').status_code == 201
    r = chu.post('/api/v1/purchase/counts/act', {'a': 'duyet', 'ids': [cid]}, format='json').json()
    assert r['adj'] and stock('keo') == 45 and r['pur']['counts'][0]['st'] == 'duyet'
    assert chu.post('/api/v1/purchase/counts/act', {'a': 'duyet', 'ids': [cid]}, format='json').status_code == 400  # máy khác đã duyệt
    # lệch lớn (≥ 200.000đ theo vốn): Người nhà không duyệt được; yêu cầu đếm lại → danh sách đếm lại
    r = lan.post('/api/v1/purchase/counts', {'items': [{'pid': 'son5', 'vid': '5L', 'cnt': 0, 'src': 'het'}]}, format='json').json()
    cid = r['pur']['counts'][-1]['id']
    assert hc.post('/api/v1/purchase/counts/act', {'a': 'duyet', 'ids': [cid]}, format='json').status_code == 403
    r = hc.post('/api/v1/purchase/counts/act', {'a': 'lai', 'ids': [cid], 'why': 'đếm cả kho sau'}, format='json').json()
    assert r['pur']['recount'] == [{'pid': 'son5', 'vid': '5L', 'note': 'đếm cả kho sau', 'by': 'Hà', 'from': 'BK000002'}]
    r = lan.post('/api/v1/purchase/counts', {'items': [{'pid': 'son5', 'vid': '5L', 'cnt': 2, 'src': 'het'}]}, format='json').json()
    assert r['no'] == 'BK000003' and r['pur']['recount'] == []


def test_bao_het_giu_dau_ton(shop):  # noqa: F811
    """POS đợt 3 · Đ3-3: Báo hết ở POS ghi Cần mua kèm dấu tồn (sig) — mọi quầy cùng thấy "✓ Đã báo"; khoá lạ bị bỏ."""
    _, lan = shop
    v = [{'pid': 'keo', 'vid': None, 'qty': 1, 'src': 'Báo hết ở POS', 'asks': 0, 'by': 'Lan', 'sig': '0', 'xyz': 1}]
    assert lan.put('/api/v1/purchase/board/need', v, format='json').status_code == 200
    assert lan.get('/api/v1/purchase').json()['need'] == [{'pid': 'keo', 'qty': 1, 'src': 'Báo hết ở POS', 'asks': 0, 'by': 'Lan', 'sig': '0'}]
