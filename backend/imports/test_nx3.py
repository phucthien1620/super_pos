"""NX-3 ("đồng ý NX-3" 2026-11-16): Danh mục hàng "Một trang, mỗi loại một dòng" — xuất (mỗi loại đủ thông tin như hàng thường) và nhập lại
(gộp theo Mã SP chung, hàng khớp theo Mã số, loại đã có Mã số không bị đổi giá trị nhầm)."""
import io

from openpyxl import load_workbook

from catalog.models import Product
from catalog.tests import ONG, user
from imports import flat

from .test_xl import shop, sheet, wb_of  # noqa: F401 (fixture)
from .tests import saved, up

FLAT = {'flat': True}


def ex(c, **kw):
    return c.post('/api/v1/imports/export/dm', {**FLAT, **kw}, format='json')


def test_xuat_moi_loai_mot_dong(shop):  # noqa: F811
    chu = shop
    pv = ex(chu, preview=True).json()
    assert pv['sheets'][0]['name'] == flat.FL and pv['warn'] == []
    wb = wb_of(ex(chu))
    assert wb.sheetnames[0] == flat.FL and wb['Hướng dẫn']['A1'].value == 'SPOS mẫu Danh mục hàng v1'
    rs = sheet(wb[flat.FL])
    ong = Product.objects.get(pk='ong')
    keo = next(r for r in rs if r['Mã SP chung'] == 'KEO-100')
    assert keo['Mã SP'] == 'KEO-100' and keo['Mã số'] == Product.objects.get(pk='keo').no and keo['Mã vạch'] and keo['Giá lẻ'] == 24000
    lo = [r for r in rs if r['Mã SP chung'] == 'PVC-BM']
    assert len(lo) == len(ONG['variants']['price']) == len(pv['sheets'][0]['rows']) - 1  # mỗi loại một dòng (+ keo)
    a = next(r for r in lo if r['Giá trị 1'] == '21')
    assert a['Mã số'] == f'{ong.no}-01' and a['Mã SP'].startswith('PVC-BM-21') and a['Tên hàng gốc'] == 'Ống PVC Bình Minh'
    assert '21' in a['Tên hàng'] and a['Giá lẻ'] == 38000 and a['Vốn'] == 30600
    assert all(r['Nhóm hàng'] == a['Nhóm hàng'] and r['ĐV gốc'] == 'cây' and r['ĐV 2'] == 'thùng' for r in lo)  # thông tin chung chép xuống từng dòng
    ws = wb[flat.FL]
    h = [c.value for c in ws[1]]
    assert all(ws.cell(2, h.index(k) + 1).number_format == '@' for k in ('Mã số', 'Mã SP', 'Mã SP chung', 'Mã vạch'))  # mã dạng Chữ
    # nhân viên ngoài: không xuất (Mgr) — Người nhà xuất được nhưng không có cột vốn chỉ khi không phải mgr → cols(False) không có Vốn
    assert 'Vốn' not in dict(flat.cols(False)).values() and 'Cách tính vốn' not in dict(flat.cols(False)).values()
    assert user('Lan', 'nv').post('/api/v1/imports/export/dm', {**FLAT, 'preview': True}, format='json').status_code == 403


def test_nhap_lai_khong_doi_gi_roi_sua_gia(shop):  # noqa: F811
    chu = shop
    n0, v0 = Product.objects.count(), sorted(Product.objects.get(pk='ong').vars.values_list('key', flat=True))
    raw = ex(chu).content
    r = up(chu, raw)
    assert r['counts']['err'] == 0 and r['counts']['new'] == 0, [x.get('err') for x in r['rows']]
    wb = load_workbook(io.BytesIO(raw))
    ws = wb[flat.FL]
    h = [c.value for c in ws[1]]
    at = lambda i, k: ws.cell(i, h.index(k) + 1).value  # noqa: E731
    row = next(i for i in range(2, ws.max_row + 1) if at(i, 'Mã SP chung') == 'PVC-BM' and at(i, 'Giá trị 1') == '27')
    ws.cell(row, h.index('Giá lẻ') + 1).value = 55000
    r = up(chu, saved(wb))
    assert r['counts']['err'] == 0, [x.get('err') for x in r['rows']]
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json').status_code == 200
    ong = Product.objects.get(pk='ong')
    assert Product.objects.count() == n0 and sorted(ong.vars.values_list('key', flat=True)) == v0  # không tách thành hàng mới, không thêm loại
    assert int(ong.vars.get(key='27-1.8').price) == 55000 and int(ong.vars.get(key='21-1.6').price) == 38000


def test_loai_moi_va_chan_doi_gia_tri_loai_co_ma_so(shop):  # noqa: F811
    chu = shop
    wb = load_workbook(io.BytesIO(ex(chu, sc='sel', ids=['ong']).content))
    ws = wb[flat.FL]
    h = [c.value for c in ws[1]]
    col = lambda k: h.index(k) + 1  # noqa: E731
    # loại mới: chép dòng loại, xoá Mã số / Mã SP, đổi giá trị
    src = [ws.cell(2, j).value for j in range(1, len(h) + 1)]
    ws.append(src)
    n = ws.max_row
    for k, v in (('Mã số', None), ('Mã SP', None), ('Giá trị 1', '34'), ('Giá trị 2', '2'), ('Giá lẻ', 70000)):
        ws.cell(n, col(k)).value = v
    r = up(chu, saved(wb))
    assert r['counts']['err'] == 0 and r['counts']['new'] == 0, [x.get('err') for x in r['rows']]
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json').status_code == 200
    ong = Product.objects.get(pk='ong')
    assert int(ong.vars.get(key='34-2').price) == 70000 and Product.objects.filter(name='Ống PVC Bình Minh').count() == 1
    # đổi giá trị của loại đang có Mã số trong file → chặn (không âm thầm tạo loại mới)
    wb = load_workbook(io.BytesIO(ex(chu, sc='sel', ids=['ong']).content))
    ws = wb[flat.FL]
    ws.cell(2, col('Giá trị 1')).value = '90'
    r = up(chu, saved(wb))
    errs = [x['err']['m'] for x in r['rows'] if x.get('err')]
    assert errs and 'đổi giá trị loại ở Hàng hoá' in errs[0]


def test_hang_moi_va_bao_trung_ma_sp(shop):  # noqa: F811
    chu = shop
    wb = load_workbook(io.BytesIO(ex(chu, sc='sel', ids=['keo']).content))
    ws = wb[flat.FL]
    h = [c.value for c in ws[1]]
    new = {'Mã SP': 'BKN-1', 'Tên hàng gốc': 'Băng keo non', 'Nhóm hàng': 'Sơn', 'ĐV gốc': 'cuộn', 'Giá lẻ': 6000, 'Mã vạch': '0893100000099'}
    ws.append([new.get(k) for k in h])
    r = up(chu, saved(wb))
    assert r['counts']['new'] == 1 and r['counts']['err'] == 0, [x.get('err') for x in r['rows']]
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json')
    p = Product.objects.get(code='BKN-1')  # hàng một loại: không có Mã SP chung → lấy cột Mã SP
    assert p.name == 'Băng keo non' and p.bars.filter(code='0893100000099').exists()
    assert flat.clash([{'vcode': 'A-1', 'fname': 'X'}, {'vcode': 'a-1', 'fname': 'Y'}]) == ['Mã SP a-1: "X" và "Y"']
