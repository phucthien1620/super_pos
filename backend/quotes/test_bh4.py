"""BH-4 hàng tự do trong đơn đặt ("đồng ý BH-C4"): mã hàng tạm "mua ngoài" (ẩn khỏi POS, không vào Cần mua) → nhập mua lẻ → giao đợt → bill trừ kho;
báo giá chốt sang đơn: hàng tự do đi theo; lập bill ngay từ báo giá: đổi sang mã tạm; báo giá không lưu giá mua; nhân viên không đặt vốn."""
from catalog.models import Product
from purchase.services import board
from sales.tests import keo, shop, stock  # noqa: F401
from quotes.tests import KEO

FREE = {'name': 'Máy bơm Panasonic 200W', 'unit': 'cái', 'qty': 1, 'price': 1500000, 'buy': 1300000, 'at': 'chợ Kim Biên'}


def test_hang_tu_do_don_dat_bh4(shop):  # noqa: F811
    chu, lan = shop
    o = {'uid': 'o1', 'kind': 'order', 'cid': 'c1', 'lines': [KEO], 'free': [FREE], 'dep': 0, 'b1': 'none'}
    r0 = chu.post('/api/v1/docs', o, format='json').json()
    d = r0['doc']
    assert [x['id'] for x in r0['prods']] == ['tmp000001'] and r0['prods'][0]['st'] == 'tam'  # POS thêm mã tạm vào danh mục đang mở
    ln = d['lines'][1]
    assert ln['tmp'] == 'TMP000001' and ln['pid'] == 'tmp000001' and ln['at'] == 'chợ Kim Biên' and not d.get('free')
    p = Product.objects.get(pk='tmp000001')
    assert p.st == 'tam' and p.name == 'Máy bơm Panasonic 200W' and p.cost_fix == 1300000 and p.base == 1500000 and p.cat_id == 'khac'
    assert not any(x['pid'] == 'tmp000001' for x in board('need'))  # mua ngoài: không vào Cần mua NCC
    # nhân viên lập: không đặt được vốn mã tạm
    d2 = lan.post('/api/v1/docs', {**o, 'uid': 'o2', 'lines': [], 'free': [FREE]}, format='json').json()['doc']
    assert Product.objects.get(pk=d2['lines'][0]['pid']).cost_fix is None and len(d2['lines']) == 1  # đơn chỉ có hàng tự do cũng lưu được
    # nhập mua lẻ → giao đợt → bill trừ kho mã tạm
    ln1 = {'pid': 'tmp000001', 'vid': None, 'unit': 'cái', 'qty': 1, 'price': 1250000, 'dT': '%', 'dV': 0}
    r = chu.post('/api/v1/purchase/receipts', {'uid': 'p1', 'sid': None, 'noSup': True, 'place': 'chợ Kim Biên', 'lines': [ln1], 'dT': '%', 'dV': 0, 'fee': 0,
                                               'feeTo': 'other', 'feeBy': 'value', 'pay': 1250000, 'payM': 'Tiền mặt'}, format='json')
    assert r.status_code == 201, r.json()
    assert stock('tmp000001') == 1
    bl = [{'pid': 'tmp000001', 'vid': None, 'unit': 'cái', 'qty': 1, 'total': 1500000, 'di': 1}]
    b = chu.post('/api/v1/sales/invoices', {'uid': 'b1', 'cid': 'c1', 'group': 'Thợ', 'lines': bl, 'need': 1500000, 'pay': {'cash': 1500000},
                                            'discount': {'type': 'vnd', 'val': 0}, 'src': {'no': d['no'], 'kind': 'order'}}, format='json')
    assert b.status_code == 201, b.json()
    assert stock('tmp000001') == 0
    # báo giá: không lưu giá mua; chốt sang đơn → hàng tự do đi theo; lập bill ngay → đổi sang mã tạm
    q = lan.post('/api/v1/docs', {'uid': 'q1', 'kind': 'quote', 'cid': 'c1', 'lines': [KEO], 'free': [FREE], 'days': 7}, format='json').json()['doc']
    assert 'buy' not in q['free'][0] and q['free'][0]['at'] == 'chợ Kim Biên'
    q2 = chu.post(f'/api/v1/docs/{q["no"]}/tmp', format='json').json()['doc']
    assert q2['free'] == [] and q2['lines'][1]['tmp'] == 'TMP000003' and Product.objects.get(pk='tmp000003').st == 'tam'
    assert chu.post(f'/api/v1/docs/{q["no"]}/tmp', format='json').json()['doc']['lines'][1]['tmp'] == 'TMP000003'  # lần 2 không tạo thêm
    q3 = lan.post('/api/v1/docs', {'uid': 'q3', 'kind': 'quote', 'cid': 'c1', 'lines': [KEO], 'free': [FREE], 'days': 7}, format='json').json()['doc']
    o3 = chu.post('/api/v1/docs', {**o, 'uid': 'o3', 'from': q3['no'], 'free': q3['free']}, format='json').json()
    assert o3['doc']['lines'][1]['tmp'] == 'TMP000004' and o3['quote']['status'] == 'Chốt toàn phần'


def test_hh6_dung_lai_hang_tam(shop):  # noqa: F811
    """HH-6: chọn hàng tạm cũ ở dòng hàng tự do → dùng lại mã TMP (đơn vị của hàng tạm), giá lần này thành giá nhớ; không chọn → mã mới."""
    chu, _ = shop
    o = {'uid': 'o1', 'kind': 'order', 'cid': 'c1', 'lines': [], 'free': [FREE], 'dep': 0, 'b1': 'none'}
    chu.post('/api/v1/docs', o, format='json')
    d = chu.post('/api/v1/docs', {**o, 'uid': 'o2', 'free': [{**FREE, 'unit': 'bộ', 'price': 1550000, 'tmp': 'tmp000001'}]}, format='json').json()['doc']
    assert d['lines'][0]['pid'] == 'tmp000001' and d['lines'][0]['unit'] == 'cái' and Product.objects.filter(st='tam').count() == 1
    assert Product.objects.get(pk='tmp000001').base == 1550000
    d = chu.post('/api/v1/docs', {**o, 'uid': 'o3', 'free': [{**FREE, 'tmp': 'keo'}]}, format='json').json()['doc']  # không phải hàng tạm → mã mới
    assert d['lines'][0]['pid'] == 'tmp000002'


def test_pos3_chu_luong_tren_phieu(shop):  # noqa: F811
    """POS-3: dòng lượng nhỏ giữ chữ lượng ("2 xị", theo giá lít) trên báo giá; tiền vẫn = giá × SL; chữ dài cắt 40."""
    chu, _ = shop
    ln = {**KEO, 'as': '2 xị', 'mp': True}
    d = chu.post('/api/v1/docs', {'uid': 'q-as', 'kind': 'quote', 'cid': 'c1', 'lines': [ln, {**KEO, 'as': 'x' * 60}]}, format='json').json()['doc']
    assert d['lines'][0]['as'] == '2 xị' and d['lines'][0]['mp'] is True and len(d['lines'][1]['as']) == 40
    d2 = chu.post('/api/v1/docs', {'uid': 'q-no', 'kind': 'quote', 'cid': 'c1', 'lines': [KEO]}, format='json').json()['doc']
    assert 'as' not in d2['lines'][0] and 'mp' not in d2['lines'][0]


def test_pos5_giu_dau_ap_goi(shop):  # noqa: F811
    """POS-5: dòng đã bấm áp giá gói giữ đánh dấu pk trên báo giá (chuyển báo giá → đơn → bill giữ); dòng thường không có."""
    chu, _ = shop
    d = chu.post('/api/v1/docs', {'uid': 'q-pk', 'kind': 'quote', 'cid': 'c1', 'lines': [{**KEO, 'pk': True}, KEO]}, format='json').json()['doc']
    assert d['lines'][0]['pk'] is True and 'pk' not in d['lines'][1]


def test_go_ten_go_tren_phieu(shop):  # noqa: F811
    """Người dùng 2026-11-20: hàng gõ tay có tên gõ trong giỏ → báo giá / đơn đặt giữ tên (dòng note), không thành "Hàng gõ tay"."""
    from catalog.services import GO, go_item
    chu, _ = shop
    go_item()
    ln = {'pid': GO, 'vid': None, 'unit': 'cuộn', 'qty': 2, 'price': 35000, 'note': '  Băng keo điện Nano  '}
    for k in ('quote', 'order'):
        r = chu.post('/api/v1/docs', {'uid': 'go-' + k, 'kind': k, 'cid': 'c1', 'lines': [ln, {**ln, 'note': ''}]}, format='json')
        assert r.status_code in (200, 201), r.content
        d = r.json()['doc']
        assert d['lines'][0]['note'] == 'Băng keo điện Nano' and 'note' not in d['lines'][1]
