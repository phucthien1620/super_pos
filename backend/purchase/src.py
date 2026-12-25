"""NG-1 ("đồng ý NG-1" 2026-11-25, wireframe ng-1.html): nguồn hàng — món này mua của ai.
Mã lô in trên tem = L + số phiếu nhập (bỏ chữ, ≥ 4 số) + "·" + ngày nhập yymmdd (người dùng: khách không đoán được hàng nhập bao lâu).
Tra theo mã lô (chắc chắn) · theo HĐ bán (máy đoán nhập trước bán trước trên sổ kho) · mọi lần nhập. Nhân viên ngoài không nhận giá nhập."""
import re
from decimal import Decimal

from django.utils import timezone

from catalog.models import Product, StockMove
from core.errors import ApiError

from .models import Pn
from .services import prices2


def lot_of(pn_no, at):
    """PN000123 + ngày nhập → L0123·261125"""
    n = int(re.sub(r'\D', '', pn_no) or 0)
    return f'L{n:04d}·{timezone.localtime(at):%y%m%d}'


def _pn_no(q):
    """L0123 / l123 / L0123·261125 / PN000123 → PN000123 (không phải mã lô → None)"""
    m = re.match(r'^\s*(?:L|PN)\s*0*(\d+)', q or '', re.I)
    return f'PN{int(m[1]):06d}' if m else None


def _ins(pid, vid):
    """mọi lần nhập (phiếu nhập đã xác nhận) của hàng / loại, mới nhất trước"""
    ms = (StockMove.objects.filter(product_id=pid, doc__kind='nh', qty__gt=0, variant__key=vid) if vid else
          StockMove.objects.filter(product_id=pid, doc__kind='nh', qty__gt=0, variant__isnull=True)).select_related('doc').order_by('-doc__at', '-id')
    pns = {p.no: p for p in Pn.objects.filter(no__in={m.doc.no for m in ms}).select_related('supplier')}
    return [(m, pns.get(m.doc.no)) for m in ms]


def _row(m, pn, mgr, pid, vid):
    r = {'no': m.doc.no, 'lot': lot_of(m.doc.no, m.doc.at), 'd': timezone.localtime(m.doc.at).date().isoformat(), 'qty': float(m.qty),
         'sid': pn.supplier_id if pn else None, 'sup': (pn.supplier.name if pn and pn.supplier else (pn.place if pn else '')) or 'Mua lẻ'}
    if mgr and pn:  # NG-1 R2 (a): nhân viên ngoài không thấy giá nhập
        xs = [x for x in pn.lines if x.get('pid') == pid and (x.get('vid') or '') == (vid or '')]
        ln = next((x for x in xs if x.get('price')), xs[0] if xs else None)  # dòng mua trước, dòng tặng 0đ sau
        if ln:
            r.update(price=ln.get('price'), unit=ln.get('unit'), dT=ln.get('dT'), dV=ln.get('dV'))
            if ln.get('price') and ln.get('rb') is not None:
                r['g'] = prices2(ln, pn.data)  # GN-1 giá NCC · có chi phí
    return r


def _fifo(pid, vid, hd):
    """HĐ bán hd: món bán nằm ở lô nào nếu bán theo thứ tự nhập trước bán trước (theo sổ kho của hàng / loại).
    ponytail: đi hết sổ kho của một hàng (vài nghìn dòng là cùng); hàng hàng chục nghìn dòng thì cần mốc tồn theo kỳ."""
    f = {'variant__key': vid} if vid else {'variant__isnull': True}
    ms = list(StockMove.objects.filter(product_id=pid, **f).select_related('doc').order_by('doc__at', 'id'))
    sale = [m for m in ms if m.doc.no == hd and m.qty < 0]
    if not sale:
        return None
    out = sum(-m.qty for m in ms if m.qty < 0 and (m.doc.at, m.id) < (sale[0].doc.at, sale[0].id))
    pos, cum, lots = out + Decimal('0.0001'), Decimal(0), []
    for m in ms:
        if m.qty > 0 and (m.doc.at, m.id) < (sale[0].doc.at, sale[0].id):
            cum += m.qty
            lots.append(m)
            if cum >= pos:
                break
    hit = lots[-1] if lots and cum >= pos else None
    prev = next((m for m in reversed(lots[:-1]) if m.doc.kind == 'nh'), None) if hit else None
    return {'sale': sale[0], 'hit': hit, 'alt': prev}


def find(params, user):
    pid, vid, q = str(params.get('pid') or ''), str(params.get('vid') or ''), str(params.get('q') or '').strip()
    p = Product.objects.filter(pk=pid).first()
    if not p:
        raise ApiError('invalid', 'Không có hàng này', {'field': 'pid'})
    mgr = bool(getattr(user, 'mgr', False))
    ins = _ins(pid, vid)
    rows = [_row(m, pn, mgr, pid, vid) for m, pn in ins]
    out = {'rows': rows, 'hit': None}
    if not q:
        return out
    no = _pn_no(q)
    if no:
        r = next((x for x in rows if x['no'] == no), None)
        if r:
            out['hit'] = {'how': 'lot', **r}
        else:
            out['err'] = f'Phiếu {no} không có món này' if Pn.objects.filter(no=no).exists() else f'Không có phiếu nhập {no}'
        return out
    from sales.models import Invoice
    inv = Invoice.objects.filter(no__iexact=q).first() or (Invoice.objects.filter(no__endswith=q.zfill(6)).order_by('-at').first() if q.isdigit() else None)
    if not inv:
        out['err'] = f'Không có mã lô / hoá đơn "{q}"'
        return out
    g = _fifo(pid, vid, inv.no)
    if not g:
        out['err'] = f'HĐ {inv.no} không có món này'
        return out
    sold = {'no': inv.no, 'd': timezone.localtime(inv.at).date().isoformat()}
    h = g['hit']
    if not h:
        out['hit'] = {'how': 'hd', 'sold': sold, 'no': '', 'sup': '', 'kind': 'none'}
    elif h.doc.kind != 'nh':
        out['hit'] = {'how': 'hd', 'sold': sold, 'no': h.doc.no, 'sup': '', 'kind': h.doc.get_kind_display(), 'd': timezone.localtime(h.doc.at).date().isoformat()}
    else:
        r = next((x for x in rows if x['no'] == h.doc.no), None) or _row(h, Pn.objects.filter(no=h.doc.no).first(), mgr, pid, vid)
        out['hit'] = {'how': 'hd', 'sold': sold, **r}
    if g['alt']:
        a = g['alt']
        out['hit']['alt'] = next((x for x in rows if x['no'] == a.doc.no), None)
    return out


def last(ids):
    """tem: phiếu nhập gần nhất của nhiều hàng / loại "pid|vid,…" → {khoá: mã lô}"""
    out = {}
    for k in [x for x in str(ids or '').split(',') if x][:300]:
        pid, _, vid = k.partition('|')
        f = {'variant__key': vid} if vid else {'variant__isnull': True}
        m = StockMove.objects.filter(product_id=pid, doc__kind='nh', qty__gt=0, **f).select_related('doc').order_by('-doc__at', '-id').first()
        if m:
            out[k] = lot_of(m.doc.no, m.doc.at)
    return out
