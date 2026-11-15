"""I1 (bước 7b): nhập khách / NCC + nợ đầu kỳ — khớp SĐT, nợ đầu kỳ chỉ cho người chưa có giao dịch (phiếu NĐ-…),
nghi trùng theo tên, hoàn tác lô, xuất cùng mẫu."""
import io

from openpyxl import load_workbook

from core.models import User

from imports.tests import book, chu, up  # noqa: F401 — fixture chu
from purchase.models import Supplier
from purchase.services import debts
from sales.models import Customer, CustMove
from sales.services import balances

KH = [
    {'Tên khách': 'Thợ Lâm', 'SĐT': '0910 000 001', 'Nhóm giá': 'Thợ', 'Địa chỉ': '3 Lê Lợi', 'Hạn mức nợ': '5.000.000', 'Nợ đầu kỳ': '1.200.000',
     'Điểm đầu kỳ': 40},
    {'Tên khách': 'Cô Sáu', 'SĐT': '0910 000 002', 'Loại khách': 'Mua nhanh', 'Ghi chú': 'hay lấy ống BM'},
    {'Tên khách': 'Cô Sáu bán sỉ', 'SĐT': '903777221'},
    {'Tên khách': 'Thợ Lực', 'SĐT': '0988 222 333', 'Nhóm giá': 'Sỉ'},
    {'Tên khách': 'Anh Tùng', 'SĐT': '0903 000 412', 'Nợ đầu kỳ': 300000},
]


def test_customers_opening_debt(chu):  # noqa: F811
    c = chu
    c.post('/api/v1/sales/customers', {'id': 'c1', 'name': 'Anh Tùng', 'type': 'than', 'phone': '0903000412', 'limit': 100000}, format='json')
    CustMove.objects.create(customer_id='c1', kind='bh', ref='HD000001', amt=50000, by=User.objects.get(name='Chủ'))
    r = up(c, book(c, 'kh', KH), kind='kh')
    errs = {x['r']: x['err']['col'] for x in r['rows'] if x.get('err')}
    assert errs == {5: 'phone', 6: 'grp', 7: 'debt'}, r['rows']  # SĐT mất số 0 · nhóm giá không có · khách đã có sổ nợ
    assert r['counts']['new'] == 2 and r['debt'] == 1200000
    assert not Customer.objects.filter(name='Thợ Lâm').exists()  # kiểm tra không ghi
    lot = c.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json').json()
    assert lot['doc'] == 'NĐ-0001'
    lam = Customer.objects.get(name='Thợ Lâm')
    assert lam.group == 'Thợ' and lam.limit == 5000000 and lam.member and lam.addrs[0]['addr'] == '3 Lê Lợi'
    assert balances([lam.id])[lam.id] == (1200000, 40)
    sau = Customer.objects.get(name='Cô Sáu')
    assert sau.type == 'than' and sau.memo == 'hay lấy ống BM'
    # nhập lại cùng file (thêm + cập nhật): khớp SĐT, không ghi nợ đầu kỳ lần hai
    r2 = up(c, book(c, 'kh', KH[:2]), kind='kh')
    assert [x['k'] for x in r2['rows']] == ['err', 'same']
    # hoàn tác lô: khách mới lưu trữ, nợ đầu kỳ đảo bằng phiếu HT-
    assert c.post(f'/api/v1/imports/{lot["id"]}/undo').status_code == 200
    assert balances([lam.id])[lam.id] == (0, 0) and Customer.objects.get(pk=lam.pk).arch
    assert all(x['name'] != 'Thợ Lâm' for x in c.get('/api/v1/sales/customers').json())


def test_suppliers_dup_and_export(chu):  # noqa: F811
    c = chu
    s1 = c.post('/api/v1/purchase/suppliers', {'name': 'Hoa Sen NPP', 'phone': '0283812345'}, format='json').json()['id']
    rows = [{'Tên NCC': 'Inox Việt', 'SĐT': '0283 555 010', 'Chiết khấu mặc định': '3,5', 'Nợ phải trả đầu kỳ': '8.200.000'},
            {'Tên NCC': 'Hoa Sen NPP', 'SĐT': '0283 812 345', 'Mã số thuế': '0301234567'},
            {'Tên NCC': 'Hoa Sen', 'Nợ phải trả đầu kỳ': 100},
            {'Tên NCC': 'Sơn Jotun', 'SĐT': '0283 666 777', 'Chiết khấu mặc định': 'năm'}]
    r = up(c, book(c, 'ncc', rows), kind='ncc')
    k = [x['k'] for x in r['rows']]
    assert k == ['new', 'upd', 'dup', 'err'] and r['rows'][2]['dup']['name'] == 'Hoa Sen NPP'
    lot = c.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False, 'picks': {str(r['rows'][2]['r']): 'skip'}}, format='json').json()
    inox = Supplier.objects.get(name='Inox Việt')
    assert inox.ck == 3.5 and debts()[inox.id] == 8200000 and lot['doc'] == 'NĐ-0001'
    assert Supplier.objects.get(pk=s1).mst == '0301234567'
    s = c.get('/api/v1/purchase').json()
    assert s['open'][inox.id] == 8200000 and next(x for x in s['sup'] if x['id'] == inox.id)['ck'] == 3.5
    # xuất cùng mẫu: SĐT dạng Chữ, nợ hiện tại ở cột chỉ xem
    wb = load_workbook(io.BytesIO(c.post('/api/v1/imports/export/ncc', {}, format='json').content))
    ws = wb['Nhà cung cấp']
    head = [x.value for x in ws[1]]
    row = next(r for r in ws.iter_rows(min_row=2, values_only=True) if r[0] == 'Inox Việt')
    assert row[head.index('Nợ hiện tại (chỉ xem)')] == 8200000 and row[head.index('Nợ phải trả đầu kỳ')] is None
    assert ws.cell(2, head.index('SĐT') + 1).number_format == '@'


def test_ba_so_excel(chu):  # noqa: F811
    """Lát D · T-1 / T-8: cột Nhãn SĐT · Tên người · SĐT 2 · 3; ô trống giữ nguyên; xuất cùng mẫu có đủ số."""
    c = chu
    rows = [{'Tên NCC': 'Hoa Sen NPP', 'SĐT': '0283 812 345', 'Nhãn SĐT': 'Văn phòng', 'SĐT 2': '0909 111 222', 'Nhãn 2': 'Kế toán', 'Tên người 2': 'Chị Mai'},
            {'Tên NCC': 'Inox Việt', 'SĐT': '0283 555 010', 'Tên người 3': 'Anh Ba'}]
    r = up(c, book(c, 'ncc', rows), kind='ncc')
    assert [x['k'] for x in r['rows']] == ['new', 'err'] and r['rows'][1]['err']['col'] == 'ph3'  # có tên người 3 mà thiếu SĐT 3
    c.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json')
    s = Supplier.objects.get(name='Hoa Sen NPP')
    assert s.phones == [{'n': '0283 812 345', 'lb': 'Văn phòng'}, {'n': '0909 111 222', 'lb': 'Kế toán', 'nm': 'Chị Mai'}] and s.phone == '0283 812 345'
    r = up(c, book(c, 'ncc', [{'Tên NCC': 'Hoa Sen NPP', 'SĐT': '0283 812 345', 'Mã số thuế': '0301'}]), kind='ncc')
    c.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json')
    assert len(Supplier.objects.get(name='Hoa Sen NPP').phones) == 2  # không có cột số: giữ nguyên
    wb = load_workbook(io.BytesIO(c.post('/api/v1/imports/export/ncc', {}, format='json').content))
    ws = wb.worksheets[0]
    head = [x.value for x in ws[1]]
    row = next(r for r in ws.iter_rows(min_row=2, values_only=True) if r[0] == 'Hoa Sen NPP')
    assert row[head.index('SĐT 2')] == '0909 111 222' and row[head.index('Tên người 2')] == 'Chị Mai'
