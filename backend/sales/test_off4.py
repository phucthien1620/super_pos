"""OFF-1 Đợt 4: việc kèm bán hàng lúc mất kết nối — khách mới, thu nợ, báo giá, cần mua, giao hàng / khách lấy sau.
Gửi lại bao nhiêu lần cũng ghi một lần; khách mới mang số tạm, bill / thu nợ / báo giá gửi sau đổi sang hồ sơ thật."""
from datetime import timedelta

from django.utils import timezone

from cash.models import Cash
from core.models import OffCfg, User
from purchase.models import Board
from quotes.models import Doc
from sales.models import Customer, Invoice, OffSale, Receipt, Ship
from sales.test_offline import U, gui, may  # noqa: F401
from sales.tests import bill, keo, shop, stock  # noqa: F401


def viec(c, key, kind, tam, body, by='Lan', gio=None, **kw):
    uid = body.setdefault('uid', 'u-' + tam)
    d = {'kind': kind, 'uid': uid, 'tam': tam, 'by': User.objects.get(name=by).id, 'at': (gio or timezone.now() - timedelta(hours=1)).isoformat(), 'gen': OffCfg.objects.get().gen, 'body': body, **kw}
    return c.post(U, d, format='json', HTTP_X_OFF_KEY=key)


NC = {'name': 'Chú Ba', 'type': 'than', 'member': False, 'group': 'Lẻ', 'phone': '0912 345 678', 'phones': [{'n': '0912 345 678', 'lb': 'Chính'}], 'limit': 0, 'debt': 0, 'points': 0, 'notes': [],
      'billOpts': {}, 'addrs': []}


def test_khach_moi_roi_bill(may):
    chu, lan, k = may
    for _ in range(3):  # gửi lại không tạo hai hồ sơ
        r = viec(lan, k, 'khach', 'T1-0001', {**NC}).json()
        assert r['st'] == 'xong' and r['kind'] == 'khach' and r['cust']['name'] == 'Chú Ba', r
    cid = r['no']
    assert Customer.objects.filter(name='Chú Ba').count() == 1 and Customer.objects.get(pk=cid).limit == 0
    # bill dùng khách mới (mã = số tạm) → vào hồ sơ thật
    r = gui(lan, k, 'b1', [keo(1, 24000)], 24000, {'cash': 24000}, tam='T1-0002', cid='T1-0001').json()
    assert r['st'] == 'xong' and Invoice.objects.get(uid='b1').customer_id == cid
    # bill bán trước khi khách được tạo (máy khác gửi trước): giữ ở Cần xem, làm lại được sau
    r = gui(lan, k, 'b2', [keo(1, 24000)], 24000, {'cash': 24000}, tam='T1-0003', cid='T1-0009').json()
    assert r['st'] == 'xem' and r['err']['code'] == 'khach_cho'
    # bán ONLINE sau khi có mạng, giỏ còn giữ khách số tạm
    assert chu.post('/api/v1/sales/invoices', bill('n1', [keo(1, 24000)], 24000, {'cash': 24000}, cid='T1-0001'), format='json').json()['no']
    assert Invoice.objects.get(uid='n1').customer_id == cid


def test_khach_moi_trung_sdt(may):
    chu, lan, k = may
    r = viec(lan, k, 'khach', 'T1-0001', {**NC, 'name': 'Tùng mới', 'phone': '0903.000.412', 'phones': [{'n': '0903.000.412', 'lb': 'Chính'}]}).json()
    assert r['st'] == 'co' and r['no'] == 'c1' and r['flags'][0]['k'] == 'khach' and not Customer.objects.filter(name='Tùng mới').exists()
    x = chu.get(U).json()['rows'][0]
    assert x['kind'] == 'khach' and x['who'].startswith('Tùng mới') and x['ref'] == 'c1'
    assert chu.post(f"{U}/{x['id']}", {'a': 'ok'}, format='json').json()['st'] == 'xong'


def test_thu_no(may):
    chu, lan, k = may
    gui(lan, k, 'b1', [keo(2, 48000)], 48000, {'debt': 48000}, tam='T1-0001')  # nợ 48.000
    gio = timezone.now() - timedelta(minutes=30)
    for _ in range(3):
        r = viec(lan, k, 'thu', 'T1-0002', {'cid': 'c1', 'pay': {'cash': 30000}, 'note': 'thu lúc mất mạng'}, gio=gio).json()
        assert r['st'] == 'xong' and r['no'].startswith('PT') and r['cust']['debt'] == 18000, r
    rc = Receipt.objects.get()
    assert rc.at == gio and Cash.objects.get(no=rc.no).at == gio and rc.alloc[0]['amt'] == 30000
    # máy khác cũng thu (khách chỉ còn 18.000): thu được hết, phần dư ghi trả trước + cờ
    r = viec(lan, k, 'thu', 'T1-0003', {'cid': 'c1', 'pay': {'ck': 25000}}).json()
    assert r['st'] == 'co' and r['flags'][0]['k'] == 'thu' and r['cust']['debt'] == -7000, r.get('err')
    r = viec(lan, k, 'thu', 'T1-0004', {'cid': 'c1', 'pay': {'cash': 5000}}).json()  # không còn nợ để gạch: vẫn ghi trả trước
    assert r['st'] == 'co' and r['cust']['debt'] == -12000
    # giảm nợ không được gửi kèm (cần duyệt)
    r = viec(lan, k, 'thu', 'T1-0005', {'cid': 'c1', 'pay': {}, 'disc': 10000}).json()
    assert r['st'] == 'xem'


def test_bao_gia_va_can_mua(may):
    chu, lan, k = may
    viec(lan, k, 'khach', 'T1-0001', {**NC})
    q = {'kind': 'quote', 'cid': 'T1-0001', 'lines': [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 3, 'price': 24000}], 'free': [], 'recv': {'mode': 'pickup'}, 'days': 7, 'pos': True}
    for _ in range(2):
        r = viec(lan, k, 'bg', 'T1-0002', dict(q)).json()
        assert r['st'] == 'xong' and r['no'] == 'BG000001', r
    d = Doc.objects.get()
    assert d.customer.name == 'Chú Ba' and d.by.name == 'Lan'
    x = OffSale.objects.get(tam='T1-0002')
    assert (x.kind, x.ref) == ('bg', 'BG000001')
    # cần mua: nối vào bảng, không ghi đè dòng máy khác vừa thêm
    chu.post('/api/v1/purchase/need/add', {'pid': 'son5', 'vid': '5L', 'qty': 2, 'why': 'sap'}, format='json')
    for _ in range(2):
        r = viec(lan, k, 'mua', 'T1-0003', {'items': [{'pid': 'keo', 'vid': None, 'qty': 12, 'why': 'het', 'note': 'mất mạng'}]}).json()
        assert r['st'] == 'xong', r
    need = Board.objects.get(pk='need').value
    assert sorted(x['pid'] for x in need) == ['keo', 'son5'] and next(x for x in need if x['pid'] == 'keo')['qty'] == 12
    # hàng không có → giữ ở Cần xem, Chủ bỏ được
    r = viec(lan, k, 'mua', 'T1-0004', {'items': [{'pid': 'khong-co', 'vid': None, 'qty': 1}]}).json()
    assert r['st'] == 'xem'
    o = OffSale.objects.get(tam='T1-0004')
    assert chu.post(f'{U}/{o.id}', {'a': 'lai'}, format='json').json()['st'] == 'xem'
    assert chu.post(f'{U}/{o.id}', {'a': 'bo', 'why': 'gõ nhầm'}, format='json').json()['st'] == 'bo'


DL = {'on': True, 'name': 'Anh Tùng', 'phone': '0903000412', 'addr': '12 Lê Lợi', 'note': '', 'fee': 0, 'feeBy': 'Khách', 'cod': True}


def test_giao_hang_va_lay_sau(may):
    chu, lan, k = may
    r = gui(lan, k, 'g1', [keo(1, 24000)], 24000, {'cod': 24000}, tam='T1-0001', delivery=DL).json()
    assert r['st'] == 'xong', r
    assert Ship.objects.filter(inv__uid='g1').exists()
    r = gui(lan, k, 'l1', [keo(1, 24000)], 24000, {'cash': 24000}, tam='T1-0002', lay={'k': 1}).json()
    assert r['st'] == 'xong' and Ship.objects.filter(inv__uid='l1').exists(), r
    assert stock('keo') == 48
    # sửa đơn giao cũ vẫn cần máy chủ
    assert gui(lan, k, 'p1', [keo(1, 24000)], 24000, {'cash': 24000}, tam='T1-0003', pg={'no': 'GH1'}).json()['err']['code'] == 'khong'


def test_sai_loai(may):
    chu, lan, k = may
    assert viec(lan, k, 'xoa', 'T1-0001', {}).json()['code'] == 'invalid'
