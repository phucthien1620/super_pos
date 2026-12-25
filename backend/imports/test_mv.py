"""MV ("DUYỆT MÔ TẢ" + "đồng ý" 2026-11-19, docs/PHOI-HOP.md): mã cũ KiotViet gắn vào mã vạch khi nhập file "Một trang, mỗi loại một dòng".
Cột Mã vạch / Mã cũ ở cả dòng loại · nhiều mã cách ; · mã của đơn vị khác ghi ĐV=mã · ô trống giữ mã, chỉ thêm không xoá · trùng → dòng lỗi
· hoàn tác lô bỏ mã đã thêm · xuất rồi nhập lại không mất mã."""
import io

from openpyxl import load_workbook

from catalog.models import Barcode, Product
from catalog.services import stock_map, to_front
from imports import flat

from .test_nx3 import ex
from .test_xl import shop, sheet, wb_of  # noqa: F401 (fixture)
from .tests import saved, up


def _ws(chu, ids):
    wb = load_workbook(io.BytesIO(ex(chu, sc='sel', ids=ids).content))
    ws = wb[flat.FL]
    h = [c.value for c in ws[1]]
    return wb, ws, (lambda k: h.index(k) + 1)


def _row(ws, col, **kv):
    return next(i for i in range(2, ws.max_row + 1) if all(str(ws.cell(i, col(k)).value) == v for k, v in kv.items()))


def bars(pid):
    return {(b.code, b.variant.key if b.variant else '', b.unit, b.src) for b in Barcode.objects.filter(product_id=pid).exclude(src='auto').select_related('variant')}


def test_ma_cu_theo_loai_va_don_vi_roi_hoan_tac(shop):  # noqa: F811
    chu = shop
    b0 = bars('ong')
    wb, ws, col = _ws(chu, ['ong'])
    i = _row(ws, col, **{'Giá trị 1': '21', 'Giá trị 2': '1.6'})
    assert ws.cell(i, col('Mã cũ')).number_format == '@'
    ws.cell(i, col('Mã cũ')).value = 'sp000123;  thùng=SP000123T'
    ws.cell(i, col('Mã vạch')).value = (ws.cell(i, col('Mã vạch')).value or '') + '; thùng=18930000000017'
    raw0 = saved(wb)
    r = up(chu, raw0)
    assert r['counts']['err'] == 0 and r['counts']['upd'] >= 1, [x.get('err') for x in r['rows']]
    assert any('Mã vạch' in (x.get('dkeys') or []) for x in r['rows'])
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json').status_code == 200
    got = bars('ong') - b0
    assert got == {('sp000123', '21-1.6', 'cây', 'cu'), ('SP000123T', '21-1.6', 'thùng', 'cu'), ('18930000000017', '21-1.6', 'thùng', 'hang')}
    # xuất lại: ô ghi đủ, nhập lại không đổi gì
    rs = sheet(wb_of(ex(chu, sc='sel', ids=['ong']))[flat.FL])
    a = next(x for x in rs if x['Giá trị 1'] == '21' and x['Giá trị 2'] == '1.6')
    assert a['Mã cũ'] == 'sp000123; thùng=SP000123T' and 'thùng=18930000000017' in a['Mã vạch']
    r2 = up(chu, ex(chu, sc='sel', ids=['ong']).content)
    assert r2['counts']['err'] == 0 and r2['counts']['upd'] == 0, [(x.get('err'), x.get('diff')) for x in r2['rows']]
    # ô trống = giữ mã (không xoá)
    wb, ws, col = _ws(chu, ['ong'])
    for j in range(2, ws.max_row + 1):
        ws.cell(j, col('Mã cũ')).value = None
    r3 = up(chu, saved(wb))
    assert r3['counts']['err'] == 0 and r3['counts']['upd'] == 0
    # hoàn tác lô: mã thêm từ file bị bỏ
    u = chu.post(f'/api/v1/imports/{r["id"]}/undo')
    assert u.status_code == 200, u.json()
    assert bars('ong') == b0
    # nhập lại rồi lưu hồ sơ hàng: mã cũ giữ loại "mã cũ" (catalog/bars.save)
    r4 = up(chu, raw0)
    assert chu.post(f'/api/v1/imports/{r4["id"]}/commit', {'all': False}, format='json').status_code == 200
    o = to_front(Product.objects.get(pk='ong'), True, stock_map())
    o.pop('stock', None)
    assert chu.put('/api/v1/catalog/products/ong', o, format='json').status_code == 200
    assert bars('ong') - b0 == got


def test_loi_don_vi_trung_ma_va_hang_mot_loai(shop):  # noqa: F811
    chu = shop
    keo_bar = Barcode.objects.filter(product_id='keo').exclude(src='auto').first() or Barcode.objects.filter(product_id='keo').first()
    wb, ws, col = _ws(chu, ['ong', 'keo'])
    i = _row(ws, col, **{'Giá trị 1': '21', 'Giá trị 2': '1.6'})
    j = _row(ws, col, **{'Mã SP chung': 'KEO-100'})
    ws.cell(i, col('Mã cũ')).value = 'kg=SP1'  # ống không có đơn vị kg
    ws.cell(j, col('Mã cũ')).value = 'KV-KEO; KV-KEO'
    r = up(chu, saved(wb))
    errs = [x['err'] for x in r['rows'] if x.get('err') and x['err']['col'] == 'old']
    assert any('đơn vị "kg"' in e['m'] for e in errs) and any('hai lần' in e['m'] for e in errs), errs
    # trùng mã của hàng khác → dòng lỗi (luật Hàng hoá), hàng một loại nhận mã cũ ở dòng hàng
    wb, ws, col = _ws(chu, ['ong', 'keo'])
    i = _row(ws, col, **{'Giá trị 1': '21', 'Giá trị 2': '1.6'})
    j = _row(ws, col, **{'Mã SP chung': 'KEO-100'})
    ws.cell(i, col('Mã cũ')).value = keo_bar.code
    ws.cell(j, col('Mã cũ')).value = 'kv-keo'
    r = up(chu, saved(wb))
    assert any(x.get('err') and keo_bar.code in x['err']['m'] for x in r['rows']), [x.get('err') for x in r['rows']]
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json').status_code == 200
    assert ('kv-keo', '', Product.objects.get(pk='keo').units[0]['n'], 'cu') in bars('keo')
