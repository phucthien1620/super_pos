"""MH-10 ("đồng ý MH-10" 2026-11-14, wireframe mh-10.html · t150): bỏ dòng Cần mua · lý do bắt buộc · nhân viên chỉ bỏ dòng mình thêm · hoàn tác · nhật ký."""
from purchase.models import Board
from purchase.tests import shop  # noqa: F401

D = '/api/v1/purchase/need/drop'


def test_need_drop(shop):  # noqa: F811
    chu, lan, _ = shop
    Board.objects.update_or_create(pk='need', defaults={'value': [{'pid': 'keo', 'qty': 24, 'src': 'Sắp hết', 'asks': 0, 'by': 'Lan'},
                                                                   {'pid': 'ong', 'vid': '21-1.6', 'qty': 60, 'src': 'Hết hàng', 'asks': 0, 'by': 'Chủ'}]})
    assert chu.post(D, {'rows': [{'pid': 'keo', 'vid': None}], 'why': ' '}, format='json').json()['message'] == 'Chọn / gõ lý do bỏ'
    r = lan.post(D, {'rows': [{'pid': 'ong', 'vid': '21-1.6'}], 'why': 'Thêm nhầm'}, format='json')
    assert r.status_code == 403 and 'chỉ bỏ dòng do mình thêm' in r.json()['message']
    j = lan.post(D, {'rows': [{'pid': 'keo', 'vid': None}], 'why': 'Đã mua ngoài'}, format='json').json()
    assert [x['pid'] for x in j['pur']['need']] == ['ong'] and j['pur']['needLog'][0]['by'] == 'Lan' and j['pur']['needLog'][0]['why'] == 'Đã mua ngoài'
    assert 'Keo' in j['pur']['needLog'][0]['names']
    j = lan.post(D, {'undo': j['rows']}, format='json').json()  # hoàn tác
    assert sorted(x['pid'] for x in j['pur']['need']) == ['keo', 'ong'] and j['pur']['needLog'][0]['act'] == 'undo'
    j = chu.post(D, {'rows': [{'pid': 'keo', 'vid': None}, {'pid': 'ong', 'vid': '21-1.6'}], 'why': 'Không cần nữa'}, format='json').json()
    assert j['pur']['need'] == [] and j['pur']['needLog'][0]['n'] == 2
    assert chu.post(D, {'rows': [{'pid': 'keo', 'vid': None}], 'why': 'x'}, format='json').status_code == 400  # đã bỏ rồi
