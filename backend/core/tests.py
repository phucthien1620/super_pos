import io

import pytest
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import AuditLog, User
from core.pin import weak


def mk(name='Chủ', role='chu', pin='204816'):
    u = User(name=name, role=role)
    u.set_pin(pin)
    u.save()
    return u


def test_weak_pin():
    assert weak('1234') and weak('123456') and weak('654321') and weak('111111') and weak('121212') and weak('12a456')
    assert weak('204816') == ''


@pytest.mark.django_db
def test_pin_hash_argon2id_peppered():
    u = mk()
    assert u.password.startswith('argon2$argon2id$') and 'm=65536,t=3,p=2' in u.password and '204816' not in u.password
    assert u.check_pin('204816') and not u.check_pin('204817')


@pytest.mark.django_db
def test_login_refresh_me_logout():
    u, c = mk(), APIClient()
    assert c.get('/api/v1/auth/users').json() == [{'id': u.id, 'name': 'Chủ', 'role': 'chu', 'must_change': False, 'soan': False, 'kt': False, 'pv': False, 'perms': []}]
    assert c.get('/api/v1/auth/me').status_code == 401  # mặc định từ chối
    r = c.post('/api/v1/auth/pin', {'user': u.id, 'pin': '204816'}, format='json')
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {'access', 'user'} and 'password' not in str(body)
    ck = r.cookies['spos_rt']
    assert ck['httponly'] and ck['samesite'] == 'Strict' and ck['path'] == '/api/v1/auth/'
    c.credentials(HTTP_AUTHORIZATION='Bearer ' + body['access'])
    assert c.get('/api/v1/auth/me').json()['role'] == 'chu'
    c2 = APIClient()
    c2.cookies['spos_rt'] = ck.value
    assert 'access' in c2.post('/api/v1/auth/refresh').json()
    assert APIClient().post('/api/v1/auth/refresh').json()['code'] == 'no_session'
    assert c.post('/api/v1/auth/logout').status_code == 204


@pytest.mark.django_db(transaction=True)  # như chạy thật: request lỗi không hoàn tác số lần sai
def test_lock_after_5_fails():
    u, c = mk(), APIClient()
    for i in range(4):
        r = c.post('/api/v1/auth/pin', {'user': u.id, 'pin': '000001'}, format='json')
        assert r.status_code == 401 and r.json() == {'code': 'bad_pin', 'message': 'PIN không đúng', 'details': {'left': 4 - i}}
    assert c.post('/api/v1/auth/pin', {'user': u.id, 'pin': '000001'}, format='json').status_code == 423
    r = c.post('/api/v1/auth/pin', {'user': u.id, 'pin': '204816'}, format='json')  # đúng PIN vẫn bị khoá
    assert r.status_code == 423 and r.json()['code'] == 'locked'
    assert AuditLog.objects.filter(action='login_fail').count() == 5
    u.refresh_from_db()
    assert 14 <= (u.locked_until - timezone.now()).total_seconds() / 60 <= 15
    # luỹ tiến: lần sai thứ 6 khoá 30 phút, lần thứ 10 chờ Chủ mở khoá
    User.objects.filter(pk=u.pk).update(locked_until=None)
    c.post('/api/v1/auth/pin', {'user': u.id, 'pin': '000001'}, format='json')
    u.refresh_from_db()
    assert 29 <= (u.locked_until - timezone.now()).total_seconds() / 60 <= 30
    User.objects.filter(pk=u.pk).update(locked_until=None, fails=9)
    assert c.post('/api/v1/auth/pin', {'user': u.id, 'pin': '000001'}, format='json').json()['code'] == 'locked_hard'
    assert c.post('/api/v1/auth/pin', {'user': u.id, 'pin': '204816'}, format='json').json()['code'] == 'locked_hard'


@pytest.mark.django_db
def test_owner_reset_pin_unlocks_and_forces_change(monkeypatch):
    u = mk('Hùng', 'nv')
    User.objects.filter(pk=u.pk).update(fails=10)
    monkeypatch.setattr('sys.stdin', io.StringIO('730519\n'))
    call_command('adduser', 'Hùng', pin_stdin=True)
    u.refresh_from_db()
    assert u.fails == 0 and u.must_change and u.check_pin('730519')
    c = APIClient()
    c.force_authenticate(u)
    assert c.get('/api/v1/auth/me').json()['must_change'] is True
    assert c.post('/api/v1/auth/pin/change', {'old': '730519', 'new': '281947'}, format='json').status_code == 204
    u.refresh_from_db()
    assert not u.must_change


@pytest.mark.django_db
def test_change_pin_rejects_weak():
    u, c = mk(), APIClient()
    c.force_authenticate(u)
    assert c.post('/api/v1/auth/pin/change', {'old': '204816', 'new': '123456'}, format='json').json()['code'] == 'weak_pin'
    assert c.post('/api/v1/auth/pin/change', {'old': '204816', 'new': '730519'}, format='json').status_code == 204
    u.refresh_from_db()
    assert u.check_pin('730519')


@pytest.mark.django_db
def test_audit_append_only():
    a = AuditLog.objects.create(action='x')
    with pytest.raises(ValueError):
        a.save()
    with pytest.raises(ValueError):
        a.delete()


@pytest.mark.django_db(transaction=True)
def test_owner_unlock_gives_temp_pin_and_counts_owner_fails():
    chu, hung, c = mk(), mk('Hùng', 'nv'), APIClient()
    User.objects.filter(pk=hung.pk).update(fails=10)
    assert next(x for x in c.get('/api/v1/auth/users').json() if x['name'] == 'Hùng')['lock'] == 'hard'
    r = c.post('/api/v1/auth/unlock', {'owner': chu.id, 'pin': '000001', 'user': hung.id}, format='json')
    assert r.status_code == 401 and r.json()['details'] == {'left': 4}  # PIN Chủ sai cũng bị đếm
    nv = mk('Lan', 'nv')
    assert c.post('/api/v1/auth/unlock', {'owner': nv.id, 'pin': '204816', 'user': hung.id}, format='json').status_code == 400  # chỉ Chủ
    r = c.post('/api/v1/auth/unlock', {'owner': chu.id, 'pin': '204816', 'user': hung.id}, format='json')
    tmp = r.json()['pin']
    assert len(tmp) == 6 and weak(tmp) == '' and AuditLog.objects.filter(action='pin_reset').count() == 1
    hung.refresh_from_db()
    assert hung.fails == 0 and hung.must_change and hung.check_pin(tmp)
    r = c.post('/api/v1/auth/pin', {'user': hung.id, 'pin': tmp}, format='json')
    assert r.json()['user']['must_change'] is True
    c.credentials(HTTP_AUTHORIZATION='Bearer ' + r.json()['access'])
    assert c.get('/api/v1/catalog').status_code == 403  # PIN tạm: chỉ được đổi PIN


@pytest.mark.django_db
def test_staff_admin_owner_only():
    chu, c = mk(), APIClient()
    c.force_authenticate(chu)
    r = c.post('/api/v1/auth/staff', {'name': 'Cô Hoa', 'role': 'nha'}, format='json')
    assert r.status_code == 201 and len(r.json()['pin']) == 6 and r.json()['user']['must_change'] is True
    hoa = User.objects.get(name='Cô Hoa')
    assert c.post('/api/v1/auth/staff', {'name': 'Cô Hoa', 'role': 'nv'}, format='json').json()['code'] == 'duplicate'
    assert c.patch(f'/api/v1/auth/staff/{chu.id}', {'active': False}, format='json').status_code == 400  # không tự ngừng mình
    assert c.patch(f'/api/v1/auth/staff/{hoa.id}', {'active': False}, format='json').json()['active'] is False
    assert [u['name'] for u in APIClient().get('/api/v1/auth/users').json()] == ['Chủ']  # người ngừng dùng không hiện ở quầy
    User.objects.filter(pk=hoa.pk).update(is_active=True, must_change=False)
    hoa.refresh_from_db()
    c2 = APIClient()
    c2.force_authenticate(hoa)
    assert c2.get('/api/v1/auth/staff').status_code == 403


@pytest.mark.django_db(transaction=True)
def test_counter_approval_needs_manager_pin():
    chu, lan = mk(), mk('Lan', 'nv')
    c = APIClient()
    c.force_authenticate(lan)
    assert c.post('/api/v1/auth/approve', {'user': lan.id, 'pin': '204816'}, format='json').status_code == 400  # nhân viên không tự duyệt
    assert c.post('/api/v1/auth/approve', {'user': chu.id, 'pin': '111111', 'why': 'Dưới giá sàn'}, format='json').json()['details'] == {'left': 4}
    r = c.post('/api/v1/auth/approve', {'user': chu.id, 'pin': '204816', 'why': 'Dưới giá sàn'}, format='json')
    assert r.json()['by'] == 'Chủ' and r.json()['tok']  # S1 (bước 7a): kèm mã duyệt dùng một lần
    a = AuditLog.objects.get(action='approve')
    assert a.user == chu and a.after == {'why': 'Dưới giá sàn', 'for': 'Lan'}
    assert APIClient().post('/api/v1/auth/approve', {'user': chu.id, 'pin': '204816'}, format='json').status_code == 401


@pytest.mark.django_db
def test_nd1_owner_renames_anyone_unique_logged():
    """ND-1C1: Chủ đổi tên mọi người (cả chính mình); trống / trùng (không phân biệt hoa thường) → lỗi; ghi nhật ký cũ → mới; nhân viên không đổi được."""
    chu, c = mk(), APIClient()
    c.force_authenticate(chu)
    lan = User.objects.create(name='Lan', role='nv')
    r = c.patch(f'/api/v1/auth/staff/{chu.id}', {'name': '  Chú   Tư '}, format='json')
    assert r.status_code == 200 and r.json()['name'] == 'Chú Tư'
    assert c.patch(f'/api/v1/auth/staff/{lan.id}', {'name': 'chú tư'}, format='json').json()['code'] == 'duplicate'
    assert c.patch(f'/api/v1/auth/staff/{lan.id}', {'name': '  '}, format='json').json()['code'] == 'invalid'
    assert c.patch(f'/api/v1/auth/staff/{lan.id}', {'name': 'Lan Anh'}, format='json').json()['name'] == 'Lan Anh'
    assert [u['name'] for u in APIClient().get('/api/v1/auth/users').json()] == ['Chú Tư', 'Lan Anh']
    a = AuditLog.objects.filter(action='user_rename').order_by('id').last()
    assert a.before == {'name': 'Lan'} and a.after == {'name': 'Lan Anh'}
    n = APIClient()
    n.force_authenticate(User.objects.get(pk=lan.pk))
    assert n.patch(f'/api/v1/auth/staff/{chu.id}', {'name': 'X'}, format='json').status_code == 403
