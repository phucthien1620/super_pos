"""Bước 9 · nhiều máy (NM-1…NM-3): máy đang dùng, bill máy khác (Xem / Nhận, đang thu tiền thì chặn, máy cũ không ghi lại bill đã chuyển),
Gửi bill / hoàn tác / nhận, xin duyệt từ xa (chỉ tới người đang đăng nhập; PIN sai vẫn đếm; mã duyệt dùng được một lần để bán dưới sàn;
bối cảnh vốn chỉ người duyệt)."""
import pytest

from core.models import User
from sales.tests import bill, keo, shop  # noqa: F401 — fixture shop

BILL = {'id': 7, 'no': 3, 'cust': 'c1', 'lines': [{'key': 1, 'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'override': None}], 'tot': 45600}


def sync(c, may, **kw):
    r = c.post('/api/v1/mm/sync', {'may': may, 'quay': {'q1': 'Quầy 1', 'q2': 'Quầy 2', 'dt': 'Điện thoại Chủ'}[may], **kw}, format='json')
    assert r.status_code == 200, r.json()
    return r.json()


def test_bill_dung_chung(shop):  # noqa: F811
    chu, lan = shop
    sync(lan, 'q1'), sync(chu, 'q2')
    assert lan.put('/api/v1/drafts/pos-bills-q1', {'kind': 'pos', 'title': '1 bill', 'data': {'cur': 0, 'bills': [BILL]}}, format='json').status_code == 200
    s = sync(chu, 'q2')
    assert [(x['quay'], x['user'], x['bill']['no']) for x in s['bills']] == [('Quầy 1', 'Lan', 3)] and [u['user'] for u in s['online']] == ['Lan']
    # Lan đang thu tiền bill này → Chủ chưa nhận được
    sync(lan, 'q1', paying=7)
    r = chu.post('/api/v1/mm/grab', {'may': 'q2', 'from': 'q1', 'bid': 7}, format='json')
    assert r.status_code == 409 and 'đang thu tiền' in r.json()['message']
    sync(lan, 'q1', paying=None)
    r = chu.post('/api/v1/mm/grab', {'may': 'q2', 'from': 'q1', 'bid': 7}, format='json')
    assert r.status_code == 200 and r.json()['bill']['no'] == 3
    assert chu.post('/api/v1/mm/grab', {'may': 'q2', 'from': 'q1', 'bid': 7}, format='json').status_code == 409  # nhận lần hai: không còn
    # máy cũ chưa kịp biết, ghi lại giỏ cũ → máy chủ bỏ bill đã chuyển; máy cũ thấy "đã chuyển cho …" rồi báo đã xoá
    lan.put('/api/v1/drafts/pos-bills-q1', {'kind': 'pos', 'title': '1 bill', 'data': {'cur': 0, 'bills': [BILL]}}, format='json')
    assert sync(chu, 'q2')['bills'] == []
    mv = sync(lan, 'q1')['moved']
    assert [(m['bid'], m['to']) for m in mv] == [(7, 'Chủ · Quầy 2')]
    assert sync(lan, 'q1', ack=[mv[0]['id']])['moved'] == []


def test_gui_bill(shop):  # noqa: F811
    chu, lan = shop
    sync(lan, 'q1'), sync(chu, 'q2')
    o = lan.post('/api/v1/mm/send', {'may': 'q1', 'to': 'q2', 'msg': 'khách áo xanh', 'bill': BILL}, format='json').json()
    assert lan.delete(f"/api/v1/mm/send/{o['id']}").status_code == 204  # hoàn tác khi quầy kia chưa mở
    o = lan.post('/api/v1/mm/send', {'may': 'q1', 'to': 'q2', 'msg': 'khách áo xanh', 'bill': BILL}, format='json').json()
    s = sync(chu, 'q2')
    assert [(x['from']['quay'], x['from']['user'], x['msg']) for x in s['orders']] == [('Quầy 1', 'Lan', 'khách áo xanh')]
    assert lan.post(f"/api/v1/mm/take/{o['id']}", {'may': 'q1'}, format='json').status_code == 409  # chỉ máy được gửi tới
    r = chu.post(f"/api/v1/mm/take/{o['id']}", {'may': 'q2'}, format='json').json()
    assert r['bill']['no'] == 3 and r['from'] == 'Quầy 1'
    assert lan.delete(f"/api/v1/mm/send/{o['id']}").status_code == 409  # đã mở: không hoàn tác được


@pytest.mark.django_db(transaction=True)  # như chạy thật: request lỗi không hoàn tác số lần sai PIN
def test_xin_duyet_tu_xa(shop):  # noqa: F811
    chu, lan = shop
    cid = User.objects.get(name='Chủ').id
    sync(lan, 'q1')
    body = {'may': 'q1', 'to': cid, 'kind': 'Giá dưới sàn', 'text': 'Giá 20.000đ/lon thấp hơn giá sàn', 'cid': 'c1', 'group': 'Thợ',
            'line': {'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'v': 20000}, 'bill': 'B3 · 1 dòng'}
    assert lan.post('/api/v1/mm/req', body, format='json').status_code == 400  # Chủ chưa đăng nhập máy nào
    sync(chu, 'dt')
    r = lan.post('/api/v1/mm/req', body, format='json').json()
    assert r['st'] == 'cho' and 'ctx' not in r and 'tok' not in r  # người gửi không nhận bối cảnh (có vốn)
    q = sync(chu, 'dt')['reqs']
    ctx = {x['k']: x for x in q[0]['ctx']}
    assert len(q) == 1 and ctx['Vốn']['c'] == 17300 and ctx['Lãi nếu duyệt']['c'] == 2700 and 'Anh Tùng' in ctx['Khách']['t']
    assert lan.post(f"/api/v1/mm/req/{r['id']}", {'a': 'ok', 'pin': '204816'}, format='json').status_code == 403  # nhân viên không tự duyệt
    bad = chu.post(f"/api/v1/mm/req/{r['id']}", {'a': 'ok', 'pin': '111111', 'may': 'dt'}, format='json')
    assert bad.status_code in (400, 401, 403) and User.objects.get(pk=cid).fails == 1  # PIN sai vẫn được đếm
    ok = chu.post(f"/api/v1/mm/req/{r['id']}", {'a': 'muc', 'val2': 21000, 'pin': '204816', 'may': 'dt'}, format='json').json()
    assert ok['st'] == 'muc' and ok['val2'] == 21000 and ok['by'] == 'Chủ · Điện thoại Chủ' and 'tok' not in ok
    mine = sync(lan, 'q1')['mine'][0]
    assert mine['st'] == 'muc' and mine['tok'] and 'ctx' not in mine
    # mã duyệt dùng được như PIN tại quầy, một lần; T5: ghi mức Chủ chọn (21.000) → giá xin 20.000 không bán được
    assert lan.post('/api/v1/sales/invoices', bill('mm0', [keo(2, 40000, appr=mine['tok'])], 40000, {'cash': 40000}), format='json').status_code == 403
    assert lan.post('/api/v1/sales/invoices', bill('mm1', [keo(2, 42000, appr=mine['tok'])], 42000, {'cash': 42000}), format='json').status_code == 201
    assert lan.post('/api/v1/sales/invoices', bill('mm2', [keo(2, 42000, appr=mine['tok'])], 42000, {'cash': 42000}), format='json').status_code == 403
    # đã xử lý rồi thì không duyệt lại; người gửi huỷ được yêu cầu còn chờ
    assert chu.post(f"/api/v1/mm/req/{r['id']}", {'a': 'ok', 'pin': '204816'}, format='json').status_code == 409
    r2 = lan.post('/api/v1/mm/req', body, format='json').json()
    assert lan.post(f"/api/v1/mm/req/{r2['id']}", {'a': 'huy'}, format='json').json()['st'] == 'huy' and sync(chu, 'dt')['reqs'] == []
