"""Lát C · B8 Sổ chứng từ (DUYỆT WIREFRAME Mua hàng · Sổ chứng từ · Lát C, 2026-10-19): mọi chứng từ một chỗ, lấy từ các sổ đang có
(không bảng mới): HĐ bán · trả hàng · báo giá · đơn đặt · đợt giao · phiếu nhập · trả NCC · thu/chi · phiếu kho.
Lọc ngày (from trống = từ đầu, to trống = hôm nay), loại, từ tìm (không dấu, số / khách / NCC / tên hàng); 50 dòng một trang + tổng theo bộ lọc.
Quyền (C-4 / wireframe): nhân viên ngoài không nhận phiếu nhập, trả NCC, thu/chi (lộ giá nhập, quỹ).
ponytail: gộp và lọc chữ trong Python theo khoảng ngày; khi sổ lên hàng trăm nghìn chứng từ thì chuyển sang UNION + cột tìm không dấu trong CSDL."""
from core.xl import freeze
import unicodedata
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.utils import timezone

from catalog.models import Product, StockDoc
from catalog.services import num as _num
from cash.models import Cash
from core.errors import ApiError
from purchase.models import Adj, Pn, Tn
from quotes.models import Doc
from quotes.services import total as doc_total
from purchase.models import Supplier
from sales.models import Customer, DebtAdj, Invoice, Return

from .models import Recon

TYPES = ('ban', 'tra', 'bg', 'dd', 'gh', 'pn', 'tn', 'tc', 'dc', 'bb', 'kho', 'pmh')
NAMES = dict(zip(TYPES, (
    'HĐ bán', 'Trả hàng', 'Báo giá', 'Đơn đặt', 'Lần giao', 'Phiếu nhập', 'Trả NCC', 'Thu/Chi', 'Điều chỉnh nợ', 'Biên bản đối chiếu',
    'Phiếu kho', 'Phiếu mua hàng'), strict=True))
MGR_ONLY = {'pn', 'tn', 'tc', 'dc', 'bb'}  # dc (Lát D): phiếu điều chỉnh nợ NCC / khách · bb (Lát E): biên bản chốt đối chiếu
KHO = {'dau': 'Tồn đầu kỳ', 'dc': 'Điều chỉnh / kiểm kê', 'ra': 'Rã hàng', 'cl': 'Chuyển loại', 'xh': 'Xuất huỷ', 'nb': 'Dùng nội bộ', 'gh': 'Gộp hàng'}
PAGE = 50


def num(v):
    return _num(v if isinstance(v, Decimal) else Decimal(str(v or 0)))


def fold(s):
    s = unicodedata.normalize('NFD', str(s or '')).replace('đ', 'd').replace('Đ', 'd')
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower()


def _dmy(v):
    """yyyy-mm-dd → dd/mm (năm khác: dd/mm/yyyy)"""
    if not v:
        return ''
    return f'{v[8:10]}/{v[5:7]}' + ('' if v[:4] == str(timezone.localdate().year) else f'/{v[:4]}')


def _range(frm, to):
    try:
        f = date.fromisoformat(frm) if frm else None
        t = date.fromisoformat(to) if to else timezone.localdate()
    except ValueError:
        raise ApiError('invalid', 'Ngày lọc không đúng dạng (yyyy-mm-dd)') from None
    tz = timezone.get_current_timezone()
    lo = timezone.make_aware(datetime.combine(f, time.min), tz) if f else None
    hi = timezone.make_aware(datetime.combine(t + timedelta(days=1), time.min), tz)
    return f, t, lo, hi


def _at(qs, lo, hi):
    qs = qs.filter(at__lt=hi)
    return qs.filter(at__gte=lo) if lo else qs


def _row(k, no, at, who, amt, st, by, **kw):
    t = timezone.localtime(at) if isinstance(at, datetime) else None
    d = t.date() if t else at
    return {'k': k, 'no': no, 'd': d.isoformat(), 'tm': t.strftime('%H:%M') if t else '', 'who': who, 'amt': None if amt is None else num(amt),
            'st': st, 'by': by, **kw}


def _ln(name, qty, unit, tot=None, now=None):
    return {'name': name, 'qty': num(qty), 'unit': unit, 'total': None if tot is None else num(tot), **({'now': now} if now else {})}


def collect(types, lo, hi, f, t, mgr, ivf=None, one=None):
    """ivf: MHH-1 A3 lọc HĐ theo người mua hộ / giới thiệu ({'buyer_id': …}) — khi có, chỉ còn HĐ bán + phiếu trả của HĐ đó."""
    ivf = ivf or {}

    def at(qs, lo, hi):  # MA-1: one = tìm đúng một số phiếu (không quét cả sổ)
        return _at(qs.filter(no=one) if one and any(x.name == 'no' for x in qs.model._meta.fields) else qs, lo, hi)
    if ivf:
        types = types & {'ban', 'tra'}
    names = dict(Product.objects.values_list('id', 'name'))
    nm = lambda x: x.get('name') or names.get(x['pid'], x['pid']) + (f' {x["vid"]}' if x.get('vid') else '')  # noqa: E731
    from catalog.merge import follower
    fw = follower()

    def now(pid, vid):  # Gộp hàng: chứng từ giữ tên lúc lập, kèm hàng / loại đích hiện nay
        t = fw(pid, vid or '')
        return names.get(t[0], t[0]) + (f' {t[1]}' if t[1] else '') if t != (pid, vid or '') else None
    jl = lambda ls: [_ln(nm(x), x['qty'], x['unit'], num(x.get('net') or x.get('price') or 0) * num(x['qty']), now(x.get('pid'), x.get('vid')))  # noqa: E731
                     for x in ls]
    out = []
    if 'ban' in types:
        iq = Invoice.objects.filter(**ivf).select_related('customer', 'by', 'khach', 'buyer', 'ref').prefetch_related('lines__product', 'lines__variant')
        for v in at(iq, lo, hi):
            c = v.khach or v.customer  # KH-1: người mua hộ chịu nợ → khách hàng là khach
            who = c.name if c else (v.walk.get('name') or 'Khách mua nhanh') + (' · ' + v.walk['phone'] if v.walk.get('phone') else '')
            mh = {**({'mh': v.buyer.name + (' · chịu nợ' if v.buyer_id == v.customer_id else '')} if v.buyer_id else {}),
                  **({'gt': v.ref.name} if v.ref_id else {})}  # MHH-1 A3
            st = f'Còn nợ {num(v.debt):,}'.replace(',', '.') if v.debt > 0 else 'Đã thu'
            vk = lambda x: x.variant.key if x.variant_id else ''  # noqa: E731
            ls = [_ln(x.product.name + (f' {vk(x)}' if vk(x) else ''), x.qty, x.unit, x.total, now(x.product_id, vk(x)))
                  for x in v.lines.all()]
            kn = {**({'cid': c.id} if c else {}), **({'nk': c.nick} if c and c.nick else {})}  # KHG-1: tên gợi nhớ hiện / tìm trên màn hình (Excel sổ không có)
            out.append(_row('ban', v.no, v.at, who, v.total, st, v.by.name, lines=ls, **mh, **kn))
    if 'tra' in types:
        for r in at(Return.objects.filter(**{'inv__' + k: x for k, x in ivf.items()}).select_related('inv__customer', 'by'), lo, hi):
            c = r.inv.customer
            out.append(_row('tra', r.no, r.at, c.name if c else 'Khách mua nhanh', -r.refund, r.how, r.by.name, ref=r.inv.no, sub=r.reason))
    if types & {'bg', 'dd', 'gh'}:
        # đợt giao có thể sau ngày lập đơn: lấy mọi đơn lập trước "đến", lọc đợt theo ngày của đợt
        for x in at(Doc.objects.select_related('customer', 'by'), None if 'gh' in types else lo, hi):
            dd = x.data
            k = 'bg' if x.kind == 'quote' else 'dd'
            if k in types and (not lo or x.at >= lo):
                out.append(_row(k, x.no, x.at, x.customer.name if x.customer else 'Khách gọi ĐT', doc_total(dd), dd.get('status', ''), dd.get('staff') or x.by.name,
                                lines=jl(dd.get('lines', []))))
            if 'gh' in types:  # đợt giao lưu trong đơn đặt (ngày tuyệt đối = số thứ tự ngày)
                for b in dd.get('batches', []):
                    bd = date.fromordinal(b['off']) if isinstance(b.get('off'), int) and b['off'] > 0 else timezone.localtime(x.at).date()
                    if (f and bd < f) or bd > t:
                        continue
                    ls = dd.get('lines', [])
                    out.append(_row('gh', f'{x.no}·đ{b["n"]}', bd, x.customer.name, None, b.get('st', ''), dd.get('staff') or x.by.name, ref=x.no,
                                    lines=[_ln(nm(ls[y['i']]), y['qty'], ls[y['i']]['unit']) for y in b.get('lines', []) if y['i'] < len(ls)]))
    if mgr and 'pn' in types:
        for p in at(Pn.objects.select_related('supplier', 'by'), lo, hi):
            who = p.supplier.name if p.supplier else 'Mua lẻ' + (' · ' + p.place if p.place else '')
            out.append(_row('pn', p.no, p.at, who, p.data.get('payable') if p.st == 'nhap' else None, 'Đã nhập' if p.st == 'nhap' else 'Chờ nhập giá',
                            p.by.name, sub=' · '.join(x for x in ('HĐ NCC ' + p.inv if p.inv else '', _dmy(p.inv_date)) if x),
                            lines=jl(p.lines)))
    tns = set()
    if mgr and 'tn' in types:
        for x in at(Tn.objects.select_related('supplier', 'pn', 'by'), lo, hi):
            tns.add(x.no)
            st = {'gom': 'Đang gom', 'goi': 'Đã đóng gói', 'giao': 'Đã giao NCC · chờ xác nhận', 'huy': 'Đã huỷ'}.get(x.st) or (  # MH-2
                'Trừ nợ NCC' if x.how == 'debt' else 'Đổi hàng / không tính tiền' if x.how == 'none' else 'NCC hoàn tiền')
            out.append(_row('tn', x.no, x.at, x.supplier.name if x.supplier else 'Mua lẻ', -x.val if x.st == 'xong' else None, st, x.by.name,
                            ref=x.src or (x.pn.no if x.pn_id else ''), sub=x.why, lines=jl(x.lines or x.items)))
    if mgr and 'tc' in types:
        tns |= set(Tn.objects.values_list('no', flat=True))
        g = {}
        for c in at(Cash.objects.filter(src__in=('tay', 'pt', 'ncc')).select_related('by'), lo, hi).order_by('at'):
            if c.no in tns:
                continue
            r = g.get(c.no)
            if r:
                r['amt'] += c.amt
            else:
                g[c.no] = {'c': c, 'amt': c.amt}
        for no, r in g.items():
            c = r['c']
            out.append(_row('tc', no, c.at, c.who or c.cat, r['amt'], ('Thu' if r['amt'] >= 0 else 'Chi') + ' · ' + c.cat, c.by.name, sub=c.note))
    if mgr and 'dc' in types:  # Lát D: theo ngày trên phiếu (nợ đầu kỳ không ngày: ngày lập)
        for x, who, ncc in [*((a, a.supplier.name, 1) for a in Adj.objects.select_related('supplier', 'by')),
                            *((a, a.customer.name, 0) for a in DebtAdj.objects.select_related('customer', 'by'))]:
            dd = x.d or timezone.localtime(x.at).date()
            if (f and dd < f) or dd > t:
                continue
            st = ('Tăng' if x.amt > 0 else 'Giảm') + (' nợ NCC' if ncc else ' nợ khách') + ('' if x.d else ' · đầu kỳ')
            out.append(_row('dc', x.no, x.at if not x.d else dd, who, x.amt, st, x.by.name, sub=x.why, ncc=ncc))
    if mgr and 'bb' in types:  # Lát E · T-5: biên bản chốt đối chiếu, theo ngày lập
        names = {('ncc', x.id): x.name for x in Supplier.objects.all()} | {('kh', x.id): x.name for x in Customer.objects.all()}
        for x in at(Recon.objects.select_related('by'), lo, hi):
            out.append(_row('bb', x.no, x.at, names.get((x.kind, x.party), x.party), x.amt, f'Chốt đến {x.to.strftime("%d/%m/%Y")} · {x.who} xác nhận',
                            x.by.name, sub=x.note, ncc=int(x.kind == 'ncc'), pid=x.party))
    if 'kho' in types:
        for s in at(StockDoc.objects.filter(kind__in=KHO).select_related('by').prefetch_related('moves__variant'), lo, hi):
            out.append(_row('kho', s.no, s.at, s.why or KHO[s.kind], None, KHO[s.kind], s.by.name,
                            lines=[_ln(nm({'pid': m.product_id, 'vid': m.variant.key if m.variant_id else None}), m.qty, '') for m in s.moves.all()]))
    if 'pmh' in types:  # UD-1 đợt 2: phiếu mua hàng theo ngày phát · trạng thái + HĐ phát / HĐ dùng
        from sales.models import Voucher
        from sales.ud import ready
        today = timezone.localdate()
        for v in at(Voucher.objects.select_related('inv', 'used', 'customer').filter(**({'code': one} if one else {})), lo, hi):
            v = ready(v)
            st = {'cho': 'Chờ thu đủ', 'dung': f'Đã dùng · {v.used.no if v.used_id else ""}', 'huy': 'Đã huỷ'}.get(v.st) or ('Hết hạn' if v.exp < today else 'Còn · hạn ' + v.exp.strftime('%d/%m/%Y'))
            out.append(_row('pmh', v.code, v.at, v.customer.name if v.customer_id else 'Khách mua nhanh', v.v, st, '', ref=v.inv.no, sub=v.prog))
    return out


PRE = {'PM': {'pmh'}, 'HD': {'ban'}, 'TH': {'tra'}, 'BG': {'bg'}, 'DH': {'dd', 'gh'}, 'PN': {'pn'}, 'TN': {'tn'}, 'PT': {'tc'}, 'PC': {'tc'}}


def find(no, user):
    """MA-1 ("đồng ý" 2026-11-28): GET books/find?no=HD000290 — một chứng từ theo số cho ô tìm POS. Quyền như sổ chứng từ
    (nhân viên ngoài không nhận phiếu nhập / trả NCC / thu-chi) → {row | None, k: loại có quyền xem hay không}."""
    no = str(no or '').strip().upper()[:24]
    if no[:1] == 'T' and no[1:2].isdigit():  # OFF-1 số tạm in trên bill bán lúc mất kết nối → HĐ chính thức
        no = Invoice.objects.filter(tam=no).values_list('no', flat=True).first() or no
    want = PRE.get(no[:2], set())
    if want and not user.mgr and want <= MGR_ONLY:
        return {'row': None, 'deny': True}
    want -= set() if user.mgr else MGR_ONLY
    if not want:
        return {'row': None}
    _f, t, _lo, hi = _range(None, None)
    rows = [r for r in collect(want, None, hi, None, t, user.mgr, one=no) if r['no'] == no]
    return {'row': rows[0] if rows else None}


def search(p, user, every=False):
    """GET sổ chứng từ: from, to (yyyy-mm-dd), types (phẩy), q, page (từ 1). Trả {rows, n, page, pages, sum, types}."""
    f, t, lo, hi = _range(p.get('from'), p.get('to'))
    want = {x for x in (p.get('types') or ','.join(TYPES)).split(',') if x in TYPES}
    if not user.mgr:
        want -= MGR_ONLY
    ivf = {k + '_id': str(p[k]) for k in ('buyer', 'ref') if p.get(k)}
    rows = collect(want, lo, hi, f, t, user.mgr, ivf)
    toks = fold(p.get('q')).split()
    if toks:
        hay = lambda r: fold(' '.join([r['no'], r['who'], r.get('sub', ''), r.get('ref', ''), r.get('mh', ''), r.get('gt', ''), r.get('nk', ''),  # noqa: E731
                                       *(ln['name'] for ln in r.get('lines', []))]))
        rows = [r for r in rows if all(x in hay(r) for x in toks)]
    rows.sort(key=lambda r: (r['d'], r['tm'], r['no']), reverse=True)
    s = lambda k, sign=0: sum(r['amt'] or 0 for r in rows if r['k'] == k and (sign == 0 or (r['amt'] or 0) * sign > 0))  # noqa: E731
    tot = {'ban': s('ban') + s('tra')}
    if user.mgr:
        tot.update(nhap=s('pn') + s('tn'), thu=s('tc', 1), chi=-s('tc', -1))
    pg = max(1, int(p.get('page') or 1))
    return {'rows': rows if every else rows[(pg - 1) * PAGE:pg * PAGE], 'n': len(rows), 'page': pg, 'pages': max(1, -(-len(rows) // PAGE)), 'sum': tot,
            'types': [k for k in TYPES if user.mgr or k not in MGR_ONLY], 'from': f.isoformat() if f else None, 'to': t.isoformat()}


def xlsx(p, user):
    """Xuất Excel theo đúng bộ lọc (mọi trang)."""
    from io import BytesIO

    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.title = 'Sổ chứng từ'
    ws.append(['Ngày', 'Giờ', 'Số', 'Loại', 'Khách / NCC', 'Tiền', 'Trạng thái', 'Người lập', 'Ghi chú', 'Người mua hộ', 'Người giới thiệu'])
    for x in search(p, user, every=True)['rows']:
        ws.append([x['d'], x['tm'], x['no'], NAMES[x['k']], x['who'], x['amt'], x['st'], x['by'], x.get('sub') or x.get('ref') or '',
                   x.get('mh', ''), x.get('gt', '')])
    freeze(ws, 'A2')
    b = BytesIO()
    wb.save(b)
    return b.getvalue()
