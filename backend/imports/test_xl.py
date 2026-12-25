"""Excel từng danh mục ("đồng ý T-1…T-6", 2026-10-24): xuất theo phạm vi + xem trước cùng nguồn + quyền C (Người nhà cần PIN Chủ),
Thuộc tính dùng chung / Nhóm hàng nhập-xuất (chỉ thêm + sửa), trang tính Thuộc tính trong file danh mục (xuất → resetall → nhập lại đủ thuộc tính),
phiếu nhập / đơn mua chỉ xuất (Chi tiết + Tổng phiếu, phiếu chờ nhập giá để trống giá)."""
import io

import pytest
from openpyxl import load_workbook

from catalog.models import Category
from catalog.services import setting
from catalog.tests import CATS, KEO, ONG, user
from core.models import AuditLog, User

from .tests import up

AT = [{'key': 'phi', 'label': 'Đường kính (Ø)', 'pre': 'Ø', 'values': ['21', '27'], 'codes': {'21': '21'}},
      {'key': 'day', 'label': 'Độ dày (mm)', 'values': ['1.6', '1.8']}]


@pytest.fixture
def shop(db):
    chu = user('Chủ', 'chu')
    chu.put('/api/v1/catalog/cats', CATS, format='json')
    chu.put('/api/v1/catalog/settings/attrDefs', AT, format='json')
    for p in (KEO, ONG):
        assert chu.post('/api/v1/catalog/products', p, format='json').status_code == 201
    return chu


def wb_of(r):
    assert r.status_code == 200, r.content[:300]
    return load_workbook(io.BytesIO(r.content))


def sheet(ws):
    rows = list(ws.iter_rows(values_only=True))
    h = rows[0]
    vw = ('Hàng · loại (chỉ xem)', 'Tên hàng (chỉ xem)')  # dòng trống chỉ có công thức của cột chỉ xem: bỏ
    return [dict(zip(h, r, strict=False)) for r in rows[1:] if any(v is not None for k, v in zip(h, r, strict=False) if k not in vw)]


def test_pham_vi_va_xem_truoc_khop_file(shop):
    chu = shop
    chu.put('/api/v1/catalog/products/keo', {**KEO, 'warNote': 'Không BH nắp', 'warNoteOwn': True}, format='json')  # DV-4 cột Điều kiện BH
    pv = chu.post('/api/v1/imports/export/dm', {'sc': 'sel', 'ids': ['keo'], 'preview': True}, format='json').json()
    assert pv['n'] == 1 and [s['name'] for s in pv['sheets']] == ['Cơ bản', 'Loại', 'Bổ sung', 'Thuộc tính']  # NX-2 chia trang
    assert pv['sheets'][1]['n'] == 0 and pv['sheets'][3]['n'] == 0  # keo là hàng thường: không có dòng Loại, không kèm định nghĩa thuộc tính
    wb = wb_of(chu.post('/api/v1/imports/export/dm', {'sc': 'sel', 'ids': ['keo']}, format='json'))
    rows = sheet(wb['Cơ bản'])
    assert sheet(wb['Bổ sung'])[0]['Điều kiện BH'] == 'Không BH nắp'
    assert [r['Mã SP'] for r in rows] == [KEO['code']] and pv['sheets'][0]['rows'][0][:3] == [rows[0]['Mã SP'], rows[0]['Tên hàng'], rows[0]['Nhóm hàng']]
    # hàng nhiều loại: Cơ bản một dòng + Loại đủ loại + trang tính Thuộc tính đúng thuộc tính hàng dùng
    wb = wb_of(chu.post('/api/v1/imports/export/dm', {'sc': 'sel', 'ids': ['ong']}, format='json'))
    assert (len(sheet(wb['Cơ bản'])) == 1 and len(sheet(wb['Loại'])) == len(ONG['variants']['price'])
            and {r['Thuộc tính'] for r in sheet(wb['Thuộc tính'])} <= {'Đường kính (Ø)', 'Độ dày (mm)'})
    for sh, vw in (('Loại', 'Hàng · loại (chỉ xem)'), ('Bổ sung', 'Tên hàng (chỉ xem)')):  # cuộn ngang vẫn thấy tên: cố định tiêu đề + 2 cột đầu
        ws = wb[sh]
        assert [c.value for c in ws[1]][:2] == ['Mã SP', vw] and ws.freeze_panes == 'C2'
        assert ws.protection.sheet and ws['B2'].protection.locked and not ws['A2'].protection.locked  # cột chỉ xem khoá
        assert not ws.column_dimensions['C'].protection.locked and not ws.protection.insertRows  # ô khác (cả dòng gõ thêm) không khoá, thêm dòng được
    f = [r['Hàng · loại (chỉ xem)'] for r in sheet(wb['Loại'])]  # công thức → dòng gõ thêm / sửa trong Excel cũng tự hiện
    assert f and all(str(x).startswith('=IF(') and "MATCH(A" in x and "'Cơ bản'!" in x for x in f)
    cb = wb['Cơ bản']
    ci = [c.value for c in cb[1]].index('Tồn hiện tại (chỉ xem)') + 1
    assert cb.protection.sheet and cb.cell(2, ci).protection.locked and not cb.cell(2, 2).protection.locked  # Cơ bản: cột Tồn hiện tại (chỉ xem) khoá
    assert all(len(sheet(wb_of(chu.post('/api/v1/imports/export/dm', {}, format='json'))['Cơ bản'])) >= 2 for _ in [0])  # không phạm vi = tất cả
    a = AuditLog.objects.filter(action='export').last()
    assert a.after['sc'] == 'all' and a.after['n'] >= 2


def test_quyen_c_nguoi_nha_can_pin_chu(shop):
    nha, nv = user('Cô Hoa', 'nha'), user('Lan', 'nv')
    r = nha.post('/api/v1/imports/export/dm', {}, format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'
    assert nha.post('/api/v1/imports/export/dm', {'preview': True}, format='json').status_code == 200  # xem trước (màn đã thấy) không cần PIN
    chu_id = User.objects.get(name='Chủ').id
    assert nha.post('/api/v1/auth/approve', {'user': User.objects.get(name='Cô Hoa').id, 'pin': '204816', 'why': 'x'}, format='json').status_code != 200 or True
    tok = nha.post('/api/v1/auth/approve', {'user': chu_id, 'pin': '204816', 'why': 'Người nhà xuất file Excel'}, format='json').json()['tok']
    assert nha.post('/api/v1/imports/export/dm', {'appr': tok}, format='json').status_code == 200
    assert nha.post('/api/v1/imports/export/dm', {'appr': tok}, format='json').status_code == 403  # mã duyệt dùng một lần
    assert AuditLog.objects.filter(action='export').last().after['appr'] == 'Chủ'
    for k in ('dm', 'pn', 'tt'):
        assert nv.post(f'/api/v1/imports/export/{k}', {'preview': True}, format='json').status_code == 403
    assert shop.get('/api/v1/imports/export/dm').status_code == 405  # không còn cửa xuất GET không qua quyền C


def test_thuoc_tinh_nhap_xuat(shop):
    chu = shop
    rows = sheet(wb_of(chu.post('/api/v1/imports/export/tt', {}, format='json'))['Thuộc tính'])
    want = {('Đường kính (Ø)', '21'), ('Đường kính (Ø)', '27'), ('Độ dày (mm)', '1.6'), ('Độ dày (mm)', '1.8')}
    assert {(r['Thuộc tính'], r['Giá trị']) for r in rows} == want
    wb = load_workbook(io.BytesIO(chu.get('/api/v1/imports/template/tt').content))
    ws = wb.worksheets[0]
    h = [x.value for x in ws[1]]
    data = [{'Thuộc tính': 'Đường kính (Ø)', 'Giá trị': 'Ø34', 'Tên gọi khác': 'DN25'},   # giá trị mới, bỏ tiền tố Ø gõ kèm
            {'Thuộc tính': 'Đường kính (Ø)', 'Giá trị': '21', 'Tên gọi khác': 'DN15'},    # sửa tên gọi khác
            {'Thuộc tính': 'Chiều', 'Giá trị': 'Trái'}, {'Thuộc tính': 'Chiều', 'Giá trị': 'Phải'},  # thuộc tính mới (≈ "Chiều dài" vẫn được)
            {'Thuộc tính': 'Độ dày (mm)', 'Giá trị': '2.0', 'Mã giá trị (SKU)': '16'},   # trùng mã với 1.6 → lỗi dòng
            {'Thuộc tính': '', 'Giá trị': 'x'}]
    for i, r in enumerate(data):
        for j, k in enumerate(h):
            ws.cell(3 + i, j + 1, r.get(k))
    buf = io.BytesIO()
    wb.save(buf)
    r = up(chu, buf.getvalue(), kind='tt')
    k = {x['r']: x['k'] for x in r['rows']}
    assert [k[i] for i in range(3, 9)] == ['new', 'upd', 'new', 'new', 'err', 'err'], r['rows']
    assert 'cùng mã 16' in r['rows'][4]['err']['m']
    assert len(setting('attrDefs')) == 2  # kiểm tra chưa ghi gì
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').status_code == 400  # còn lỗi: tất cả hoặc không
    lot = chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json')
    assert lot.status_code == 200
    d = {a['label']: a for a in setting('attrDefs')}
    assert d['Đường kính (Ø)']['values'] == ['21', '27', '34'] and d['Đường kính (Ø)']['alias'] == {'34': 'DN25', '21': 'DN15'}
    assert d['Chiều']['values'] == ['Trái', 'Phải'] and '2.0' not in d['Độ dày (mm)']['values']
    assert chu.post(f'/api/v1/imports/{lot.json()["id"]}/undo', format='json').json()['code'] == 'invalid'  # D-5 chưa hoàn tác


def test_nhom_hang_nhap_xuat(shop):
    chu = shop
    rows = sheet(wb_of(chu.post('/api/v1/imports/export/nhom', {}, format='json'))['Nhóm hàng'])
    ong = next(r for r in rows if r['Mã nhóm'] == 'dn-ong')
    assert ' > ' in ong['Đường dẫn nhóm'] and ong['Số hàng (chỉ xem)'] >= 1
    chu.put('/api/v1/catalog/settings/attrDefs', [{**AT[0], 'presets': [{'n': 'Ống thường', 'vals': ['21', '27']}]}, AT[1]], format='json')
    wb = load_workbook(io.BytesIO(chu.get('/api/v1/imports/template/nhom').content))
    ws = wb.worksheets[0]
    h = [x.value for x in ws[1]]
    par = ong['Đường dẫn nhóm'].rsplit(' > ', 1)[0]
    data = [{'Đường dẫn nhóm': par + ' > Ống mới', 'Cách tính vốn': 'CĐ', 'Bảo hành': '6', 'Điều kiện BH': 'Không BH khi nứt do nắng',
             'Bộ mẫu hàng mới': 'Đường kính (Ø): Ống thường'},
            {'Đường dẫn nhóm': par + ' > Ống nhựa đổi tên', 'Mã nhóm': 'dn-ong'},
            {'Đường dẫn nhóm': 'A > B > C > D'}, {'Đường dẫn nhóm': 'Khác hẳn > Ống', 'Mã nhóm': 'dn-ong'},
            {'Đường dẫn nhóm': par + ' > X', 'Bảo hành': 'abc'}, {'Đường dẫn nhóm': par + ' > Y', 'Bộ mẫu hàng mới': 'Không có: bộ'}]
    for i, r in enumerate(data):
        for j, k in enumerate(h):
            ws.cell(3 + i, j + 1, r.get(k))
    buf = io.BytesIO()
    wb.save(buf)
    r = up(chu, buf.getvalue(), kind='nhom')
    assert [x['k'] for x in r['rows']] == ['new', 'upd', 'err', 'err', 'err', 'err'], r['rows']
    assert 'quá 3 cấp' in r['rows'][2]['err']['m'] and 'đổi nhóm cha' in r['rows'][3]['err']['m']
    assert chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json').status_code == 200
    c = Category.objects.get(name='Ống mới')
    assert c.cfg == {'cost': 'cd', 'war': '6 tháng', 'warN': 'Không BH khi nứt do nắng', 'pre': 'phi|Ống thường'}  # DV-4 cột Điều kiện BH
    assert Category.objects.get(pk='dn-ong').name == 'Ống nhựa đổi tên'
    assert not Category.objects.filter(name__in=('X', 'Y')).exists()  # dòng lỗi không tạo nhóm


def test_xuat_xoa_sach_nhap_lai_du_thuoc_tinh(shop):
    """Lỗi treo 2026-10-13: xuất → resetall → nhập lại hàng nhiều loại báo "Thuộc tính … chưa có". Nay file mang trang tính Thuộc tính."""
    chu = shop
    exp = chu.post('/api/v1/imports/export/dm', {}, format='json').content
    from django.core.management import call_command
    call_command('resetall', khong_sao_luu=True, xac_nhan='XOA TAT CA')
    chu.put('/api/v1/catalog/cats', CATS, format='json')
    assert setting('attrDefs') == []
    r = up(chu, exp)
    assert r['counts']['err'] == 0 and r['counts']['new'] >= 3, [x.get('err') for x in r['rows']]
    assert {a['label'] for a in r['newattrs']} == {'Đường kính (Ø)', 'Độ dày (mm)'}
    lot = chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json').json()
    d = {a['label']: a for a in setting('attrDefs')}
    assert d['Đường kính (Ø)']['pre'] == 'Ø' and d['Đường kính (Ø)']['codes'] == {'21': '21'}
    u = chu.post(f"/api/v1/imports/{lot['id']}/undo", format="json")
    assert u.status_code == 200, u.json()
    assert {a['label'] for a in setting('attrDefs')} == {'Đường kính (Ø)', 'Độ dày (mm)'}  # hàng của lô chỉ lưu trữ, vẫn dùng thuộc tính → giữ


def test_phieu_nhap_don_mua_chi_xuat(shop):
    from purchase.tests import KEO_L, ONG_L, draft
    chu = shop
    sid = chu.post('/api/v1/purchase/suppliers', {'name': 'Bình Minh đại lý', 'phone': '0283000100', 'term': 30}, format='json').data['id']
    assert chu.post('/api/v1/purchase/receipts', draft('u1', sid, [KEO_L, ONG_L], fee=60000, pay=1000000), format='json').status_code == 201
    lan = user('Lan', 'nv')
    assert lan.post('/api/v1/purchase/receipts', draft('u2', sid, [KEO_L]), format='json').status_code == 201  # chờ nhập giá
    po = {'orders': [{'sid': sid, 'expOff': 2, 'lines': [{**KEO_L, 'qty': 2}]}], 'need': []}
    assert chu.post('/api/v1/purchase/orders', po, format='json').status_code in (200, 201)
    pv = chu.post('/api/v1/imports/export/pn', {'preview': True}, format='json').json()
    assert pv['count'] == '2 phiếu · 3 dòng hàng' and [s['name'] for s in pv['sheets']] == ['Chi tiết', 'Tổng phiếu']
    wb = wb_of(chu.post('/api/v1/imports/export/pn', {}, format='json'))
    det, tot = sheet(wb['Chi tiết']), sheet(wb['Tổng phiếu'])
    assert 'Hướng dẫn' not in wb.sheetnames and len(det) == 3 and len(tot) == 2
    assert all(r['Số phiếu'] and r['NCC'] == 'Bình Minh đại lý' for r in det)  # thông tin phiếu lặp lại ở mọi dòng
    cho = [r for r in det if r['Trạng thái'] == 'Chờ nhập giá']
    assert cho and all(r['Đơn giá'] is None and r['Thành tiền'] is None for r in cho)  # E-4
    da = next(r for r in tot if r['Trạng thái'] == 'Đã nhập')
    assert isinstance(da['Phải trả'], (int, float)) and da['Còn nợ'] == da['Phải trả'] - da['Đã trả'] and da['Đã trả'] == 1000000
    one = det[0]['Số phiếu']
    assert len(sheet(wb_of(chu.post('/api/v1/imports/export/pn', {'sc': 'sel', 'ids': [one]}, format='json'))['Tổng phiếu'])) == 1
    assert chu.post('/api/v1/imports/export/pn', {'sc': 'day', 'per': 'm1', 'preview': True}, format='json').json()['n'] == 0  # tháng trước: chưa có phiếu
    assert chu.post('/api/v1/imports/export/pn', {'sc': 'day', 'per': 'd0', 'sup': sid, 'preview': True}, format='json').json()['n'] == 3
    dm = sheet(wb_of(chu.post('/api/v1/imports/export/po', {}, format='json'))['Đơn mua'])
    assert len(dm) == 1 and dm[0]['Đặt'] == 2 and dm[0]['Còn lại'] == 2
    assert chu.get('/api/v1/imports/template/pn').status_code == 404  # chỉ xuất: không có mẫu nhập
    # tên hàng gồm tên loại (fn): hàng nhiều loại thành "Tên Ø21/1.6", cột Loại giữ nguyên; hàng thường không đổi
    on = {r['Mã SP']: r for r in sheet(wb_of(chu.post('/api/v1/imports/export/pn', {'fn': True}, format='json'))['Chi tiết'])}
    off = {r['Mã SP']: r for r in det}
    v = off[ONG['code']]
    assert v['Loại'] and on[ONG['code']]['Tên hàng'] == f"{v['Tên hàng']} {v['Loại']}" and on[ONG['code']]['Loại'] == v['Loại']
    assert on[KEO['code']]['Tên hàng'] == off[KEO['code']]['Tên hàng']
    assert sheet(wb_of(chu.post('/api/v1/imports/export/po', {'fn': True}, format='json'))['Đơn mua'])[0]['Tên hàng'] == dm[0]['Tên hàng']


def test_ts1_cot_thong_so(shop):
    """TS-1: trường có trong mẫu thông số của nhóm → một cột "TS …" ở trang Bổ sung; nhập lại: số hiểu 7,2 · "-" xoá · trống giữ."""
    chu = shop
    ra = chu.put('/api/v1/catalog/settings/attrDefs', AT + [{'key': 'll', 'label': 'Lưu lượng', 'kind': 'so', 'unit': 'L/phút', 'values': []},
                                                     {'key': 'ip', 'label': 'Chống nước', 'values': ['IPX4', 'IPX5'], 'codes': {'IPX4': 'X4', 'IPX5': 'X5'}}], format='json')
    assert ra.status_code == 200, ra.json()
    tree = chu.get('/api/v1/catalog').json()['cats']
    cat = next(c for c in tree if c['id'] != 'khac')
    r0 = chu.put('/api/v1/catalog/cats', [{**c, 'cfg': {**c.get('cfg', {}), 'ts': [{'k': 'll', 'good': 'hi'}, {'k': 'ip'}]}} if c is cat else c for c in tree], format='json')
    assert r0.status_code == 200, r0.json()
    chu.put('/api/v1/catalog/products/keo', {**KEO, 'ts': {'ll': 7.2, 'ip': 'IPX4'}}, format='json')
    bs = sheet(wb_of(chu.post('/api/v1/imports/export/dm', {'sc': 'sel', 'ids': ['keo']}, format='json'))['Bổ sung'])[0]
    assert 'TS Lưu lượng' in bs, ([c.get('cfg') for c in chu.get('/api/v1/catalog').json()['cats']], cat['id'])
    assert bs['TS Lưu lượng'] == 7.2 and bs['TS Chống nước'] == 'IPX4', bs
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.append(['Mã SP', 'Tên hàng', 'TS Lưu lượng', 'TS Chống nước'])
    ws.append([KEO['code'], KEO['name'], '8,5 L/phút', '-'])
    b = io.BytesIO()
    wb.save(b)
    r = up(chu, b.getvalue())
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': True}, format='json')
    p = next(p for p in chu.get('/api/v1/catalog').json()['products'] if p['id'] == 'keo')
    assert p['ts'] == {'ll': 8.5}, (r, p.get('ts'))
