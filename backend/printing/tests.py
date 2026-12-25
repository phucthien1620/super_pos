"""Bước 8 · hàng đợi in: máy quầy gửi lệnh, Agent (khoá riêng, L2) lấy lệnh theo máy in đã chọn (L3), báo xong / lỗi; in lại đếm lần (C5 · L5)."""
from rest_framework.test import APIClient

from catalog.tests import user
from printing.services import new_key


def test_print_queue_agent(db):
    chu, lan = user('Chủ', 'chu'), user('Lan', 'nv')
    ag = APIClient()
    assert ag.post('/api/v1/print/agent/next', {}, format='json').status_code == 403  # chưa có khoá
    key = new_key()
    ag.credentials(HTTP_AUTHORIZATION='Agent ' + key)
    assert ag.post('/api/v1/print/agent/next', {'printers': ['XP-58', 'ZY307']}, format='json').status_code == 204
    assert chu.put('/api/v1/catalog/settings/printers', {'k80': 'ZY307', 'a4': '', 'tem': 'XP-58'}, format='json').status_code == 200
    assert lan.put('/api/v1/catalog/settings/printers', {'k80': 'x'}, format='json').status_code == 403
    j = lan.post('/api/v1/print/jobs', {'dev': 'k80', 'title': 'Bill HD000001', 'ref': 'HD000001', 'html': '<p>lần ⟦n⟧</p>'}, format='json').json()
    assert j['n'] == 1 and j['st'] == 'cho'
    j2 = lan.post('/api/v1/print/jobs', {'dev': 'k80', 'title': 'Bill HD000001', 'ref': 'HD000001', 'html': '<p>BẢN IN LẠI lần ⟦n⟧</p>'}, format='json').json()
    assert j2['n'] == 2
    x = ag.post('/api/v1/print/agent/next', {}, format='json').json()
    assert x['id'] == j['id'] and x['printer'] == 'ZY307' and x['html'] == '<p>lần 1</p>'
    assert x['map'] == {'k80': 'ZY307', 'a4': '', 'tem': 'XP-58'}  # OFF-1 Đợt 3: Agent nhớ để in khi mất máy chủ
    assert ag.post(f'/api/v1/print/agent/{x["id"]}', {'ok': True}, format='json').status_code == 200
    x = ag.post('/api/v1/print/agent/next', {}, format='json').json()
    assert x['html'] == '<p>BẢN IN LẠI lần 2</p>'
    ag.post(f'/api/v1/print/agent/{x["id"]}', {'ok': False, 'err': 'Hết giấy'}, format='json')
    assert lan.get(f'/api/v1/print/jobs/{j["id"]}').json()['st'] == 'xong' and lan.get(f'/api/v1/print/jobs/{j2["id"]}').json()['err'] == 'Hết giấy'
    s = chu.get('/api/v1/print/jobs').json()
    assert s['agent']['on'] and s['agent']['printers'] == ['XP-58', 'ZY307'] and [x['st'] for x in s['jobs']] == ['loi', 'xong']
    assert lan.get('/api/v1/print/jobs').status_code == 403
    new_key()  # khoá cũ hết hiệu lực
    assert ag.post('/api/v1/print/agent/next', {}, format='json').status_code == 403
    assert lan.post('/api/v1/print/jobs', {'dev': 'x', 'html': 'a'}, format='json').status_code == 400
    assert chu.put('/api/v1/catalog/settings/shop', {'store': {'name': 'Ngũ kim Minh'}}, format='json').status_code == 200
    assert user('Hà', 'nha').put('/api/v1/catalog/settings/shop', {'store': {'name': 'x'}}, format='json').status_code == 403


def test_reprint_flags(db):
    from catalog.tests import CATS, KEO
    chu = user('Chủ', 'chu')
    chu.put('/api/v1/catalog/cats', CATS, format='json')
    chu.post('/api/v1/catalog/products', KEO, format='json')
    assert chu.get('/api/v1/catalog').json()['reprint'] == []
    chu.put('/api/v1/catalog/products/keo', {**KEO, 'spec': 'mới'}, format='json')
    assert chu.get('/api/v1/catalog').json()['reprint'] == []  # sửa khác giá: không cần in lại
    chu.put('/api/v1/catalog/products/keo', {**KEO, 'base': 25000}, format='json')
    assert chu.get('/api/v1/catalog').json()['reprint'] == ['keo|']
    chu.post('/api/v1/print/jobs', {'dev': 'tem', 'title': 'Tem kệ', 'html': '<p>x</p>', 'temDone': ['keo|*']}, format='json')
    assert chu.get('/api/v1/catalog').json()['reprint'] == []


def test_stale_job(db):
    from datetime import timedelta

    from django.utils import timezone

    from printing.models import Job
    lan = user('Lan', 'nv')
    j = lan.post('/api/v1/print/jobs', {'dev': 'a4', 'title': 'Báo giá', 'html': '<p>x</p>'}, format='json').json()
    assert not j['stale']
    Job.objects.filter(pk=j['id']).update(at=timezone.now() - timedelta(seconds=61))
    assert lan.get(f'/api/v1/print/jobs/{j["id"]}').json()['stale']  # L7: máy quầy báo "Máy in chính chưa nhận lệnh"


def test_setup_panel(db):
    """Mẫu in › Thiết lập chung: tên máy chính + số lệnh chờ, In lại lệnh lỗi (Chủ / Người nhà), kiểm dữ liệu máy in / thông tin cửa hàng."""
    chu, nha, lan = user('Chủ', 'chu'), user('Hà', 'nha'), user('Lan', 'nv')
    ag = APIClient()
    ag.credentials(HTTP_AUTHORIZATION='Agent ' + new_key())
    ag.post('/api/v1/print/agent/next', {'printers': ['ZY307'], 'host': 'MAY-CHINH'}, format='json')
    j = lan.post('/api/v1/print/jobs', {'dev': 'k80', 'title': 'Bill HD000009', 'ref': 'HD000009', 'html': '<p>lần ⟦n⟧</p>'}, format='json').json()
    s = nha.get('/api/v1/print/jobs').json()
    assert s['agent']['host'] == 'MAY-CHINH' and s['wait'] == 1
    assert nha.post(f'/api/v1/print/jobs/{j["id"]}').status_code == 400  # chưa lỗi: không In lại
    x = ag.post('/api/v1/print/agent/next', {}, format='json').json()
    ag.post(f'/api/v1/print/agent/{x["id"]}', {'ok': False, 'err': 'Hết giấy'}, format='json')
    assert lan.post(f'/api/v1/print/jobs/{j["id"]}').status_code == 403
    r = nha.post(f'/api/v1/print/jobs/{j["id"]}').json()
    assert r['id'] != j['id'] and r['st'] == 'cho' and r['n'] == 1 and r['by'] == 'Hà'
    assert ag.post('/api/v1/print/agent/next', {}, format='json').json()['html'] == '<p>lần 1</p>'  # giữ nội dung, không thành "bản in lại"
    assert nha.put('/api/v1/catalog/settings/printers', {'k80': 'ZY307', 'a4': '', 'tem': 'XP'}, format='json').status_code == 200
    assert nha.put('/api/v1/catalog/settings/printers', {'k80': 1}, format='json').status_code == 400
    assert nha.put('/api/v1/catalog/settings/printers', {'x': 'a'}, format='json').status_code == 400
    assert chu.put('/api/v1/catalog/settings/shop', {'store': {'name': 'x' * 61}}, format='json').status_code == 400
    assert chu.put('/api/v1/catalog/settings/shop', {'store': {'name': 'Minh Phát', 'addr': '', 'phone': '', 'foot': 'a\nb'}}, format='json').status_code == 200


def test_products_by_ids(db):
    """In tem lấy giá mới nhất theo mã hàng (máy khác vừa đổi giá); nhân viên ngoài không nhận vốn."""
    from catalog.tests import CATS, KEO
    chu, lan = user('Chủ', 'chu'), user('Lan', 'nv')
    chu.put('/api/v1/catalog/cats', CATS, format='json')
    chu.post('/api/v1/catalog/products', KEO, format='json')
    chu.put('/api/v1/catalog/products/keo', {**KEO, 'base': 25000}, format='json')
    r = lan.get('/api/v1/catalog/products?ids=keo,khong-co').json()
    assert [p['id'] for p in r] == ['keo'] and r[0]['base'] == 25000 and 'costFix' not in r[0]
    assert chu.get('/api/v1/catalog/products?ids=keo').json()[0]['costFix'] is not None


def test_bkh_dong_chao(db):
    """BKH-1: dòng chào khách lẻ theo loại phiếu (≤ 40 ký tự, '' = không in) lưu chung cửa hàng; chỉ Chủ đổi."""
    chu = user('Chủ', 'chu')
    U = '/api/v1/catalog/settings/shop'
    hi = {'Bill khách': 'Kính gửi Quý Khách', 'Bill tạm': '', 'Phiếu bảo hành': 'Cảm ơn Quý Khách'}
    assert chu.put(U, {'store': {'name': 'Ngũ kim Minh', 'hi': hi}}, format='json').status_code == 200
    from catalog.models import Setting
    assert Setting.objects.get(key='shop').value['store']['hi'] == hi
    assert chu.put(U, {'store': {'name': 'x', 'hi': {'Bill khách': 'x' * 41}}}, format='json').status_code == 400
    assert chu.put(U, {'store': {'name': 'x', 'hi': 'sai'}}, format='json').status_code == 400
    assert user('Hà', 'nha').put(U, {'store': {'name': 'x', 'hi': {}}}, format='json').status_code == 403
