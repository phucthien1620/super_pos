"""KH-1C5 · C6 hoa hồng giới thiệu (wireframe kh-1.html): % chốt lúc bán trên tiền hàng sau giảm (Invoice.hh) · trả hàng trừ theo phần trả
(tính khi xem, không sửa HĐ) · trả hoa hồng chỉ Chủ: trừ vào nợ (phiếu DCK) / tiền mặt / CK (phiếu chi) · nhân viên ngoài không nhận số tiền."""
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, DecimalField, F, Q, Sum, Value
from django.db.models.fields.json import KT
from django.db.models.functions import Cast, Coalesce
from django.utils import timezone

from catalog.services import GO, dec, num
from cash.services import post as cash
from core.errors import ApiError
from core.models import audit

from .models import Customer, HhAdd, HhPay, Invoice, InvoiceLine, Return
from .services import Z, _adj, _make, balances, owed, r0


def _backs(invs):
    """{inv_id: {'r': đ, 'b': đ}} hưởng trừ do trả hàng (tính khi xem, không sửa HĐ). Dòng có hưởng (MHH-1): theo từng dòng = hưởng dòng × tiền trả / tiền dòng;
    HĐ cũ (KH-1): hoa hồng × tiền trả / tiền hàng sau giảm. Tối đa bằng hưởng lúc bán."""
    im = {i.id: i for i in invs if i.hh or i.hhb}
    rets = list(Return.objects.filter(inv_id__in=list(im)).values('inv_id', 'rows', 'refund')) if im else []
    if not rets:
        return {}
    ls = {}
    for x in InvoiceLine.objects.filter(inv_id__in={r['inv_id'] for r in rets}).order_by('id').values('inv_id', 'total', 'hh'):
        ls.setdefault(x['inv_id'], []).append(x)
    out = {}
    for r in rets:
        i, o, ll = im[r['inv_id']], out.setdefault(r['inv_id'], {'r': Z, 'b': Z}), ls.get(r['inv_id'], [])
        sub, disc = Decimal(str(i.info.get('sub', 0))), Decimal(str(i.info.get('disc', 0)))
        if any(x['hh'] for x in ll):
            for y in r['rows'] or []:
                x = ll[y['i']] if isinstance(y.get('i'), int) and 0 <= y['i'] < len(ll) else None
                g = x['total'] - (disc * x['total'] / sub if sub else Z) if x else Z  # tiền dòng sau giảm (tiền trả tính theo giá đã giảm)
                if x and x['hh'] and g > 0:
                    f = min(Decimal(1), Decimal(str(y.get('g0', y.get('refund')) or 0)) / g)
                    for k in x['hh']:
                        o[k] += r0(Decimal(str(x['hh'][k][1])) * f)
        elif i.hh and sub > disc:
            o['r'] += r0(i.hh * r['refund'] / (sub - disc))
    for k, o in out.items():
        o['r'], o['b'] = min(o['r'], im[k].hh), min(o['b'], im[k].hhb)
    return out


def _back(invs):
    """{inv_id: hoa hồng giới thiệu trừ do trả hàng} (KH-1)."""
    return {k: v['r'] for k, v in _backs(invs).items() if v['r']}


def due(ids):
    """{người: tiền hưởng mọi kỳ} = hưởng giới thiệu + hưởng mua hộ − trả hàng + hưởng thêm (MHH-1 Q5 một sổ mỗi người)."""
    ids = set(ids)
    invs = list(Invoice.objects.filter(Q(ref_id__in=ids, hh__gt=0) | Q(buyer_id__in=ids, hhb__gt=0)).only('id', 'ref_id', 'buyer_id', 'hh', 'hhb', 'info'))
    bk, out = _backs(invs), dict.fromkeys(ids, Z)
    for i in invs:
        b = bk.get(i.id, {})
        if i.ref_id in ids:
            out[i.ref_id] += i.hh - b.get('r', Z)
        if i.buyer_id in ids:
            out[i.buyer_id] += i.hhb - b.get('b', Z)
    for k, v in HhAdd.objects.filter(customer_id__in=ids).values('customer_id').annotate(a=Sum('amt')).order_by().values_list('customer_id', 'a'):
        out[k] += v
    return out


def _paid(ids):
    return dict(HhPay.objects.filter(customer_id__in=ids).values('customer_id').annotate(a=Sum('amt')).values_list('customer_id', 'a'))


GP = 50  # MHH-1 A1: HĐ mỗi lần mở một dòng


def _goods():
    """Tiền hàng sau giảm của HĐ (info.sub − info.disc) tính trong CSDL — không tải từng HĐ về."""
    d = DecimalField(max_digits=18, decimal_places=2)
    return Coalesce(Cast(KT('info__sub'), d), Value(Z, d)) - Coalesce(Cast(KT('info__disc'), d), Value(Z, d))


def _span(p):
    """from / to (yyyy-mm-dd) của kỳ; trống = mọi kỳ."""
    from datetime import date
    try:
        return [date.fromisoformat(p[k]) if p.get(k) else None for k in ('from', 'to')]
    except ValueError:
        raise ApiError('invalid', 'Ngày không đúng', {'field': 'from'}) from None


def _who(qs):
    """Khách được mua hộ / giới thiệu: khach (người mua hộ chịu nợ) hoặc customer; trùng chính người này = khách mua nhanh."""
    return qs.annotate(kid=Coalesce('khach_id', 'customer_id'))


def _sets(c, p):
    """MHH-1 A1 các nhóm HĐ của người này trong kỳ: self (tự mua, không ai mua hộ) · buyer (mua hộ) · ref (giới thiệu)."""
    d0, d1 = _span(p)
    q = Invoice.objects.all()
    if d0:
        q = q.filter(at__date__gte=d0)
    if d1:
        q = q.filter(at__date__lte=d1)
    return {'self': q.filter(customer=c, khach__isnull=True, buyer__isnull=True), 'buyer': _who(q.filter(buyer=c)), 'ref': _who(q.filter(ref=c))}


def _left(invs):
    """{no: còn nợ} cho các HĐ có ghi nợ — sổ nợ theo bên chịu nợ. ponytail: owed() mỗi bên chịu nợ, đủ khi một người mua hộ cho vài chục khách."""
    out = {}
    for cid in {i.customer_id for i in invs if i.customer_id}:
        out.update({o['no']: o['left'] for o in owed(Customer(pk=cid)) if o['no']})
    return out


def _adds(c, p):
    """Hưởng thêm của người c trong kỳ (theo ngày ghi)."""
    d0, d1 = _span(p)
    q = c.hh_adds.select_related('by', 'kh', 'inv')
    if d0:
        q = q.filter(at__date__gte=d0)
    if d1:
        q = q.filter(at__date__lte=d1)
    return list(q.order_by('-at'))


ON = {'all': 'cả người', 'kh': 'khách', 'inv': 'HĐ', 'line': 'dòng'}


def _on(a):
    return {'all': 'Cả người', 'kh': a.kh.name if a.kh else 'Khách mua nhanh', 'inv': a.inv.no if a.inv else '',
            'line': f'{a.inv.no if a.inv else ""} · dòng {(a.i or 0) + 1}'}[a.k]


def roles(cid, user, p=None):
    """GET sales/customers/<cid>/roles?from=&to= (MHH-1 A1 · B3 · B4): HĐ gom theo người — Mua cho chính mình · Mua hộ từng khách · Giới thiệu từng khách:
    số HĐ · tiền hàng (sau giảm, trừ trả hàng) · còn nợ · hưởng (Chủ / Người nhà: hưởng lúc bán − trả hàng + hưởng thêm của khách đó).
    Gom trong CSDL; danh sách HĐ tải khi mở (roles_inv). Tóm tắt sổ Tiền hưởng mọi kỳ: hh · paid · left."""
    c = Customer.objects.filter(pk=cid).first()
    if not c:
        raise ApiError('not_found', 'Không có khách', status_code=404)
    p = p or {}
    groups, adds = [], _adds(c, p) if user.mgr else []
    for k, qs in _sets(c, p).items():
        key, hf = Value('') if k == 'self' else F('kid'), {'ref': 'hh', 'buyer': 'hhb'}.get(k)
        ann = {'n': Count('id'), 'goods': Sum(_goods()), 'pay': Count('id', filter=Q(customer=c)), **({'h': Sum(hf)} if hf else {})}
        agg = list(qs.annotate(g=key).values('g').annotate(**ann).order_by())
        agg = [x for x in agg if x['n']]  # nhóm hằng (self) trên tập rỗng vẫn trả một dòng 0
        rf = dict(Return.objects.filter(inv__in=qs).annotate(g=Value('') if k == 'self' else Coalesce('inv__khach_id', 'inv__customer_id'))
                  .values('g').annotate(a=Sum('refund')).order_by().values_list('g', 'a'))
        dv = list(qs.filter(debt__gt=0).annotate(g=key).only('no', 'customer_id'))
        lf = _left(dv)
        names = dict(Customer.objects.filter(pk__in=[x['g'] for x in agg if x['g']]).values_list('id', 'name'))
        bi = list(qs.filter(Q(hh__gt=0) | Q(hhb__gt=0), returns__isnull=False).distinct().annotate(g=key)) if user.mgr and hf else []
        bk = _backs(bi)
        for x in agg:
            g = x['g'] if x['g'] and x['g'] != c.id else ''
            r = {'g': k if k == 'self' else f'{k}:{g or "walk"}', 'k': k, 'name': names.get(g, '') if g else ('' if k == 'self' else 'Khách mua nhanh'),
                 'n': x['n'], 'goods': num((x['goods'] or Z) - (rf.get(x['g']) or Z)), 'pay': x['pay'] if k == 'buyer' else 0,
                 'left': num(sum((Decimal(str(lf.get(i.no, 0))) for i in dv if i.g == x['g']), Z))}
            if user.mgr and hf:
                kk = 'r' if k == 'ref' else 'b'
                r['hh'] = num((x.get('h') or Z) - sum((bk.get(i.id, {}).get(kk, Z) for i in bi if i.g == x['g']), Z))
            old = next((y for y in groups if y['g'] == r['g']), None)  # mua nhanh: HĐ không hồ sơ và HĐ chính người này chịu nợ cùng gom về 'walk'
            if old:
                for f in ('n', 'goods', 'pay', 'left', 'hh'):
                    if f in r:
                        old[f] += r[f]
            else:
                groups.append(r)
    for a in adds:  # hưởng thêm theo khách / HĐ / dòng cộng vào dòng của khách đó (dòng mua hộ trước, không có thì giới thiệu)
        if a.k == 'all':
            continue
        g = next((y for y in groups if y['k'] != 'self' and y['g'].split(':')[1] == (a.kh_id or 'walk')), None)
        if g:
            g['hh'] = num(Decimal(str(g.get('hh', 0))) + a.amt)
    groups.sort(key=lambda r: (r['k'] != 'self', r['k'] == 'ref', -r['goods']))
    out = {'groups': groups}
    if user.mgr:
        h, paid = due([c.id])[c.id], _paid([c.id]).get(c.id, Z)
        out.update(hh=num(h), paid=num(paid), left=num(max(Z, h - paid)), debt=num(balances([c.id]).get(c.id, (Z, 0))[0]), hhr=c.hhr,
                   adds=[{'no': a.no, 'd': timezone.localdate(a.at).isoformat(), 'k': a.k, 'on': _on(a), 'pct': num(a.pct) if a.pct is not None else None,
                          'amt': num(a.amt), 'why': a.why, 'by': a.by.name} for a in adds],
                   pays=[{'no': p.no, 'd': timezone.localtime(p.at).strftime('%d/%m/%Y'), 'amt': num(p.amt), 'how': p.how, 'doc': p.doc, 'by': p.by.name}
                         for p in c.hh_pays.select_related('by').order_by('-at')[:50]])
    return out


def roles_inv(cid, user, p):
    """GET sales/customers/<cid>/roles/inv?g=self|buyer:<id>|ref:<id>|buyer:walk&from=&to=&o= — HĐ của một dòng A1, mới nhất trước, mỗi lần 50."""
    c = Customer.objects.filter(pk=cid).first()
    if not c:
        raise ApiError('not_found', 'Không có khách', status_code=404)
    g = str(p.get('g') or '')
    k, _, who = g.partition(':')
    sets = _sets(c, p)
    if k not in sets:
        raise ApiError('invalid', 'Nhóm không đúng', {'field': 'g'})
    qs = sets[k]
    if k != 'self':
        qs = qs.filter(Q(khach__isnull=True, customer__isnull=True) | Q(customer=c, khach__isnull=True)) if who == 'walk' else qs.filter(kid=who)
    o = max(0, int(p.get('o') or 0))
    invs = list(qs.select_related('customer').annotate(goods=_goods()).order_by('-at', '-id')[o:o + GP + 1])
    more, invs = len(invs) > GP, invs[:GP]
    rf = dict(Return.objects.filter(inv__in=invs).values('inv_id').annotate(a=Sum('refund')).order_by().values_list('inv_id', 'a'))
    lf, bk = _left([i for i in invs if i.debt > 0]), _backs([i for i in invs if i.id in rf]) if user.mgr else {}
    ad = dict(HhAdd.objects.filter(customer=c, inv__in=invs).values('inv_id').annotate(a=Sum('amt')).order_by().values_list('inv_id', 'a')) if user.mgr else {}
    rows = []
    for i in invs:
        r = {'no': i.no, 'd': timezone.localdate(i.at).isoformat(), 'total': num(i.total), 'goods': num((i.goods or Z) - rf.get(i.id, Z)),
             'left': lf.get(i.no, 0), 'payer': k == 'buyer' and i.customer_id == c.id, 'ret': i.id in rf}
        if user.mgr and k == 'ref' and (i.hh or i.id in ad):
            r.update(pct=num(i.hh_pct), hh=num(i.hh), back=num(bk.get(i.id, {}).get('r', Z)))
        if user.mgr and k == 'buyer' and (i.hhb or i.id in ad):
            r.update(hh=num(i.hhb), back=num(bk.get(i.id, {}).get('b', Z)), now=i.hhow == 'ngay')
        if i.id in ad:
            r['add'] = num(ad[i.id])
        rows.append(r)
    return {'rows': rows, 'more': more}


def _mine(c, no):
    inv = Invoice.objects.filter(no=no).first()
    if not inv or c.id not in (inv.buyer_id, inv.ref_id):
        raise ApiError('invalid', 'HĐ không có người này mua hộ / giới thiệu', {'field': 'no'})
    return inv, 'b' if inv.buyer_id == c.id else 'r'


def lines(cid, no, user):
    """GET sales/hh/lines?cid=&no= (Chủ / Người nhà, MHH-1 B3 bậc dòng): từng dòng HĐ — tiền dòng sau giảm · % · hưởng · trừ trả hàng · hưởng thêm của dòng."""
    c = Customer.objects.filter(pk=cid).first()
    if not c:
        raise ApiError('not_found', 'Không có khách', status_code=404)
    inv, k = _mine(c, no)
    sub, disc = Decimal(str(inv.info.get('sub', 0))), Decimal(str(inv.info.get('disc', 0)))
    ls = list(inv.lines.select_related('product', 'variant').order_by('id'))
    back = {}
    for r in inv.returns.all():
        for y in r.rows or []:
            i = y.get('i')
            g = ls[i].total - (disc * ls[i].total / sub if sub else Z) if isinstance(i, int) and 0 <= i < len(ls) else Z
            if g > 0:
                back[i] = back.get(i, Z) + Decimal(str(y.get('g0', y.get('refund')) or 0)) / g
    ad = dict(HhAdd.objects.filter(customer=c, inv=inv, k='line').values('i').annotate(a=Sum('amt')).order_by().values_list('i', 'a'))
    old = not any(x.hh for x in ls)  # HĐ trước MHH-1: hoa hồng giới thiệu một % cả bill
    out = []
    for i, x in enumerate(ls):
        g = x.total - (disc * x.total / sub if sub else Z)
        pc, a = (inv.hh_pct, r0(g * inv.hh_pct / 100)) if old and k == 'r' else [Decimal(str(v)) for v in (x.hh or {}).get(k, [0, 0])]
        nm = x.product.name + (f' {x.variant.key}' if x.variant_id else '') + (f' · {x.note}' if x.note and x.product_id == GO else '')
        bq = min(a, r0(a * min(Decimal(1), back.get(i, Z))))
        out.append({'i': i, 'name': nm, 'qty': num(x.qty), 'unit': x.unit, 'goods': num(r0(g)), 'pct': num(pc), 'hh': num(a), 'back': num(bq),
                    **({'add': num(ad[i])} if i in ad else {})})
    return {'no': inv.no, 'k': k, 'rows': out}


@transaction.atomic
def add(d, user, request):
    """POST sales/hh/add {cid, k: all | kh | inv | line, kh?, no?, i?, pct? | amt?, why, from?, to?} (Chủ / Người nhà, MHH-1 B3 hưởng thêm sau khi bán):
    % tính trên tiền hàng của bậc đó (all / kh: trong kỳ đang xem); số âm = điều chỉnh giảm. Chỉ ghi thêm."""
    if not user.mgr:
        raise ApiError('forbidden', 'Thêm hưởng: chỉ Chủ / Người nhà', status_code=403)
    c = Customer.objects.select_for_update().filter(pk=d.get('cid')).first()
    if not c:
        raise ApiError('invalid', 'Không có khách', {'field': 'cid'})
    k, why = str(d.get('k') or ''), str(d.get('why') or '').strip()[:200]
    if k not in ON:
        raise ApiError('invalid', 'Thêm hưởng cho: cả người / khách / HĐ / dòng', {'field': 'k'})
    if not why:
        raise ApiError('invalid', 'Ghi lý do', {'field': 'why'})
    inv, kh, i = None, None, None
    if k in ('inv', 'line'):
        inv, _ = _mine(c, str(d.get('no') or ''))
        kh = inv.khach if inv.khach_id else (inv.customer if inv.customer_id != c.id else None)
        base = Decimal(str(inv.info.get('sub', 0))) - Decimal(str(inv.info.get('disc', 0)))
        if k == 'line':
            ls = list(inv.lines.order_by('id').values_list('total', flat=True))
            i = d.get('i')
            if not isinstance(i, int) or not 0 <= i < len(ls):
                raise ApiError('invalid', 'Dòng không đúng', {'field': 'i'})
            sub = Decimal(str(inv.info.get('sub', 0)))
            base = ls[i] - (Decimal(str(inv.info.get('disc', 0))) * ls[i] / sub if sub else Z)
    else:
        gs = roles(c.id, user, d)['groups']
        if k == 'kh':
            g = str(d.get('kh') or '')
            gr = [x for x in gs if x['k'] != 'self' and x['g'].split(':')[1] == g]
            if not gr:
                raise ApiError('invalid', 'Khách không có trong kỳ', {'field': 'kh'})
            kh = Customer.objects.filter(pk=g).first()
            base = Decimal(str(gr[0]['goods']))
        else:
            base = sum((Decimal(str(x['goods'])) for x in gs if x['k'] != 'self'), Z)
    pct = None
    if d.get('pct') not in (None, ''):
        pct = dec(d.get('pct'), 'pct', min0=False)
        if abs(pct) > 100:
            raise ApiError('invalid', 'Phần trăm từ −100 tới 100', {'field': 'pct'})
        amt = r0(base * pct / 100)
    else:
        amt = r0(dec(d.get('amt'), 'amt', min0=False))
    if not amt:
        raise ApiError('invalid', 'Số tiền hưởng thêm khác 0', {'field': 'amt'})
    a = _make(HhAdd, 'HHT', customer=c, k=k, kh=kh, inv=inv, i=i, pct=pct, amt=amt, why=why, by=user)
    audit(request, 'hh_add', a.no, None, {'cid': c.id, 'k': k, 'kh': kh.id if kh else None, 'no': inv.no if inv else None, 'i': i,
                                          'pct': num(pct) if pct is not None else None, 'amt': num(amt), 'why': why})
    return {'no': a.no, 'amt': num(amt)}


def report(d0, d1):
    """GET sales/hh?from=&to= (Chủ / Người nhà, MHH-1 B3 sổ Tiền hưởng): mỗi người mua hộ / giới thiệu một dòng — HĐ · tiền hàng · hưởng trong kỳ
    (đã trừ trả hàng, cộng hưởng thêm) · đã trả · còn (mọi kỳ)."""
    invs = list(Invoice.objects.filter(Q(ref__isnull=False) | Q(buyer__isnull=False), at__date__gte=d0, at__date__lte=d1).select_related('ref', 'buyer'))
    bk = _backs(invs)
    by = {}
    for i in invs:
        g = Decimal(str(i.info.get('sub', 0))) - Decimal(str(i.info.get('disc', 0)))
        for p, h, kk in ((i.ref, i.hh, 'r'), (i.buyer, i.hhb, 'b')):
            if p:
                x = by.setdefault(p.id, {'cid': p.id, 'name': p.name, 'n': 0, 'goods': Z, 'hh': Z})
                x['n'] += 1
                x['goods'] += g
                x['hh'] += h - bk.get(i.id, {}).get(kk, Z)
    for a in HhAdd.objects.filter(at__date__gte=d0, at__date__lte=d1).select_related('customer'):
        by.setdefault(a.customer_id, {'cid': a.customer_id, 'name': a.customer.name, 'n': 0, 'goods': Z, 'hh': Z})['hh'] += a.amt
    ids = list(by)
    dd, paid = due(ids), _paid(ids)
    rows = [{**x, 'goods': num(x['goods']), 'hh': num(x['hh']), 'paid': num(paid.get(k, Z)), 'left': num(max(Z, dd.get(k, Z) - paid.get(k, Z)))}
            for k, x in by.items() if x['hh'] or dd.get(k) or paid.get(k)]
    return {'rows': sorted(rows, key=lambda r: -r['hh'])}


@transaction.atomic
def pay(d, user, request):
    """POST sales/hh/pay {cid, amt, how: no | tm | ck}: chỉ Chủ, không quá số còn phải trả; trừ nợ không quá nợ đang có."""
    if user.role != 'chu':
        raise ApiError('forbidden', 'Trả hoa hồng: chỉ Chủ', status_code=403)
    c = Customer.objects.select_for_update().filter(pk=d.get('cid')).first()
    if not c:
        raise ApiError('invalid', 'Không có khách', {'field': 'cid'})
    how, amt = str(d.get('how') or ''), dec(d.get('amt'), 'amt')
    if how not in ('no', 'tm', 'ck'):
        raise ApiError('invalid', 'Chọn cách trả: trừ vào nợ / tiền mặt / chuyển khoản', {'field': 'how'})
    left = Decimal(str(roles(c.id, user)['left']))
    if amt <= 0 or amt > left:
        raise ApiError('invalid', f'Số tiền từ 1đ tới số còn phải trả ({num(left):,}đ)'.replace(',', '.'), {'field': 'amt', 'left': num(left)})
    note = str(d.get('note') or '')[:200]
    doc = _adj(c, -amt, timezone.localdate().isoformat(), 'Trừ tiền hưởng mua hộ / giới thiệu', None, user, request, ok=user).no if how == 'no' else ''
    p = _make(HhPay, 'HHG', customer=c, amt=amt, how=how, doc=doc, note=note, by=user)
    if how != 'no':
        cash(p.no, 'hh', 'tm' if how == 'tm' else 'nh', -amt, 'Trả tiền hưởng mua hộ / giới thiệu', user, c.name, note)
    audit(request, 'hh_pay', p.no, {'left': num(left)}, {'cid': c.id, 'amt': num(amt), 'how': how, 'doc': doc})
    return {'no': p.no, **roles(c.id, user)}
