"""OFF-1 Đợt 2: gửi bù không mất, không trùng, đúng giờ bán; bill vướng giữ nguyên tiền khách đã trả."""
from datetime import timedelta

import pytest
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient

from books.models import Recon
from cash.models import Cash
from catalog.models import Product, StockDoc, StockMove
from catalog.tests import user
from core.models import OffCfg, User
from core.test_off import on, snap
from sales.models import Customer, CustMove, Invoice, OffSale
from sales.tests import bill, keo, shop, stock  # noqa: F401

U = '/api/v1/off/sales'


@pytest.fixture
def may(shop):  # noqa: F811
    chu, lan = shop
    StockDoc.objects.update(at=timezone.now() - timedelta(days=9))  # tồn đầu kỳ có từ trước các bill thử
    return chu, lan, on(chu)['key']


def gui(c, key, uid, lines, need, pay, tam='T1-0001', gio=None, by='Lan', **kw):
    top = {k: kw.pop(k) for k in ('ma', 'gen', 'prints') if k in kw}
    d = {'uid': uid, 'tam': tam, 'by': User.objects.get(name=by).id, 'at': (gio or timezone.now() - timedelta(hours=2)).isoformat(), 'gen': OffCfg.objects.get().gen,
         'body': bill(uid, lines, need, pay, **kw), **top}
    return c.post(U, d, format='json', HTTP_X_OFF_KEY=key)


def test_mot_bill_mot_hd_dung_gio(may):
    chu, lan, k = may
    t0 = timezone.now()
    gio = t0 - timedelta(days=1, hours=3)
    for _ in range(5):
        r = gui(lan, k, 'a1', [keo(2, 48000)], 48000, {'cash': 20000, 'debt': 28000}, gio=gio)
        assert r.status_code == 201 and (r.json()['no'], r.json()['st'], r.json()['tam']) == ('HD000001', 'xong', 'T1-0001'), r.json()
    inv = Invoice.objects.get()
    assert inv.at == gio and inv.sync_at >= t0 and inv.tam == 'T1-0001' and inv.by.name == 'Lan' and stock('keo') == 48
    assert CustMove.objects.get().at == gio and Cash.objects.get().at == gio and StockDoc.objects.get(no=inv.no).at == gio
    h = lan.get('/api/v1/sales/invoices', {'no': 'T1-0001'}).json()['invoices'][0]
    assert h['no'] == 'HD000001' and h['tam'] == 'T1-0001' and h['gui']
    # máy khác tải phần mới: HĐ mang giờ cũ vẫn tới, tồn cũng vậy
    assert [x['no'] for x in lan.get('/api/v1/sales/invoices', {'since': t0.isoformat()}).json()['invoices']] == ['HD000001']
    from catalog.services import products_since_ids
    assert products_since_ids(t0) == {'keo'}
    # bán thường sau đó: giờ vẫn là bây giờ
    chu.post('/api/v1/sales/invoices', bill('n1', [keo(1, 24000)], 24000, {'cash': 24000}), format='json')
    n = Invoice.objects.get(uid='n1')
    assert n.at >= t0 and n.sync_at is None and n.tam == ''
    assert snap(lan, k).json()['seq'] == 1


def test_tra_loi_bi_mat(may):
    """Máy chủ đã ghi HĐ ở lần bấm Hoàn tất, câu trả lời mất → gửi bù cùng uid: gắn số tạm vào HĐ cũ."""
    chu, lan, k = may
    lan.post('/api/v1/sales/invoices', bill('a1', [keo(1, 24000)], 24000, {'cash': 24000}), format='json')
    r = gui(lan, k, 'a1', [keo(1, 24000)], 24000, {'cash': 24000}).json()
    assert r['no'] == 'HD000001' and r['st'] == 'xong' and Invoice.objects.get().tam == 'T1-0001' and Cash.objects.count() == 1 and stock('keo') == 49


def test_quyen_gui(may):
    chu, lan, k = may
    B = ([keo(1, 24000)], 24000, {'cash': 24000})
    assert gui(lan, 'sai', 'a1', *B).json()['code'] == 'off_gone'
    chu.put('/api/v1/off/cfg', {'on': False}, format='json')
    assert gui(lan, k, 'a1', *B).status_code == 201  # tắt công tắc: bill chờ vẫn gửi được
    chu.delete('/api/v1/off/mays/%d' % chu.get('/api/v1/off/cfg').json()['mays'][0]['id'])
    assert gui(lan, k, 'a2', *B).status_code == 403 and gui(chu, k, 'a2', *B).status_code == 201  # máy đã gỡ: Chủ / Người nhà gửi
    assert lan.get(U).status_code == 403 and lan.post(U + '/1', {'a': 'ok'}, format='json').status_code == 403
    for bad in ({'tam': 'x'}, {'by': 999}):
        d = {'uid': 'z', 'tam': 'T1-0009', 'by': 1, 'at': timezone.now().isoformat(), 'body': bill('z', *B), **bad}
        assert chu.post(U, d, format='json', HTTP_X_OFF_KEY=k).json()['code'] == 'invalid'


def test_vuong_nhe_van_lap(may):
    chu, lan, k = may
    # dưới sàn (Chủ vừa nâng giá), quá hạn mức 100.000, giảm bill quá mức, hàng ngừng bán: lập đúng tiền đã thu, kèm cờ
    Product.objects.filter(pk='keo').update(floor=23500, st='ngung')
    r = gui(lan, k, 'a1', [keo(6, 138000)], 128000, {'debt': 128000}, discount={'type': 'vnd', 'val': 10000}).json()
    assert r['st'] == 'co' and {f['k'] for f in r['flags']} == {'gia', 'no', 'duyet', 'hang'}, r
    assert Invoice.objects.get().total == 128000 and stock('keo') == 44
    # vào bằng mã mà chọn tên Chủ, hoặc người gửi khác người bán: vẫn ghi cờ · Chủ tự bán trong phiên rồi tự gửi: không cờ
    Product.objects.filter(pk='keo').update(st='ban')
    B = ([keo(1, 20000)], 20000, {'cash': 20000})
    assert gui(chu, k, 'a2', *B, by='Chủ').json()['st'] == 'co' and gui(lan, k, 'a3', *B, by='Chủ', ma=False).json()['st'] == 'co'
    assert gui(chu, k, 'a4', *B, by='Chủ', ma=False).json()['st'] == 'xong'
    x = chu.get(U).json()
    assert [y['uid'] for y in x['rows']] == ['a1', 'a2', 'a3'] and x['held'] == {'n': 0, 'sum': 0}
    assert x['rows'][0]['total'] == 128000 and 'cost' not in str(x)
    assert chu.post(f"{U}/{x['rows'][0]['id']}", {'a': 'ok'}, format='json').json()['st'] == 'xong'
    assert chu.post(f"{U}/{x['rows'][0]['id']}", {'a': 'ok'}, format='json').json()['code'] == 'done'


def test_ton_am(may):
    chu, lan, k = may
    r = gui(lan, k, 'a1', [keo(51, 51 * 24000)], 51 * 24000, {'cash': 51 * 24000}).json()
    assert [f['k'] for f in r['flags']] == ['ton'] and '-1' in r['flags'][0]['t']
    assert gui(lan, k, 'a2', [keo(1, 24000)], 24000, {'cash': 24000}).json()['st'] == 'xong'  # đã âm sẵn: không báo lại


@pytest.mark.parametrize('cach', ['tru', 'khongtru'])
def test_da_kiem_kho(may, cach):
    chu, lan, k = may
    gio = timezone.now() - timedelta(hours=1)
    StockDoc.objects.update(at=gio - timedelta(hours=1))
    assert gui(lan, k, 'a0', [keo(1, 24000)], 24000, {'cash': 24000}, gio=gio).json()['st'] == 'xong'  # kiểm trước lúc bán: trừ bình thường
    chu.post('/api/v1/inventory/adjust', {'why': 'Đếm lại', 'lines': [{'pid': 'keo', 'v': 40}]}, format='json')
    r = gui(lan, k, 'a1', [keo(2, 48000)], 48000, {'cash': 48000}, gio=gio).json()
    assert [f['k'] for f in r['flags']] == ['kho'] and stock('keo') == 40
    i = OffSale.objects.get(uid='a1').id
    assert chu.post(f'{U}/{i}', {'a': 'ok'}, format='json').json()['st'] == 'co'  # phần kho phải chọn
    assert chu.post(f'{U}/{i}', {'a': cach}, format='json').json()['st'] == 'xong'
    assert stock('keo') == (38 if cach == 'tru' else 40)


def test_dem_truoc_duyet_sau_van_tru(may):
    """Đợt kiểm đếm trước lúc bán, duyệt sau lúc bán: số đếm còn món này → vẫn trừ."""
    chu, lan, k = may
    a = chu.post('/api/v1/stock/audits', {'sc': {'picks': [['keo', '']]}, 'keys': [['keo', '']], 'who': [User.objects.get(name='Lan').id]}, format='json')
    assert a.status_code in (200, 201), a.json()
    from stock.models import Audit, Turn
    au, me = Audit.objects.get(), User.objects.get(name='Chủ')
    t = Turn.objects.create(audit=au, product_id='keo', by=me, q=45, sys=50)
    doc = StockDoc.objects.create(no='DCX', kind='dc', by=me)
    StockMove.objects.create(doc=doc, product_id='keo', qty=-5)
    Audit.objects.update(st='duyet', adj='DCX', done={'keo|': 'DCX'})
    gio = timezone.now()
    StockDoc.objects.filter(no='DCX').update(at=gio + timedelta(seconds=0))
    StockDoc.objects.exclude(no='DCX').update(at=gio - timedelta(hours=5))
    Turn.objects.filter(pk=t.pk).update(at=gio - timedelta(hours=3))
    assert gui(lan, k, 'a1', [keo(1, 24000)], 24000, {'cash': 24000}, gio=gio - timedelta(hours=1)).json()['st'] == 'xong' and stock('keo') == 44
    Turn.objects.filter(pk=t.pk).update(at=gio)
    assert gui(lan, k, 'a2', [keo(1, 24000)], 24000, {'cash': 24000}, gio=gio - timedelta(hours=1)).json()['flags'][0]['k'] == 'kho' and stock('keo') == 44


def test_khong_lap_duoc_thi_giu(may):
    chu, lan, k = may
    lost = {'pid': 'mat', 'vid': None, 'unit': 'cái', 'qty': 3, 'total': 45000, 'nm': 'Van khoá cũ'}
    r = gui(lan, k, 'a1', [keo(1, 24000), lost], 69000, {'cash': 69000}).json()
    assert r['st'] == 'xem' and r['err']['details']['row'] == 1 and not Invoice.objects.exists() and not Cash.objects.exists() and stock('keo') == 50
    x = chu.get(U).json()
    assert x['held'] == {'n': 1, 'sum': 69000} and x['rows'][0]['lines'][1]['nm'] == 'Van khoá cũ'
    i = x['rows'][0]['id']
    assert chu.post(f'{U}/{i}', {'a': 'lai'}, format='json').json()['st'] == 'xem'
    assert user('Cô Hoa', 'nha').post(f'{U}/{i}', {'a': 'bo', 'why': 'thử thôi'}, format='json').status_code == 403
    y = chu.post(f'{U}/{i}', {'a': 'lai', 'go': [1]}, format='json').json()
    assert y['st'] == 'xong' and y['hd'] == 'HD000001' and Invoice.objects.get().total == 69000 and stock('keo') == 49
    assert gui(lan, k, 'a1', [], 0, {}).json()['no'] == 'HD000001'  # máy gửi lại vẫn đúng HĐ
    assert OffSale.objects.get().body['lines'][1]['pid'] == 'mat'  # nguyên bản còn nguyên


def test_lech_tien_gop_hang_bo(may):
    chu, lan, k = may
    r = gui(lan, k, 'a1', [keo(1, 24000)], 23000, {'cash': 23000}).json()
    assert r['st'] == 'xem' and r['err']['code'] == 'mismatch'
    i = OffSale.objects.get().id
    assert chu.post(f'{U}/{i}', {'a': 'lai', 'tien': True}, format='json').json()['st'] == 'xong'
    v = Invoice.objects.get()
    assert v.total == 23000 and v.info['bot'] == 1000 and Cash.objects.get().amt == 23000
    # hàng đã gộp: gợi ý hàng đích
    Product.objects.filter(pk='keo').update(st='luu', merged={'pid': 'ong', 'k': '', 'no': 'GH1'})
    r = gui(lan, k, 'a2', [keo(1, 24000)], 24000, {'cash': 24000}, tam='T1-0002').json()
    assert r['st'] == 'xem' and r['err']['details']['goi']['pid'] == 'ong' and r['err']['details']['row'] == 0
    j = OffSale.objects.get(uid='a2').id
    z = chu.post(f'{U}/{j}', {'a': 'bo', 'why': 'đã lập tay ở sổ'}, format='json').json()
    assert z['st'] == 'bo' and chu.get(U).json()['rows'] == [] and Invoice.objects.count() == 1


def test_viec_can_may_chu_va_the_he(may):
    chu, lan, k = may
    B = ([keo(1, 24000)], 24000, {'cash': 24000})
    assert gui(lan, k, 'a1', *B, usePoints=True).json()['err']['code'] == 'khong'
    assert gui(lan, k, 'a2', *B, pg={'no': 'x'}).json()['err']['code'] == 'khong'
    assert gui(lan, k, 'a3', *B, gen='cu').json()['err']['code'] == 'gen' and not Invoice.objects.exists()
    assert chu.post(f"{U}/{OffSale.objects.get(uid='a3').id}", {'a': 'lai'}, format='json').json()['st'] == 'xong'


def test_dong_ho_sai_va_ky_da_chot(may):
    chu, lan, k = may
    t0 = timezone.now()
    r = gui(lan, k, 'a1', [keo(1, 24000)], 24000, {'cash': 24000}, gio=t0 + timedelta(days=2)).json()
    assert [f['k'] for f in r['flags']] == ['gio'] and Invoice.objects.get().at < timezone.now()
    me = User.objects.get(name='Chủ')
    ngay = timezone.localdate()
    Recon.objects.create(no='BB1', kind='kh', party='c1', to=ngay - timedelta(days=1), amt=0, who='x', by=me)
    gio = t0 - timedelta(days=2)
    r = gui(lan, k, 'a2', [keo(1, 24000)], 24000, {'debt': 24000}, gio=gio).json()
    assert [f['k'] for f in r['flags']] == ['ky'] and Invoice.objects.get(uid='a2').at == gio and timezone.localdate(CustMove.objects.get(amt__gt=0).at) == ngay
    Recon.objects.create(no='BB2', kind='kh', party='c1', to=ngay, amt=0, who='x', by=me)
    assert gui(lan, k, 'a3', [keo(1, 24000)], 24000, {'debt': 24000}).json()['st'] == 'co'


def test_loi_la_van_giu(may, monkeypatch):
    chu, lan, k = may
    monkeypatch.setattr('sales.offline.sell', lambda *a: 1 / 0)
    r = gui(lan, k, 'a1', [keo(1, 24000)], 24000, {'cash': 24000})
    assert r.status_code == 201 and r.json()['err']['code'] == 'loi' and OffSale.objects.count() == 1
    monkeypatch.undo()
    assert chu.post(f'{U}/{OffSale.objects.get().id}', {'a': 'lai'}, format='json').json()['st'] == 'xong'


def test_khach_da_gop(may):
    chu, lan, k = may
    Customer.objects.create(id='c2', name='Tùng (mới)', type='than', group='Thợ', limit=500000)
    Customer.objects.filter(pk='c1').update(arch=True, merged='c2')
    r = gui(lan, k, 'a1', [keo(1, 24000)], 24000, {'debt': 24000}).json()
    assert [f['k'] for f in r['flags']] == ['khach'] and Invoice.objects.get().customer_id == 'c2'


def _day(p='day', roll=100, rem=()):
    Product.objects.create(id=p, code=p.upper(), name='Dây ' + p, cat_id=Product.objects.get(pk='keo').cat_id, base=10000, units=[{'n': 'm', 'f': 1}], sale_unit='m', buy_unit='m', cut={'roll': roll, 'keep': 1, 'rem': [dict(x) for x in rem]})
    d = StockDoc.objects.create(no='TD-' + p, kind='kk', why='đầu kỳ', by=User.objects.get(name='Chủ'), at=timezone.now() - timedelta(days=9))
    StockMove.objects.create(doc=d, product_id=p, qty=sum((x['len'] for x in rem), 0) + roll)


def _ld(q, cut):
    return {'pid': 'day', 'vid': None, 'unit': 'm', 'qty': q, 'total': q * 10000, 'nm': 'Dây day', 'cut': {'q': q, **cut}}


def test_doan_cat(may):
    """Đoạn dư máy bán tự đặt số (#T…) → máy chủ lấy đoạn ngắn nhất đủ dài; đoạn thật đã đổi → giữ lại, trả cách cắt mới để chọn."""
    chu, lan, k = may
    _day(rem=[{'id': 'D1', 'len': 20}, {'id': 'D2', 'len': 8}])
    r = gui(lan, k, 'a1', [_ld(5, {'mode': 'rem', 'src': '#Tab1'})], 50000, {'cash': 50000}).json()
    assert r['st'] == 'xong' and {x['id']: x['len'] for x in Product.objects.get(pk='day').cut['rem']} == {'D1': 20, 'D2': 3}, r
    r = gui(lan, k, 'a2', [_ld(6, {'mode': 'rem', 'src': 'D2'})], 60000, {'cash': 60000}, tam='T1-0002').json()
    assert r['st'] == 'xem' and r['err']['code'] == 'cut_changed'
    x = chu.get(U).json()['rows'][0]
    assert x['lines'][0]['cut'] == 6 and x['err']['details']['row'] == 0 and x['err']['details']['roll'] == 100 and {'id': 'D1', 'len': 20} in x['err']['details']['rem']
    y = chu.post(f"{U}/{x['id']}", {'a': 'lai', 'cut': {'0': {'mode': 'rem', 'q': 6, 'src': 'D1'}}}, format='json').json()
    assert y['st'] == 'xong' and y['stock'] == [{'pid': 'day', 'vid': None, 'v': 117}]


def test_may_con_bill(may):
    """Nhắc trước khi kiểm kho: máy lần nối cuối còn bill, hoặc lâu chưa nối. Tắt công tắc thanh toán: không nhắc."""
    from core.models import OffMay
    chu, lan, k = may
    OffCfg.objects.update(ban=True)
    OffMay.objects.update(seen=timezone.now(), pend=0)
    assert chu.get(U).json()['lag'] == []
    OffMay.objects.update(pend=2)
    assert [x['pend'] for x in chu.get(U).json()['lag']] == [2]
    OffMay.objects.update(pend=0, seen=timezone.now() - timedelta(hours=1))
    x = chu.get(U).json()
    assert len(x['lag']) == 1 and x['now']
    OffCfg.objects.update(ban=False)
    assert chu.get(U).json()['lag'] == []


def test_lenh_dau_ghi_tre(may, monkeypatch):
    """Lệnh HOÀN TẤT đầu tiên còn đang ghi khi bill gửi bù tới: lượt gửi bù vướng trùng nhưng HĐ đã có → nhận HĐ đó, không giữ lại."""
    from sales import offline
    chu, lan, k = may
    real = offline.sell

    def tre(b, u, rq):
        monkeypatch.setattr(offline, 'sell', real)
        raise RuntimeError('trùng uid')
    lan.post('/api/v1/sales/invoices', bill('a1', [keo(1, 24000)], 24000, {'cash': 24000}), format='json')
    f, n = Invoice.objects.filter, []

    def filt(*a, **kw):
        n.append(kw)
        return Invoice.objects.none() if kw == {'uid': 'a1'} and sum(x == kw for x in n) <= 1 else f(*a, **kw)
    monkeypatch.setattr(offline, 'sell', tre)
    monkeypatch.setattr(offline.Invoice.objects, 'filter', filt, raising=False)
    r = gui(lan, k, 'a1', [keo(1, 24000)], 24000, {'cash': 24000}).json()
    assert r['st'] == 'xong' and r['no'] == 'HD000001'


def test_tra_so_tam(may):
    from books.services import find
    chu, lan, k = may
    gui(lan, k, 'a1', [keo(1, 24000)], 24000, {'cash': 24000})
    assert 'HD000001' in str(find('T1-0001', User.objects.get(name='Lan')))


@pytest.mark.skipif(connection.vendor != 'postgresql', reason='hai lệnh cùng lúc chỉ có nghĩa trên PostgreSQL')
@pytest.mark.django_db(transaction=True)
def test_gui_cung_luc(may):
    """Cùng một bill tới máy chủ 4 lần cùng lúc, lẫn cả lệnh HOÀN TẤT thường; thêm 4 bill khác chen vào: mỗi bill đúng một HĐ, kho trừ một lần."""
    import threading
    chu, lan, k = may
    us, ra = [User.objects.get(name=n) for n in ('Chủ', 'Lan')], []
    g, gen = threading.Barrier(9), OffCfg.objects.get().gen

    def chay(uid, tam, thuong):
        try:
            c = APIClient()
            c.force_authenticate(us[len(tam) % 2])
            b = bill(uid, [keo(1, 24000)], 24000, {'cash': 24000})
            g.wait()
            r = c.post('/api/v1/sales/invoices', b, format='json') if thuong else c.post(
                U, {'uid': uid, 'tam': tam, 'by': us[1].id, 'at': (timezone.now() - timedelta(hours=1)).isoformat(), 'gen': gen, 'body': b}, format='json', HTTP_X_OFF_KEY=k)
            ra.append((uid, r.status_code, r.json().get('no'), r.json().get('st')))
        finally:
            connection.close()
    ts = [threading.Thread(target=chay, args=a) for a in [('x', 'T1-0001', False)] * 4 + [('x', 'T1-0001', True)] + [(f'y{i}', f'T1-000{i + 2}', False) for i in range(4)]]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert len(ra) == 9 and Invoice.objects.count() == 5 and len({x[2] for x in ra if x[2]}) == 5 and stock('keo') == 45, ra
    assert Cash.objects.count() == 5 and OffSale.objects.count() == 5 and not OffSale.objects.filter(inv=None).exists(), ra
    assert all(s != 'xem' for *_, s in ra), ra


def test_in_khi_mat_may_chu(may):
    """OFF-1 Đợt 3 (3E): lần in lúc mất máy chủ gửi kèm bill → in lại sau đó ghi đúng "BẢN IN LẠI lần n"; "In khi có mạng" theo số tạm → đếm theo số HĐ."""
    from printing.models import Job
    chu, lan, k = may
    pr = [{'dev': 'k80', 'title': 'Bill khách T1-0001'}, {'dev': 'k80', 'title': 'Bill khách T1-0001'}, {'dev': 'xx', 'title': 'sai'}]
    for _ in range(3):
        assert gui(lan, k, 'p1', [keo(1, 24000)], 24000, {'cash': 24000}, prints=pr).json()['no'] == 'HD000001'
    assert sorted(Job.objects.filter(ref='HD000001').values_list('n', 'st', 'dev')) == [(1, 'xong', 'k80'), (2, 'xong', 'k80')]
    j = lan.post('/api/v1/print/jobs', {'dev': 'k80', 'title': 'Bill khách T1-0001', 'ref': 'T1-0001', 'html': '<p>BẢN IN LẠI lần ⟦n⟧</p>'}, format='json').json()
    assert j['ref'] == 'HD000001' and j['n'] == 3
    j = lan.post('/api/v1/print/jobs', {'dev': 'k80', 'title': 'x', 'ref': 'T9-0009', 'html': '<p>x</p>'}, format='json').json()
    assert j['ref'] == 'T9-0009' and j['n'] == 1  # số tạm chưa gửi bù: giữ nguyên
    assert gui(lan, k, 'p2', [keo(1, 24000)], 24000, {'cash': 24000}, tam='T1-0002').json()['no'] == 'HD000002'
    assert not Job.objects.filter(ref='HD000002').exists()
