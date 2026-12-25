"""DV-17 ("đồng ý" 2026-12-08): Thay vật tư thiếu kho → Chờ mua linh kiện (nhật ký ghi thiếu gì) · Đã có linh kiện → Đang thay."""
from catalog.test_hh5 import bill, shop  # noqa: F401 (fixture)
from svc.models import ScLog
from svc.test_dv16 import BASE, S, TV


def test_thieu_kho(shop):  # noqa: F811
    _, lan = shop
    assert lan.post(S, {**BASE, 'items': [TV]}, format='json').json()['items'][0]['st'] == 'xl'  # đủ kho
    s = lan.post(S, {**BASE, 'items': [{**TV, 'lk': [{'pid': 'keo', 'unit': 'lon', 'q': 99999, 'gia': 22000}], 'amts': []}]}, format='json').json()
    no = s['no']
    assert s['items'][0]['st'] == 'lk'
    assert ScLog.objects.filter(sc__no=no, ev='lk', txt__contains='cần 99999').exists()
    j = lan.post(f'{S}/{no}/step', {'i': 0, 'a': 'colk'}, format='json').json()['items'][0]
    assert j['st'] == 'xl' and j['tv'] and ScLog.objects.filter(sc__no=no, ev='colk', txt__contains='đang thay').exists()
