"""DV-C1 ("đồng ý DV-C1"): hạn bảo hành chốt vào dòng HĐ lúc bán · tra BH theo SĐT khách lẻ / số HĐ · tiếp nhận (bắt tên + SĐT + tình trạng,
đổi loại cần PIN, hàng nơi khác không Bảo hành) · các bước · trả khách bắt đối chiếu, món có tiền chỉ qua HĐ (HĐ đóng món, trừ kho linh kiện)."""
from datetime import date

from catalog.models import Product
from catalog.test_hh5 import P, bill, shop, stock  # noqa: F401 (fixture)
from catalog.tests import KEO
from core.models import User
from sales.models import InvoiceLine
from svc.models import ScItem, ScLog
from svc.services import war_end

S = '/api/v1/svc/sc'


def test_war_end():
    assert war_end('12 tháng', date(2026, 1, 31)) == date(2027, 1, 31)
    assert war_end('1 tháng', date(2026, 1, 31)) == date(2026, 2, 28)  # tháng đích thiếu ngày → cuối tháng
    assert war_end('7 ngày', date(2026, 12, 28)) == date(2027, 1, 4)
    assert war_end('Không', date(2026, 1, 1)) is None


def test_sua_chua_bao_hanh(shop):  # noqa: F811
    chu, lan = shop
    chu.put(f'{P}/keo', {**KEO, 'warranty': '6 tháng', 'warrantyOwn': True}, format='json')
    b = {**bill('dv1', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000}], 24000), 'walk': {'name': 'Chị Mai', 'phone': '0912 555 777'}}
    hd = chu.post('/api/v1/sales/invoices', b, format='json').json()['no']
    assert InvoiceLine.objects.get(inv__no=hd).wty == '6 tháng'  # chốt lúc bán
    Product.objects.filter(pk='keo').update(warranty='Không')  # đổi cấu hình hàng sau đó: HĐ cũ không đổi
    r = lan.get('/api/v1/svc/look', {'q': '0912555777'}).json()  # khách lẻ: SĐT gõ liền vẫn ra
    assert [(x['hd'], x['wty'], x['ok']) for x in r] == [(hd, '6 tháng', True)]
    assert lan.get('/api/v1/svc/look', {'q': hd}).json()[0]['who'] == 'Chị Mai'
    it = {'hd': hd, 'hdi': 0, 'kind': 'bh', 'loi': 'Hở nắp', 'tt': 'Lon móp nhẹ', 'pk': 'Nắp'}
    assert 'tên + SĐT' in lan.post(S, {'items': [it], 'hen': '2099-01-01'}, format='json').json()['message']
    base = {'name': 'Chị Mai', 'phone': '0912 555 777', 'hen': '2099-01-01'}
    assert 'tình trạng' in lan.post(S, {**base, 'items': [{**it, 'tt': ''}]}, format='json').json()['message']
    assert 'WAR-07' in lan.post(S, {**base, 'items': [{'name': 'Quạt mua nơi khác', 'kind': 'bh', 'tt': 'Gãy cánh'}]}, format='json').json()['message']
    r = lan.post(S, {**base, 'items': [{**it, 'kind': 'sc'}]}, format='json')  # khác gợi ý (còn hạn → BH): cần PIN
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'
    boss = User.objects.get(name='Chủ')
    tok = lan.post('/api/v1/auth/approve', {'user': boss.id, 'pin': '204816', 'why': 'Đổi loại'}, format='json').json()['tok']
    free = {'name': 'Quạt Senko mua nơi khác', 'kind': 'sc', 'tt': 'Gãy cánh'}
    s = lan.post(S, {**base, 'appr': tok, 'items': [{**it, 'kind': 'sc'}, free]}, format='json').json()
    no = s['no']
    assert no.startswith('SC') and [x['kind'] for x in s['items']] == ['sc', 'sc'] and s['rule'] == [30, 90, 15]
    assert ScLog.objects.filter(sc__no=no, ev='loai', txt__contains='duyệt Chủ').count() == 1
    st = lambda i, a, **k: (chu if a == 'bg' else lan).post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    assert st(0, 'xong').status_code == 400  # chưa tới bước
    st(0, 'kiem')
    st(0, 'bg', cong=120000, lk=[{'pid': 'keo', 'unit': 'lon', 'q': 1}], amts=[24000])
    st(0, 'dong', who='')
    assert st(0, 'xong').json()['items'][0]['st'] == 'xong'
    st(1, 'kiem')
    assert st(1, 'kh').json()['items'][1]['st'] == 'kh'
    # món có tiền chỉ trả qua HĐ; món không tiền: bắt đối chiếu
    assert 'lập HĐ ở POS' in lan.post(f'{S}/{no}/tra', {'items': [0], 'scans': {'0': 'q'}}, format='json').json()['message']
    assert 'chưa đối chiếu' in lan.post(f'{S}/{no}/tra', {'items': [1], 'scans': {}}, format='json').json()['message']
    CO = {'k': 'co', 'scan': no}  # DV-3C3 người nhận: có phiếu
    assert lan.post(f'{S}/{no}/tra', {'items': [1], 'scans': {'1': 'tem rách'}, 'recv': CO}, format='json').json()['items'][1]['st'] == 'tra'
    k0 = stock('keo')
    ln = {'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000}
    h2 = {**bill('dv1b', [ln], 24000), 'sc': {'no': no, 'items': [0], 'scans': {'0': 'q'}, 'recv': CO}}
    inv = chu.post('/api/v1/sales/invoices', h2, format='json').json()['no']
    x = ScItem.objects.get(sc__no=no, i=0)
    assert x.st == 'tra' and x.inv == inv and stock('keo') == k0 - 1  # HĐ đóng món, linh kiện trừ kho qua HĐ
    assert ScLog.objects.filter(sc__no=no, ev='tra', txt__contains='quét tem').exists()
    assert chu.post('/api/v1/sales/invoices', {**h2, 'uid': 'dv1c'}, format='json').status_code == 400  # trả lần hai: chặn, HĐ không lập
    assert [s['no'] for s in lan.get(S, {'q': '0912 555'}).json()] == [no]
