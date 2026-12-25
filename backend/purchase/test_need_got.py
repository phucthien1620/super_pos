"""Người dùng 2026-12-08: nhập hàng NCC không qua Cần mua → dòng Cần mua không được sống lại do máy mở trang cũ gửi cả danh sách; phiếu nhập có mốc at."""
from purchase.tests import KEO_L, draft, shop  # noqa: F401


def test_need_khong_song_lai_sau_phieu_nhap(shop):  # noqa: F811
    chu, lan, sid = shop
    line = {'pid': 'keo', 'vid': None, 'qty': 30, 'src': 'Sắp hết', 'asks': 0, 'by': 'Lan'}
    old = lan.put('/api/v1/purchase/board/need', [line], format='json').json()
    assert old[0]['at']  # máy chủ ghi mốc thêm dòng
    assert chu.put('/api/v1/purchase/board/need', [{**old[0], 'at': '2000-01-01T00:00:00+00:00', 'qty': 31}], format='json').json()[0]['at'] == old[0]['at']  # mốc do máy chủ giữ
    r = chu.post('/api/v1/purchase/receipts', draft('g1', sid, [KEO_L]), format='json')
    assert r.status_code == 201 and r.data['pur']['need'] == [] and r.data['pur']['rc'][0]['at']
    assert lan.put('/api/v1/purchase/board/need', old, format='json').json() == []  # máy cũ gửi lại dòng đã nhập → bỏ
    v = lan.put('/api/v1/purchase/board/need', [line], format='json').json()  # thêm mới (không mốc) sau khi nhập → giữ
    assert len(v) == 1 and v[0]['at'] > old[0]['at']
