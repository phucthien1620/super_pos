"""SN-1 đợt 1 ("đồng ý" 2026-11-30, wireframe sn-1.html W3–W5): tiền hãng luôn vào sổ (nơi gửi chưa là NCC: chỉ tiền mặt / CK) · NCC sửa miễn / chưa biết ·
ngày bảng kê + số phiếu NCC · sửa tiền hãng = phiếu chênh có lý do · tiền xe kiểu mới (luôn phiếu chi; NCC hoàn → trừ nợ; khách → phí xe thu khách chia theo món) ·
món cũ đổi BH: NCC gửi hàng mới → nhập kho, không nợ, chi phí BH về 0 · NCC trừ tiền → giảm nợ."""
from datetime import timedelta
from decimal import Decimal

from django.utils import timezone

from cash.models import Cash
from catalog.test_hh5 import bill, shop, stock  # noqa: F401 (fixture)
from purchase.models import Adj, Supplier
from purchase.services import debts
from sales.models import Driver
from svc.models import ScItem
from svc.services import doi_cost, xe_due

S = '/api/v1/svc/sc'
BASE = {'name': 'Chị Mai', 'phone': '0912 555 777', 'hen': '2099-01-01'}


def _sc(chu, n):
    no = chu.post(S, {**BASE, 'items': [{'name': f'Máy {i}', 'kind': 'sc', 'tt': 'Cũ'} for i in range(n)]}, format='json').json()['no']
    st = lambda i, a, c=chu, **k: c.post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    for i in range(n):
        st(i, 'kiem'), st(i, 'bg', cong=100000, lk=[]), st(i, 'dong', who='')
    return no, st


def test_tien_hang_vao_so(shop):  # noqa: F811
    chu, _ = shop
    sp = Supplier.objects.create(id='s-hl', name='Hailea SG')
    no, st = _sc(chu, 5)
    st(0, 'gui', to='Thợ lạ chưa hồ sơ')
    r = st(0, 've', kq='sua', scan='q', ck='co', cost=80000, pay='no')
    assert r.status_code == 400 and 'chưa là NCC' in r.json()['message']  # L1: không còn tiền hãng ngoài sổ
    assert st(0, 've', kq='sua', scan='q', ck='co', cost=80000, pay='tm').status_code == 200
    c = Cash.objects.get(no=f'{no}-1')
    assert c.amt == -80000 and c.who == 'Thợ lạ chưa hồ sơ'
    st(1, 'gui', ref=f's:{sp.id}')
    j = st(1, 've', kq='sua', scan='q', ck='khong').json()['items'][1]['ext']
    assert j['cost'] == 0 and 'wait' not in j  # NCC sửa miễn: không nhắc ghi tiền
    st(2, 'gui', ref=f's:{sp.id}')
    assert 'wait' in st(2, 've', kq='sua', scan='q', ck='cb').json()['items'][2]['ext']  # chưa biết → nhắc
    bkd = (timezone.localdate() - timedelta(days=3)).isoformat()
    st(3, 'gui', ref=f's:{sp.id}')
    assert st(3, 've', kq='sua', scan='q', ck='co', cost=Decimal('0'), pay='no').status_code == 400
    e = st(3, 've', kq='sua', scan='q', ck='co', cost=250000, pay='no', bkd=bkd, bkn='BK-1125').json()['items'][3]['ext']
    a = Adj.objects.get(no=e['dc'])
    assert a.d.isoformat() == bkd and 'phiếu NCC BK-1125' in a.why and debts()[sp.id] == 250000
    # W4 sửa tiền hãng: phiếu chênh, có lý do
    assert st(3, 'cost2', cost=220000).status_code == 400
    e = st(3, 'cost2', cost=220000, why='bảng kê ghi 220.000').json()['items'][3]['ext']
    assert e['cost'] == 220000 and e['cl'][-1]['a'] == 250000 and debts()[sp.id] == 220000
    # món trước SN-1 có tiền hãng chưa vào sổ: sửa = ghi cả số mới, phải chọn nơi ghi
    st(4, 'gui', to='Tiệm cũ')
    st(4, 've', kq='sua', scan='q', ck='cb')
    it = ScItem.objects.get(sc__no=no, i=4)
    it.ext = {**it.ext, 'cost': 90000}
    it.ext.pop('wait', None)
    it.save()
    assert st(4, 'cost2', cost=90001, why='nhập lại').status_code == 400  # chưa chọn nơi ghi
    assert st(4, 'cost2', cost=90001, why='nhập lại', pay='ck').status_code == 200
    assert Cash.objects.filter(no=f'{no}-5').get().amt == -90001


def test_tien_xe_kieu_moi(shop):  # noqa: F811
    chu, _ = shop
    sp = Supplier.objects.create(id='s-hl', name='Hailea SG')
    no, st = _sc(chu, 4)
    st(0, 'gui', ref=f's:{sp.id}')
    st(0, 've', kq='sua', scan='q', ck='co', cost=100000, pay='no')  # nợ NCC 100.000
    for i in (1, 2):
        st(i, 'gui', ref=f's:{sp.id}', how='xe')
    c6 = lambda b: chu.post('/api/v1/svc/c6', b, format='json')  # noqa: E731
    lo = [{'no': no, 'i': 1}, {'no': no, 'i': 2}]
    assert c6({'items': lo, 'to': 'ncc'}).status_code == 200
    r = c6({'items': lo, 'to': 've', 'how': 'xe', 'nx': 'Xe Phương Trang', 'nxp': '0909 111 222', 'xa': 30001, 'xby': 'kh', 'nxs': 1})
    assert r.status_code == 200
    its = ScItem.objects.filter(sc__no=no, i__in=(1, 2)).order_by('i')
    assert [it.ext['fx'] for it in its] == [15001, 15000] and xe_due(its[0]) == 15001  # L5: chia theo món
    assert Cash.objects.get(no=f'{no}-2-K2').amt == -30001  # cửa hàng trả trước → phiếu chi
    assert Driver.objects.filter(name='Xe Phương Trang', kind='nx').count() == 1
    st(3, 'gui', ref=f's:{sp.id}', how='xe')
    c6({'items': [{'no': no, 'i': 3}], 'to': 'ncc'})
    r = c6({'items': [{'no': no, 'i': 3}], 'to': 've', 'how': 'xe', 'mvd': 'PT-1', 'xa': 40000, 'xby': 'ncc', 'xpay': 'ck'})
    assert r.status_code == 200 and debts()[sp.id] == 60000 and Cash.objects.get(no=f'{no}-4-N2').acc == 'nh'  # L6: NCC hoàn → trừ nợ
    assert xe_due(ScItem.objects.get(sc__no=no, i=3)) == 0
    # L4: tiền xe dự kiến khách đồng ý (Gửi ra ngoài) là phí thu khách; tiền xe thật cửa hàng chịu không cộng thêm
    no2, st2 = _sc(chu, 1)
    it = ScItem.objects.get(sc__no=no2, i=0)
    it.st = 'kiem'
    it.save()
    st2(0, 'ngoai', ref=f's:{sp.id}', how='xe', xeAmt=50000, xeBy='kh')
    c6({'items': [{'no': no2, 'i': 0}], 'to': 'ncc'})
    c6({'items': [{'no': no2, 'i': 0}], 'to': 've', 'how': 'xe', 'mvd': 'PT-2', 'xa': 45000, 'xby': 'ch'})
    assert xe_due(ScItem.objects.get(sc__no=no2, i=0)) == 50000


def test_mon_cu_doi_bh(shop):  # noqa: F811
    chu, _ = shop
    sp = Supplier.objects.create(id='s-hl', name='Hailea SG')
    hd = chu.post('/api/v1/sales/invoices', {**bill('c2', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'total': 48000}], 48000),
                                             'walk': {'name': 'Chị Mai', 'phone': '0912 555 777'}}, format='json').json()['no']
    no = chu.post(S, {**BASE, 'items': [{'hd': hd, 'hdi': 0, 'kind': 'bh', 'tt': 'Móp'}, {'hd': hd, 'hdi': 0, 'kind': 'bh', 'tt': 'Móp'}]}, format='json').json()['no']
    st = lambda i, a, **k: chu.post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    for i in (0, 1):
        st(i, 'kiem')
        chu.post(f'{S}/{no}/doi', {'i': i}, format='json')
    assert [x['c'] for x in chu.get('/api/v1/svc/doi-cho').json()] == [f'{no}-1', f'{no}-2']
    k0 = stock('keo')
    assert st(0, 'nccd', kq='moi').status_code == 400  # chưa gửi trả NCC
    st(0, 'tncc')
    j = st(0, 'nccd', kq='moi').json()['items'][0]['doi']
    assert j['kq']['k'] == 'moi' and stock('keo') == k0 + 1 and debts().get(sp.id, 0) == 0
    assert doi_cost(ScItem.objects.get(sc__no=no, i=0)) == 0 and st(0, 'nccd', kq='moi').status_code == 400  # một lần
    st(1, 'tncc')
    it = ScItem.objects.get(sc__no=no, i=1)
    c = Decimal(str(it.doi['cost']))
    chu.post('/api/v1/purchase/adjs', {'sid': sp.id, 'amt': 100000, 'why': 'Nợ đầu kỳ', 'dau': True}, format='json')
    assert st(1, 'nccd', kq='tru', sid=sp.id, amt=10000).status_code == 200
    assert debts()[sp.id] == 90000 and doi_cost(ScItem.objects.get(sc__no=no, i=1)) == max(Decimal(0), c - 10000)


def test_dot2_gop_buoc(shop):  # noqa: F811
    """SN-1 đợt 2: Gửi ngay kèm phần gửi đi (ảnh bắt buộc, tiền xe, kiện) · gửi đi thẳng từ chờ đóng gói · nhận về kèm tiền xe về, không cần bước NCC gửi về."""
    from core.models import User
    from svc.models import Sc, ScPhoto
    chu, _ = shop
    sp = Supplier.objects.create(id='s-hl', name='Hailea SG')
    no, st = _sc(chu, 2)
    sh = {'how': 'xe', 'nx': 'Xe A', 'mvd': 'PT-9', 'xa': 30000, 'xby': 'kh', 'kien': 2, 'pk': 'dây nguồn'}
    r = st(0, 'gui', ref=f's:{sp.id}', fx=10000, ship=sh)
    assert r.status_code == 400 and 'ảnh' in r.json()['message']  # ảnh bắt buộc khi gửi đi
    sc, u = Sc.objects.get(no=no), User.objects.get(name='Chủ')
    for i in (0, 1):
        ScPhoto.objects.create(sc=sc, i=i, kind='tt', f='x.jpg', by=u)
    e = st(0, 'gui', ref=f's:{sp.id}', fx=10000, ship=sh).json()['items'][0]['ext']
    assert e['c6'] == 'di' and e['fx'] == 40000 and e['kien'] == 2 and e['mvd'] == 'PT-9' and Cash.objects.get(no=f'{no}-1-K1').amt == -30000
    # nhận về thẳng từ "đang chuyển đi" (không bấm NCC đã nhận / NCC gửi về), kèm tiền xe về cửa hàng chịu
    e = st(0, 've', kq='sua', scan='q', ck='khong', ship={'how': 'xe', 'mvd': 'PV-9', 'xa': 25000, 'xby': 'ch'}).json()['items'][0]['ext']
    assert e['mvd2'] == 'PV-9' and e['fx'] == 40000 and Cash.objects.get(no=f'{no}-1-X2').amt == -25000
    # để sau → chờ đóng gói → gửi đi thẳng (gộp đóng gói)
    st(1, 'gui', ref=f's:{sp.id}', c6='cg')
    r = chu.post('/api/v1/svc/c6', {'items': [{'no': no, 'i': 1}], 'to': 'di', 'how': 'tay', 'kien': 1}, format='json')
    assert r.status_code == 200 and ScItem.objects.get(sc__no=no, i=1).ext['c6'] == 'ncc'
