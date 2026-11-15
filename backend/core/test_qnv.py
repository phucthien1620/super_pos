"""QNV ("đồng ý QNV-C1…C5", wireframe quyen-nv.html · t131): Chủ tick quyền từng nhân viên → làm thẳng không PIN / được làm việc
trước chỉ Chủ / Người nhà · bỏ tick là lại bị chặn · chỉ Chủ đổi, chỉ mã đã khai, ghi nhật ký · không quyền nào mở vốn."""
from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from catalog.tests import user
from core.models import AuditLog, User
from core.perm import PERMS
from svc.test_dv7 import LK, _new

S = '/api/v1/svc/sc'


def _set(chu, lan, perms):
    uid = lan.get('/api/v1/auth/me').json()['id']
    r = chu.patch(f'/api/v1/auth/staff/{uid}', {'perms': perms}, format='json')
    lan.handler._force_user.refresh_from_db()  # force_authenticate giữ đối tượng cũ
    return r


def test_luu_quyen(shop):  # noqa: F811
    chu, lan = shop
    assert _set(chu, lan, ['chi', 'xx']).status_code == 400  # mã lạ
    assert _set(chu, lan, ['bg_sc', 'chi']).json()['perms'] == ['chi', 'bg_sc']  # theo thứ tự PERMS
    assert lan.get('/api/v1/auth/me').json()['perms'] == ['chi', 'bg_sc']
    a = AuditLog.objects.filter(action='user_update').last()
    assert a.before['perms'] == [] and a.after['perms'] == ['chi', 'bg_sc']
    hoa = user('Cô Hoa', 'nha')
    uid = User.objects.get(name='Lan').id
    assert hoa.patch(f'/api/v1/auth/staff/{uid}', {'perms': list(PERMS)}, format='json').status_code == 403  # chỉ Chủ
    assert chu.patch(f'/api/v1/auth/staff/{uid}', {'role': 'nha'}, format='json').json()['perms'] == []  # lên Người nhà: bỏ danh sách


def test_tick_thi_lam_thang_bo_tick_thi_chan(shop):  # noqa: F811
    chu, lan = shop
    chi = {'kind': 'chi', 'cat': 'Ăn uống', 'amt': 30000}
    assert lan.post('/api/v1/cash', chi, format='json').status_code == 403
    no = _new(lan)
    st = lambda a, **k: lan.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    assert st('bg', cong=1, lk=LK).status_code == 403
    x = lan.post('/api/v1/sales/drivers', {'name': 'Xe anh Tư'}, format='json').json()['id']
    assert lan.put(f'/api/v1/sales/drivers/{x}', {'name': 'X'}, format='json').status_code == 403
    _set(chu, lan, ['chi', 'bg_sc', 'xe_tho', 'hang_moi'])
    assert lan.post('/api/v1/cash', chi, format='json').status_code in (200, 201)
    j = st('bg', cong=120000, lk=LK, amts=[0] * len(LK)).json()['items'][0]
    assert j['st'] == 'bg' and j['cong'] == 120000
    assert lan.put(f'/api/v1/sales/drivers/{x}', {'name': 'Xe anh Tư (mới)'}, format='json').status_code == 200
    r = lan.post('/api/v1/catalog/products', {'id': 'qn1', 'code': 'QN-1', 'name': 'Hàng nhân viên tạo', 'cat': 'son', 'base': 10000,
                                              'units': [{'n': 'cái', 'f': 1}], 'saleUnit': 'cái', 'buyUnit': 'cái'}, format='json')
    assert r.status_code == 201
    from catalog.models import Product
    p = Product.objects.get(pk='qn1')
    assert p.st == 'ban' and p.by == 'Lan'  # bán ngay, Việc cần làm nhắc Chủ điền vốn
    # quyền không mở vốn: danh sách hàng của nhân viên (đủ mọi quyền) vẫn không có trường vốn
    _set(chu, lan, list(PERMS))
    full = lan.get('/api/v1/catalog').json()['products']
    _set(chu, lan, [])
    assert full == lan.get('/api/v1/catalog').json()['products'] and not any('costFix' in pr for pr in full)
    assert lan.post('/api/v1/cash', chi, format='json').status_code == 403
    assert lan.put(f'/api/v1/sales/drivers/{x}', {'name': 'Y'}, format='json').status_code == 403
