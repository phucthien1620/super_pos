"""NX-2 ("đồng ý NX-2C1…C5"): file Danh mục hàng chia trang Cơ bản / Loại / Bổ sung (mẫu, đọc, cố định cột, ô chỉ xem khoá) · Ghép cột khi file khác mẫu
(dòng tiêu đề, đoán cột, nhớ cách ghép, kiểm ở máy chủ)."""
import io

from openpyxl import Workbook, load_workbook

from catalog.models import Product, Setting
from catalog.tests import KEO, user
from core.models import AuditLog
from imports.tests import chu, put, saved, up  # noqa: F401 (fixture)

T = '/api/v1/imports/template/dm'


def tpl(c):
    return load_workbook(io.BytesIO(c.get(T).content))


def fill(wb, sheet, rows, start=4):
    """gõ từ dòng start (dòng 2–3 là ví dụ #) theo tiêu đề cột"""
    ws = wb[sheet]
    h = [x.value for x in ws[1]]
    for i, r in enumerate(rows):
        for k, v in r.items():
            ws.cell(start + i, h.index(k) + 1).value = v


def test_mau_chia_trang(chu):  # noqa: F811
    chu.post('/api/v1/catalog/products', {**KEO, 'brand': 'Hãng A'}, format='json')  # thương hiệu đã có → ô xổ ở cột Thương hiệu
    wb = tpl(chu)
    assert [wb[s].freeze_panes for s in ('Cơ bản', 'Loại', 'Bổ sung')] == ['C2'] * 3
    # ô chọn nằm trong vùng cuộn (A1 thuộc vùng cố định → Excel nhấp lệch ô) · trang đầu đang mở
    assert [wb[s].sheet_view.selection[-1].activeCell for s in ('Cơ bản', 'Loại', 'Bổ sung')] == ['C2'] * 3 and wb['Cơ bản'].sheet_view.tabSelected
    lo, bs = wb['Loại'], wb['Bổ sung']
    assert [c.value for c in lo[1]][:4] == ['Mã SP', 'Hàng · loại (chỉ xem)', 'Thuộc tính 1', 'Giá trị 1'] and 'Mã vạch' not in [c.value for c in lo[1]]
    assert lo['B3'].value.startswith('=IF(A3=""') and lo['B3000'].value and lo['B3'].protection.locked and lo.protection.sheet
    assert not lo['A3'].protection.locked and not lo.column_dimensions['C'].protection.locked and not lo.protection.insertRows and not lo.protection.autoFilter
    assert bs['B2'].value.startswith('=IF(A2=""') and 'Thương hiệu' not in [c.value for c in bs[1]]
    assert not wb['Cơ bản'].protection.sheet  # mẫu: Cơ bản không có cột chỉ xem
    dvs = wb['Cơ bản'].data_validations.dataValidation
    assert wb['Danh sách']['D1'].value == 'Thương hiệu' and any('Danh sách' in d.formula1 and '$D$' in d.formula1 for d in dvs)
    g = [r[0] for r in wb['Hướng dẫn'].iter_rows(min_row=3, values_only=True) if r[0]]
    assert g[0] == 'Các trang' and 'Ô khoá' in g and 'Đơn vị chính' in g


def test_nhap_file_chia_trang(chu):  # noqa: F811
    chu.post('/api/v1/catalog/products', KEO, format='json')
    wb = tpl(chu)
    fill(wb, 'Cơ bản', [{'Mã SP': 'BKN', 'Tên hàng': 'Băng keo non', 'Nhóm hàng': 'Sơn', 'Thương hiệu': 'Hãng A', 'Đơn vị chính': 'cuộn', 'Giá lẻ': 5000,
                         'Tồn đầu': 40},
                        {'Mã SP': 'CO-T', 'Tên hàng': 'Co ren PVC', 'Nhóm hàng': 'Điện nước > Ống nhựa', 'Đơn vị chính': 'cái'}])
    fill(wb, 'Loại', [{'Mã SP': 'CO-T', 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '21', 'Giá lẻ': 3000, 'Tồn đầu': 10},
                      {'Mã SP': 'CO-T', 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '27', 'Giá lẻ': 4500},
                      {'Mã SP': 'ZZZ', 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '21', 'Giá lẻ': 1},   # không có ở Cơ bản, chưa có trong danh mục
                      {'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '34', 'Giá lẻ': 9}])                    # thiếu Mã SP: lỗi riêng, không dính hàng trên
    fill(wb, 'Bổ sung', [{'Mã SP': 'BKN', 'Tên lóng': 'keo non', 'ĐV 2': 'hộp', 'Hệ số 2': 10, 'Kệ': 'Kệ A1'},
                         {'Mã SP': KEO['code'], 'Kệ': 'Kệ B2'}], start=3)                                       # chỉ ở Bổ sung, hàng đã có → cập nhật
    r = up(chu, saved(wb))
    assert r['split'] and not r['ferr']
    k = {x['r']: x for x in r['rows']}
    assert k[4]['k'] == 'new' and k[5]['k'] == 'new' and k[100005]['k'] == 'new' and 100004 not in k  # CO-T: dòng Cơ bản (gộp loại đầu) + loại 27
    assert k[100006]['k'] == 'err' and 'không có ở trang Cơ bản' in k[100006]['err']['m']
    assert k[100007]['k'] == 'err' and 'Trang Loại: thiếu Mã SP' in k[100007]['err']['m']
    assert next(x for x in r['rows'] if x['code'] == KEO['code'])['k'] == 'upd'
    lot = chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json').json()
    assert lot['counts']['new'] == 3 and lot['counts']['upd'] == 1  # đếm theo dòng: BKN + 2 dòng CO-T
    ps = {p['code']: p for p in chu.get('/api/v1/catalog').json()['products']}
    assert ps['BKN']['alias'] == 'keo non' and ps['BKN']['brand'] == 'Hãng A' and ps['BKN']['shelf'] == 'Kệ A1' and ps['BKN']['stock'] == 40
    assert ps['BKN']['units'][1] == {'n': 'hộp', 'f': 10} or ps['BKN']['units'][1]['n'] == 'hộp'
    assert ps['CO-T']['variants']['price'] == {'21': 3000, '27': 4500} and ps['CO-T']['variants']['stock']['21'] == 10
    assert ps[KEO['code']]['shelf'] == 'Kệ B2' and ps[KEO['code']]['base'] == KEO['base']
    err = load_workbook(io.BytesIO(chu.get(f'/api/v1/imports/{r["id"]}/errors').content)).worksheets[0]
    why = [r[-1] for r in err.iter_rows(min_row=2, values_only=True) if any(r)]
    assert any(w.startswith('Loại · dòng 6:') for w in why) and err.title == 'Danh mục'  # file lỗi = mẫu một trang (nhập lại được)


def foreign(rows):
    wb = Workbook()
    for r in rows:
        wb.active.append(r)
    wb.create_sheet('Ghi chú').append(['Giá chưa gồm VAT'])
    return saved(wb)


BG = [['CỬA HÀNG (tên giả)'], ['Bảng giá tháng 10'],
      ['STT', 'Mã hàng', 'Tên hàng hoá', 'ĐVT', 'Hãng', 'Đơn giá (đ)', 'Giá nhập', 'SL tồn', 'Barcode', 'Ghi chú'],
      [1, 'OPV21', 'Ống PVC Ø21', 'cây', 'Hãng A', '12.000', 9500, 120, '0893000000124', 'hàng về thứ 2'],
      [2, 'KD100', 'Keo dán ống 100g', 'tuýp', 'Hãng B', 18000, 14000, 40, None, None]]


def test_ma_tam(chu):  # noqa: F811
    """"đồng ý NX-2 mã tạm": hàng mới chưa có mã → mã tạm _… nối 3 trang, máy cấp mã thật; mã lặp ở Cơ bản = lỗi"""
    wb = tpl(chu)
    fill(wb, 'Cơ bản', [{'Mã SP': '_1', 'Tên hàng': 'Co ren tạm', 'Nhóm hàng': 'Điện nước > Ống nhựa', 'Đơn vị chính': 'cái'},
                        {'Mã SP': '_2', 'Tên hàng': 'Keo tạm', 'Nhóm hàng': 'Sơn', 'Đơn vị chính': 'tuýp', 'Giá lẻ': 7000},
                        {'Mã SP': '_2', 'Tên hàng': 'Keo tạm lặp', 'Nhóm hàng': 'Sơn', 'Đơn vị chính': 'tuýp'}])
    fill(wb, 'Loại', [{'Mã SP': '_1', 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '21', 'Giá lẻ': 3000},
                      {'Mã SP': '_1', 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '27', 'Giá lẻ': 4500},
                      {'Mã SP': '_9', 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '21', 'Giá lẻ': 1}])
    fill(wb, 'Bổ sung', [{'Mã SP': '_2', 'Kệ': 'Kệ T'}], start=3)
    r = up(chu, saved(wb))
    k = {x['r']: x for x in r['rows']}
    assert k[4]['k'] == k[5]['k'] == k[100005]['k'] == 'new'
    assert k[6]['k'] == 'err' and 'Trang Cơ bản: Mã SP _2 lặp lại (dòng 5)' in k[6]['err']['m']
    assert k[100006]['k'] == 'err' and 'Mã SP _9 không có ở trang Cơ bản' in k[100006]['err']['m']
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json')
    ps = {p['name']: p for p in chu.get('/api/v1/catalog').json()['products']}
    co, keo = ps['Co ren tạm'], ps['Keo tạm']
    assert not co['code'].startswith('_') and not keo['code'].startswith('_') and co['code'] != keo['code']
    assert co['variants']['price'] == {'21': 3000, '27': 4500} and keo['shelf'] == 'Kệ T' and 'Keo tạm lặp' not in ps


def test_ghep_cot(chu):  # noqa: F811
    r = up(chu, foreign(BG))
    nd = r['need']
    s0 = nd['sheets'][0]
    assert not r['rows'] and [s['name'] for s in nd['sheets']] == ['Sheet', 'Ghi chú'] and s0['hr'] == 2  # tự tìm dòng tiêu đề (bỏ 2 dòng tên cửa hàng)
    g = s0['g'][2]
    assert g['cols'] == ['', 'code', 'name', 'u1', 'brand', 'base', 'cost', 'stock', 'barcode', ''] and g['how'][1] == 'auto' and g['how'][0] == 'none'
    assert {f['k'] for f in nd['fields']} >= {'code', 'name', 'cost', 'qd', 'g:Thợ'} and next(f for f in nd['fields'] if f['k'] == 'qd')['g'] == 'Loại'
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').status_code == 400  # chưa ghép thì không nhập
    P = f'/api/v1/imports/{r["id"]}/map'
    bad = chu.post(P, {'sheet': 'Sheet', 'hr': 2, 'cols': [*g['cols'][:9], 'base']}, format='json')
    assert bad.status_code == 400 and 'Giá lẻ đang ghép từ 2 cột' in bad.json()['message']
    miss = chu.post(P, {'sheet': 'Sheet', 'hr': 2, 'cols': ['', 'code', '', 'u1', '', '', '', '', '', '']}, format='json')
    assert miss.status_code == 400 and 'Tên hàng' in miss.json()['message']
    assert chu.post(P, {'sheet': 'Sheet', 'hr': 2, 'cols': ['x'] * 10}, format='json').status_code == 400
    assert chu.post(P, {'sheet': 'Sheet', 'hr': 2, 'cols': g['cols'][:5]}, format='json').status_code == 400  # sai số cột
    ok = chu.post(P, {'sheet': 'Sheet', 'hr': 2, 'cols': g['cols']}, format='json').json()
    assert ok['counts']['new'] == 2 and ok['map']['hr'] == 2 and {x['r'] for x in ok['rows']} == {4, 5}  # số dòng = dòng Excel
    lot = chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').json()
    assert lot['counts']['new'] == 2
    p = Product.objects.get(code='OPV21')
    assert (p.name, p.brand, p.base, p.units[0]['n']) == ('Ống PVC Ø21', 'Hãng A', 12000, 'cây') and Product.objects.get(code='KD100').cost_fix == 14000
    a = AuditLog.objects.filter(action='import').last()
    assert a.after['map']['cols']['Đơn giá (đ)'] == 'base' and a.after['map']['hr'] == 3
    # file cùng bộ tiêu đề: máy ghép theo lần trước (kể cả cột tự đổi)
    m2 = up(chu, foreign(BG[:3] + [[3, 'X9', 'Vòi sen', 'bộ', '', 450000, 300000, 2, None, 'lô mới']]))['need']['sheets'][0]['g'][2]
    assert m2['how'][1] == 'mem' and m2['at']
    s = Setting.objects.get(key='xlmap').value['dm']
    assert len(s) == 1


def test_ghep_cot_tu_nho_va_cac_loai_khac(chu):  # noqa: F811
    r = up(chu, foreign([['Mã HH', 'Mô tả hàng', 'Giá bán'], ['A1', 'Vòi sen', 450000]]))
    g = r['need']['sheets'][0]['g'][0]
    assert g['cols'] == ['code', '', 'base']  # Mô tả hàng: máy không đoán được
    chu.post(f'/api/v1/imports/{r["id"]}/map', {'sheet': 'Sheet', 'hr': 0, 'cols': ['code', 'name', 'base']}, format='json')
    again = up(chu, foreign([['Mã HH', 'Mô tả hàng', 'Giá bán'], ['A2', 'Vòi rửa', 90000]]))['need']['sheets'][0]['g'][0]
    assert again['cols'] == ['code', 'name', 'base'] and set(again['how']) == {'mem'}
    k = up(chu, foreign([['Họ tên', 'Điện thoại', 'Địa chỉ', 'Còn nợ'], ['Anh Ba', '0900000001', 'Ấp 1', 1200000]]), kind='kh')
    assert k['need']['sheets'][0]['g'][0]['cols'] == ['name', 'phone', 'addr', 'debt']
    t = up(chu, foreign([['Mã hàng', 'Tên', 'SL', 'ĐVT', 'Giá vốn'], ['X', 'y', 1, 'cái', 2]]), kind='ton')
    assert t['need']['sheets'][0]['g'][0]['cols'] == ['code', '', 'qty', 'unit', 'cost']
    assert 'need' not in up(chu, chu.get('/api/v1/imports/template/ton').content, kind='ton')  # file đúng mẫu: không cần ghép
    nha = user('Cô Hoa', 'nha')
    assert any(f['k'] == 'cost' for f in up(nha, foreign([['Tên', 'Giá']]))['need']['fields'])  # Người nhà thấy Vốn
    assert user('Lan', 'nv').post('/api/v1/imports/1/map', {}, format='json').status_code == 403
    from imports.xlmap import fields
    assert not any(f['k'] in ('cost', 'cm') for f in fields('dm', False))  # nhân viên ngoài (nếu được mở): không có Vốn
