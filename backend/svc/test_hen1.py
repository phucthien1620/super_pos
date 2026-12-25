"""HEN-1 (DUYỆT WIREFRAME hen-pg.html W1): "Khách chờ lấy ngay" → hẹn hôm nay + cờ cho · đổi hẹn bỏ cờ."""
from django.utils import timezone

from catalog.test_hh5 import shop  # noqa: F401 (fixture)

S = '/api/v1/svc/sc'


def test_khach_cho(shop):  # noqa: F811
    chu, _ = shop
    it = [{'name': 'Máy bơm', 'kind': 'sc', 'tt': 'Cũ'}]
    j = chu.post(S, {'name': 'Chị Lan', 'phone': '0912 000 222', 'hen': '', 'cho': True, 'items': it}, format='json').json()
    assert j['cho'] is True and j['hen'] == timezone.localdate().isoformat()
    j2 = chu.post(S, {'name': 'Anh Tư', 'phone': '0912 000 333', 'hen': '', 'items': it}, format='json').json()
    assert j2['cho'] is False and j2['hen'] == ''
    j = chu.post(f'{S}/{j["no"]}/step', {'i': 0, 'a': 'hen', 'hen': ''}, format='json').json()
    assert j['cho'] is False and j['hen'] == ''  # đổi hẹn → khách không còn đứng chờ
