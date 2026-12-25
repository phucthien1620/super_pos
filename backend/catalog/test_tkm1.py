"""TKM-1 ("đồng ý" 2026-12-01, wireframe tem-km.html W4): máy chủ nhớ tem kệ đã in KM gì → bộ đổi / hết hạn thì vào Cần in lại tem kệ kèm lý do (một lần);
tem in không KM / Bỏ qua tem thì quên · GET catalog/kmsets cho mọi người (bộ mới nhất trước khi in)."""
from datetime import timedelta

from django.utils import timezone

from catalog.test_hh5 import shop  # noqa: F401 (fixture)

K, C = '/api/v1/catalog/settings/kmSets', '/api/v1/catalog'
T = timezone.localdate().isoformat()
SET = {'id': 's1', 'n': 'Keo giảm', 'on': True, 'auto': True, 'from': '', 'to': T, 'min': 2, 'per': 'moi', 'gifts': [], 'giam': {'k': 'pct', 'x': 5}, 'pids': ['keo', 'ong']}


def job(c, km):
    return c.post('/api/v1/print/jobs', {'html': '<p>tem</p>', 'dev': 'tem', 'title': 'tem kệ', 'temDone': [p + '|*' for p in km], 'temKm': km}, format='json')


def test_tem_km_can_in_lai(shop, monkeypatch):  # noqa: F811
    chu, lan = shop
    assert chu.put(K, [SET], format='json').status_code == 200
    assert job(lan, {'keo': True, 'ong': False}).status_code == 201
    r = lan.get(C).json()
    assert 'keo|' not in r['reprint'] and r['rpWhy'] == {}
    # bộ đổi mức → chỉ hàng đã in tem KM (keo) vào danh sách, ống in tem không KM thì không
    chu.put(K, [{**SET, 'min': 3}], format='json')
    r = lan.get('/api/v1/catalog/kmsets').json()
    assert r['kmSets'][0]['min'] == 3 and 'keo|' in r['reprint'] and 'ong|' not in r['reprint'] and r['rpWhy']['keo|'] == 'KM thay đổi'
    # in lại có KM → bỏ khỏi danh sách + lý do; lưu lại bộ y nguyên → không vào lại
    job(lan, {'keo': True})
    chu.put(K, [{**SET, 'min': 3, 'n': 'Keo giảm 5%'}], format='json')  # đổi tên không in trên tem
    r = lan.get(C).json()
    assert 'keo|' not in r['reprint'] and 'keo|' not in r['rpWhy']
    # qua ngày hết hạn (không ai lưu bộ) → tải danh mục thấy "KM hết hạn … gỡ tem cũ", chỉ một lần
    nxt = timezone.localdate() + timedelta(days=1)
    monkeypatch.setattr('catalog.services.timezone.localdate', lambda: nxt)
    r = lan.get(C).json()
    assert 'keo|' in r['reprint'] and r['rpWhy']['keo|'] == f'KM hết hạn {T[8:10]}/{T[5:7]} — gỡ tem cũ'
    assert chu.post('/api/v1/catalog/tem-skip', {'keys': ['keo|']}, format='json').status_code == 200
    r = lan.get(C).json()
    assert 'keo|' not in r['reprint'] and r['rpWhy'] == {}
