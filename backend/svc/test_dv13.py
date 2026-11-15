"""DV-13 ("đồng ý DV-13" 2026-11-14, wireframe dv-13.html · t149): món bảo hành có bước đề nghị linh kiện → Chủ quyết miễn / tính tiền từng dòng
(Người nhà cần PIN Chủ, nhân viên bị chặn) · tất cả miễn → Đang sửa, có tính tiền → Chờ khách duyệt (đồng ý / từ chối) · sửa đơn giá ghi nhật ký ·
nhân viên không thấy giá / miễn – tính tiền · trả món: linh kiện miễn trừ kho, vốn vào chi phí bảo hành (Báo cáo › Dịch vụ)."""
from catalog.models import StockDoc
from catalog.test_hh5 import P, bill, shop, stock  # noqa: F401 (fixture)
from catalog.tests import KEO
from core.auth import appr_token
from core.models import User
from svc.models import ScItem, ScLog

S = '/api/v1/svc/sc'
LK = [{'pid': 'keo', 'unit': 'lon', 'q': 1}, {'pid': 'ong', 'vid': '21-1.6', 'unit': 'cây', 'q': 2}]
H = {'name': 'Chú Tám', 'phone': '0912 888 111', 'hen': '2099-01-01'}


def _bh(chu, lan, uid):
    chu.put(f'{P}/keo', {**KEO, 'warranty': '6 tháng', 'warrantyOwn': True}, format='json')
    b = bill(uid, [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000}], 24000)
    hd = chu.post('/api/v1/sales/invoices', {**b, 'walk': {'name': H['name'], 'phone': H['phone']}}, format='json').json()['no']
    no = lan.post(S, {**H, 'items': [{'hd': hd, 'hdi': 0, 'kind': 'bh', 'tt': 'Rỉ nước', 'loi': 'rỉ'}]}, format='json').json()['no']
    lan.post(f'{S}/{no}/step', {'i': 0, 'a': 'kiem'}, format='json')
    return no


def test_bh_mien_tru_kho(shop):  # noqa: F811
    chu, lan = shop
    no = _bh(chu, lan, 'd13a')
    st = lambda c, a, **k: c.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    j = st(lan, 'de', lk=LK, loi='cháy cuộn dây').json()['items'][0]
    assert j['st'] == 'cho' and j['de']['by'] == 'Lan'  # C1 nhân viên đề nghị cho món bảo hành
    mien = [{**x, 'm': 'mien'} for x in LK]
    assert st(lan, 'bhd', lk=mien).status_code == 403
    from rest_framework.test import APIClient
    hoa = User.objects.create(name='Cô Hoa', role='nha')
    c = APIClient()
    c.force_authenticate(hoa)
    assert st(c, 'bhd', lk=mien).status_code == 403  # Người nhà cần PIN Chủ
    j = st(c, 'bhd', lk=mien, appr=appr_token(User.objects.get(role='chu'), hoa)).json()['items'][0]
    assert j['st'] == 'xl' and all(x['m'] == 'mien' for x in j['lk'])
    assert 'miễn 2 · tính tiền 0' in ScLog.objects.filter(sc__no=no, ev='bhd').get().txt
    k0, o0 = stock('keo'), stock('ong', '21-1.6')
    st(chu, 'xong')
    r = chu.post(f'{S}/{no}/tra', {'items': [0], 'scans': {'0': 'q'}, 'recv': {'k': 'co', 'scan': no}}, format='json')
    assert r.status_code == 200 and r.json()['items'][0]['st'] == 'tra'  # tất cả miễn: trả không qua HĐ
    assert stock('keo') == k0 - 1 and stock('ong', '21-1.6') == o0 - 2 and StockDoc.objects.get(no=f'{no}-1-LB').kind == 'lb'  # C4 trừ kho
    cv = sum(x['cv'] for x in ScItem.objects.get(sc__no=no).lk)
    assert cv > 0 and chu.get('/api/v1/reports/svc').json()['c1']['bh'] >= cv  # chi phí bảo hành theo vốn


def test_bh_tinh_tien_sua_gia(shop):  # noqa: F811
    chu, lan = shop
    no = _bh(chu, lan, 'd13b')
    st = lambda c, a, **k: c.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    lk = [{**LK[0], 'm': 'tinh', 'gia': 20000, 'g0': 24000}, {**LK[1], 'm': 'mien'}]
    j = st(chu, 'bhd', lk=lk).json()['items'][0]  # Chủ duyệt thẳng từ Kiểm tra
    assert j['st'] == 'bg' and j['lk'][0]['gia'] == 20000 and j['lk'][0]['m'] == 'tinh'
    assert 'keo' in str(j['lk']) and 'Keo dán ống 24.000 → 20.000' in ScLog.objects.filter(sc__no=no, ev='bhd').get().txt  # C3 nhật ký giá cũ → mới
    v = next(x for x in lan.get(S).json() if x['no'] == no)['items'][0]['lk'][0]
    assert 'gia' not in v and 'm' not in v and 'g0' not in v  # C5 nhân viên không thấy giá / miễn – tính tiền
    j = st(chu, 'tu', how='Gọi điện').json()['items'][0]  # khách từ chối phần tính tiền → chỉ thay linh kiện miễn
    assert j['st'] == 'xl' and [x['pid'] for x in j['lk']] == ['ong']
    st(chu, 'xong')
    assert chu.post(f'{S}/{no}/tra', {'items': [0], 'scans': {'0': 'q'}, 'recv': {'k': 'co', 'scan': no}}, format='json').status_code == 200
    no2 = _bh(chu, lan, 'd13c')
    st2 = lambda a, **k: chu.post(f'{S}/{no2}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st2('bhd', lk=lk)
    assert st2('dong', how='Tại quầy').json()['items'][0]['st'] == 'xl'
    st2('xong')
    r = chu.post(f'{S}/{no2}/tra', {'items': [0], 'scans': {'0': 'q'}, 'recv': {'k': 'co', 'scan': no2}}, format='json')
    assert 'lập HĐ ở POS' in r.json()['message']  # có dòng tính tiền: trả qua HĐ
    # sửa chữa: báo giá sửa đơn giá cũng ghi nhật ký
    no3 = lan.post(S, {**H, 'items': [{'name': 'Máy bơm', 'kind': 'sc', 'tt': 'Kêu', 'loi': 'x'}]}, format='json').json()['no']
    lan.post(f'{S}/{no3}/step', {'i': 0, 'a': 'kiem'}, format='json')
    r = chu.post(f'{S}/{no3}/step', {'i': 0, 'a': 'bg', 'cong': 50000, 'lk': [{**LK[0], 'gia': 30000, 'g0': 24000}], 'amts': [30000]}, format='json').json()
    assert r['items'][0]['lk'][0]['gia'] == 30000 and '24.000 → 30.000' in ScLog.objects.filter(sc__no=no3, ev='bg').get().txt
