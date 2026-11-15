"""Sổ quỹ (bước 7d · G1–G3): ghi từ bán hàng, trả hàng, thu nợ, cọc, trả NCC / NCC hoàn; phiếu thu / chi ngoài bill (P11); CK chờ đối soát (P12).
Bước 12 · F1 Sổ quỹ ("đồng ý SQ-1…SQ-4"): sổ lọc theo ngày / quỹ / thu chi / nguồn / tìm (book), chuyển quỹ CQ (move), xuất Excel (book_xlsx)."""
from core.xl import freeze
import io
import unicodedata
from datetime import date, datetime, time, timedelta

from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from catalog.services import dec, num
from core.auth import use_appr
from core.errors import ApiError
from core.models import audit, next_no

from .models import Cash

Z = Decimal(0)
# G2: khoản một chạm cố định (= pos/CashModal.tsx CAT); đưa vào Thiết lập khi vẽ màn Tài chính
CATS = {'chi': ['Tiền xe / bốc vác', 'Ăn uống', 'Điện nước', 'Mua đồ dùng', 'Trả NCC lặt vặt', 'Khác'],
        'thu': ['Bán phế liệu', 'Nộp thêm tiền lẻ vào két', 'Thu khác', 'Số dư đầu kỳ']}  # SQ-1: Số dư đầu kỳ = khai tiền đang có lúc bắt đầu dùng (chỉ Chủ)


def acc_of(m):
    """Hình thức trả → quỹ: chuyển khoản / thẻ vào ngân hàng, còn lại tiền mặt."""
    return 'nh' if m in ('Chuyển khoản', 'CK', 'ck', 'card', 'Thẻ') else 'tm'


def post(no, src, acc, amt, cat, user, who='', note=''):
    if amt:
        Cash.objects.create(no=no, src=src, acc=acc, amt=amt, cat=cat[:60], who=(who or '')[:120], note=(note or '')[:200], by=user)


def _who(inv):
    return inv.customer.name if inv.customer_id else ('Khách mua nhanh: ' + inv.walk['name'] if inv.walk.get('name') else 'Khách mua nhanh')


def pending():
    """P12 CK chờ đối soát: [{no, cid, who, amt, at}] (HĐ còn số dư ở quỹ 'cho')."""
    from sales.models import Invoice
    rows = Cash.objects.filter(acc='cho').values('no').annotate(a=Sum('amt')).filter(a__gt=0)
    invs = {i.no: i for i in Invoice.objects.filter(no__in=[r['no'] for r in rows]).select_related('customer')}
    out = []
    for r in rows:
        inv = invs.get(r['no'])
        if inv:
            out.append({'no': inv.no, 'cid': inv.customer_id or 'walk', 'who': _who(inv), 'amt': num(r['a']),
                        'at': timezone.localtime(inv.at).strftime('%d/%m %H:%M')})
    return sorted(out, key=lambda x: x['no'])


def balances():
    q = dict(Cash.objects.filter(acc__in=('tm', 'nh')).values_list('acc').annotate(a=Sum('amt')))
    return {'tm': num(q.get('tm') or Z), 'nh': num(q.get('nh') or Z)}


def _doc(x):
    return {'no': x.no, 'kind': 'thu' if x.amt > 0 else 'chi', 'cat': x.cat, 'amt': num(abs(x.amt)), 'how': 'Tiền mặt' if x.acc == 'tm' else 'Chuyển khoản',
            'note': x.note, 'by': x.by.name, 'at': timezone.localtime(x.at).strftime('%H:%M')}


def state(user):
    """Phiếu thu / chi ngoài bill hôm nay (mọi máy thấy); Chủ / Người nhà thêm số dư két / ngân hàng + CK chờ (G3)."""
    t = timezone.localtime()
    q = Cash.objects.filter(src='tay', at__gte=t.replace(hour=0, minute=0, second=0, microsecond=0)).select_related('by').order_by('at')
    out = {'docs': [_doc(x) for x in q]}
    if user.mgr:
        out.update(bal=balances(), ck=pending())
    return out


@transaction.atomic
def add(d, user, request):
    """P11 phiếu thu / chi ngoài bill. Số PT / PC dùng chung dãy với thu nợ / trả NCC (G1). Nhân viên ngoài lập phiếu chi cần mã duyệt (G3)."""
    from purchase.models import Pay
    from sales.models import Receipt
    uid = str(d.get('uid') or '')[:40] or None
    old = Cash.objects.filter(uid=uid).first() if uid else None
    if old:  # POS gửi lại do mạng chập chờn
        return {'doc': _doc(old), **state(user)}
    kind, cat = d.get('kind'), str(d.get('cat') or '')
    if kind not in CATS:
        raise ApiError('invalid', 'Loại phiếu không hợp lệ', {'field': 'kind'})
    if cat not in CATS[kind]:
        raise ApiError('invalid', 'Chọn khoản ' + kind, {'field': 'cat'})
    amt = dec(d.get('amt'), 'amt')
    if amt <= 0:
        raise ApiError('invalid', 'Gõ số tiền', {'field': 'amt'})
    if cat == 'Số dư đầu kỳ' and user.role != 'chu':
        raise ApiError('forbidden', 'Chỉ Chủ khai số dư đầu kỳ', status_code=403)
    if kind == 'chi':
        use_appr(d.get('appr'), user, f'Phiếu chi {num(amt):,}đ · {cat}'.replace(',', '.'), perm='chi')
    no = next_no('PT', Receipt) if kind == 'thu' else next_no('PC', Pay)
    x = Cash.objects.create(no=no, uid=uid, src='tay', acc=acc_of(d.get('how')), amt=amt if kind == 'thu' else -amt, cat=cat,
                            who=str(d.get('who') or '').strip()[:120], note=str(d.get('note') or '')[:200], by=user)
    audit(request, 'cash_' + kind, no, None, {'cat': cat, 'amt': num(amt), 'acc': x.acc})
    return {'doc': _doc(x), **state(user)}


@transaction.atomic
def ck_done(no, d, user, request):
    """P12 Chủ / Người nhà đối soát: ok = tiền đã về (vào số dư ngân hàng) | không về = chuyển thành nợ khách (khách mua nhanh: Chủ tự xử lý)."""
    from sales.models import CustMove, Invoice
    from sales.services import balances as cbal
    from sales.services import cust_front
    inv = Invoice.objects.select_for_update(of=('self',)).filter(no=no).select_related('customer').first()  # khoá HĐ: hai máy bấm cùng lúc không ghi hai lần
    left = (Cash.objects.filter(no=no, acc='cho').aggregate(a=Sum('amt'))['a'] or Z) if inv else Z
    if left <= 0:
        raise ApiError('invalid', f'{no}: không còn chuyển khoản chờ (máy khác đã xử lý?)')
    out = {}
    if d.get('ok'):
        post(no, 'ck', 'cho', -left, 'CK đã về', user, _who(inv))
        post(no, 'ck', 'nh', left, 'Bán hàng · CK đã về', user, _who(inv))
    else:
        if not inv.customer_id:
            raise ApiError('invalid', 'Khách mua nhanh không ghi nợ được: Chủ tự xử lý (gọi khách / xem lại app ngân hàng)')
        post(no, 'ck', 'cho', -left, 'CK không về → nợ khách', user, _who(inv))
        CustMove.objects.create(customer=inv.customer, kind='ck', ref=no, amt=left, by=user)
        out['cust'] = cust_front(inv.customer, cbal([inv.customer_id]))
    audit(request, 'ck_ok' if d.get('ok') else 'ck_debt', no, None, {'amt': num(left)})
    return {**out, **state(user)}


# ---------- F1 Sổ quỹ (SQ-1) ----------
SRC = ('hd', 'th', 'pt', 'coc', 'ncc', 'gh', 'tay', 'ck', 'cq', 'cong', 'hh')  # gh: Giao nhận › Nộp tiền (thiếu trước 02/11 → lọc nguồn báo lỗi)
ACCN = {'tm': 'Tiền mặt', 'nh': 'Ngân hàng', 'cho': 'CK chờ'}
SRCN = {'hd': 'Bán', 'th': 'Trả khách', 'pt': 'Thu nợ', 'coc': 'Cọc', 'ncc': 'NCC', 'tay': 'Phiếu ngoài bill', 'ck': 'Đối soát CK', 'cq': 'Chuyển quỹ',
        'gh': 'Giao nhận', 'cong': 'Trả công thợ', 'hh': 'Hoa hồng giới thiệu'}
PAGE = 50


def _n(s):
    s = unicodedata.normalize('NFD', str(s or '').replace('đ', 'd').replace('Đ', 'd'))
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower()


def _day(s, dflt):
    try:
        return date.fromisoformat(str(s)) if s else dflt
    except ValueError:
        raise ApiError('invalid', 'Ngày không hợp lệ (YYYY-MM-DD)', {'field': 'from'}) from None


def _at(d):
    return timezone.make_aware(datetime.combine(d, time.min))


def _flt(p):
    """Bộ lọc chung của sổ + file Excel: from / to (YYYY-MM-DD, mặc định hôm nay), acc tm|nh|cho|'' , dir thu|chi|'', src 'hd,tay,…' ('' = tất cả), q."""
    t = timezone.localdate()
    d0, d1 = _day(p.get('from'), t), _day(p.get('to'), t)
    if d1 < d0:
        d0, d1 = d1, d0
    acc = p.get('acc') or ''
    if acc not in ('', 'tm', 'nh', 'cho'):
        raise ApiError('invalid', 'Quỹ không hợp lệ', {'field': 'acc'})
    src = [x for x in str(p.get('src') or '').split(',') if x]
    if any(x not in SRC for x in src):
        raise ApiError('invalid', 'Nguồn không hợp lệ', {'field': 'src'})
    return {'d0': d0, 'd1': d1, 'acc': acc, 'dir': p.get('dir') or '', 'src': src, 'q': str(p.get('q') or '').strip()}


def _rows(f):
    """Dòng trong kỳ đã lọc (cũ → mới) + dòng cùng quỹ trong kỳ chưa lọc nguồn / chiều / tìm (để tính số dư chạy).
    ponytail: tìm không dấu lọc bằng Python trên dòng của kỳ đã chọn; kỳ quá dài (nhiều năm) thì đổi sang cột chuẩn hoá có chỉ mục."""
    qs = Cash.objects.filter(at__gte=_at(f['d0']), at__lt=_at(f['d1'] + timedelta(days=1))).select_related('by').order_by('at', 'id')
    if f['acc']:
        qs = qs.filter(acc=f['acc'])
    base = list(qs)
    toks = _n(f['q']).split()
    out = [x for x in base if (not f['src'] or x.src in f['src']) and (f['dir'] != 'thu' or x.amt > 0) and (f['dir'] != 'chi' or x.amt < 0)
           and all(t in _n(' '.join([x.no, x.cat, x.who, x.note, x.by.name])) for t in toks)]
    return out, base


def _open(accs, d0):
    return Cash.objects.filter(acc__in=accs, at__lt=_at(d0)).aggregate(a=Sum('amt'))['a'] or Z


def _line(x, bal=None):
    return {'id': x.id, 'no': x.no, 'src': x.src, 'acc': x.acc, 'amt': num(x.amt), 'cat': x.cat, 'who': x.who, 'note': x.note, 'by': x.by.name,
            'at': timezone.localtime(x.at).strftime('%d/%m %H:%M'), **({'bal': num(bal)} if bal is not None else {})}


def book(p):
    """GET cash/book: sổ quỹ một trang (mới → cũ) + đầu kỳ / tổng thu / tổng chi / cuối kỳ của kỳ (Tất cả = tiền mặt + ngân hàng; CK chờ ghi riêng).
    Đầu / cuối kỳ chỉ khi không lọc chiều / nguồn / tìm (full). Số dư chạy khi lọc một quỹ tiền mặt / ngân hàng."""
    f = _flt(p)
    rows, base = _rows(f)
    accs = [f['acc']] if f['acc'] else ['tm', 'nh']
    run = {}
    if f['acc'] in ('tm', 'nh'):
        b = _open(accs, f['d0'])
        for x in base:
            b += x.amt
            run[x.id] = b
    ins = [x for x in rows if (x.acc == 'cho') == (f['acc'] == 'cho')]
    ti, to = sum((x.amt for x in ins if x.amt > 0), Z), -sum((x.amt for x in ins if x.amt < 0), Z)
    full = not f['src'] and not f['dir'] and not f['q'] and f['acc'] != 'cho'
    b0 = _open(accs, f['d0'])
    try:
        off = max(0, int(p.get('off') or 0))
    except ValueError:
        off = 0
    page = rows[::-1][off:off + PAGE]
    out = {'rows': [_line(x, run.get(x.id)) for x in page], 'n': len(rows), 'off': off, 'ti': num(ti), 'to': num(to), 'full': full,
           'ck': num(sum((x.amt for x in rows if x.acc == 'cho' and x.amt > 0), Z)) if not f['acc'] else 0,
           'bal': balances(), 'pend': pending()}
    if full:
        out.update(b0=num(b0), b1=num(b0 + ti - to))
    return out


@transaction.atomic
def move(d, user, request):
    """POST cash/move chuyển quỹ tiền mặt ↔ ngân hàng: một số CQ…, 2 dòng (chi quỹ nguồn, thu quỹ đích); không chuyển quá số dư quỹ nguồn."""
    fr = d.get('from')
    if fr not in ('tm', 'nh'):
        raise ApiError('invalid', 'Chọn chiều chuyển', {'field': 'from'})
    to = 'nh' if fr == 'tm' else 'tm'
    amt = dec(d.get('amt'), 'amt')
    if amt <= 0:
        raise ApiError('invalid', 'Gõ số tiền', {'field': 'amt'})
    Cash.objects.select_for_update().filter(acc=fr).exists()  # hai máy chuyển cùng lúc: lần lượt
    have = Cash.objects.filter(acc=fr).aggregate(a=Sum('amt'))['a'] or Z
    if amt > have:
        raise ApiError('invalid', f'{ACCN[fr]} chỉ còn {num(have):,}đ: không chuyển quá số dư'.replace(',', '.'), {'field': 'amt'})
    no, note = next_no('CQ', Cash), str(d.get('note') or '')[:200]
    post(no, 'cq', fr, -amt, 'Chuyển quỹ', user, 'Nộp vào ngân hàng' if fr == 'tm' else 'Rút về két', note)
    post(no, 'cq', to, amt, 'Chuyển quỹ', user, 'Từ tiền mặt' if fr == 'tm' else 'Từ ngân hàng', note)
    audit(request, 'cash_move', no, None, {'from': fr, 'to': to, 'amt': num(amt)})
    return {'no': no, 'bal': balances()}


def book_xlsx(p):
    """SQ-3: file Excel sổ quỹ theo bộ lọc (mọi dòng, cũ → mới) + dòng tổng. Trả (bytes, số dòng)."""
    from openpyxl import Workbook
    from openpyxl.styles import Font
    f = _flt(p)
    rows, _ = _rows(f)
    r = book({**p, 'off': 0})
    wb = Workbook()
    ws = wb.active
    ws.title = 'Sổ quỹ'
    ws.append(['Ngày giờ', 'Chứng từ', 'Nguồn', 'Khoản mục', 'Người nộp / nhận', 'Quỹ', 'Thu', 'Chi', 'Ghi chú', 'Người lập'])
    for c in ws[1]:
        c.font = Font(bold=True)
    for x in rows:
        ws.append([timezone.localtime(x.at).strftime('%d/%m/%Y %H:%M'), x.no, SRCN.get(x.src, x.src), x.cat, x.who, ACCN[x.acc],
                   num(x.amt) if x.amt > 0 else None, num(-x.amt) if x.amt < 0 else None, x.note, x.by.name])
    ws.append([])
    kv = [('Từ ngày', f['d0'].strftime('%d/%m/%Y')), ('Đến ngày', f['d1'].strftime('%d/%m/%Y')), ('Quỹ', ACCN.get(f['acc'], 'Tiền mặt + Ngân hàng'))]
    kv += [('Đầu kỳ', r['b0'])] if r['full'] else []
    kv += [('Tổng thu', r['ti']), ('Tổng chi', r['to'])] + ([('Cuối kỳ', r['b1'])] if r['full'] else [])
    for k, v in kv:
        ws.append([k, v])
    freeze(ws, 'A2')
    for col, w in zip('ABCDEFGHIJ', (17, 14, 16, 24, 26, 12, 13, 13, 30, 14), strict=True):
        ws.column_dimensions[col].width = w
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue(), len(rows)
