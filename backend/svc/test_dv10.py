"""DV-10 ("đồng ý DV-10"): C1 hẹn sau kiểm tra (trống) → hẹn khi khách đồng ý / sửa bất cứ lúc · C2 gửi ra ngoài có tiền xe (khách chịu vẫn thu
dù từ chối; không trả "không tiền" được) → chờ báo giá → bên ngoài báo → báo giá khách → đồng ý → ngoài sửa → nhận về · C3 kết quả gọi (nhiều lần,
nhắc mặc định 3 / 1 / 2 ngày) · C5 linh kiện mua ngoài (không trừ tồn, nhân viên không thấy vốn, chờ mua linh kiện, Chủ lưu danh mục)."""
from datetime import timedelta

from django.utils import timezone

from catalog.models import Product
from catalog.test_hh5 import shop  # noqa: F401 (fixture)

S = '/api/v1/svc/sc'


def test_dv10(shop):  # noqa: F811
    chu, lan = shop
    its = [{'name': 'Máy khoan', 'kind': 'sc', 'tt': 'Trầy'}, {'name': 'Quạt', 'kind': 'sc', 'tt': 'Cũ'}]
    j = chu.post(S, {'name': 'Chị Mai', 'phone': '0912 555 777', 'hen': '', 'items': its}, format='json').json()
    no = j['no']
    assert j['hen'] == ''  # C1 hẹn sau khi kiểm tra
    st = lambda i, a, c=chu, **k: c.post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    d3 = (timezone.localdate() + timedelta(days=3)).isoformat()
    # C2 gửi ngoài, khách chịu tiền xe
    st(0, 'kiem')
    r = st(0, 'ngoai', to='Thợ Bảy', xeAmt=50000, xeBy='kh', bao='Gọi điện').json()['items'][0]
    assert r['st'] == 'hang' and r['ext']['ph'] == 'gia' and r['ext']['xeAmt'] == 50000
    assert st(0, 'ngbg', txt='').status_code == 400
    r = st(0, 'ngbg', txt='Thay cuộn dây, công 250.000').json()['items'][0]
    assert r['st'] == 'kiem' and r['ext']['ph'] == 'bao'
    st(0, 'bg', cong=300000, lk=[], amts=[])
    j = st(0, 'dong', who='', how='Gọi điện', hen=d3).json()
    assert j['items'][0]['st'] == 'hang' and j['items'][0]['ext']['ph'] == 'sua' and j['hen'] == d3  # hẹn khi khách đồng ý
    assert st(0, 've', kq='sua', scan='q').json()['items'][0]['st'] == 'xong'
    # khách từ chối lúc món còn ở ngoài → nhận về giữ "từ chối", tiền xe vẫn phải thu → không trả "không tiền"
    for a, k in (('kiem', {}), ('ngoai', {'to': 'Thợ Bảy', 'xeAmt': 40000, 'xeBy': 'kh'}), ('ngbg', {'txt': 'công 200.000'}),
                 ('bg', {'cong': 200000, 'lk': [], 'amts': []}), ('tu', {'how': 'Gọi điện'})):
        st(1, a, **k)
    assert st(1, 've', kq='kh', scan='q').json()['items'][1]['st'] == 'tu'
    r = chu.post(f'{S}/{no}/tra', {'items': [1], 'scans': {'1': 'q'}, 'recv': {'k': 'co', 'scan': no}}, format='json')
    assert r.status_code == 400 and 'lập HĐ' in r.json()['message']
    # C1 sửa hẹn
    assert st(0, 'hen', hen='').json()['hen'] == ''
    assert st(0, 'hen', hen='2001-01-01').status_code == 400
    # C3 kết quả gọi: nhiều lần, nhắc mặc định
    r = st(0, 'goi', lan, kq='kn', note='lần 1').json()['items'][0]
    assert r['goi'] is None and r['calls'][-1]['nhac'] == (timezone.localdate() + timedelta(days=1)).isoformat()
    r = st(0, 'goi', lan, kq='ch').json()['items'][0]
    assert r['goi'] and r['calls'][-1]['nhac'] == d3 and len(r['calls']) == 2
    assert st(0, 'goi', lan, kq='hen').status_code == 400  # hẹn lấy phải có ngày
    assert st(0, 'goi', lan, kq='hen', d=d3).json()['items'][0]['calls'][-1]['d'] == d3


def test_dv10_lk_ngoai(shop):  # noqa: F811
    chu, lan = shop
    it = [{'name': 'Máy mài', 'kind': 'sc', 'tt': 'Cũ'}]
    no = chu.post(S, {'name': 'Anh Ba', 'phone': '0903 000 111', 'hen': '', 'items': it}, format='json').json()['no']
    st = lambda a, c=chu, **k: c.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st('kiem')
    lk = [{'name': 'Chổi than Makita CB-325', 'unit': 'cặp', 'q': 1, 'gia': 60000, 'von': 35000, 'sv': True}]
    assert st('bg', cong=100000, lk=[{'name': '', 'q': 1, 'gia': 1}], amts=[1]).status_code == 400  # thiếu tên
    r = st('bg', cong=100000, lk=lk, amts=[60000]).json()['items'][0]
    x = r['lk'][0]
    assert x['pid'] == '' and x['von'] == 35000 and x['saved'].startswith('LK')
    p = Product.objects.get(code=x['saved'])
    assert p.base == 60000 and p.cost_fix == 35000  # Chủ lưu danh mục, tồn 0
    assert 'von' not in lan.get(S, {'q': no}).json()[0]['items'][0]['lk'][0]  # nhân viên không thấy vốn
    assert st('dong', who='').json()['items'][0]['st'] == 'lk'  # chờ mua linh kiện
    assert st('colk').json()['items'][0]['st'] == 'xl'


def test_dv10_c6(shop):  # noqa: F811
    """C6 gửi NCC: chờ đóng gói → đã đóng gói (cần ảnh) → đang chuyển đi (mã vận đơn / SĐT, tiền xe ai chịu) → NCC đã nhận → đang chuyển về → nhận về;
    lô chung mã vận đơn (tiền xe ghi món đầu); tự mang bỏ bước chuyển; cửa hàng chịu → phiếu chi; khách chịu → phải thu khi trả."""
    from cash.models import Cash
    from core.models import User
    from svc.models import Sc, ScItem, ScPhoto
    from svc.services import xe_due
    chu, lan = shop
    its = [{'name': f'Máy {k}', 'kind': 'sc', 'tt': 'Cũ'} for k in range(3)]
    no = chu.post(S, {'name': 'Anh Lộc', 'phone': '0903 222 333', 'hen': '', 'items': its}, format='json').json()['no']
    st = lambda i, a, **k: chu.post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    C = '/api/v1/svc/c6'
    for i in range(3):
        st(i, 'kiem'), st(i, 'bg', cong=100000, lk=[], amts=[]), st(i, 'dong', who='')
        assert st(i, 'gui', to='NCC Minh Phát', c6='cg', ke='B2').json()['items'][i]['ext']['c6'] == 'cg'
    r = chu.post(C, {'items': [{'no': no, 'i': 0}], 'to': 'di'}, format='json')
    assert r.status_code == 400  # chưa đóng gói
    r = chu.post(C, {'items': [{'no': no, 'i': 0}, {'no': no, 'i': 1}], 'to': 'dg', 'kien': 1}, format='json')
    assert r.status_code == 400 and 'ảnh' in r.json()['message']
    u = User.objects.get(name='Chủ')
    sc = Sc.objects.get(no=no)
    for i in range(3):
        ScPhoto.objects.create(sc=sc, i=i, kind='tt', f='x.jpg', by=u)
    j = chu.post(C, {'items': [{'no': no, 'i': 0}, {'no': no, 'i': 1}], 'to': 'dg', 'kien': 1, 'pk': 'hộp'}, format='json').json()['scs'][0]
    assert [x['ext']['c6'] for x in j['items'][:2]] == ['dg', 'dg']
    two = [{'no': no, 'i': 0}, {'no': no, 'i': 1}]
    assert chu.post(C, {'items': two, 'to': 'di', 'how': 'xe', 'nx': 'Phương Trang'}, format='json').status_code == 400  # thiếu mã / SĐT
    j = chu.post(C, {'items': [{'no': no, 'i': 0}, {'no': no, 'i': 1}], 'to': 'di', 'how': 'xe', 'nx': 'Phương Trang', 'mvd': 'PT-1', 'xa': 40000, 'xby': 'ch'},
                 format='json').json()['scs'][0]['items']
    assert j[0]['ext']['c6'] == 'di' and j[0]['ext']['xe1']['a'] == 40000 and j[1]['ext']['xe1']['a'] == 0 and j[1]['ext']['lo'] == [f'{no}-1', f'{no}-2']
    assert Cash.objects.get(no=f'{no}-1-X1').amt == -40000  # cửa hàng chịu → phiếu chi
    chu.post(C, {'items': [{'no': no, 'i': 0}], 'to': 'ncc', 'pn': 'TN-9'}, format='json')
    one = [{'no': no, 'i': 0}]
    j = chu.post(C, {'items': one, 'to': 've', 'how': 'xe', 'mvd': 'PT-2', 'xa': 30000, 'xby': 'kh'}, format='json').json()['scs'][0]['items'][0]
    assert j['ext']['c6'] == 've' and j['ext']['pn'] == 'TN-9'
    assert xe_due(ScItem.objects.get(sc__no=no, i=0)) == 30000  # khách chịu chiều về
    assert st(0, 've', kq='sua', scan='q').json()['items'][0]['st'] == 'xong'
    # tự mang: bỏ bước đang chuyển
    chu.post(C, {'items': [{'no': no, 'i': 2}], 'to': 'dg'}, format='json')
    assert chu.post(C, {'items': [{'no': no, 'i': 2}], 'to': 'di', 'how': 'tay'}, format='json').json()['scs'][0]['items'][2]['ext']['c6'] == 'ncc'
