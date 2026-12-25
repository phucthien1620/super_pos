"""DV-15 ("đồng ý" 2026-12-06, wireframe dv-15.html): phiếu sửa / BH ghi tối đa 3 SĐT (chính + 2 số phụ có ghi chú), chỉ trên phiếu ·
tìm phiếu / tra BH theo số phụ · không mang phiếu khớp bất kỳ số nào · Sửa SĐT (mọi vai trò, nhật ký)."""
from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from svc.models import ScLog

S = '/api/v1/svc/sc'
IT = [{'name': 'Máy khoan', 'kind': 'sc', 'tt': 'Trầy'}]


def test_nhieu_sdt(shop, settings, tmp_path):  # noqa: F811
    settings.MEDIA_ROOT = str(tmp_path)
    chu, lan = shop
    new = lambda phs: lan.post(S, {'name': 'Chị Mai', 'phone': '0912 555 777', 'phones': phs, 'items': IT}, format='json')  # noqa: E731
    assert 'cần 9–11' in new([{'n': '0903 11'}]).json()['message']
    assert 'trùng' in new([{'n': '+84 912 555 777'}]).json()['message']
    assert 'trùng' in new([{'n': '0903111222'}, {'n': '0903 111 222'}]).json()['message']
    assert 'Tối đa 3' in new([{'n': '0903111222'}, {'n': '0903111223'}, {'n': '0903111224'}]).json()['message']
    r = new([{'n': '0903 111 222', 'lb': 'vợ'}, {'n': '', 'lb': 'bỏ qua'}])
    assert r.status_code == 201, r.json()
    s = r.json()[0] if isinstance(r.json(), list) else r.json()
    no = s['no']
    assert s['phones'] == [{'n': '0903 111 222', 'lb': 'vợ'}]
    assert [x['no'] for x in lan.get(S, {'q': '0903111222'}).json()] == [no]  # tìm theo số phụ
    assert not lan.get(S, {'q': '0903111999'}).json()
    # không mang phiếu: SĐT số phụ cũng khớp
    lan.post(f'{S}/{no}/step', {'i': 0, 'a': 'kiem'}, format='json'); lan.post(f'{S}/{no}/step', {'i': 0, 'a': 'kh'}, format='json')  # noqa: E702
    T = lambda p: lan.post(f'{S}/{no}/tra', {'items': [0], 'scans': {'0': 'q'}, 'recv': {'k': 'khong', 'phone': p, 'name': 'Chị Mai'}}, format='json')  # noqa: E731
    assert 'SĐT không khớp' in T('0903 111 000').json()['message']
    assert 'Chụp giấy xác nhận' in T('0903 111 222').json()['message']
    # Sửa SĐT: nhân viên được, nhật ký; số sai bị chặn
    assert lan.post(f'{S}/{no}/sdt', {'phone': '0912 555 777', 'phones': [{'n': '12'}]}, format='json').status_code == 400
    j = lan.post(f'{S}/{no}/sdt', {'phone': '0988 000 111', 'phones': [{'n': '0912 555 777', 'lb': 'cũ'}]}, format='json').json()
    assert j['phone'] == '0988 000 111' and j['phones'] == [{'n': '0912 555 777', 'lb': 'cũ'}]
    assert ScLog.objects.get(sc__no=no, ev='sdt').txt == 'SĐT: 0912 555 777 · 0903 111 222 → 0988 000 111 · 0912 555 777'
    j = chu.post(f'{S}/{no}/sdt', {'phone': '0988 000 111', 'phones': []}, format='json').json()
    assert j['phones'] == [] and ScLog.objects.filter(sc__no=no, ev='sdt').count() == 2
