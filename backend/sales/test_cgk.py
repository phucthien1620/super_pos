"""Chống ghi đè khách ("đồng ý" 2026-12-06): máy gửi kèm bản gốc (base0) → máy chủ ghép từng ô; bán cho khách (chỉ đổi cách trả) không đè máy khác."""
from core.ghep import merge3
from sales.tests import cust, shop  # noqa: F401 (fixture)

U = '/api/v1/sales/customers/c1'
N1 = {'pid': 'keo', 'level': 'normal', 'text': 'Lấy loại lon đỏ', 'by': 'Chủ'}
N2 = {'pid': 'keo', 'level': 'warn', 'text': 'Hay trả hàng', 'by': 'Lan'}


def put(c, g, **kw):
    return c.put(U, {**g, **kw, 'base0': g}, format='json')


def test_ban_hang_khong_de_may_khac(shop):  # noqa: F811
    chu, lan = shop
    g = cust(lan)  # máy nhân viên mở POS
    assert put(chu, cust(chu), notes=[N1], limit=3000000, group='Đại lý').status_code == 200  # Chủ sửa trên máy khác
    r = put(lan, g, lastPay='ck')  # nhân viên bán: chỉ đổi cách trả, bản còn ghi chú / hạn mức / nhóm cũ
    assert r.status_code == 200 and 'lost' not in r.json()  # trước: 403 "Đổi loại khách, nhóm giá…" (nhóm cũ bị coi là nhân viên đổi)
    c = cust(chu)
    assert (c['notes'], c['limit'], c['group'], c['lastPay']) == ([N1], 3000000, 'Đại lý', 'ck')


def test_ghi_chu_hai_may_giu_ca_hai(shop):  # noqa: F811
    chu, _ = shop
    g = cust(chu)
    put(chu, g, notes=[N1])
    assert put(chu, g, notes=[N2]).status_code == 200
    assert cust(chu)['notes'] == [N1, N2]
    g = cust(chu)
    put(chu, g, notes=[N2])  # xoá N1
    assert cust(chu)['notes'] == [N2]


def test_trung_o_giu_ban_may_khac(shop):  # noqa: F811
    chu, _ = shop
    g = cust(chu)
    put(chu, g, group='Đại lý', lastPay='tm')
    r = put(chu, g, group='Lẻ', lastPay='ck', memo='khách quen')
    assert r.json()['lost'] == [['group']]  # cách trả trùng: bản mới nhất thắng, không báo
    c = cust(chu)
    assert (c['group'], c['lastPay'], c['memo']) == ('Đại lý', 'ck', 'khách quen')


def test_may_chua_f5_bi_chan(shop):  # noqa: F811
    chu, _ = shop
    r = chu.put(U, {**cust(chu), 'memo': 'x'}, format='json', HTTP_SEC_FETCH_MODE='cors')
    assert r.status_code == 409 and 'F5' in r.json()['message'] and 'memo' not in cust(chu)


def test_merge3_danh_sach_theo_muc():
    a, b, c = {'t': 1}, {'t': 2}, {'t': 3}
    m, lost = merge3({'n': [a, b]}, {'n': [b, c]}, {'n': [a, b, {'t': 4}]}, sets={('n',)})
    assert m == {'n': [b, {'t': 4}, c]} and lost == []
