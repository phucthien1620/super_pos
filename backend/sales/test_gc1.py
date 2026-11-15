"""GC-1 ("đồng ý GC-1C1…C3"): ghi chú dòng chọn in lên Bill / Phiếu soạn / Phiếu giao — lưu theo dòng HĐ (in lại giữ như lần đầu);
ghi chú HĐ chọn in phiếu giao → Giao nhận nhận hdNote. Thiếu np = chỉ phiếu soạn (như trước)."""
from sales.models import InvoiceLine
from sales.tests import bill, keo, shop  # noqa: F401

DL = {'on': True, 'name': 'Anh Tùng', 'phone': '0903000412', 'addr': '12 Lê Lợi', 'note': '', 'fee': 0, 'feeBy': 'Khách', 'cod': False}


def test_gc1_line_note_print_flags(shop):  # noqa: F811
    chu, lan = shop
    ls = [keo(1, 24000, note='bó riêng', np='bs'), keo(1, 24000, note='để kệ', np=''), keo(1, 24000, note='cũ'), keo(1, 24000, np='bad-x')]
    r = lan.post('/api/v1/sales/invoices', bill('gc1', ls, 96000, {'cash': 96000}, delivery=DL, note='gọi trước', nship=True), format='json')
    assert r.status_code == 201, r.json()
    no = r.json()['no']
    assert [x.npr for x in InvoiceLine.objects.filter(inv__no=no).order_by('id')] == ['bs', '', 'p', 'b']  # thiếu np = 'p' · lọc ký tự lạ
    h = next(x for x in lan.get('/api/v1/sales/invoices').json()['invoices'] if x['no'] == no)
    assert h['lines'][0]['note'] == 'bó riêng' and h['lines'][0]['np'] == 'bs' and 'note' not in h['lines'][3]  # in lại: có cờ, dòng không ghi chú không gửi
    s = next(x for x in lan.get('/api/v1/sales/ships').json()['ships'] if x['hd'] == no)
    assert [x.get('note') for x in s['lines']] == ['bó riêng', None, None, None] and s['hdNote'] == 'gọi trước'  # phiếu giao: chỉ dòng có 's'
    r2 = lan.post('/api/v1/sales/invoices', bill('gc2', [keo(1, 24000)], 24000, {'cash': 24000}, delivery=DL, note='không in giao'), format='json').json()
    assert 'hdNote' not in next(x for x in lan.get('/api/v1/sales/ships').json()['ships'] if x['hd'] == r2['no'])
