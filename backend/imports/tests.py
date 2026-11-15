import io

import pytest
from openpyxl import Workbook, load_workbook

from catalog.models import Category, Product, StockDoc
from catalog.tests import CATS, KEO, user

ATTRS = [{'key': 'phi', 'label': 'Đường kính (Ø)', 'pre': 'Ø', 'values': []}]


@pytest.fixture
def chu(db):
    c = user('Chủ', 'chu')
    c.put('/api/v1/catalog/cats', CATS, format='json')
    c.put('/api/v1/catalog/settings/attrDefs', ATTRS, format='json')
    c.put('/api/v1/catalog/settings/groups', [{'n': 'Thợ', 'k': 0.95}], format='json')
    return c


def legacy(kind='dm'):
    """NX-2: mẫu một trang cũ (trang "Danh mục" + Hướng dẫn + Danh sách) vẫn nhập được → các bài cũ chạy trên mẫu này"""
    from imports import services as sv
    wb = load_workbook(io.BytesIO(sv.workbook(kind, type('U', (), {'mgr': True})(), errors=[])))
    ws = wb.worksheets[0]
    ws.delete_cols(len([x for x in ws[1] if x.value]))  # bỏ cột "Lý do lỗi" của file lỗi
    return wb


def book(c, kind, rows, mutate=None):
    """Điền mẫu (đúng như người dùng làm): rows = [{tiêu đề cột: giá trị}]. Danh mục: mẫu một trang cũ (xem legacy)."""
    wb = legacy() if kind == 'dm' else load_workbook(io.BytesIO(c.get(f'/api/v1/imports/template/{kind}').content))
    ws = wb.worksheets[0]
    head = [x.value for x in ws[1]]
    for i, r in enumerate(rows):  # gõ từ dòng 3 (dòng 2 là ví dụ #) như người dùng
        for j, h in enumerate(head):
            ws.cell(3 + i, j + 1, r.get(h))
    if mutate:
        mutate(ws)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def put(wb, sheet, head, code, v, i=0):
    """NX-2: sửa ô của file chia trang theo tên trang + tiêu đề cột + Mã SP (dòng thứ i của mã đó)"""
    ws = wb[sheet]
    h = [x.value for x in ws[1]]
    rs = [r for r in range(2, ws.max_row + 1) if ws.cell(r, 1).value == code]
    ws.cell(rs[i], h.index(head) + 1).value = v


def saved(wb):
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def up(c, data, kind='dm', mode='upsert', name='f.xlsx'):
    f = io.BytesIO(data)
    f.name = name
    return c.post('/api/v1/imports', {'file': f, 'kind': kind, 'mode': mode}, format='multipart').json()


ROWS = [
    {'Mã SP': 'BKN', 'Tên hàng': 'Băng keo non', 'Nhóm hàng': 'Điện nước > Ống nhựa', 'Mã vạch': '0893100000099', 'ĐV gốc': 'cuộn', 'ĐV 2': 'hộp', 'Hệ số 2': '10',
     'Giá ĐV 2': '45.000', 'Giá lẻ': '5.000', 'Giá Thợ': '4,500', 'Vốn': 3200, 'Tồn đầu': 40},
    {'Mã SP': 'CO-T', 'Tên hàng': 'Co ren PVC Tiền Phong', 'Nhóm hàng': 'dien nuoc > ong nhua', 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '27', 'ĐV gốc': 'cái',
     'Giá lẻ': 4500, 'Giá Thợ': '5%', 'Tồn đầu': '2,5'},
    {'Mã SP': 'CO-T', 'Giá trị 1': '21', 'Giá lẻ': 3000, 'Tồn đầu': 10},
    {'Mã SP': 'X1', 'Tên hàng': 'Sai nhóm', 'Nhóm hàng': 'Điện nước', 'ĐV gốc': 'cái'},
    {'Mã SP': 'X2', 'Tên hàng': 'Sai giá', 'Nhóm hàng': 'Sơn', 'ĐV gốc': 'lon', 'Giá lẻ': '12.5OO'},
    {'Mã SP': 'X3', 'Tên hàng': 'Trùng mã vạch', 'Nhóm hàng': 'Sơn', 'ĐV gốc': 'lon', 'Mã vạch': '0893100000099'},
]


def test_template_has_guide_lists_and_text_barcode(chu):
    wb = load_workbook(io.BytesIO(chu.get('/api/v1/imports/template/dm').content))
    assert wb.sheetnames == ['Cơ bản', 'Loại', 'Bổ sung', 'Thuộc tính', 'Khung & giá', 'Hướng dẫn', 'Danh sách'] and wb['Hướng dẫn']['A1'].value == 'SPOS mẫu Danh mục hàng v1'
    ws, head = wb['Cơ bản'], [x.value for x in wb['Cơ bản'][1]]
    assert head == ['Mã SP', 'Tên hàng', 'Nhóm hàng', 'Thương hiệu', 'Đơn vị chính', 'Giá lẻ', 'Vốn', 'Tồn đầu', 'Mã vạch', 'Mã số']  # NX-2 trang Cơ bản
    assert 'Giá Thợ' in [x.value for x in wb['Bổ sung'][1]] and ws.cell(5, head.index('Mã vạch') + 1).number_format == '@'
    assert [r[0] for r in wb['Danh sách'].iter_rows(min_row=2, values_only=True) if r[0]] == ['Điện nước > Ống nhựa', 'Sơn', 'Chưa phân loại']  # chỉ nhóm cuối (+ nhóm mặc định A6)
    assert ws.data_validations.dataValidation
    csv = chu.get('/api/v1/imports/template/dm?fmt=csv').content
    assert csv.startswith(b'\xef\xbb\xbf') and 'Mã SP'.encode() in csv
    assert user('Hùng', 'nv').get('/api/v1/imports/template/dm').status_code == 403


def test_check_writes_nothing_then_all_or_nothing(chu):
    r = up(chu, book(chu, 'dm', ROWS))
    c = r['counts']
    assert (c['new'], c['err'], c['all']) == (3, 3, 6), r['rows']
    errs = {x['code']: x['err'] for x in r['rows'] if x.get('err')}
    assert errs['X1']['col'] == 'cat' and 'nhóm lá' in errs['X1']['m']
    assert errs['X2'] == {'col': 'base', 'm': '"12.5OO" không phải số tiền'}
    assert errs['X3']['col'] == 'barcode' and 'đã có' in errs['X3']['m']  # trùng mã vạch trong cùng file, bắt bằng đúng luật của Hàng hoá
    assert Product.objects.count() == 0 and StockDoc.objects.count() == 0  # kiểm tra không ghi gì
    blocked = chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    assert blocked.status_code == 400 and blocked.json()['code'] == 'blocked' and Product.objects.count() == 0
    ok = chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json').json()
    assert ok['no'] == 'NX-0001' and ok['doc'] == 'TĐ-0001' and ok['counts']['new'] == 3
    ps = {p['code']: p for p in chu.get('/api/v1/catalog').json()['products']}
    bkn, co = ps['BKN'], ps['CO-T']
    assert bkn['barcode'] == '0893100000099' and bkn['base'] == 5000 and bkn['gp'] == {'Thợ': {'p': 4500}} and bkn['costFix'] == 3200 and bkn['stock'] == 40
    assert bkn['units'] == [{'n': 'cuộn', 'f': 1}, {'n': 'hộp', 'f': 10, 'fixed': 45000}]
    assert co['variants']['attrs'][0]['values'] == ['21', '27'] and co['variants']['price'] == {'27': 4500, '21': 3000}
    assert co['variants']['stock'] == {'27': 2.5, '21': 10} and co['gp'] == {'Thợ': {'pct': 5}}
    lots = chu.get('/api/v1/imports').json()
    assert [x['no'] for x in lots] == ['NX-0001'] and lots[0]['by'] == 'Chủ'


def test_export_same_template_roundtrip_update_and_modes(chu):
    chu.post('/api/v1/catalog/products', KEO, format='json')
    exp = chu.post('/api/v1/imports/export/dm', {}, format='json').content
    r = up(chu, exp)
    assert r['counts']['same'] == 1 and r['counts']['all'] == 1  # xuất ra nhập lại y nguyên: không đổi gì

    wb = load_workbook(io.BytesIO(exp))
    put(wb, 'Cơ bản', 'Giá lẻ', 'KEO-100', 25000)
    put(wb, 'Bổ sung', 'Tên lóng', 'KEO-100', None)  # ô trống = giữ nguyên
    buf = io.BytesIO(saved(wb))
    r = up(chu, buf.getvalue())
    assert r['counts']['upd'] == 1 and r['rows'][0]['diff'] == {'Giá lẻ': [24000, 25000]}
    assert up(chu, buf.getvalue(), mode='add')['counts']['skip'] == 1
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    keo = chu.get('/api/v1/catalog').json()['products'][0]
    assert keo['base'] == 25000 and keo['costFix'] == 17300 and keo['gp'] == {'Thợ': {'p': 22800}}  # cột trống / không có trong file: giữ nguyên


def test_similar_name_needs_decision(chu):
    chu.post('/api/v1/catalog/products', KEO, format='json')
    r = up(chu, book(chu, 'dm', [{'Mã SP': 'K2', 'Tên hàng': 'Keo dan ong', 'Nhóm hàng': 'Sơn', 'ĐV gốc': 'lon'}]))
    row = r['rows'][0]
    assert r['counts']['dup'] == 1 and row['dup']['code'] == 'KEO-100'
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').json()['message'].startswith('Còn dòng nghi trùng')
    ok = chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True, 'picks': {str(row['r']): 'new'}}, format='json').json()
    assert ok['counts']['new'] == 1 and Product.objects.filter(code='K2').exists()


def test_undo_lot_and_blocked_after_use(chu):
    chu.post('/api/v1/catalog/products', KEO, format='json')
    r = up(chu, book(chu, 'dm', ROWS[:3] + [{'Mã SP': 'KEO-100', 'Giá lẻ': 26000}]))
    lot = chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').json()
    assert lot['counts'] == {'all': 4, 'new': 3, 'upd': 1, 'same': 0, 'skip': 0, 'err': 0, 'dup': 0}
    u = chu.post(f'/api/v1/imports/{lot["id"]}/undo').json()
    assert u['st'] == 'undone' and u['undone_by'] == 'Chủ'
    ps = {p['code']: p for p in chu.get('/api/v1/catalog').json()['products']}
    assert ps['BKN']['st'] == 'luu' and ps['BKN']['stock'] == 0 and ps['KEO-100']['base'] == 24000  # tồn đầu bị đảo bằng phiếu, giá trả lại
    assert StockDoc.objects.filter(kind='dc', why='Hoàn tác lô NX-0001').exists()
    r = up(chu, book(chu, 'dm', [{'Mã SP': 'MOI', 'Tên hàng': 'Ốc vít inox M8', 'Nhóm hàng': 'Sơn', 'ĐV gốc': 'con', 'Tồn đầu': 100}]))
    lot = chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').json()
    pid = Product.objects.get(code='MOI').id
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kho', 'lines': [{'pid': pid, 'v': 98}]}, format='json')
    bad = chu.post(f'/api/v1/imports/{lot["id"]}/undo')
    assert bad.status_code == 400 and 'Đã có giao dịch dùng 1 hàng' in bad.json()['message']


def test_file_level_errors(chu):
    def merged(ws):
        ws.merge_cells('A3:B3')

    assert 'ô gộp ở A3:B3' in up(chu, book(chu, 'dm', [], merged))['ferr'][0]

    def formula(ws):
        ws['A3'], ws['Y3'] = 'F1', '=1+1'
    assert 'Ô Y3 là công thức' in up(chu, book(chu, 'dm', [], formula))['ferr'][0]
    assert 'cần "SPOS mẫu Danh mục hàng v1"' in up(chu, chu.get('/api/v1/imports/template/ton').content)['ferr'][0]
    wb = Workbook()
    wb.active.append(['Tên', 'Giá'])
    buf = io.BytesIO()
    wb.save(buf)
    r = up(chu, buf.getvalue())
    assert not r['ferr'] and r['need']['sheets'][0]['g'][0]['cols'] == ['name', 'base']  # NX-2: file khác mẫu → Ghép cột (máy đoán Tên → Tên hàng, Giá → Giá lẻ)
    wb = Workbook()
    wb.active.append(['Mã hàng', 'Tên hàng', 'ĐVT', 'Giá bán'])  # L1: có "Tên hàng" nhưng cột khác mẫu → vẫn qua Ghép cột (trước đây đọc thẳng, mất ĐVT + mã)
    buf = io.BytesIO()
    wb.save(buf)
    r = up(chu, buf.getvalue())
    assert r['need']['sheets'][0]['g'][0]['cols'] == ['code', 'name', 'u1', 'base']
    csv = '﻿Mã SP;Tên hàng;Nhóm hàng;ĐV gốc;Mã vạch;Giá lẻ\nC1;Từ CSV;Sơn;lon;00123;12.000\n'.encode()
    r = up(chu, csv, name='a.csv')
    assert r['counts']['new'] == 1
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    assert list(Product.objects.get(code='C1').bars.filter(src='hang').values_list('code', flat=True)) == ['00123'] and Product.objects.get(code='C1').base == 12000


def test_opening_stock_template(chu):
    chu.post('/api/v1/catalog/products', KEO, format='json')
    chu.post('/api/v1/catalog/products', {**KEO, 'id': 'k2', 'code': 'K2', 'barcode': '', 'costFix': None}, format='json')
    chu.post('/api/v1/inventory/adjust', {'why': 'x', 'lines': [{'pid': 'k2', 'v': 5}]}, format='json')
    rows = [{'Mã SP': 'KEO-100', 'Số lượng': 2, 'Đơn vị': 'thùng', 'Vốn đầu kỳ': 480000, 'Kệ': 'Kệ A1'},
            {'Mã SP': 'K2', 'Số lượng': 1, 'Đơn vị': 'lon', 'Vốn đầu kỳ': 1},
            {'Mã SP': 'KEO-100', 'Số lượng': 1, 'Đơn vị': 'hộp', 'Vốn đầu kỳ': 1}]
    r = up(chu, book(chu, 'ton', rows), kind='ton')
    e = {x['r']: x.get('err') for x in r['rows']}
    assert e[3] is None and 'đã có giao dịch (tồn hiện tại 5 lon)' in e[4]['m'] and 'Đơn vị "hộp" không có' in e[5]['m']
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json')
    keo = next(p for p in chu.get('/api/v1/catalog').json()['products'] if p['code'] == 'KEO-100')
    assert keo['stock'] == 48 and keo['shelf'] == 'Kệ A1' and keo['costFix'] == 17300  # vốn đang có giữ nguyên
    assert StockDoc.objects.get(batch='NX-0001').kind == 'dau'
    err = chu.get(f'/api/v1/imports/{r["id"]}/errors')
    ws = load_workbook(io.BytesIO(err.content)).worksheets[0]
    filled = [r for r in ws.iter_rows(min_row=2, values_only=True) if any(r)]
    assert len(filled) == 2 and filled[0][-1].startswith('Dòng 4:')


def test_guide_one_row_per_column_and_unit_typo(chu):
    """IMP-13: hướng dẫn mỗi cột một dòng (không gộp bằng dấu ·); ĐV bán / ĐV nhập gõ sai thì báo lỗi đúng ô."""
    wb = load_workbook(io.BytesIO(chu.get('/api/v1/imports/template/dm').content))
    heads = {x.value for sh in ('Cơ bản', 'Loại', 'Bổ sung') for x in wb[sh][1]}
    names = [r[0] for r in wb['Hướng dẫn'].iter_rows(min_row=3, values_only=True) if r[0]]
    assert heads <= {n.rstrip(' *') for n in names} and 'Tên hàng *' in names and 'Các trang' in names
    assert not any('·' in n for n in names if n != 'Hàng · loại (chỉ xem)')  # tên cột chỉ xem có sẵn dấu ·
    rows = [{'Mã SP': 'B1', 'Tên hàng': 'Băng keo', 'Nhóm hàng': 'Sơn', 'ĐV gốc': 'cuộn', 'ĐV 2': 'hộp', 'Hệ số 2': 10, 'ĐV bán': 'cuộn', 'ĐV nhập': 'hôp'}]
    e = up(chu, book(chu, 'dm', rows))['rows'][0]['err']
    assert e['col'] == 'bu' and '"hôp" không có' in e['m'] and 'cuộn, hộp' in e['m']


def test_roundtrip_keeps_variant_min(chu):
    """VAR-09 (bước 5): file Excel không có tối thiểu từng loại → nhập lại giữ nguyên (trước đây bị xoá, báo "cập nhật" thừa)."""
    ong = {'id': 'ong', 'code': 'PVC-BM', 'name': 'Ống PVC Bình Minh', 'cat': 'dn-ong', 'base': 0, 'min': 5, 'alias': '', 'spec': '', 'brand': '', 'warranty': 'Không', 'gp': {}, 'floor': 0,
           'units': [{'n': 'cây', 'f': 1}], 'saleUnit': 'cây', 'buyUnit': 'cây',
           'variants': {'attrs': [{'key': 'phi', 'label': 'Đường kính (Ø)', 'pre': 'Ø', 'values': ['21', '27']}], 'price': {'21': 38000, '27': 52000}, 'stock': {'21': 0, '27': 0}, 'min': {'21': 8, '27': 0}}}
    assert chu.post('/api/v1/catalog/products', ong, format='json').status_code in (200, 201)
    exp = chu.post('/api/v1/imports/export/dm', {}, format='json').content
    r0 = up(chu, exp)
    assert (r0['counts']['same'], r0['counts']['upd']) == (2, 0), [(x.get('dkeys'), x.get('err')) for x in r0['rows']]  # 2 dòng loại, xuất ra nhập lại y nguyên: không đổi
    wb = load_workbook(io.BytesIO(exp))
    put(wb, 'Loại', 'Giá lẻ', 'PVC-BM', 39000)
    r = up(chu, saved(wb))
    assert r['counts']['upd'] > 0 and r['rows'][0]['dkeys'] == ['Loại / giá loại']
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    p = next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'ong')
    assert p['min'] == 5 and p['variants']['min'] == {'21': 8, '27': 0} and p['variants']['price']['21'] == 39000


def test_roundtrip_keeps_unit_na(chu):
    """Ô giá "—" (units[i].no, bước 5 bổ sung): mẫu Excel không có cột này → nhập lại giữ nguyên; file có giá lẻ ĐV phụ thì bỏ "—" Lẻ của đơn vị đó."""
    oc = {'id': 'oc', 'code': 'OC-6', 'name': 'Ốc vít M6', 'cat': 'dn-ong', 'base': 700, 'min': 0, 'alias': '', 'spec': '', 'brand': '', 'warranty': 'Không', 'gp': {'Thợ': {'p': 650}}, 'floor': 0,
          'units': [{'n': 'con', 'f': 1, 'no': ['Thợ']}, {'n': 'bịch', 'f': 100, 'no': ['Lẻ', 'Thợ']}], 'saleUnit': 'con', 'buyUnit': 'con'}
    assert chu.post('/api/v1/catalog/products', oc, format='json').status_code in (200, 201)
    exp = chu.post('/api/v1/imports/export/dm', {}, format='json').content
    r0 = up(chu, exp)
    assert (r0['counts']['same'], r0['counts']['upd']) == (1, 0), [(x.get('dkeys'), x.get('err')) for x in r0['rows']]
    wb = load_workbook(io.BytesIO(exp))
    put(wb, 'Bổ sung', 'Giá ĐV 2', 'OC-6', 60000)
    r = up(chu, saved(wb))
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    p = next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'oc')
    assert p['units'][0]['no'] == ['Thợ'] and p['units'][1]['no'] == ['Thợ'] and p['units'][1]['fixed'] == 60000


def _cat_names(c):
    out = {}

    def walk(ns, pre):
        for n in ns:
            p = pre + [n['name']]
            out[' > '.join(p)] = n['id']
            walk(n.get('children') or [], p)
    walk(c.get('/api/v1/catalog').json()['cats'], [])
    return out


def test_new_categories_from_file(chu):
    """IMP-14: nhóm chưa có trong file → máy tạo (tối đa 3 cấp); khung Nhóm mới đổi tên / bỏ; kiểm tra không ghi; hoàn tác lô xoá nhóm mới."""
    assert chu.post('/api/v1/catalog/products', KEO, format='json').status_code in (200, 201)  # Sơn đang có hàng
    rows = [{'Mã SP': 'KIM', 'Tên hàng': 'Kìm điện', 'Nhóm hàng': 'Dụng cụ > Cầm tay > Kìm', 'ĐV gốc': 'cái', 'Giá lẻ': 50000},
            {'Mã SP': 'TV', 'Tên hàng': 'Tua vít', 'Nhóm hàng': 'Dụng cụ > Cầm tay > Tua vít', 'ĐV gốc': 'cái'},
            {'Mã SP': 'TH', 'Tên hàng': 'Thước cuộn', 'Nhóm hàng': 'Dụng cụ › Đo', 'ĐV gốc': 'cái'},
            {'Mã SP': 'P4', 'Tên hàng': 'Co PPR', 'Nhóm hàng': 'Điện nước > Ống nhựa > PPR > Ø25', 'ĐV gốc': 'cái'},
            {'Mã SP': 'SL', 'Tên hàng': 'Sơn lót', 'Nhóm hàng': 'Sơn > Lót', 'ĐV gốc': 'lon'}]
    r = up(chu, book(chu, 'dm', rows))
    assert {x['path'] for x in r['newcats']} == {'Dụng cụ', 'Dụng cụ > Cầm tay', 'Dụng cụ > Cầm tay > Kìm', 'Dụng cụ > Cầm tay > Tua vít', 'Dụng cụ > Đo'}
    errs = {x['code']: x['err']['m'] for x in r['rows'] if x['k'] == 'err'}
    assert 'quá 3 cấp' in errs['P4'] and 'đang có hàng' in errs['SL'] and set(errs) == {'P4', 'SL'}
    assert not Category.objects.filter(name='Dụng cụ').exists()  # kiểm tra không ghi gì
    opts = {'ren': {'Dụng cụ > Đo': 'Dụng cụ đo'}, 'drop': ['Dụng cụ > Cầm tay > Tua vít']}
    r2 = chu.post(f'/api/v1/imports/{r["id"]}/check', opts, format='json').json()
    assert 'đã bỏ ở khung Nhóm mới' in next(x for x in r2['rows'] if x['code'] == 'TV')['err']['m']
    assert 'Dụng cụ > Cầm tay > Tua vít' not in {x['path'] for x in r2['newcats']}
    lot = chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False, **opts}, format='json').json()
    cs = _cat_names(chu)
    assert {'Dụng cụ > Cầm tay > Kìm', 'Dụng cụ > Dụng cụ đo'} <= set(cs) and 'Dụng cụ > Cầm tay > Tua vít' not in cs
    assert Product.objects.get(code='KIM').cat_id == cs['Dụng cụ > Cầm tay > Kìm']
    assert chu.post(f'/api/v1/imports/{lot["id"]}/undo').status_code == 200
    assert not {k for k in _cat_names(chu) if k.startswith('Dụng cụ')}  # A4: nhóm mới chưa có hàng ngoài lô → xoá
    assert Product.objects.get(code='KIM').st == 'luu'


def test_hh9_into_existing_and_dup(chu):
    """HH-9C5: nhóm mới → "Đưa vào nhóm có sẵn" (into, không tạo) · đổi tên nhóm mới trùng nhóm có sẵn cùng cấp → chặn."""
    tree = chu.get('/api/v1/catalog').json()['cats']
    top = tree[0]
    rows = [{'Mã SP': 'CPL', 'Tên hàng': 'Hàng chưa rõ nhóm', 'Nhóm hàng': 'Phụ kiện lẻ', 'ĐV gốc': 'cái'},
            {'Mã SP': 'SNX', 'Tên hàng': 'Sơn nước xanh', 'Nhóm hàng': 'Sơn nước mới', 'ĐV gốc': 'lon'}]
    r = up(chu, book(chu, 'dm', rows))
    assert {x['path'] for x in r['newcats']} == {'Phụ kiện lẻ', 'Sơn nước mới'}
    leaf = next(c for c in _cat_names(chu).items() if c[0].count(' > ') == 1)  # một nhóm cấp 2 có sẵn
    r2 = chu.post(f'/api/v1/imports/{r["id"]}/check', {'into': {'Phụ kiện lẻ': leaf[1]}, 'ren': {'Sơn nước mới': top['name'].upper()}}, format='json').json()
    assert 'Phụ kiện lẻ' not in {x['path'] for x in r2['newcats']}
    assert next(x for x in r2['rows'] if x['code'] == 'CPL')['k'] == 'new'
    assert 'đã có ở cùng cấp' in next(x for x in r2['rows'] if x['code'] == 'SNX')['err']['m']
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False, 'into': {'Phụ kiện lẻ': leaf[1]}}, format='json')
    assert Product.objects.get(code='CPL').cat_id == leaf[1] and not Category.objects.filter(name='Phụ kiện lẻ', parent=None).exists()


@pytest.fixture
def chu2(chu):
    chu.put('/api/v1/catalog/settings/attrDefs', ATTRS + [{'key': 'day', 'label': 'Độ dày (mm)', 'values': []}], format='json')
    hs = {'id': 'ong-hs', 'code': 'PVC-HS', 'name': 'Ống PVC Hoa Sen', 'cat': 'dn-ong', 'brand': 'Hoa Sen', 'line': 'Ống nước PVC', 'base': 37000, 'floor': 0, 'alias': '', 'spec': '',
          'warranty': 'Không', 'gp': {}, 'units': [{'n': 'cây', 'f': 1}], 'saleUnit': 'cây', 'buyUnit': 'cây'}
    assert chu.post('/api/v1/catalog/products', hs, format='json').status_code in (200, 201)
    return chu


SOTAY = [('Ong BM phi 21x1.6', 38000, 64), ('Ống Bình Minh phi 21 dày 1.8', 41000, 20), ('ong bm D27 1.6', 52000, 30),
         ('Ống PVC Tiền Phong phi 21', 36000, 40), ('Ống PVC Tiền Phong phi 27', 49000, 25), ('Băng keo đen thùng 24 cuộn', 6000, 96),
         ('Van khóa phi 27', 110000, 6), ('Ống luồn BM Ø20', 9000, 100), ('Ống luồn Bình Minh phi 20', 9000, 40), ('Bộ lục giác 9 cây', 95000, 5)]


def test_suggestions_minimal_file(chu2):
    """I2: file chép từ sổ tay chỉ Tên hàng + Giá lẻ + Tồn → gợi ý 7 loại, không tự áp; chưa quyết = giữ như file; đồng ý thì áp đúng khi ghi."""
    data = book(chu2, 'dm', [{'Tên hàng': n, 'Giá lẻ': p, 'Tồn đầu': s} for n, p, s in SOTAY])
    r = up(chu2, data)
    sg = r['sug']
    by = {}
    for s in sg:
        by.setdefault(s['t'], []).append(s)
    m = next(s for s in by[0] if s['val'] == 'Ống Bình Minh')
    assert len(m['rows']) == 3 and set(m['grid']['cells']) == {'21|1.6', '21|1.8', '27|1.6'}
    assert any(s['val'] == 'Ống PVC Tiền Phong' for s in by[0])
    assert by[1][0]['val'] == 'Ống nước PVC' and by[1][0]['ref'] == 'Ống PVC Tiền Phong'  # dòng hàng như Hoa Sen
    assert {s['val'] for s in by[2]} >= {'Bình Minh', 'Tiền Phong'}
    assert any(s.get('none') and 'Bộ lục giác 9 cây' in s['names'] for s in by[3])
    assert by[4][0]['val'] == 'cuộn; thùng = 24 cuộn'
    assert by[5][0]['val'] == 'Van khoá Ø27'
    assert by[6][0]['val'] == 'Ống luồn Bình Minh Ø20' and len(by[6][0]['rows']) == 2
    # chưa quyết: giữ như file — mỗi dòng một hàng mới, nhóm Chưa phân nhóm, đơn vị cái
    assert r['counts']['new'] == 10 and r['counts']['err'] == 0 and r['uncat'] == 10
    # đồng ý tất cả (sửa tên hàng gộp Bình Minh)
    dec = {str(s['id']): {'st': 'ok'} for s in sg}
    dec[str(m['id'])] = {'st': 'ok', 'val': 'Ống PVC Bình Minh'}
    r2 = chu2.post(f'/api/v1/imports/{r["id"]}/check', {'sug': dec}, format='json').json()
    assert r2['counts']['err'] == 0, [x.get('err') for x in r2['rows'] if x['k'] == 'err']
    assert sum(1 for x in r2['rows'] if x.get('merged')) == 1 and all(x.get('sg') for x in r2['rows'] if x['k'] == 'new')
    chu2.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True, 'sug': dec}, format='json')
    ps = {p['name']: p for p in chu2.get('/api/v1/catalog').json()['products']}
    bm = ps['Ống PVC Bình Minh']
    assert sorted(bm['variants']['stock']) == ['21-1.6', '21-1.8', '27-1.6'] and bm['brand'] == 'Bình Minh' and bm['variants']['stock']['21-1.6'] == 64
    tp = ps['Ống PVC Tiền Phong']
    assert sorted(tp['variants']['stock']) == ['21', '27'] and tp['line'] == 'Ống nước PVC' and tp['brand'] == 'Tiền Phong'
    bk = ps['Băng keo đen thùng 24 cuộn']
    assert [u['n'] for u in bk['units']] == ['cuộn', 'thùng'] and bk['units'][1]['f'] == 24
    assert 'Van khoá Ø27' in ps and ps['Ống luồn Bình Minh Ø20']['stock'] == 140
    assert ps['Bộ lục giác 9 cây']['cat'] == 'chua-phan-nhom' and ps['Bộ lục giác 9 cây']['units'][0]['n'] == 'cái'


def test_suggestions_skip_rows_with_code(chu2):
    """File xuất ra sửa lại (có Mã SP) không bị gợi ý đụng tới."""
    r = up(chu2, book(chu2, 'dm', [{'Mã SP': 'A1', 'Tên hàng': 'Ong BM phi 21x1.6', 'Nhóm hàng': 'Điện nước > Ống nhựa', 'ĐV gốc': 'cây'},
                                   {'Mã SP': 'A2', 'Tên hàng': 'Ong BM phi 27x1.6', 'Nhóm hàng': 'Điện nước > Ống nhựa', 'ĐV gốc': 'cây'}]))
    assert r['sug'] == [] and r['counts']['new'] == 2


def _sorted_by_name(exp):
    """Giả lập người dùng sắp xếp lại file xuất trong Excel (theo cột Tên hàng: dòng loại trống tên nổi lên đầu)."""
    ws = load_workbook(io.BytesIO(exp)).worksheets[0]
    body = [r for r in ws.iter_rows(min_row=2, values_only=True) if any(v is not None for v in r)]
    body.sort(key=lambda r: (r[1] or ''))
    wb = load_workbook(io.BytesIO(exp))
    w = wb.worksheets[0]
    for i, r in enumerate(body):
        for j, v in enumerate(r):
            w.cell(2 + i, j + 1).value = v  # .value = (cell(..., None) không ghi đè ô cũ)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_parent_row_by_content_not_position_and_cha_con_tags(chu):
    """File xuất hàng nhiều loại, sắp xếp lại trong Excel: vẫn nhập được (dòng cha = dòng có Tên hàng); kết quả kiểm tra gắn cha / con."""
    chu.put('/api/v1/catalog/settings/attrDefs', [{'key': 'phi', 'label': 'Đường kính (Ø)', 'pre': 'Ø', 'values': []}, {'key': 'day', 'label': 'Độ dày (mm)', 'values': []}], format='json')
    for i in (1, 2):
        ks = ['21-1.6', '21-1.8', '27-1.6']
        assert chu.post('/api/v1/catalog/products', {'id': f'o{i}', 'code': f'PVC-{i}', 'name': f'Ống PVC {i}', 'cat': 'dn-ong', 'base': 0, 'units': [{'n': 'cây', 'f': 1}], 'saleUnit': 'cây', 'buyUnit': 'cây',
                'variants': {'attrs': [{'key': 'phi', 'label': 'Đường kính (Ø)', 'pre': 'Ø', 'values': ['21', '27']}, {'key': 'day', 'label': 'Độ dày (mm)', 'values': ['1.6', '1.8']}],
                             'price': {k: 30000 for k in ks}, 'stock': {k: 1 for k in ks}}}, format='json').status_code in (200, 201)
    exp = chu.post('/api/v1/imports/export/dm', {}, format='json').content
    from django.core.management import call_command
    call_command('resetdata', khong_sao_luu=True, xac_nhan='XOA TAT CA')
    call_command('resetall', khong_sao_luu=True, xac_nhan='XOA TAT CA')
    chu.put('/api/v1/catalog/cats', CATS, format='json')
    chu.put('/api/v1/catalog/settings/attrDefs', [{'key': 'phi', 'label': 'Đường kính (Ø)', 'pre': 'Ø', 'values': []}, {'key': 'day', 'label': 'Độ dày (mm)', 'values': []}], format='json')
    r = up(chu, _sorted_by_name(exp))
    assert r['counts']['err'] == 0 and r['counts']['new'] == 6, [x.get('err') for x in r['rows']]
    cha = [x for x in r['rows'] if x.get('role') == 'cha']
    con = [x for x in r['rows'] if x.get('role') == 'con']
    assert len(cha) == 2 and len(con) == 4 and all(x['nloai'] == 3 for x in cha + con) and {x['grp'] for x in r['rows']} == {'PVC-1', 'PVC-2'}
    assert all(x['name'] for x in cha) and not any(x['name'] for x in con)
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').status_code == 200
    assert {k for p in chu.get('/api/v1/catalog').json()['products'] for k in p['variants']['price']} == {'21-1.6', '21-1.8', '27-1.6'}


def test_no_row_has_name_gives_clear_message(chu):
    data = book(chu, 'dm', [{'Mã SP': 'KHONG-TEN', 'Nhóm hàng': 'Sơn', 'ĐV gốc': 'lon', 'Giá lẻ': 1000}])
    r = up(chu, data)
    assert r['counts']['err'] == 1 and 'Không dòng nào của Mã SP KHONG-TEN ghi Tên hàng' in r['rows'][0]['err']['m']


def _hang_nhieu_loai(chu, layout):
    chu.put('/api/v1/catalog/settings/attrDefs', [{'key': 'phi', 'label': 'Đường kính (Ø)', 'pre': 'Ø', 'values': []}, {'key': 'day', 'label': 'Độ dày (mm)', 'values': []}], format='json')
    base = {'Nhóm hàng': 'Điện nước > Ống nhựa', 'ĐV gốc': 'cây'}
    cha = {**base, 'Tên hàng': 'Ống PVC Tiền Phong', 'Thuộc tính 1': 'Đường kính (Ø)', 'Thuộc tính 2': 'Độ dày (mm)'}
    ks = [('21', '1.6', 38000), ('21', '1.8', 41000), ('27', '1.6', 52000)]
    rows = []
    for i, (a, b, g) in enumerate(ks):
        r = {'Giá trị 1': a, 'Giá trị 2': b, 'Giá lẻ': g}
        if layout == 'lap':  # lặp tên + thuộc tính ở mọi dòng
            r |= cha
        elif i == 0:  # chỉ dòng đầu có tên + thuộc tính
            r |= cha
        if layout == 'ma_cha' and i == 0:
            r['Mã SP'] = 'PVC-TP'
        rows.append(r)
    r = up(chu, book(chu, 'dm', rows))
    assert r['counts']['err'] == 0 and r['counts']['new'] == 3, [x.get('err') for x in r['rows']]
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').status_code == 200
    return r, chu.get('/api/v1/catalog').json()['products']


@pytest.mark.parametrize('layout', ['tron', 'ma_cha', 'lap'])
def test_blank_code_cha_con_groups_into_one_product(chu, layout):
    """Mã SP để trống (máy tự cấp): dòng loại sau dòng cha (tên trống, hoặc lặp đúng tên + thuộc tính) vẫn là loại của hàng đó, không báo lỗi, không tách hàng."""
    r, ps = _hang_nhieu_loai(chu, layout)
    assert len(ps) == 1 and sorted(ps[0]['variants']['price']) == ['21-1.6', '21-1.8', '27-1.6']
    assert ps[0]['code'] == ('PVC-TP' if layout == 'ma_cha' else ps[0]['code']) and ps[0]['code']
    assert [x['role'] for x in r['rows']] == ['cha', 'con', 'con']


def test_blank_code_different_names_stay_separate_products(chu):
    rows = [{'Tên hàng': 'Keo A', 'Nhóm hàng': 'Sơn', 'ĐV gốc': 'lon'}, {'Tên hàng': 'Sơn Bê', 'Nhóm hàng': 'Sơn', 'ĐV gốc': 'lon'}]
    r = up(chu, book(chu, 'dm', rows))
    assert r['counts']['new'] == 2 and not any(x.get('role') for x in r['rows'])


MKP = {'id': 'mkp', 'code': 'MKP', 'name': 'Mũi khoan thử', 'cat': 'son', 'units': [{'n': 'cái', 'f': 1}, {'n': 'hộp', 'f': 10}], 'saleUnit': 'cái', 'buyUnit': 'cái',
       'variants': {'attrs': [{'key': 'phi', 'label': 'Đường kính (Ø)', 'pre': 'Ø', 'values': ['21', '27']}], 'price': {'21': 5000, '27': 9000},
                    'ov': {'21': {'u': {'hộp': 20}, 'gp': {'Thợ': 4500}, 'tiers': [{'min': 10, 'pct': 5}], 'img': True}}}}


def _cells(exp, code):
    ws = load_workbook(io.BytesIO(exp))['Loại']
    head = [x.value for x in ws[1]]
    return head, [dict(zip(head, [c.value for c in r], strict=False)) for r in ws.iter_rows(min_row=2) if r[0].value == code]


def test_variant_overrides_export_import_roundtrip(chu):
    """Lát V-9: Quy đổi riêng / Giá nhóm riêng / Bậc thang riêng ra Excel và nhập lại đủ; cờ ảnh (không có trong file) giữ nguyên."""
    assert chu.post('/api/v1/catalog/products', MKP, format='json').status_code == 201
    exp = chu.post('/api/v1/imports/export/dm', {}, format='json').content
    head, rows = _cells(exp, 'MKP')
    assert rows[0]['Quy đổi riêng'] == 'hộp=20' and rows[0]['Giá nhóm riêng'] == 'Thợ=4500' and rows[0]['Bậc thang riêng'] == 'Lẻ/cái:10:-5%' and rows[1]['Quy đổi riêng'] is None
    r0 = up(chu, exp)
    assert r0['counts']['same'] == 2, [(x.get('code'), x.get('diff'), x.get('err')) for x in r0['rows']]  # nhập lại y nguyên (2 dòng loại): không đổi
    wb = load_workbook(io.BytesIO(exp))
    ws = wb['Loại']
    ri = [i for i, r in enumerate(ws.iter_rows(min_row=2), start=2) if r[0].value == 'MKP']
    ws.cell(ri[1], head.index('Quy đổi riêng') + 1).value = 'hộp=-'  # Ø27 không bán hộp
    ws.cell(ri[0], head.index('Bậc thang riêng') + 1).value = 'Lẻ/cái:5:4800; Thợ/hộp:2:-8%'
    ws.cell(ri[1], head.index('Bậc thang riêng') + 1).value = '-'  # Ø27 không có bậc
    buf = io.BytesIO()
    wb.save(buf)
    r = up(chu, buf.getvalue())
    assert r['counts']['upd'] == 2, r
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    ov = next(p for p in chu.get('/api/v1/catalog').json()['products'] if p['id'] == 'mkp')['variants']['ov']
    assert ov['27'] == {'u': {'hộp': 0}, 'tiers': {}} and ov['21']['img'] is True
    assert ov['21']['tiers'] == {'Lẻ': {'cái': [{'min': 5, 'v': 4800, 't': 'đ'}]}, 'Thợ': {'hộp': [{'min': 2, 'v': 8, 't': '%'}]}}


def test_v3_cot_rieng_roundtrip(chu):
    """Hồ sơ v3 · GĐ5: Nhóm riêng / Thợ=- (không áp) / Tên phụ, Thông số, Kệ riêng ra Excel và nhập lại không đổi;
    phần riêng không có cột (cách tính vốn, giá ĐV × nhóm) giữ nguyên."""
    ov = {'21': {'gx': ['Thợ'], 'gp': {'Thợ': 4500}, 'alias': 'mũi 21', 'spec': '', 'shelf': 'K9', 'cm': 'cd', 'ugp': {'hộp': {'Lẻ': 90000}}}, '27': {'gp': {'Thợ': 0}}}
    p = {**MKP, 'id': 'mkq', 'code': 'MKQ', 'variants': {**MKP['variants'], 'ov': ov}}
    assert chu.post('/api/v1/catalog/products', p, format='json').status_code == 201
    exp = chu.post('/api/v1/imports/export/dm', {}, format='json').content
    _, rows = _cells(exp, 'MKQ')
    assert rows[0]['Nhóm riêng'] == 'Thợ' and rows[0]['Tên phụ riêng'] == 'mũi 21' and rows[0]['Thông số riêng'] == '-' and rows[0]['Kệ riêng'] == 'K9'
    assert rows[1]['Giá nhóm riêng'] == 'Thợ=-'
    r = up(chu, exp)
    assert r['counts']['same'] >= 2, [(x.get('code'), x.get('diff'), x.get('err')) for x in r['rows'] if x.get('code') == 'MKQ']
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    got = next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'mkq')['variants']['ov']
    assert got == ov


def test_don_vi_rieng_roundtrip(chu):
    """Hồ sơ v3 D-1 / D-2: đơn vị riêng từng loại ra Excel (Quy đổi riêng "kg=4,8; cuộn=50 -5%", ĐV bán / ĐV nhập ở dòng loại) và nhập lại không đổi."""
    ov = {'21': {'us': [{'n': 'kg', 'f': 4.8}, {'n': 'cuộn', 'f': 50, 'disc': 5}], 'bu': 'kg', 'su': 'cuộn'}, '27': {'us': [{'n': 'bao', 'f': 25}], 'bu': 'bao'}}
    p = {**MKP, 'id': 'mkr', 'code': 'MKR', 'units': [{'n': 'cái', 'f': 1}], 'ch': {'u': False}, 'variants': {**MKP['variants'], 'ov': ov}}
    assert chu.post('/api/v1/catalog/products', p, format='json').status_code == 201
    exp = chu.post('/api/v1/imports/export/dm', {}, format='json').content
    head, rows = _cells(exp, 'MKR')
    assert rows[0]['Quy đổi riêng'] == 'kg=4,8; cuộn=50 -5%' and rows[0]['ĐV bán'] == 'cuộn' and rows[0]['ĐV nhập'] == 'kg' and rows[1]['ĐV nhập'] == 'bao'
    r = up(chu, exp)
    assert r['counts']['same'] >= 2, [(x.get('code'), x.get('diff'), x.get('err')) for x in r['rows'] if x.get('code') == 'MKR']
    wb = load_workbook(io.BytesIO(exp))
    ws = wb['Loại']
    ri = [i for i, x in enumerate(ws.iter_rows(min_row=2), start=2) if x[0].value == 'MKR']
    ws.cell(ri[1], head.index('Quy đổi riêng') + 1).value = 'bao=20; thùng=100'
    ws.cell(ri[1], head.index('ĐV nhập') + 1).value = 'thùng'
    buf = io.BytesIO()
    wb.save(buf)
    r = up(chu, buf.getvalue())
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    got = next(x for x in chu.get('/api/v1/catalog').json()['products'] if x['id'] == 'mkr')['variants']['ov']
    assert got['27'] == {'us': [{'n': 'bao', 'f': 20}, {'n': 'thùng', 'f': 100}], 'bu': 'thùng'} and got['21'] == ov['21']


def test_tiers_cell_old_and_new():
    """Hồ sơ v3: cột Bậc thang riêng đọc kiểu mới (Nhóm/ĐV:từ:giá | %) và kiểu cũ (10:-5%); ghi lại đúng kiểu mới."""
    from imports.services import _tiers_txt, tiers_cell
    t = {'Thợ': {'bó': [{'min': 5, 'v': 330000, 't': 'đ'}]}, 'Lẻ': {'cây': [{'min': 20, 'v': 5, 't': '%'}]}}
    assert _tiers_txt('Thợ/bó:5:330.000; Lẻ/cây:20:-5%') == t and tiers_cell(t) == 'Thợ/bó:5:330000; Lẻ/cây:20:-5%'
    assert _tiers_txt('10:-5%; 20:29000') == [{'min': 10, 'pct': 5}, {'min': 20, 'price': {'Lẻ': 29000}}]
    assert tiers_cell({}) == '-' and tiers_cell(None) is None


def test_variant_factor_per_row_new_product(chu):
    """Hàng mới mua kg bán mét: Hệ số 2 để trống (mỗi loại tự đặt), hệ số ở cột Quy đổi riêng; dòng thiếu hệ số đơn vị mua → báo lỗi dòng."""
    base = {'Tên hàng': 'Dây xích thử', 'Nhóm hàng': 'Sơn', 'Thuộc tính 1': 'Đường kính (Ø)', 'ĐV gốc': 'mét', 'ĐV 2': 'kg', 'ĐV nhập': 'kg', 'Mã SP': 'XT'}
    rows = [{**base, 'Giá trị 1': '3', 'Giá lẻ': 12000, 'Quy đổi riêng': 'kg=4,8'}, {'Mã SP': 'XT', 'Giá trị 1': '8', 'Giá lẻ': 70000, 'Quy đổi riêng': 'kg=0,6'}]
    r = up(chu, book(chu, 'dm', rows))
    assert r['counts']['new'] == 2, r  # đếm theo dòng: 2 dòng loại của 1 hàng
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    p = next(p for p in chu.get('/api/v1/catalog').json()['products'] if p['code'] == 'XT')
    assert p['units'][1]['f'] == 0 and p['variants']['ov'] == {'3': {'u': {'kg': 4.8}}, '8': {'u': {'kg': 0.6}}}
    bad = up(chu, book(chu, 'dm', [{**rows[0], 'Mã SP': 'XT2', 'Tên hàng': 'Cáp thép bọc nhựa'}, {**rows[1], 'Mã SP': 'XT2', 'Quy đổi riêng': None}]))
    msg = str(bad['rows'])
    assert 'chưa có hệ số đơn vị mua "kg"' in msg, bad
    assert 'không phải ĐV 2 / ĐV 3' in str(up(chu, book(chu, 'dm', [{**rows[0], 'Mã SP': 'XT3', 'Tên hàng': 'Xích inox mới', 'Quy đổi riêng': 'thùng=5'}])))


def test_khop_theo_ma_so(chu2):
    """H7: nhập lại khớp Mã số trước Mã SP (đổi Mã SP trong file được); xuất có cột Mã số + mã vạch chính."""
    exp = load_workbook(io.BytesIO(chu2.post('/api/v1/imports/export/dm', {}, format='json').content)).worksheets[0]
    head = [x.value for x in exp[1]]
    row = dict(zip(head, [x.value for x in exp[2]], strict=True))
    assert row['Mã số'] == 'HH00001' and row['Mã vạch'] == Product.objects.get(pk='ong-hs').bars.get(src='auto').code
    r = up(chu2, book(chu2, 'dm', [{'Mã số': 'HH00001', 'Mã SP': 'PVC-HS2', 'Tên hàng': 'Ống PVC Hoa Sen', 'Nhóm hàng': 'Điện nước > Ống nhựa', 'ĐV gốc': 'cây', 'Giá lẻ': 39000}]))
    assert r['counts']['upd'] == 1 and r['counts'].get('new', 0) == 0, r['rows']
    chu2.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    p = Product.objects.get(pk='ong-hs')
    assert (p.code, p.base, p.no) == ('PVC-HS2', 39000, 'HH00001')
