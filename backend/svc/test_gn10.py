"""GN-10 C4 ("đồng ý" 2026-12-07): gửi ngoài có ô "NCC hẹn trả" (không bắt buộc, không trước ngày gửi) · sửa / dời / bỏ hẹn khi món đang ở ngoài
(ghi lịch sử) · chỉ Chủ / Người nhà · nhân viên thấy ngày hẹn (không thấy tên NCC)."""
from datetime import timedelta

from django.utils import timezone

from catalog.test_hh5 import shop  # noqa: F401 (fixture)

S = '/api/v1/svc/sc'


def test_gn10_nhen(shop):  # noqa: F811
    chu, lan = shop
    no = chu.post(S, {'name': 'Chị Mai', 'phone': '0912 555 778', 'hen': '', 'items': [{'name': 'Máy khoan', 'kind': 'sc', 'tt': 'Cũ'}]}, format='json').json()['no']
    st = lambda a, c=chu, **k: c.post(f'{S}/{no}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    d = lambda n: (timezone.localdate() + timedelta(days=n)).isoformat()  # noqa: E731
    st('kiem')
    assert st('ngoai', to='Hãng A', xeAmt=0, xeBy='ch', nhen=d(-1)).status_code == 400  # trước ngày gửi
    r = st('ngoai', to='Hãng A', xeAmt=0, xeBy='ch', nhen=d(7)).json()['items'][0]
    assert r['ext']['nhen'] == d(7)
    assert st('nhen', c=lan, nhen=d(9)).status_code == 403  # nhân viên không sửa
    assert st('nhen', nhen=d(7)).status_code == 400  # chưa đổi
    j = st('nhen', nhen=d(10)).json()
    assert j['items'][0]['ext']['nhen'] == d(10) and any('dời hẹn' in x['txt'] for x in j['logs'])
    from svc.models import ScItem
    from svc.services import _ext
    x = _ext(ScItem.objects.get(sc__no=no, i=0).ext, False, False)  # nhân viên quầy
    assert x['nhen'] == d(10) and x['to'] == 'ngoài'
    assert 'nhen' not in st('nhen', nhen='').json()['items'][0]['ext']  # bỏ hẹn
