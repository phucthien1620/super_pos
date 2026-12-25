"""KHG-1: tên gợi nhớ (≤ 40 ký tự) · khách Cá nhân / Tổ chức (tên đơn vị, MST, địa chỉ đơn vị) · nhân viên sửa được · nhật ký."""
from catalog.test_hh5 import bill, shop  # noqa: F401 (fixture)
from imports.tests import chu  # noqa: F401 (fixture)
from sales.test_dt1 import C, one, put


def test_khg1(shop):  # noqa: F811
    ch, lan = shop
    a = ch.post(C, {'name': 'Nguyễn Văn Ba', 'nick': '  Ba   xe ben ', 'phones': [{'n': '0909 777 001', 'lb': 'Chính'}]},
                format='json').json()
    assert a['nick'] == 'Ba xe ben' and 'kind' not in a and 'mst' not in a  # cá nhân mặc định, ô trống không gửi
    r = put(lan, a['id'], kind='tc', nick='x' * 60, mst='0312345678', orgName='CÔNG TY TNHH HOÀ PHÁT', orgAddr='45 Lê Văn Lương')
    assert r.status_code == 200
    b = one(ch, a['id'])
    assert b['kind'] == 'tc' and len(b['nick']) == 40 and b['mst'] == '0312345678'
    assert b['orgName'] == 'CÔNG TY TNHH HOÀ PHÁT' and b['orgAddr'] == '45 Lê Văn Lương'
    assert put(ch, a['id'], kind='cn').status_code == 200
    c = one(ch, a['id'])
    assert 'kind' not in c and c['mst'] == '0312345678'  # đổi về cá nhân: dữ liệu đơn vị vẫn giữ
    assert put(ch, a['id'], kind='zz').status_code == 200 and 'kind' not in one(ch, a['id'])  # giá trị lạ = cá nhân


def test_khg1_nhap(chu):  # noqa: F811  KHG-1: nhập Excel khách có cột Tên gợi nhớ / Cá nhân / Tổ chức / MST / Tên đơn vị
    from imports.tests import book, up
    from sales.models import Customer
    rows = [{'Tên khách': 'Cty Hoà Phát', 'SĐT': '0910 000 101', 'Tên gợi nhớ': 'anh Hùng HP', 'Cá nhân / Tổ chức': 'Tổ chức', 'MST': '0312345678',
             'Tên đơn vị': 'CTY TNHH HOÀ PHÁT'},
            {'Tên khách': 'Chị Lụa', 'SĐT': '0910 000 102', 'Cá nhân / Tổ chức': 'Nhóm'}]
    r = up(chu, book(chu, 'kh', rows), kind='kh')
    assert {x['r']: x['err']['col'] for x in r['rows'] if x.get('err')} == {4: 'kind'}, r['rows']  # dòng 1 tiêu đề, 2 ví dụ
    chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json')
    h = Customer.objects.get(name='Cty Hoà Phát')
    assert (h.nick, h.kind, h.mst, h.org_name) == ('anh Hùng HP', 'tc', '0312345678', 'CTY TNHH HOÀ PHÁT')
