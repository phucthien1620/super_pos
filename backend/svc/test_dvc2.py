"""DV-C2 ("đồng ý DV-C2C1…C6", wireframe sua-chua-c2.html): quy định giữ hàng ở Mẫu in › Dịch vụ (phiếu mới lấy số mới) · gửi hãng / thợ ngoài →
nhận về (tiền chỉ Chủ / Người nhà thấy, thợ ngoài vào sổ công) · đổi mới (PIN, phiếu xuất Đổi bảo hành vào thẻ kho, BH tính tiếp) ·
liên hệ chỉ ghi thêm · khách bỏ (căn cứ + PIN Chủ) → nhập kho thu hồi (vốn 0) / huỷ · kiểm kệ."""
from datetime import timedelta

from django.utils import timezone

from catalog.models import Product, StockDoc
from catalog.test_hh5 import P, bill, shop, stock  # noqa: F401 (fixture)
from catalog.tests import KEO
from core.auth import appr_token
from core.models import User
from sales.models import Driver, Work
from svc.models import ScItem, ScLog

S, SP = '/api/v1/svc/sc', '/api/v1/catalog/settings/svcPrint'
BASE = {'name': 'Chị Mai', 'phone': '0912 555 777', 'hen': '2099-01-01'}


def test_quy_dinh_va_gui_hang(shop):  # noqa: F811
    chu, lan = shop
    v = {'war': 'BH 30 ngày', 'ck': 0, 'how': 'mien', 'kh': False, 'bh': 0}
    assert chu.put(SP, {**v, 'rule': [30, 0, 15]}, format='json').status_code == 400 and chu.put(SP, {**v, 'ask': 0}, format='json').status_code == 400
    assert chu.put(SP, {**v, 'rule': [20, 60, 10], 'ask': 5}, format='json').json()['rule'] == [20, 60, 10]
    its = [{'name': 'Máy khoan', 'kind': 'sc', 'tt': 'Trầy'}, {'name': 'Quạt', 'kind': 'sc', 'tt': 'Cũ'}]
    no = lan.post(S, {**BASE, 'items': its}, format='json').json()['no']
    assert lan.get(S, {'q': no}).json()[0]['rule'] == [20, 60, 10]  # phiếu mới lấy số mới (lưu vào phiếu)
    st = lambda i, a, c=lan, **k: (chu if a == 'bg' else c).post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    tho = Driver.objects.create(name='Thợ Tư', kind='th')
    assert lan.get('/api/v1/svc/ext').status_code == 403  # NV-5 Q4: nhân viên không thấy nơi gửi
    assert chu.get('/api/v1/svc/ext').json()['dt'] == [{'id': f'x:{tho.id}', 'name': 'Thợ Tư'}]
    st(0, 'kiem')
    assert st(0, 'gui', to='Thợ Tư').status_code == 403  # NV-5 Q4: nhân viên không gửi ngoài
    assert st(0, 'gui', chu, to='Thợ Tư').status_code == 400  # Sửa chữa: chỉ gửi sau khi khách đồng ý
    st(0, 'bg', cong=200000, lk=[])
    st(0, 'dong', who='')
    assert 'nơi gửi' in st(0, 'gui', chu).json()['message']
    j = st(0, 'gui', chu, ref=f'x:{tho.id}', how='xe', xe='Xe Phương Trang', note='gấp').json()
    assert j['items'][0]['st'] == 'hang' and j['items'][0]['ext']['to'] == 'Thợ Tư'
    assert 'Quét tem' in st(0, 've', chu, kq='sua').json()['message']
    assert st(0, 've', kq='sua', scan='q').status_code == 403  # NV-5 Q4: nhân viên không nhận về
    st(0, 've', chu, kq='sua', scan='q')
    assert not Work.objects.exists()
    # Chủ nhận về món 1 gửi đối tác: tiền vào sổ công (không HĐ), nhân viên không thấy tiền
    st(1, 'kiem', chu)
    st(1, 'bg', chu, cong=100000, lk=[])
    st(1, 'dong', chu, who='')
    st(1, 'gui', chu, ref=f'x:{tho.id}')
    j = st(1, 've', chu, kq='kh', scan='tem rách', cost=80000).json()
    assert j['items'][1]['st'] == 'kh' and j['items'][1]['ext']['cost'] == 80000
    w = Work.objects.get()
    assert w.inv is None and w.ref == f'{no}-2' and w.pay == 80000 and w.who == f'x:{tho.id}'
    assert any(r['no'] == f'{no}-2' and r['pay'] == 80000 for r in chu.get('/api/v1/sales/work').json()['rows'])
    assert 'cost' not in lan.get(S, {'q': no}).json()[0]['items'][1]['ext']
    assert 'gõ tay: tem rách' in ScLog.objects.filter(sc__no=no, ev='ve', i=1).get().txt


def test_doi_moi(shop):  # noqa: F811
    chu, lan = shop
    chu.put(f'{P}/keo', {**KEO, 'warranty': '6 tháng', 'warrantyOwn': True}, format='json')
    hd = chu.post('/api/v1/sales/invoices', {**bill('c2', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 1, 'total': 24000}], 24000),
                                              'walk': {'name': 'Chị Mai', 'phone': '0912 555 777'}}, format='json').json()['no']
    s = lan.post(S, {**BASE, 'items': [{'hd': hd, 'hdi': 0, 'kind': 'bh', 'tt': 'Móp'}]}, format='json').json()
    no, k0 = s['no'], stock('keo')
    lan.post(f'{S}/{no}/step', {'i': 0, 'a': 'kiem'}, format='json')
    r = lan.post(f'{S}/{no}/doi', {'i': 0}, format='json')
    assert r.status_code == 403 and r.json()['code'] == 'need_approval'  # nhân viên: PIN
    tok = appr_token(User.objects.get(name='Chủ'), User.objects.get(name='Lan'))
    j = lan.post(f'{S}/{no}/doi', {'i': 0, 'appr': tok}, format='json').json()
    it = j['items'][0]
    assert it['st'] == 'xong' and it['doi']['pid'] == 'keo' and it['doi']['old'] == 'ncc' and 'cost' not in it['doi']
    end = (timezone.localdate().replace(day=1) + timedelta(days=200)).isoformat()[:4]
    assert it['doi']['end'][:4] in (end, str(timezone.localdate().year))  # tính tiếp hạn HĐ cũ (6 tháng)
    assert stock('keo') == k0 - 1
    doc = StockDoc.objects.get(no=it['doi']['doc'])
    assert doc.kind == 'xb' and doc.moves.get().cost == 17300
    c = chu.get('/api/v1/stock/card', {'pid': 'keo'}).json()
    assert c['rows'][-1]['k'] == 'Đổi bảo hành'
    assert chu.get(S, {'q': no}).json()[0]['items'][0]['doi']['cost'] == 17300  # chi phí BH = vốn món thay
    assert lan.post(f'{S}/{no}/step', {'i': 0, 'a': 'tncc'}, format='json').status_code == 403  # chỉ Chủ / Người nhà
    assert chu.post(f'{S}/{no}/step', {'i': 0, 'a': 'tncc'}, format='json').json()['items'][0]['doi']['ncc']
    assert 'Lan' in ScLog.objects.filter(sc__no=no, ev='doi').first().by.name and 'Chủ duyệt PIN' in ScLog.objects.filter(sc__no=no, ev='doi').first().txt


def test_lien_he_khach_bo_kiem_ke(shop):  # noqa: F811
    chu, lan = shop
    its = [{'name': f'Quạt {k}', 'kind': 'sc', 'tt': 'Cũ', 'ke': f'K{k}'} for k in range(3)]
    no = lan.post(S, {**BASE, 'items': its}, format='json').json()['no']
    for i in range(3):
        lan.post(f'{S}/{no}/step', {'i': i, 'a': 'kiem'}, format='json')
        lan.post(f'{S}/{no}/step', {'i': i, 'a': 'kh'}, format='json')
    tok = lambda: appr_token(User.objects.get(name='Chủ'), User.objects.get(name='Chủ'))  # noqa: E731
    # chưa căn cứ → chặn; PIN Chủ bắt buộc kể cả Chủ đang đăng nhập
    assert 'Chưa có căn cứ' in chu.post(f'{S}/{no}/bo', {'i': 0, 'appr': tok()}, format='json').json()['message']
    assert lan.post(f'{S}/{no}/lh', {'how': 'goi', 'r': 'x'}, format='json').status_code == 400
    lan.post(f'{S}/{no}/lh', {'how': 'goi', 'r': 'kbm'}, format='json')
    lan.post(f'{S}/{no}/lh', {'how': 'zalo', 'phone': '0905222333', 'r': 'bo', 'note': 'không lấy nữa'}, format='json')
    assert ScLog.objects.filter(sc__no=no, ev__in=('lh', 'lhbo')).count() == 2
    assert chu.post(f'{S}/{no}/bo', {'i': 0}, format='json').json()['code'] == 'need_approval'
    nha = appr_token(User.objects.get(name='Chủ'), User.objects.get(name='Lan'))
    assert chu.post(f'{S}/{no}/bo', {'i': 0, 'appr': nha}, format='json').json()['code'] == 'need_approval'  # mã ký cho người khác
    j = lan.post(f'{S}/{no}/bo', {'i': 0, 'appr': nha}, format='json').json()  # nhân viên + PIN Chủ
    assert j['items'][0]['st'] == 'bo' and 'Khách xác nhận bỏ' in j['items'][0]['bo']['why']
    chu.post(f'{S}/{no}/bo', {'i': 1, 'appr': tok()}, format='json')
    # phiếu khác: quá hạn giữ hàng (báo xong + 90 + 15) cũng là căn cứ
    n2 = lan.post(S, {**BASE, 'items': its[:1]}, format='json').json()['no']
    for a in ('kiem', 'kh'):
        lan.post(f'{S}/{n2}/step', {'i': 0, 'a': a}, format='json')
    ScItem.objects.filter(sc__no=n2).update(st_at=timezone.now() - timedelta(days=105))
    assert 'Chưa có căn cứ' in chu.post(f'{S}/{n2}/bo', {'i': 0, 'appr': tok()}, format='json').json()['message']
    ScItem.objects.filter(sc__no=n2).update(st_at=timezone.now() - timedelta(days=106))
    assert 'quá hạn giữ hàng' in chu.post(f'{S}/{n2}/bo', {'i': 0, 'appr': tok()}, format='json').json()['items'][0]['bo']['why']
    # xử lý: Chủ
    assert lan.post(f'{S}/{no}/xl', {'i': 0, 'x': 'huy'}, format='json').status_code == 403
    assert 'tên' in chu.post(f'{S}/{no}/xl', {'i': 0, 'x': 'kho', 'cat': 'son'}, format='json').json()['message']
    j = chu.post(f'{S}/{no}/xl', {'i': 0, 'x': 'kho', 'name': 'Motor quạt thu hồi', 'cat': 'son', 'price': 50000}, format='json').json()
    b = j['items'][0]['bo']
    p = Product.objects.get(pk=b['pid'])
    assert j['items'][0]['st'] == 'kho' and p.code == b['code'] and p.base == 50000 and p.cost_fix == 0 and stock(p.id) == 1
    assert StockDoc.objects.get(no=b['doc']).kind == 'kb'
    assert j['due']['0'] == (timezone.localdate() + timedelta(days=90)).isoformat()  # mốc xoá ảnh = ngày xử lý
    assert chu.post(f'{S}/{no}/xl', {'i': 1, 'x': 'huy'}, format='json').json()['items'][1]['st'] == 'huy'
    # kiểm kệ: món 2 còn ở tiệm; không quét → vào danh sách không thấy
    k = lan.get('/api/v1/svc/kiem').json()
    assert [x['c'] for x in k['items'] if x['c'].startswith(no)] == [f'{no}-3']
    k = lan.post('/api/v1/svc/kiem', {'seen': []}, format='json').json()
    assert [m['c'] for m in k['last']['miss']] == [f'{n2}-1', f'{no}-3'] and ScLog.objects.filter(sc__no=no, ev='kk').count() == 1
    assert lan.post('/api/v1/svc/kiem', {'seen': [f'{no}-3', f'{n2}-1']}, format='json').json()['last']['miss'] == []
