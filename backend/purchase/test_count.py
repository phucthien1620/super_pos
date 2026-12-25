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
    assert r['pur']['need'][0]['typed']['v'] == 45 and r['pur']['need'][0]['typed']['by'] == 'Lan'  # 2026-12-01: đã duyệt tồn → ô Tồn ở Cần mua khoá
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
    assert [{k: v for k, v in x.items() if k != 'at'} for x in lan.get('/api/v1/purchase').json()['need']] == [{'pid': 'keo', 'qty': 1, 'src': 'Báo hết ở POS', 'asks': 0, 'by': 'Lan', 'sig': '0'}]


def test_count_duyet_khong_am(shop):  # noqa: F811
    """Bán sau lúc đếm nhiều hơn số đếm (bill ghi sau, hàng đã rời kệ) → duyệt không để tồn âm (0)."""
    chu, lan = shop
    r = lan.post('/api/v1/purchase/counts', {'items': [{'pid': 'keo', 'vid': None, 'cnt': 2, 'src': 'het'}]}, format='json').json()
    cid = r['pur']['counts'][-1]['id']
    x = lan.post('/api/v1/sales/invoices', bill('k1', [keo(5, 120000)], 120000, {'cash': 120000}), format='json'); assert x.status_code == 201, x.json()
    r = chu.post('/api/v1/purchase/counts/act', {'a': 'duyet', 'ids': [cid]}, format='json').json()
    assert stock('keo') == 0 and r['stock'][0]['v'] == 0


def test_dem_lai_thanh_dot_kiem(shop):  # noqa: F811
    """HHG-1 W4 ("đồng ý" 2026-12-05): Duyệt tồn › Yêu cầu đếm lại → đợt kiểm kho gồm đúng các món, không vào Báo kho; thiếu người đếm → báo."""
    chu, lan = shop
    r = lan.post('/api/v1/purchase/counts', {'items': [{'pid': 'keo', 'vid': None, 'cnt': 40, 'src': 'sap'}]}, format='json').json()
    cid = r['pur']['counts'][-1]['id']
    assert chu.post('/api/v1/purchase/counts/act', {'a': 'kk', 'ids': [cid], 'who': []}, format='json').status_code == 400
    from django.contrib.auth import get_user_model
    lid = get_user_model().objects.get(name='Lan').id
    r = chu.post('/api/v1/purchase/counts/act', {'a': 'kk', 'ids': [cid], 'who': [lid]}, format='json').json()
    no = r['adj']
    assert no.startswith('KK') and r['pur']['recount'] == []
    c = next(x for x in r['pur']['counts'] if x['id'] == cid)
    assert c['st'] == 'lai' and c['adj'] == no and c['why'] == f'đếm lại · đợt {no}'
    k = chu.get(f'/api/v1/stock/audits/{no}').json()
    assert [(x['pid'], x.get('vid') or '') for x in k['lines']] == [('keo', '')]


def test_dem_lai_het_khi_dem_kiem_kho_hoac_chu_bo(shop):  # noqa: F811
    """Người dùng 2026-12-08: yêu cầu đếm lại cũ không xử lý được → món đã đếm trong đợt kiểm kho sau lần báo tự hết; Chủ / Người nhà bỏ yêu cầu."""
    chu, lan = shop
    from django.contrib.auth import get_user_model
    lid = get_user_model().objects.get(name='Lan').id
    r = lan.post('/api/v1/purchase/counts', {'items': [{'pid': 'keo', 'vid': None, 'cnt': 40, 'src': 'sap'}, {'pid': 'son5', 'vid': '5L', 'cnt': 0, 'src': 'het'}]}, format='json').json()
    ids = [c['id'] for c in r['pur']['counts']]
    r = chu.post('/api/v1/purchase/counts/act', {'a': 'lai', 'ids': ids, 'why': 'đếm kỹ'}, format='json').json()
    assert {x['pid'] for x in r['pur']['recount']} == {'keo', 'son5'}
    no = chu.post('/api/v1/stock/audits', {'sc': {'picks': [['keo', '']]}, 'who': [lid]}, format='json').json()['no']
    assert lan.post(f'/api/v1/stock/audits/{no}/count', {'pid': 'keo', 'q': 41}, format='json').status_code == 200
    assert [x['pid'] for x in lan.get('/api/v1/purchase').json()['recount']] == ['son5']  # keo đã đếm trong đợt kiểm
    assert lan.post('/api/v1/purchase/counts/act', {'a': 'rc_bo', 'keys': [{'pid': 'son5', 'vid': '5L'}]}, format='json').status_code == 403
    r = chu.post('/api/v1/purchase/counts/act', {'a': 'rc_bo', 'keys': [{'pid': 'son5', 'vid': '5L'}], 'why': 'đã đếm tay'}, format='json').json()
    assert r['pur']['recount'] == [] and r['pur']['counts'][-1]['st'] == 'bo' and 'đã đếm tay' in r['pur']['counts'][-1]['why']
    assert chu.post('/api/v1/purchase/counts/act', {'a': 'rc_bo', 'keys': [{'pid': 'son5', 'vid': '5L'}]}, format='json').status_code == 400
