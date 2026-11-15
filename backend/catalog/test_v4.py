"""Hồ sơ hàng v4 · đợt 1 ("đồng ý T-1…T-8", 2026-10-24): T-1 thuộc tính dùng chung có hậu tố / cách một khoảng / tên gọi khác của ký hiệu / kiểu Số
(máy chủ kiểm dạng, không đổi kiểu khi đang dùng, cột Excel Thuộc tính); T-2 tối đa 3 thuộc tính mỗi hàng (hàng cũ có 4 vẫn lưu được, không thêm)."""
import copy
import io

from openpyxl import load_workbook

from catalog.services import setting
from imports.test_xl import AT, shop, sheet, wb_of  # noqa: F401
from imports.tests import up

ATTR = 'attrDefs'


def put(c, v):
    return c.put('/api/v1/catalog/settings/attrDefs', v, format='json')


def test_hau_to_ten_goi_khac_kieu_so(shop):  # noqa: F811
    chu = shop
    d = copy.deepcopy(setting(ATTR))
    d.append({'key': 'tai', 'label': 'Tải', 'suf': 'Tấn', 'sp': True, 'syn': ['t', 'tan'], 'values': ['2', '5']})
    d.append({'key': 'so', 'label': 'Số', 'kind': 'so', 'unit': 'inch', 'step': 1, 'values': []})
    d[0]['syn'] = ['phi', 'D']
    assert put(chu, d).status_code == 200
    got = {a['key']: a for a in setting(ATTR)}
    assert got['tai']['suf'] == 'Tấn' and got['tai']['sp'] is True and got['phi']['syn'] == ['phi', 'D'] and got['so']['kind'] == 'so'
    for bad in ({'suf': 'quá dài 7'}, {'sp': 'có'}, {'syn': ['x'] * 7}, {'syn': ['quá dài 9c']}, {'kind': 'ngay'}, {'step': 0}, {'unit': 'x' * 11}):
        b = copy.deepcopy(d)
        b[-2].update(bad)
        r = put(chu, b)
        assert r.status_code == 400 and r.json()['code'] == 'invalid', bad
    b = copy.deepcopy(d)
    b[0]['kind'] = 'so'  # Đường kính đang có hàng dùng (ống) → không đổi kiểu
    r = put(chu, b)
    assert r.status_code == 400 and 'không đổi kiểu' in r.json()['message']
    b = copy.deepcopy(d)
    b[-2]['kind'] = 'so'  # Tải chưa hàng nào dùng → đổi được
    assert put(chu, b).status_code == 200


def test_toi_da_3_thuoc_tinh(shop):  # noqa: F811
    from catalog.models import Product
    from catalog.tests import ONG
    chu = shop
    A, P = ONG['variants']['attrs'], ONG['variants']['price']
    four = [*A, {'key': 'cl', 'label': 'Chất liệu', 'values': ['Inox']}, {'key': 'dau', 'label': 'Đầu', 'values': ['Tròn']}]
    v4 = {'attrs': four, 'price': {k + '-Inox-Tròn': v for k, v in P.items()}}
    r = chu.put('/api/v1/catalog/products/ong', {**ONG, 'variants': v4}, format='json')
    assert r.status_code == 400 and 'Tối đa 3 thuộc tính' in r.json()['message']
    assert chu.post('/api/v1/catalog/products', {**ONG, 'id': 'ong4', 'code': 'ONG-4', 'name': 'Ống 4', 'variants': v4}, format='json').status_code == 400
    v3 = {'attrs': four[:3], 'price': {k + '-Inox': v for k, v in P.items()}}
    o3 = {**ONG, 'id': 'ong3', 'code': 'ONG-3', 'name': 'Ống 3 thuộc tính', 'variants': v3}
    assert chu.post('/api/v1/catalog/products', o3, format='json').status_code == 201
    Product.objects.filter(pk='ong3').update(attrs=four)  # hàng cũ đã có 4 thuộc tính (dữ liệu trước giới hạn)
    assert chu.put('/api/v1/catalog/products/ong3', {**o3, 'name': 'Ống cũ (sửa)', 'variants': v4}, format='json').status_code == 200  # giữ 4 được
    v5 = {**v4, 'attrs': [*four, {'key': 'x5', 'label': 'Thứ 5', 'values': ['a']}]}
    assert chu.put('/api/v1/catalog/products/ong3', {**o3, 'variants': v5}, format='json').status_code == 400  # thêm nữa thì không


def test_excel_thuoc_tinh_cot_moi(shop):  # noqa: F811
    chu = shop
    wb = load_workbook(io.BytesIO(chu.get('/api/v1/imports/template/tt').content))
    ws = wb.worksheets[0]
    h = [x.value for x in ws[1]]
    assert {'Hậu tố', 'Hậu tố cách khoảng', 'Tên gọi khác ký hiệu', 'Kiểu'} <= set(h)
    data = [{'Thuộc tính': 'Tải', 'Hậu tố': 'Tấn', 'Hậu tố cách khoảng': 'Có', 'Tên gọi khác ký hiệu': 't, tan', 'Giá trị': '5'},
            {'Thuộc tính': 'Đường kính (Ø)', 'Tên gọi khác ký hiệu': 'phi, D'},
            {'Thuộc tính': 'Số dây', 'Kiểu': 'Số'},
            {'Thuộc tính': 'Đường kính (Ø)', 'Kiểu': 'Số'},  # đang có hàng dùng → lỗi dòng
            {'Thuộc tính': 'Tải', 'Hậu tố cách khoảng': 'hơi'}]
    for i, r in enumerate(data):
        for j, k in enumerate(h):
            ws.cell(3 + i, j + 1, r.get(k))
    buf = io.BytesIO()
    wb.save(buf)
    r = up(chu, buf.getvalue(), kind='tt')
    errs = {x['r']: x.get('err', {}).get('col') for x in r['rows'] if x['k'] == 'err'}
    assert errs == {6: 'kind', 7: 'sp'}, r['rows']
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json').status_code == 200
    d = {a['label']: a for a in setting(ATTR)}
    assert d['Tải']['suf'] == 'Tấn' and d['Tải']['sp'] is True and d['Tải']['syn'] == ['t', 'tan'] and d['Tải']['values'] == ['5']
    assert d['Đường kính (Ø)']['syn'] == ['phi', 'D'] and 'kind' not in d['Đường kính (Ø)'] and d['Số dây']['kind'] == 'so'
    rows = sheet(wb_of(chu.post('/api/v1/imports/export/tt', {}, format='json'))['Thuộc tính'])
    t = next(x for x in rows if x['Thuộc tính'] == 'Tải')
    assert (t['Hậu tố'], t['Hậu tố cách khoảng'], t['Tên gọi khác ký hiệu'], t['Kiểu']) == ('Tấn', 'Có', 't, tan', 'Chữ')


KH = {'rnd': 1000, 'rows': [{'b': 'Trơn|A', 'f': 20, 't': 30, 'how': 'soi', 'amt': 25000}, {'b': 'Trơn|A', 'f': 31, 't': 60, 'how': 'so', 'amt': 900},
                            {'b': 'Răng|B', 'f': 20, 't': 29, 'how': 'soi', 'amt': 40000}]}
KA = [{'key': 'loai', 'label': 'Loại', 'values': ['Trơn', 'Răng']}, {'key': 'ban', 'label': 'Bản', 'values': ['A', 'B']}, {'key': 'so', 'label': 'Số',
    'kind': 'so', 'values': ['52'], 'kh': KH}]
KD = {'id': 'cuaro', 'code': 'CR-T', 'name': 'Dây cuaro thử', 'cat': 'dn-ong', 'units': [{'n': 'sợi', 'f': 1}], 'saleUnit': 'sợi', 'buyUnit': 'sợi',
      'variants': {'attrs': KA, 'price': {'Trơn-A-52': 50000}, 'ov': {'Trơn-A-52': {'po': True}}}}


def test_khung_gia_theo_dai(shop):  # noqa: F811
    """Đợt 2 · K-6 (T-3): máy chủ sinh loại cho mỗi số trong dải + tính giá; giá ● riêng (ov.po) không bị đè; dải chồng / nhánh chưa khai bị chặn.
    T-4: hàng mới có tồn → phiếu tồn đầu TĐ; loại đã có tồn không lập TĐ được."""
    from catalog.models import Product, StockDoc
    chu = shop
    kh, A, D = copy.deepcopy(KH), copy.deepcopy(KA), copy.deepcopy(KD)
    r = chu.post('/api/v1/catalog/products', D, format='json')
    assert r.status_code == 201, r.json()
    vs = {x.key: x for x in Product.objects.get(pk='cuaro').vars.all()}
    assert len(vs) == 11 + 30 + 10 and int(vs['Trơn-A-25'].price) == 25000 and int(vs['Trơn-A-53'].price) == 48000  # 53 × 900 = 47.700 → 48.000
    assert int(vs['Trơn-A-52'].price) == 50000 and vs['Trơn-A-52'].ov == {'po': True}  # giá riêng giữ nguyên
    p = Product.objects.get(pk='cuaro')
    assert p.attrs[2]['values'][:3] == ['20', '21', '22'] and p.attrs[2]['kh']['rows'][1]['how'] == 'so'
    for bad, msg in ((kh['rows'] + [{'b': 'Trơn|A', 'f': 60, 't': 70, 'how': 'soi', 'amt': 1}], 'chồng nhau'), ([{'b': 'Răng|X', 'f': 20, 't': 29,
        'how': 'soi', 'amt': 1}], 'chưa khai'),
                     ([{'b': 'Trơn|A', 'f': 1, 't': 2000, 'how': 'soi', 'amt': 1}], 'tối đa')):
        a = copy.deepcopy(A)
        a[2]['kh'] = {'rnd': 1000, 'rows': bad}
        r = chu.put('/api/v1/catalog/products/cuaro', {**D, 'variants': {**D['variants'], 'attrs': a}}, format='json')
        assert r.status_code == 400 and msg in r.json()['message'], (msg, r.json())
    # bỏ dải: loại không bị xoá (gửi lại đủ loại, khung còn 1 dòng)
    a = copy.deepcopy(A)
    a[2]['kh'] = {'rnd': 1000, 'rows': kh['rows'][:1]}
    price = {k: int(x.price) for k, x in vs.items()}
    assert chu.put('/api/v1/catalog/products/cuaro', {**D, 'variants': {**D['variants'], 'attrs': a, 'price': price}}, format='json').status_code == 200
    assert Product.objects.get(pk='cuaro').vars.count() == 51
    # T-4: phiếu tồn đầu
    r = chu.post('/api/v1/inventory/adjust', {'kind': 'dau', 'why': 'Tồn đầu khi tạo hàng', 'lines': [{'pid': 'cuaro', 'vid': 'Trơn-A-25', 'v': 3},
        {'pid': 'cuaro', 'vid': 'Răng-B-20', 'v': 2}]}, format='json')
    assert r.status_code == 200 and r.json()['no'].startswith('TĐ-') and StockDoc.objects.get(no=r.json()['no']).kind == 'dau'
    r = chu.post('/api/v1/inventory/adjust', {'kind': 'dau', 'lines': [{'pid': 'cuaro', 'vid': 'Trơn-A-25', 'v': 5}]}, format='json')
    assert r.status_code == 400 and 'phiếu điều chỉnh' in r.json()['message']


def test_khung_excel(shop):  # noqa: F811
    """K-6: file Danh mục có trang "Khung & giá"; nhập lại giữ kiểu Số + khung; sửa đơn giá ở trang Khung → giá theo khung (giá riêng giữ);
    không có trang Khung mà sửa Giá lẻ một loại → loại đó thành giá riêng."""
    from catalog.models import Product
    chu = shop
    d = copy.deepcopy(setting(ATTR))
    d += [{'key': 'loai', 'label': 'Loại', 'values': ['Trơn', 'Răng']}, {'key': 'ban', 'label': 'Bản', 'values': ['A', 'B']}, {'key': 'so', 'label': 'Số',
        'kind': 'so', 'unit': 'inch', 'step': 1, 'values': []}]
    assert put(chu, d).status_code == 200
    assert chu.post('/api/v1/catalog/products', copy.deepcopy(KD), format='json').status_code == 201
    wb = wb_of(chu.post('/api/v1/imports/export/dm', {'sc': 'sel', 'ids': ['cuaro']}, format='json'))
    rs = sheet(wb['Khung & giá'])
    assert [r['Cách tính'] for r in rs] == ['Giá sợi', 'Theo số', 'Giá sợi'] and rs[1]['Nhánh'] == 'Trơn · A' and rs[1]['Làm tròn lên'] == 1000
    ws = wb['Khung & giá']
    ws.cell(3, 6).value = 1000  # Trơn A 31–60: 900 → 1.000 /số
    buf = io.BytesIO()
    wb.save(buf)
    r = up(chu, buf.getvalue())
    assert r['counts']['err'] == 0 and r['counts']['upd'] == 51, [x.get('err') for x in r['rows'] if x.get('err')]
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').status_code == 200
    p = Product.objects.get(pk='cuaro')
    vs = {x.key: x for x in p.vars.all()}
    assert p.attrs[2]['kind'] == 'so' and p.attrs[2]['kh']['rows'][1]['amt'] == 1000
    assert int(vs['Trơn-A-53'].price) == 53000 and int(vs['Trơn-A-52'].price) == 50000 and vs['Trơn-A-52'].ov.get('po')
    # bỏ trang Khung, sửa Giá lẻ của Trơn A40 trong trang Loại → giá riêng
    wb = wb_of(chu.post('/api/v1/imports/export/dm', {'sc': 'sel', 'ids': ['cuaro']}, format='json'))
    del wb['Khung & giá']
    ws = wb['Loại']
    h = [c.value for c in ws[1]]
    for row in ws.iter_rows(min_row=2):
        if [row[h.index(f'Giá trị {i}')].value for i in (1, 2, 3)] in (['Trơn', 'A', '40'], ['Trơn', 'A', 40]):
            row[h.index('Giá lẻ')].value = 99000
    buf = io.BytesIO()
    wb.save(buf)
    r = up(chu, buf.getvalue())
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').status_code == 200
    vs = {x.key: x for x in Product.objects.get(pk='cuaro').vars.all()}
    assert int(vs['Trơn-A-40'].price) == 99000 and vs['Trơn-A-40'].ov.get('po') and not vs['Trơn-A-41'].ov.get('po')
    assert Product.objects.get(pk='cuaro').attrs[2]['kh']['rows'][1]['amt'] == 1000  # khung giữ nguyên


def test_khung_von_va_chua_ap(shop):  # noqa: F811
    """O-2 ("đồng ý O-1…O-6", 2026-10-26): vốn theo dải (cv) lưu cùng khung, nhân viên ngoài không nhận; khung "chưa áp" (pend) máy chủ không tự áp."""
    from catalog.models import Product
    from catalog.tests import user
    chu = shop
    D = copy.deepcopy(KD)
    D['variants']['attrs'][2]['kh']['rows'][0]['cv'] = 15000
    assert chu.post('/api/v1/catalog/products', D, format='json').status_code == 201
    assert Product.objects.get(pk='cuaro').attrs[2]['kh']['rows'][0]['cv'] == 15000
    lan = user('Lan', 'nv')
    kh = next(p for p in lan.get('/api/v1/catalog').json()['products'] if p['id'] == 'cuaro')['variants']['attrs'][2]['kh']
    assert 'cv' not in kh['rows'][0] and kh['rows'][0]['amt'] == 25000  # nhân viên ngoài: không vốn
    kc = next(p for p in chu.get('/api/v1/catalog').json()['products'] if p['id'] == 'cuaro')['variants']['attrs'][2]['kh']
    assert kc['rows'][0]['cv'] == 15000
    bad = copy.deepcopy(D)
    bad['variants']['attrs'][2]['kh']['rows'][0]['cv'] = -1
    assert chu.put('/api/v1/catalog/products/cuaro', bad, format='json').status_code == 400
    # "chỉ lưu khung, chưa áp": đổi giá dải, giá loại giữ nguyên; áp (bỏ pend) thì máy chủ tính lại
    vs = {x.key: int(x.price) for x in Product.objects.get(pk='cuaro').vars.all()}
    P = copy.deepcopy(D)
    P['variants']['attrs'][2]['kh']['rows'][0]['amt'] = 27000
    P['variants']['attrs'][2]['kh']['pend'] = True
    P['variants']['price'] = vs
    assert chu.put('/api/v1/catalog/products/cuaro', P, format='json').status_code == 200
    p = Product.objects.get(pk='cuaro')
    assert p.attrs[2]['kh'].get('pend') is True and int(p.vars.get(key='Trơn-A-25').price) == 25000
    del P['variants']['attrs'][2]['kh']['pend']
    assert chu.put('/api/v1/catalog/products/cuaro', P, format='json').status_code == 200
    p = Product.objects.get(pk='cuaro')
    assert 'pend' not in p.attrs[2]['kh'] and int(p.vars.get(key='Trơn-A-25').price) == 27000


def test_khung_xep_nhanh(shop):  # noqa: F811
    """KX ("đồng ý KX-1…KX-4", 2026-10-26): máy chủ lưu dải theo thứ tự nhánh ở Khai loại rồi Từ số (gửi lộn thứ tự vẫn lưu gọn)."""
    from catalog.models import Product
    D = copy.deepcopy(KD)
    r = D['variants']['attrs'][2]['kh']['rows']
    D['variants']['attrs'][2]['kh']['rows'] = [r[2], r[1], r[0]]
    assert shop.post('/api/v1/catalog/products', D, format='json').status_code == 201
    got = [(x['b'], x['f']) for x in Product.objects.get(pk='cuaro').attrs[2]['kh']['rows']]
    assert got == [('Trơn|A', 20), ('Trơn|A', 31), ('Răng|B', 20)]


def test_khung_excel_von(shop):  # noqa: F811
    """KV ("đồng ý KV-1…KV-3"): trang Khung & giá có cột Vốn; nhập file cũ (không cột Vốn) giữ vốn dải;
    ô trống = bỏ vốn; vốn âm / chữ → lỗi dòng; mẫu trống có cột."""
    from catalog.models import Product
    chu = shop
    d = copy.deepcopy(setting(ATTR))
    d += [{'key': 'loai', 'label': 'Loại', 'values': ['Trơn', 'Răng']}, {'key': 'ban', 'label': 'Bản', 'values': ['A', 'B']}, {'key': 'so', 'label': 'Số',
        'kind': 'so', 'unit': 'inch', 'step': 1, 'values': []}]
    assert put(chu, d).status_code == 200
    D = copy.deepcopy(KD)
    D['variants']['attrs'][2]['kh']['rows'][0]['cv'] = 15000
    assert chu.post('/api/v1/catalog/products', D, format='json').status_code == 201
    cv = lambda: [r.get('cv') for r in Product.objects.get(pk='cuaro').attrs[2]['kh']['rows']]  # noqa: E731
    exp = lambda: wb_of(chu.post('/api/v1/imports/export/dm', {'sc': 'sel', 'ids': ['cuaro']}, format='json'))  # noqa: E731

    def imp(wb, ok=True):
        buf = io.BytesIO()
        wb.save(buf)
        r = up(chu, buf.getvalue())
        if ok:
            assert r['counts']['err'] == 0, [x.get('err') for x in r['rows'] if x.get('err')]
            assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').status_code == 200
        return r
    wb = exp()
    rs = sheet(wb['Khung & giá'])
    assert [r['Vốn'] for r in rs] == [15000, None, None]  # xuất có cột Vốn
    # file cũ: xoá cột Vốn, sửa giá → vốn dải giữ
    ws = wb['Khung & giá']
    h = [c.value for c in ws[1]]
    ws.delete_cols(h.index('Vốn') + 1)
    ws.cell(2, h.index('Số tiền') + 1).value = 26000
    imp(wb)
    assert cv() == [15000, None, None] and Product.objects.get(pk='cuaro').attrs[2]['kh']['rows'][0]['amt'] == 26000
    # có cột Vốn: điền vốn dải 2, xoá vốn dải 1
    wb = exp()
    ws = wb['Khung & giá']
    h = [c.value for c in ws[1]]
    ws.cell(2, h.index('Vốn') + 1).value = None
    ws.cell(3, h.index('Vốn') + 1).value = 700
    imp(wb)
    assert cv() == [None, 700, None]
    # vốn âm → lỗi dòng, không ghi
    wb = exp()
    ws = wb['Khung & giá']
    ws.cell(3, [c.value for c in ws[1]].index('Vốn') + 1).value = -5
    r = imp(wb, ok=False)
    assert r['counts']['err'] > 0 and any('Vốn' in (x.get('err') or {}).get('m', '') for x in r['rows'])
    assert cv() == [None, 700, None]
    # mẫu trống có trang Khung & giá với cột Vốn + hướng dẫn
    wb = wb_of(chu.get('/api/v1/imports/template/dm'))
    assert 'Vốn' in [c.value for c in wb['Khung & giá'][1]]
    assert any('Khung & giá: cột Vốn' == (r[0].value or '') for r in wb['Hướng dẫn'].iter_rows())


def test_von_dau_hang_moi(shop):  # noqa: F811
    """VD ("đồng ý VD-1…VD-4"): hàng mới vốn BQ: vốn đầu gửi kèm hàng → vốn loại; phiếu Tồn khi tạo hàng ghi vốn đầu kỳ từng dòng;
    người không phải Chủ / Người nhà gửi vốn đầu kỳ → máy chủ bỏ."""
    from catalog.models import Product, StockMove
    from catalog.services import adjust
    from catalog.tests import user
    chu = shop
    D = {'id': 'oc', 'code': 'OC-VD', 'name': 'Ốc vít VD', 'cat': 'dn-ong', 'units': [{'n': 'con', 'f': 1}], 'saleUnit': 'con', 'buyUnit': 'con',
         'costMode': 'bq',
         'variants': {'attrs': [{'key': 'dai', 'label': 'Dài', 'values': ['10', '20']}], 'price': {'10': 500, '20': 700}, 'cost': {'10': 300}}}
    assert chu.post('/api/v1/catalog/products', D, format='json').status_code == 201
    vs = {x.key: x for x in Product.objects.get(pk='oc').vars.all()}
    assert int(vs['10'].cost) == 300 and vs['20'].cost is None
    ls = [{'pid': 'oc', 'vid': '10', 'v': 50, 'cost': 300}, {'pid': 'oc', 'vid': '20', 'v': 20}]
    r = chu.post('/api/v1/inventory/adjust', {'why': 'Tồn khi tạo hàng', 'lines': ls}, format='json')
    assert r.status_code == 200 and r.json()['no']
    mv = {m.variant.key: m for m in StockMove.objects.filter(product_id='oc')}
    assert int(mv['10'].qty) == 50 and int(mv['10'].cost) == 300 and mv['20'].cost is None
    from core.models import User
    user('Hùng', 'nv')
    adjust([{'pid': 'oc', 'vid': '20', 'v': 25, 'cost': 999}], 'thử', User.objects.get(name='Hùng'))  # đường gọi khác (không qua API Chủ / Người nhà)
    assert StockMove.objects.filter(product_id='oc', variant__key='20').order_by('-id').first().cost is None
