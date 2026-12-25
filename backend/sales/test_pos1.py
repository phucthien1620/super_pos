"""POS-1 A1: GET sales/ships?ph= → địa chỉ đã giao tới SĐT (mới nhất trước, mỗi địa chỉ 1 dòng); SĐT < 9 số → rỗng."""
from sales.models import Ship
from sales.tests import bill, keo, shop  # noqa: F401
from sales.test_ship import DL, S


def test_dia_chi_theo_sdt(shop):  # noqa: F811
    _, lan = shop
    a = lan.post('/api/v1/sales/invoices', bill('p1', [keo(1, 24000)], 54000, {'cash': 54000}, delivery=DL), format='json').json()
    ph = Ship.objects.get(no=a['ship']).phone
    r = lan.get(S + '?ph=' + ph.replace(' ', '')).json()['addrs']
    assert r and r[0]['addr'] == DL['addr'] and r[0]['fee'] == DL['fee']
    lan.post('/api/v1/sales/invoices', bill('p2', [keo(1, 24000)], 54000, {'cash': 54000}, delivery=DL), format='json')
    assert len(lan.get(S + '?ph=' + ph).json()['addrs']) == 1  # cùng địa chỉ: 1 dòng
    assert lan.get(S + '?ph=0901').json() == {'addrs': []}
