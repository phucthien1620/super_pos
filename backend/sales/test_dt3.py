"""DT-3 ("đồng ý DT-3C1…C5"): nhãn nguồn HĐ + cờ có trả · phiếu khác: cờ dễ quên (quá hạn / còn cọc) · một HĐ ngoài sổ 90 ngày ·
xe / nhà xe / thợ: thêm (mọi vai trò), sửa / xoá (Chủ / Người nhà), xoá chặn khi đã có việc, trùng SĐT, liên kết khách cả 3 loại."""
from datetime import timedelta
from decimal import Decimal
from types import SimpleNamespace as NS

from django.utils import timezone

from core.models import AuditLog
from quotes.services import _today
from sales.models import Driver, Invoice, Ship, Work
from sales.party import _doc, _src
from sales.tests import bill, keo, shop  # noqa: F401 (fixture)

D = '/api/v1/sales/drivers'


def test_xe_tho(shop):  # noqa: F811
    chu, lan = shop
    nx = {'kind': 'nx', 'name': 'Nhà xe Hùng Phát', 'phone': '0283 999 888', 'ben': 'Miền Tây', 'note': 'gửi trước 15h', 'cid': 'c1'}
    r = lan.post(D + '?dt=1', nx, format='json')
    assert r.status_code == 201, r.json()  # nhân viên thêm được, liên kết khách cả nhà xe
    x = next(d for d in r.json()['drivers'] if d['id'] == r.json()['id'])
    assert x['kind'] == 'nx' and x['note'] == 'gửi trước 15h' and x['cid'] == 'c1' and x['viec'] == 0 and 'cdebt' not in x  # nhân viên không thấy nợ khách
    assert AuditLog.objects.filter(action='partner_new', obj=x['id']).exists()
    r = lan.post(D + '?dt=1', {'kind': 'nx', 'name': 'Trùng', 'phone': '028 3999 888'}, format='json')
    assert r.status_code == 400 and 'SĐT trùng nhà xe' in r.json()['message']
    r = lan.post(D + '?dt=1', {'kind': 'nx', 'name': 'Nhà xe 2', 'cid': 'c1'}, format='json')
    assert r.status_code == 400 and 'đã gắn nhà xe khác' in r.json()['message']  # một khách một đối tác mỗi loại
    assert lan.post(D + '?dt=1', {'kind': 'xe', 'name': 'Xe cùng số', 'phone': '0283999888', 'cid': 'c1'}, format='json').status_code == 201  # khác loại: được
    assert lan.post(D + '?dt=1', {'kind': 'zz', 'name': 'x'}, format='json').status_code == 400
    assert lan.put(D + '/' + x['id'], {'name': 'Đổi'}, format='json').status_code == 403
    assert lan.delete(D + '/' + x['id']).status_code == 403  # sửa / xoá: Chủ / Người nhà
    r = chu.put(D + '/' + x['id'], {'note': '', 'cid': ''}, format='json')
    assert r.status_code == 200 and next(d for d in r.json() if d['id'] == x['id'])['cid'] == ''
    j = chu.get('/api/v1/sales/customers/c1/card').json()
    assert [d['kind'] for d in j['drv']] == ['xe']  # đầu hồ sơ khách: cũng là xe ngoài
    Work.objects.create(svc_id='keo', name='Công', i=0, q=1, who=x['id'])
    r = next(d for d in chu.get(D).json() if d['id'] == x['id'])
    assert r['viec'] == 1 and r['mo'] == 0  # sổ công: có việc (không xoá) nhưng không phải việc dở
    r = chu.delete(D + '/' + x['id'])
    assert r.status_code == 400 and 'đã có 1 việc' in r.json()['message'] and Driver.objects.filter(pk=x['id'][2:]).exists()
    Work.objects.all().delete()
    assert lan.post('/api/v1/sales/invoices', bill('d1', [keo(1, 24000)], 24000, {'cash': 24000}), format='json').status_code == 201
    sh = Ship.objects.create(no='PG9', inv=Invoice.objects.get(no='HD000001'), src='HD000001', name='A', drv=x['id'], st='cho')
    assert next(d for d in chu.get(D).json() if d['id'] == x['id'])['mo'] == 1  # phiếu giao đang chờ: việc chưa xong
    Ship.objects.filter(pk=sh.pk).update(st='xong')
    assert next(d for d in chu.get(D).json() if d['id'] == x['id'])['mo'] == 0
    sh.delete()
    assert chu.delete(D + '/' + x['id']).status_code == 200 and not Driver.objects.filter(pk=x['id'][2:]).exists()
    log = AuditLog.objects.filter(action='partner_del', obj=x['id']).get()
    assert log.before['name'] == 'Nhà xe Hùng Phát'
    assert chu.post(D, {'name': 'Xe hộp Giao hàng', 'phone': '0909'}, format='json').status_code == 201  # đường cũ (hộp Giao hàng) giữ nguyên


def test_hd_nguon_mot_hd(shop):  # noqa: F811
    chu, lan = shop
    assert lan.post('/api/v1/sales/invoices', bill('d1', [keo(2, 48000)], 48000, {'cash': 48000}), format='json').status_code == 201
    rt = {'hd': 'HD000001', 'rows': [{'i': 0, 'qty': 1, 'refund': 24000}], 'how': 'Tiền mặt', 'back': 'kho', 'reason': 'Dư'}
    assert lan.post('/api/v1/sales/returns', rt, format='json').status_code == 201
    h = lan.get('/api/v1/sales/customers/c1/card').json()['hd'][0]
    assert h['src'] == 'Bán tại quầy' and h['ret'] is True
    Invoice.objects.filter(no='HD000001').update(at=timezone.now() - timedelta(days=200))
    assert not lan.get('/api/v1/sales/invoices').json()['invoices']  # ngoài sổ 90 ngày
    j = chu.get('/api/v1/sales/invoices?no=HD000001').json()
    assert [i['no'] for i in j['invoices']] == ['HD000001'] and 'c' in j['invoices'][0]['lines'][0]
    assert 'c' not in lan.get('/api/v1/sales/invoices?no=HD000001').json()['invoices'][0]['lines'][0]  # nhân viên ngoài: không vốn
    # nhãn nguồn khác
    mk = lambda info, no='HD9': NS(no=no, info=info)  # noqa: E731
    assert _src(mk({'src': {'no': 'BG000045', 'kind': 'quote'}}), {}) == 'Từ báo giá BG000045'
    assert _src(mk({'src': {'no': 'DH000012', 'kind': 'order', 'batch': 2}}), {}) == 'Đơn đặt DH000012 · lần 2'
    assert _src(mk({}), {'HD9': 'SC000031'}) == 'Từ phiếu sửa SC000031'
    assert _src(mk({'delivery': {'on': True}}), {}) == 'Giao tận nơi'


def test_phieu_khac_co():
    at, t = timezone.now(), _today()
    q = lambda st, exp: NS(no='BG1', kind='quote', at=at, dl=None, data={'status': st, 'expOff': exp, 'lines': [{}, {}]})  # noqa: E731
    assert _doc(q('Đã gửi', t - 1))['st'] == 'Quá hạn' and _doc(q('Đã gửi', t - 1))['hot']
    assert not _doc(q('Đã gửi', t + 3))['hot'] and not _doc(q('Đã chốt', t - 9))['hot']  # còn hạn / đã chốt: không nhấn
    o = _doc(NS(no='DH1', kind='order', at=at, dl=Decimal(500000), data={'status': 'Giao một phần', 'lines': [{}]}))
    assert o['hot'] and o['x'] == '1 mặt hàng · còn cọc 500.000'
