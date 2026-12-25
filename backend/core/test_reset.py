"""resetdata / resetall (R1–R6, 2026-10-12): xoá đúng cái cần xoá, giữ đúng cái cần giữ, từ chối khi sai chữ xác nhận / SPOS_PROD / thiếu sao lưu."""
from decimal import Decimal

from django.utils import timezone

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from cash.models import Cash
from catalog.models import Category, CostLog, Product, Setting, StockMove, Variant
from catalog.tests import CATS, KEO, ONG, user
from core.models import AuditLog, Draft, Seq, User
from printing.models import Agent, Job
from purchase.models import Pn, Supplier, SupMove
from purchase.tests import KEO_L, draft
from sales.models import Customer, CustMove, Invoice
from sales.tests import TUNG, bill, keo

OK = 'XOA TAT CA'


@pytest.fixture
def busy(db):
    """Dữ liệu đủ loại: danh mục, tồn, khách, NCC, phiếu nhập (đổi vốn), hoá đơn ghi nợ, nháp, lệnh in, khoá Agent, cấu hình."""
    chu, lan = user('Chủ', 'chu'), user('Lan', 'nv')
    chu.put('/api/v1/catalog/cats', CATS, format='json')
    for p in (KEO, ONG):
        chu.post('/api/v1/catalog/products', p, format='json')
    chu.post('/api/v1/inventory/adjust', {'why': 'Kiểm kê', 'lines': [{'pid': 'keo', 'v': 50}]}, format='json')
    chu.post('/api/v1/sales/customers', TUNG, format='json')
    sid = chu.post('/api/v1/purchase/suppliers', {'name': 'Bình Minh', 'phone': '0283000100', 'term': 30}, format='json').data['id']
    chu.put('/api/v1/catalog/settings/printers', {'k80': 'ZY307', 'a4': '', 'tem': ''}, format='json')
    chu.put('/api/v1/catalog/settings/shop', {'store': {'name': 'Minh Phát'}}, format='json')
    chu.put('/api/v1/catalog/settings/zones', [{'n': 'Xa', 'fee': 99000}], format='json')
    assert chu.post('/api/v1/purchase/receipts', draft('u1', sid, [KEO_L], costFix=1), format='json').status_code == 201
    assert lan.post('/api/v1/sales/invoices', bill('u2', [keo(2, 48000)], 48000, {'cash': 20000, 'debt': 28000}), format='json').status_code == 201
    Draft.objects.create(id='d1', kind='pn', title='x', data={}, by='Lan', at='2026-10-12T00:00:00Z')
    lan.post('/api/v1/print/jobs', {'dev': 'k80', 'title': 'Bill', 'html': '<p>x</p>'}, format='json')
    Agent.objects.create(pk=1, key='h')
    return chu


def test_resetdata_keeps_catalog(busy):
    assert Invoice.objects.exists() and Pn.objects.exists() and CostLog.objects.exists() and Cash.objects.exists()
    before_cost = CostLog.objects.filter(src__startswith='Phiếu nhập').order_by('id').first().o
    assert Product.objects.get(pk='keo').cost_fix != before_cost
    call_command('resetdata', khong_sao_luu=True, xac_nhan=OK)
    for m in (Invoice, CustMove, Pn, SupMove, Cash, StockMove, CostLog, Draft, Job, Seq):
        assert not m.objects.exists(), m.__name__
    assert Product.objects.count() == 2 and Customer.objects.count() == 1 and Supplier.objects.count() == 1 and Category.objects.exists()
    assert User.objects.count() == 2 and Agent.objects.exists()
    assert Setting.objects.get(key='printers').value['k80'] == 'ZY307' and Setting.objects.get(key='shop').value['store']['name'] == 'Minh Phát'
    a = AuditLog.objects.get()  # nhật ký cũ xoá hết, chỉ còn dòng "reset"
    assert a.action == 'resetdata' and a.after['Invoice'] == 1 and a.after['vốn hoàn về trước phiếu nhập'] == 1
    # vốn do phiếu nhập thử đặt thì hoàn về trước phiếu nhập; số phiếu bắt đầu lại; bán lại được
    assert before_cost != Decimal('480000') and Product.objects.get(pk='keo').cost_fix == before_cost  # phiếu nhập đã đổi vốn → hoàn lại
    assert busy.get('/api/v1/catalog').json()['products'][0]['stock'] == 0
    lan = user('Lan2', 'nv')
    busy.post('/api/v1/inventory/adjust', {'why': 'Tồn đầu', 'lines': [{'pid': 'keo', 'v': 10}]}, format='json')
    assert lan.post('/api/v1/sales/invoices', bill('u9', [keo(1, 24000)], 24000, {'cash': 24000}), format='json').json()['no'] == 'HD000001'


def test_resetall_wipes_catalog_keeps_accounts_and_printers(busy):
    user('Cô Hoa', 'nha')
    call_command('resetall', khong_sao_luu=True, xac_nhan=OK)
    for m in (Product, Variant, Category, Customer, Supplier, Invoice, StockMove):
        assert not m.objects.exists(), m.__name__
    # người dùng 2026-11-17: xoá luôn tài khoản Nhân viên (Lan đã lập hoá đơn, lệnh in); giữ Chủ + Người nhà
    assert sorted(User.objects.values_list('name', flat=True)) == ['Chủ', 'Cô Hoa'] and Agent.objects.exists()
    assert AuditLog.objects.get().after['Tài khoản Nhân viên'] == 1
    assert set(Setting.objects.values_list('key', flat=True)) == {'shop', 'printers', 'codes'}  # H7: số Mã số đã cấp giữ, không dùng lại
    assert Setting.objects.get(key='printers').value['k80'] == 'ZY307' and Setting.objects.get(key='shop').value['store']['name'] == 'Minh Phát'
    assert busy.get('/api/v1/catalog').json()['products'] == [] and busy.get('/api/v1/catalog').json()['zones'][0]['n'] == 'Nội ô'  # về cấu hình mặc định
    assert AuditLog.objects.get().action == 'resetall'
    # làm lại từ đầu được
    assert busy.put('/api/v1/catalog/cats', CATS, format='json').status_code == 200
    assert busy.post('/api/v1/catalog/products', KEO, format='json').status_code == 201


def test_refusals_delete_nothing(busy, monkeypatch):
    with pytest.raises(CommandError, match='Không đúng chữ xác nhận'):
        call_command('resetdata', khong_sao_luu=True, xac_nhan='xoa tat ca')
    with pytest.raises(CommandError, match='Chưa sao lưu'):
        call_command('resetdata', xac_nhan=OK)
    assert Invoice.objects.exists() and Product.objects.exists() and AuditLog.objects.exclude(action__startswith='reset').exists()
    call_command('resetdata', da_sao_luu='truoc-reset-1.sql', xac_nhan=OK)  # có tên file sao lưu thì chạy, ghi vào nhật ký
    assert AuditLog.objects.get().obj == 'truoc-reset-1.sql'


# ---------------- RST ("đồng ý RSTC1…C6", 2026-11-10) ----------------
def test_every_table_classified():
    """Bảng mới phải xếp vào TX / CAT / KEEP trong resetdata.py — không thì lệnh xoá cũ đi lặng lẽ (đã xảy ra: 26 bảng)."""
    from core.management.commands.resetdata import unlisted
    assert unlisted() == ([], [])


def _more(chu_u, tmp_path, settings):
    """Bảng có sau 2026-10-12: sửa chữa + ảnh, giao, điều chỉnh nợ, đối soát, kiểm kho, nhật ký giá, bill nhận từ xa…"""
    from books.models import Recon
    from catalog.models import PriceLog
    from core.models import Moved
    from sales.models import DebtAdj, Driver, Ship
    from stock.models import Audit
    from svc.models import Sc, ScPhoto
    settings.MEDIA_ROOT = str(tmp_path)
    (tmp_path / 'sc' / 'SC1').mkdir(parents=True)
    (tmp_path / 'sc' / 'SC1' / 'a.jpg').write_bytes(b'x')
    (tmp_path / 'sp').mkdir()
    (tmp_path / 'sp' / 'k-800.webp').write_bytes(b'x')
    sc = Sc.objects.create(no='SC000001', hen='2026-11-11', by=chu_u)
    ScPhoto.objects.create(sc=sc, f='sc/SC1/a.jpg', by=chu_u)
    Ship.objects.create(no='PG000001', inv=Invoice.objects.first(), src='HD000001', name='x')
    DebtAdj.objects.create(no='DC000001', customer=Customer.objects.first(), amt=1000, why='x', by=chu_u)
    Recon.objects.create(no='DS000001', kind='kh', party='x', to='2026-11-10', amt=1, who='x', by=chu_u)
    Audit.objects.create(no='KK000001', by=chu_u)
    PriceLog.objects.create(product=Product.objects.first(), by=chu_u)
    Moved.objects.create(may='m1', bid=1, to='m2')
    Driver.objects.create(name='Xe Phúc')
    return [Sc, ScPhoto, Ship, DebtAdj, Recon, Audit, PriceLog, Moved]


def test_reset_new_tables_photos_preview_keep_seq(busy, tmp_path, settings, capsys):
    from core.models import Seat
    from sales.models import Driver
    chu_u = User.objects.get(name='Chủ')
    ms = _more(chu_u, tmp_path, settings)
    Seat.objects.create(may='m1', user=chu_u, at=timezone.now())
    call_command('resetdata', xem_truoc=True)  # chỉ in số lượng, không xoá
    out = capsys.readouterr().out
    assert 'Hoá đơn bán: 1' in out and 'Phiếu sửa chữa · bảo hành: 1' in out and 'Xem trước: không xoá gì' in out
    assert all(m.objects.exists() for m in ms) and Seq.objects.exists()
    call_command('resetdata', khong_sao_luu=True, xac_nhan=OK, giu_so=True)
    assert not any(m.objects.exists() for m in ms) and Seq.objects.exists()  # --giu-so: số bill chạy tiếp
    assert not (tmp_path / 'sc').exists() and (tmp_path / 'sp' / 'k-800.webp').exists()  # ảnh phiếu sửa xoá, ảnh hàng giữ
    assert Driver.objects.exists() and Seat.objects.exists() and Product.objects.count() == 2


def test_resetall_keeps_product_photos_unless_asked(busy, tmp_path, settings):
    from sales.models import Driver
    _more(User.objects.get(name='Chủ'), tmp_path, settings)
    call_command('resetall', khong_sao_luu=True, xac_nhan=OK)
    assert not Driver.objects.exists() and not Product.objects.exists() and (tmp_path / 'sp' / 'k-800.webp').exists()
    call_command('resetall', khong_sao_luu=True, xac_nhan=OK, xoa_anh_hang=True)
    assert not (tmp_path / 'sp').exists()


def test_prod_needs_backup_and_long_phrase(busy, monkeypatch):
    """Máy bán thật (SPOS_PROD=1) vẫn xoá được: bắt buộc sao lưu, câu "XOA DU LIEU BAN THAT"."""
    monkeypatch.setenv('SPOS_PROD', '1')
    with pytest.raises(CommandError, match='bắt buộc sao lưu'):
        call_command('resetall', khong_sao_luu=True, xac_nhan='XOA DU LIEU BAN THAT')
    with pytest.raises(CommandError, match='Không đúng chữ xác nhận'):
        call_command('resetdata', da_sao_luu='truoc-reset-2.sql', xac_nhan=OK)
    assert Invoice.objects.exists()
    call_command('resetdata', da_sao_luu='truoc-reset-2.sql', xac_nhan='XOA DU LIEU BAN THAT')
    assert not Invoice.objects.exists() and AuditLog.objects.get().obj == 'truoc-reset-2.sql'


def test_reset_card_api_owner_only(busy, monkeypatch):
    from catalog.tests import user as mk
    r = busy.get('/api/v1/system/reset').json()
    assert r['prod'] is False and ['Hoá đơn bán', 1] in r['l1'] and ['Hàng hoá', 2] in r['l2'] and not any(k == 'Hàng hoá' for k, _ in r['l1'])
    assert mk('Hoa', 'nha').get('/api/v1/system/reset').status_code == 403 and mk('Lan3', 'nv').get('/api/v1/system/reset').status_code == 403
    monkeypatch.setenv('SPOS_PROD', '1')
    assert busy.get('/api/v1/system/reset').json()['prod'] is True
    assert busy.post('/api/v1/system/reset', {}, format='json').status_code == 405  # không có API xoá
