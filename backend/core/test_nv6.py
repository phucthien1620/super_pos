"""NV-6 ("đồng ý" 2026-11-28): người làm không dùng máy — Chủ thêm không PIN; không đăng nhập được; vẫn chọn được làm người làm (sales/partners)."""
from sales.tests import shop  # noqa: F401


def test_nv6_nguoi_lam_khong_dang_nhap(shop):  # noqa: F811
    chu, lan = shop
    assert chu.post('/api/v1/auth/staff', {'name': 'Tuấn giao', 'role': 'nha', 'nl': True}, format='json').status_code == 400
    assert lan.post('/api/v1/auth/staff', {'name': 'Tuấn giao', 'role': 'nv', 'nl': True}, format='json').status_code == 403
    r = chu.post('/api/v1/auth/staff', {'name': 'Tuấn giao', 'role': 'nv', 'nl': True}, format='json')
    assert r.status_code == 201 and r.data['pin'] is None and r.data['user']['nl'] is True
    uid = r.data['user']['id']
    assert next(x for x in chu.get('/api/v1/auth/users').json() if x['id'] == uid)['nl'] is True
    assert any(x['name'] == 'Tuấn giao' for x in lan.get('/api/v1/sales/partners').json()['users'])
    # NV-6b: người đang dùng → không đăng nhập (không tự làm với chính mình)
    lid = next(x['id'] for x in chu.get('/api/v1/auth/staff').json() if x['name'] == 'Lan')
    me_id = next(x['id'] for x in chu.get('/api/v1/auth/staff').json() if x['role'] == 'chu')
    assert chu.patch(f'/api/v1/auth/staff/{me_id}', {'nl': True}, format='json').status_code == 400
    r = chu.patch(f'/api/v1/auth/staff/{lid}', {'nl': True}, format='json')
    assert r.status_code == 200 and r.json()['nl'] is True and r.json()['role'] == 'nv'
    r = chu.post('/api/v1/auth/pin', {'user': uid, 'pin': '000000'}, format='json')
    assert r.status_code == 401 and 'không đăng nhập' in r.json()['message']  # cuối test: lỗi ở lệnh không giao dịch làm hỏng giao dịch test
