"""LT-1C4 ("đồng ý LT-1"): Nhận về từ NCC có hồ sơ — tiền hãng Ghi nợ NCC (mặc định, phiếu DC "Tiền hãng SC…") · đã trả tiền mặt / CK (phiếu chi);
nơi gửi tên gõ mới → Tạo NCC gắn vào món (lần sau / tiền hãng bổ sung vào công nợ NCC)."""
from cash.models import Cash
from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from purchase.models import Adj, Supplier
from purchase.services import debts

S = '/api/v1/svc/sc'


def test_tien_hang_ncc(shop):  # noqa: F811
    chu, lan = shop
    its = [{'name': 'Máy khoan', 'kind': 'sc', 'tt': 'Trầy'}, {'name': 'Quạt', 'kind': 'sc', 'tt': 'Cũ'}, {'name': 'Bơm', 'kind': 'sc', 'tt': 'Cũ'}]
    no = chu.post(S, {'name': 'Chị Mai', 'phone': '0912 555 777', 'hen': '2099-01-01', 'items': its}, format='json').json()['no']
    st = lambda i, a, c=chu, **k: c.post(f'{S}/{no}/step', {'i': i, 'a': a, **k}, format='json')  # noqa: E731
    sp = Supplier.objects.create(id='s-bosch', name='Bosch Cần Thơ')
    for i in range(3):
        st(i, 'kiem'), st(i, 'bg', cong=100000, lk=[]), st(i, 'dong', who='')
    st(0, 'gui', ref=f's:{sp.id}')
    st(0, 've', kq='sua', scan='q', cost=120000)  # mặc định ghi nợ NCC
    a = Adj.objects.get(supplier=sp)
    assert debts()[sp.id] == 120000 and a.why == f'Tiền hãng {no}-1 · Máy khoan'
    st(1, 'gui', ref=f's:{sp.id}')
    st(1, 've', kq='sua', scan='q', cost=50000, pay='tm')  # đã trả tiền mặt: phiếu chi, không đổi nợ
    assert debts()[sp.id] == 120000 and Cash.objects.get(no=f'{no}-2').amt == -50000
    # tên gõ mới → Tạo NCC → tiền hãng bổ sung vào công nợ
    st(2, 'gui', to='Thợ hãng Makita')
    assert st(2, 'ncc', lan, sid=sp.id).status_code == 403
    sp2 = Supplier.objects.create(id='s-mkt', name='Thợ hãng Makita')
    j = st(2, 'ncc', sid=sp2.id).json()
    assert j['items'][2]['ext']['ref'] == f's:{sp2.id}'
    st(2, 've', kq='sua', scan='q')  # chưa ghi tiền
    st(2, 'cost', cost=70000)
    assert debts()[sp2.id] == 70000
