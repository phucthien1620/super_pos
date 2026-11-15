"""DV-9C7 ("đồng ý DV-9C4…C7"): lỗi kiểm tra được (kt) ghi ở báo giá lần đầu / đề nghị lần đầu của nhân viên; phát sinh không đè;
API cũ không gửi kt → giữ giá trị cũ."""
from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from svc.test_dv5 import H, S
from svc.test_dv8 import LK


def test_loi_kiem_tra_duoc(shop):  # noqa: F811
    chu, lan = shop
    mk = lambda: lan.post(S, {**H, 'items': [{'name': 'Máy bơm', 'kind': 'sc', 'tt': 'Kêu to', 'loi': 'rỉ nước'}]}, format='json').json()['no']  # noqa: E731
    no = mk()
    st = lambda c, a, n=no, **k: c.post(f'{S}/{n}/step', {'i': 0, 'a': a, **k}, format='json')  # noqa: E731
    st(lan, 'kiem')
    j = st(chu, 'bg', cong=100000, lk=LK, amts=[25000], kt=' phốt mòn ').json()['items'][0]
    assert j['kt'] == 'phốt mòn' and j['loi'] == 'rỉ nước'
    st(lan, 'dong', who='', how='Tại quầy')
    j = st(lan, 'de', loi='cháy tụ', lk=LK).json()['items'][0]
    assert j['kt'] == 'phốt mòn' and j['de']['loi'] == 'cháy tụ'  # đề nghị phát sinh: không đè lỗi kiểm tra
    j = st(chu, 'bg', cong=120000, lk=LK, amts=[25000]).json()['items'][0]
    assert j['kt'] == 'phốt mòn' and j['bgs'][1]['why'] == 'cháy tụ'
    n2 = mk()
    st(lan, 'kiem', n=n2)
    assert st(lan, 'de', n=n2, loi='kẹt cánh quạt', lk=LK).json()['items'][0]['kt'] == 'kẹt cánh quạt'  # đề nghị lần đầu
