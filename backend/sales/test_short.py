"""BH-1 khách báo giao thiếu ("đồng ý BH-C1"): ghi nhận (giới hạn SL) → giao bù (phiếu giao thứ 2 cùng HĐ, không thu tiền, không trừ kho) ·
hoàn tiền (nhân viên cần mã duyệt; thất lạc: không cộng kho, bắt buộc ai chịu) · không thiếu (bắt buộc lý do) · xử lý một lần."""
from cash.models import Cash
from core.models import User
from sales.models import Ship
from sales.tests import bill, keo, shop, stock  # noqa: F401
from sales.test_ship import DL

B = '/api/v1/sales/shorts'


def test_bao_thieu(shop):  # noqa: F811
    chu, lan = shop
    r0 = lan.post('/api/v1/sales/invoices', bill('s1', [keo(3, 68400)], 98000, {'cash': 98000}, delivery={**DL, 'cod': False}), format='json').json()
    assert 'no' in r0, r0
    hd = r0['no']
    s0 = stock('keo')
    assert 'thiếu tối đa 3' in lan.post(B, {'hd': hd, 'rows': [{'i': 0, 'qty': 4}]}, format='json').json()['message']
    a = lan.post(B, {'hd': hd, 'rows': [{'i': 0, 'qty': 1}], 'note': 'khách gọi 9h'}, format='json').json()
    assert a['st'] == 'kiem' and a['what'] == 'Keo dán ống thiếu 1 lon' and a['val'] == 22800
    assert 'thiếu tối đa 2' in lan.post(B, {'hd': hd, 'rows': [{'i': 0, 'qty': 3}]}, format='json').json()['message']  # đang báo thiếu cũng trừ
    assert [x['id'] for x in lan.get(B).json()] == [a['id']]
    j = lan.post(f'{B}/{a["id"]}', {'how': 'bu'}, format='json').json()
    pg = j['ship']
    s = Ship.objects.get(no=pg)
    assert s.inv.no == hd and s.cod == 0 and s.bu == {'0': 1}
    assert s.addr == '12 Lê Lợi' and Ship.objects.filter(inv__no=hd).count() == 2 and stock('keo') == s0  # cùng HĐ, không trừ kho thêm
    sh = next(x for x in lan.get('/api/v1/sales/ships').json()['ships'] if x['no'] == pg)
    assert sh['n'] == 1 and sh['lines'][0]['qty'] == 1 and sh['need'] == 0 and 'giao bù' in sh['src']
    assert lan.post(f'{B}/{a["id"]}', {'how': 'khong', 'why': 'x'}, format='json').status_code == 400  # xử lý một lần
    # hoàn tiền: nhân viên cần mã duyệt; thất lạc bắt buộc ai chịu, không cộng kho
    b = lan.post(B, {'hd': hd, 'rows': [{'i': 0, 'qty': 1}]}, format='json').json()
    assert lan.post(f'{B}/{b["id"]}', {'how': 'tra', 'back': 'mat'}, format='json').json()['message'] == 'Thất lạc: ghi ai chịu'
    assert lan.post(f'{B}/{b["id"]}', {'how': 'tra', 'back': 'mat', 'who': 'Hùng'}, format='json').status_code == 403
    boss = User.objects.get(name='Chủ').id
    tok = lan.post('/api/v1/auth/approve', {'user': boss, 'pin': '204816', 'why': 'Hoàn tiền giao thiếu'}, format='json').json()['tok']
    j = lan.post(f'{B}/{b["id"]}', {'how': 'tra', 'back': 'mat', 'who': 'Hùng', 'pay': 'Tiền mặt', 'appr': tok}, format='json').json()
    assert j['short']['st'] == 'tra' and 'thất lạc: Hùng chịu' in j['short']['end'] and stock('keo') == s0
    assert sum(c.amt for c in Cash.objects.filter(no=j['no'])) == -22800
    c = chu.post(B, {'hd': hd, 'rows': [{'i': 0, 'qty': 1}]}, format='json').json()
    j = chu.post(f'{B}/{c["id"]}', {'how': 'tra', 'back': 'kho', 'pay': 'Tiền mặt'}, format='json').json()  # Chủ tự làm: không cần mã
    assert j['short']['st'] == 'tra' and stock('keo') == s0 + 1  # hàng còn ở cửa hàng: cộng lại kho
    assert 'thiếu tối đa 1' in chu.post(B, {'hd': hd, 'rows': [{'i': 0, 'qty': 2}]}, format='json').json()['message']  # 2 đã trả; giao bù không trừ
    # không thiếu: bắt buộc lý do (HĐ khác)
    h2 = lan.post('/api/v1/sales/invoices', bill('s2', [keo(1, 22800)], 22000, {'cash': 22000}), format='json').json()['no']
    d = lan.post(B, {'hd': h2, 'rows': [{'i': 0, 'qty': 1}]}, format='json').json()
    assert lan.post(f'{B}/{d["id"]}', {'how': 'khong'}, format='json').status_code == 400
    assert lan.post(f'{B}/{d["id"]}', {'how': 'khong', 'why': 'khách tìm thấy'}, format='json').json()['short']['end'] == 'không thiếu: khách tìm thấy'
