"""MH-5 chiết khấu NCC theo kỳ ("đồng ý MH-C5"): luôn x% · mốc tổng tiền · mốc số lượng từng hàng; doanh số theo ngày HĐ, sau CK tổng,
bỏ hàng tặng giá 0, trừ trả NCC xong; chốt kỳ trừ nợ / nhận tiền / nhận hàng; Người nhà cần PIN Chủ; mỗi kỳ một lần; nhân viên không thấy."""
from datetime import date

from cash.models import Cash
from catalog.tests import user
from core.auth import appr_token
from core.models import User
from purchase.ck import per_of
from purchase.models import Adj, CkClose, Pn
from purchase.services import debts
from purchase.tests import KEO_L, ONG_L, draft, shop  # noqa: F401

C = '/api/v1/purchase/cks'


def test_per_of():
    assert per_of('q', 0, date(2026, 11, 1))[:2] == ('2026-Q4', 'Quý 4/2026')
    assert per_of('q', 1, date(2026, 2, 3))[2:] == (date(2025, 10, 1), date(2025, 12, 31))
    assert per_of('m', 1, date(2026, 1, 15))[0] == '2025-12' and per_of('m', 0, date(2026, 2, 10))[3] == date(2026, 2, 28)


def _prev(no, per='q'):  # đưa phiếu về kỳ trước (ngày HĐ)
    Pn.objects.filter(no=no).update(inv_date=per_of(per, 1)[2].isoformat())


def test_ck_ky(shop):  # noqa: F811
    chu, lan, sid = shop
    # PN1 kỳ này: keo 480.000 + ống 2 thùng 1.746.000 (CK 3%) · CK tổng 10% · ống tặng 1 thùng giá 0 (không tính, ghi KM)
    gift = {**ONG_L, 'qty': 1, 'price': 0, 'dV': 0, 'km': 'Ống theo thùng'}
    r = chu.post('/api/v1/purchase/receipts', draft('k1', sid, [KEO_L, ONG_L, gift], dV=10), format='json')
    assert r.status_code == 201, r.data
    assert r.data['pur']['rc'][0]['lines'][2]['km'] == 'Ống theo thùng' and 'km' not in r.data['pur']['rc'][0]['lines'][0]
    tien = {'sid': sid, 'name': 'Thưởng doanh số quý', 'per': 'q', 'kind': 'tien',
            'tiers': [{'at': 10000000, 'v': 2, 'u': '%'}, {'at': 3000000, 'v': 1, 'u': '%'}]}
    assert lan.post(C, tien, format='json').status_code == 403
    nha = user('Cô Hoa', 'nha')
    assert nha.post(C, tien, format='json').status_code == 403  # chỉ Chủ khai
    assert chu.post(C, {**tien, 'name': ' '}, format='json').json()['message'] == 'Gõ tên chương trình'
    assert chu.post(C, {**tien, 'tiers': [{'at': 1, 'v': 0}]}, format='json').status_code == 400
    j = chu.post(C, tien, format='json').json()
    p = j['pur']['ck'][0]
    assert [t['at'] for t in p['tiers']] == [3000000, 10000000]  # tự sắp mốc tăng dần
    base = round((480000 + 2 * 1746000) * 0.9)  # 3.574.800 sau CK tổng; hàng tặng không tính
    assert p['cu']['base'] == base and p['cu']['got']['v'] == 1 and p['cu']['amt'] == round(base / 100) and p['cu']['need'] == 10000000 - base
    sl = {'sid': sid, 'name': 'Ống theo thùng', 'per': 'q', 'kind': 'sl',
          'items': [{'pid': 'ong', 'unit': 'cây', 'tiers': [{'at': 100, 'v': 1.5, 'u': '%'}, {'at': 200, 'v': 300000, 'u': 'đ'}]}]}
    assert chu.post(C, {**sl, 'items': [{'pid': 'ong', 'unit': 'kg', 'tiers': [{'at': 1, 'v': 1}]}]}, format='json').status_code == 400
    j = chu.post(C, sl, format='json').json()
    it = next(x for x in j['pur']['ck'] if x['id'] == j['id'])['cu']['items'][0]
    assert it['qty'] == 120 and it['got']['v'] == 1.5 and it['amt'] == round(2 * 1746000 * 0.9 * 0.015) and it['need'] == 80  # 2 thùng = 120 cây
    # kỳ trước: chốt
    _prev('PN000001')
    s = chu.get('/api/v1/purchase').json()
    assert 'ck' not in lan.get('/api/v1/purchase').json()  # nhân viên ngoài: không có
    pv = next(x for x in s['ck'] if x['name'] == 'Thưởng doanh số quý')
    assert pv['cu']['base'] == 0 and pv['pv']['amt'] == round(base / 100)
    pid, calc = pv['id'], pv['pv']['amt']
    assert chu.post(f'{C}/{pid}/close', {'back': 0, 'amt': calc, 'how': 'no'}, format='json').status_code == 400  # kỳ chưa hết
    assert chu.post(f'{C}/{pid}/close', {'amt': 30000, 'how': 'no'}, format='json').json()['message'] == 'Số khác máy tính: ghi lý do'
    assert nha.post(f'{C}/{pid}/close', {'amt': calc, 'how': 'no'}, format='json').json()['code'] == 'need_approval'
    d0 = debts()[sid]
    hoa, chu_u = User.objects.get(name='Cô Hoa'), User.objects.get(name='Chủ')
    j = nha.post(f'{C}/{pid}/close', {'amt': 30000, 'how': 'no', 'why': 'NCC duyệt tròn', 'appr': appr_token(chu_u, hoa)}, format='json').json()
    a = Adj.objects.get(no=j['ref'])
    assert a.amt == -30000 and 'Chiết khấu NCC' in a.why and debts()[sid] == d0 - 30000
    c = CkClose.objects.get()
    assert (c.calc, c.amt, c.why, c.appr, c.by.name) == (calc, 30000, 'NCC duyệt tròn', {'by': 'Chủ'}, 'Cô Hoa')
    assert next(x for x in j['pur']['ck'] if x['id'] == pid)['done'][0]['amt'] == 30000
    assert chu.post(f'{C}/{pid}/close', {'amt': calc, 'how': 'no'}, format='json').json()['message'].endswith('đã chốt')  # mỗi kỳ một lần
    assert chu.put(f'{C}/{pid}', {**tien, 'per': 'm'}, format='json').status_code == 400  # đã chốt: không đổi kỳ
    # chốt nhận tiền → phiếu thu "Chiết khấu NCC"
    sid2 = next(x for x in j['pur']['ck'] if x['name'] == 'Ống theo thùng')['id']
    j = chu.post(f'{C}/{sid2}/close', {'amt': round(2 * 1746000 * 0.9 * 0.015), 'how': 'tien'}, format='json').json()
    assert [(x.cat, x.amt) for x in Cash.objects.filter(no=j['ref'])] == [('Chiết khấu NCC', round(2 * 1746000 * 0.9 * 0.015))]


def test_ck_doi_moi_ky_va_tra_ncc(shop):  # noqa: F811
    chu, _, sid = shop
    j = chu.post(C, {'sid': sid, 'name': 'CK tháng', 'per': 'm', 'kind': 'fix', 'redo': True, 'pct': 2}, format='json').json()
    p = j['pur']['ck'][0]
    assert p['cu']['amt'] == 0 and not p['cu'].get('miss') and p['pv'].get('miss')  # mức nhập = tháng này; tháng trước chưa có
    k1 = per_of('m', 1)[0]
    assert chu.put(f'{C}/{p["id"]}', {'k': k1, 'pct': 3}, format='json').status_code == 200  # nhập bù mức tháng trước
    chu.post('/api/v1/purchase/receipts', draft('t1', sid, [{**KEO_L, 'qty': 2}]), format='json')
    chu.post('/api/v1/purchase/returns', {'no': 'PN000001', 'qtys': [1], 'how': 'debt', 'why': 'Hàng lỗi'}, format='json')  # trả 480.000 trong kỳ
    _prev('PN000001', 'm')
    x = chu.get('/api/v1/purchase').json()['ck'][0]
    assert x['pv']['base'] == 960000 and x['pv']['amt'] == 28800  # mức riêng tháng trước 3%
    assert x['cu']['base'] == 0  # trả NCC 480.000 trong tháng này, không có phiếu nhập: không âm
    assert chu.put(f'{C}/{p["id"]}', {'off': True}, format='json').json()['pur']['ck'] == []  # ngừng
