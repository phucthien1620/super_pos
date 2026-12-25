"""Lát E (DUYỆT MÔ TẢ Lát E + wireframe _shared/recon.js, "đồng ý T-1…T-6"): đối chiếu & chốt công nợ NCC + khách.
E-1 chốt: máy chủ tự tính nợ cuối kỳ từ sổ, số bên kia xác nhận phải khớp (lệch → ghi phiếu điều chỉnh trước); Người nhà cần mã PIN Chủ.
E-2 kỳ nối tiếp: có lần chốt trước thì kỳ mới bắt buộc từ ngày sau ngày chốt.
E-3 lệch sau chốt: client so sổ hiện tại với refs lúc chốt (frontend lib/recon.ts).
E-4 khoá kỳ: mọi dòng sổ nợ (SupMove / CustMove) có ngày ≤ ngày chốt bị chặn (409 rcn_locked; khác 423 locked = khoá đăng nhập) trừ khi request kèm
  X-Rcn-Ok: 1 (Chủ tự làm, đã xác nhận) hoặc X-Rcn-Appr: <mã duyệt PIN Chủ> (Người nhà). Kiểm ở một chỗ: lúc ghi dòng sổ, mọi đường ghi nợ đều qua đây.
E-6 sổ nợ khách theo ngày chứng từ (ngày tạo; điều chỉnh = ngày phiếu; nợ đầu kỳ = không ngày)."""
from contextvars import ContextVar
from datetime import date
from decimal import Decimal

from django.db import transaction
from django.db.models.signals import pre_save
from django.dispatch import receiver
from django.utils import timezone

from core.auth import use_appr
from core.errors import ApiError
from core.gio import LATE
from core.models import audit, next_no
from purchase.models import Supplier, SupMove
from purchase.services import ledger as sup_ledger
from sales.models import Customer, CustMove, DebtAdj, Receipt, Return
from sales.services import GN, gof, groups

from .models import Recon

Z = Decimal(0)
PASS = ContextVar('rcn_pass', default=None)


class Pass:
    """Middleware: đọc header xác nhận / mã duyệt cho chứng từ trong kỳ đã chốt, chỉ sống trong một request."""
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        t = PASS.set({'ok': request.headers.get('X-Rcn-Ok') == '1', 'tok': request.headers.get('X-Rcn-Appr') or '', 'by': None})
        try:
            return self.get_response(request)
        finally:
            PASS.reset(t)


def num(v):
    v = Decimal(v or 0)
    return int(v) if v == v.to_integral_value() else float(v)


def _mgr(user):
    if not user.mgr:
        raise ApiError('forbidden', 'Chỉ Chủ / Người nhà', status_code=403)


def last(kind, party):
    return Recon.objects.filter(kind=kind, party=party).order_by('-to', '-id').first()


def _dmy(d):
    return d.strftime('%d/%m/%Y')


def guard(kind, party, d, user):
    """E-4: d = ngày chứng từ (None = nợ đầu kỳ, trước mọi chứng từ)."""
    c = last(kind, party)
    if not c or (d is not None and d > c.to):
        return
    p = PASS.get() or {}
    if p.get('by'):  # mã duyệt đã dùng trong request này (một phiếu ghi nhiều dòng sổ)
        return
    if user.role == 'chu' and p.get('ok'):
        return
    why = f'Chứng từ ngày {_dmy(d) if d else "đầu kỳ"} thuộc kỳ đã chốt {c.no} (đến {_dmy(c.to)})'
    if p.get('tok') and user.role != 'chu':
        p['by'] = use_appr(p['tok'], user, why, chu=True)
        return
    raise ApiError('rcn_locked', why + ': ghi vào sẽ làm lệch biên bản' + ('' if user.role == 'chu' else ', cần PIN Chủ'),
                   {'no': c.no, 'to': c.to.isoformat(), 'chu': user.role == 'chu'}, status_code=409)


@receiver(pre_save, sender=SupMove)
def _sup_lock(sender, instance, **kw):
    if not instance.pk:
        guard('ncc', instance.supplier_id, instance.d, instance.by)


def _cust_d(m):
    if m.kind == 'dau':
        return None
    if m.kind == 'dc':
        a = DebtAdj.objects.filter(no=m.ref).first()
        return a.d if a else timezone.localdate()
    return timezone.localdate(m.at) if m.at else timezone.localdate()


@receiver(pre_save, sender=CustMove)
def _cust_lock(sender, instance, **kw):
    if not instance.pk and instance.amt:
        z, c = LATE.get(), last('kh', instance.customer_id)
        if z is not None and c and timezone.localdate(instance.at) <= c.to:  # bill gửi bù thuộc kỳ đã chốt: HĐ giữ ngày bán, dòng nợ vào ngày gửi
            instance.at = timezone.now()
            nay = timezone.localdate() <= c.to  # chốt đến chính hôm nay: vẫn ghi (nợ có thật), màn đối chiếu báo lệch sau chốt
            z.flag('ky', f'Ngày bán thuộc kỳ nợ đã chốt {c.no}: khoản nợ ghi vào ngày gửi' + (', biên bản lệch, cần chốt lại' if nay else ''))
            if nay:
                return
        guard('kh', instance.customer_id, _cust_d(instance), instance.by)


# ---------- sổ nợ theo ngày chứng từ (dùng chung NCC + khách): [{d, k, ref, inc, dec, why?, inv?, inD?}] cũ trước ----------
KRANK = {'dau': 0, 'bh': 1, 'pn': 1, 'tr': 2, 'tn': 2, 'tt': 3, 'coc': 3, 'ck': 3, 'dc': 4}


def cust_rows(c):
    ms = [m for m in CustMove.objects.filter(customer=c).order_by('id') if m.amt]
    whys = dict(DebtAdj.objects.filter(customer=c).values_list('no', 'why'))
    whys.update(Receipt.objects.filter(customer=c).values_list('no', 'how'))
    rows = [{'d': (d := _cust_d(m)) and d.isoformat(), 'k': m.kind, 'ref': m.ref, 'inc': num(max(m.amt, Z)), 'dec': num(max(-m.amt, Z)),
             'why': whys.get(m.ref, '')} for m in ms]
    gm = groups(c)
    if gm:  # MHH-2: người mua hộ chịu nợ thay khách → mỗi dòng gs {nhóm: tăng − giảm} để lọc / in đối chiếu theo nhóm
        al = dict(Receipt.objects.filter(customer=c).values_list('no', 'alloc'))
        al.update(DebtAdj.objects.filter(customer=c, amt__lt=0).values_list('no', 'alloc'))
        rv = dict(Return.objects.filter(inv__customer=c).values_list('no', 'inv__no'))
        for r, m in zip(rows, ms, strict=True):
            r['gs'] = _gs(m, gm, al, rv)
    return sorted(rows, key=lambda r: (r['d'] or '', KRANK.get(r['k'], 9)))


def _gs(m, gm, al, rv):
    """chia một dòng sổ theo nhóm: bán / CK không về theo HĐ; trả hàng theo HĐ gốc;
    thu nợ / điều chỉnh giảm theo HĐ được gạch, phần dư (trả trước) = Nợ khác."""
    if m.kind in ('bh', 'ck', 'tr'):
        return {gof(gm, rv.get(m.ref, m.ref))[0]: num(m.amt)}
    out, rest = {}, -m.amt
    for a in al.get(m.ref) or [] if m.amt < 0 else []:
        k, v = gof(gm, a['no'])[0], Decimal(str(a['amt']))
        out[k] = out.get(k, Z) - v
        rest -= v
    if rest:
        out['other'] = out.get('other', Z) - rest
    return {k: num(v) for k, v in out.items() if v}


def grp_of(c):
    """[[nhóm, tên]] cho tab Công nợ: Riêng mình → Mua hộ cho … (theo tên) → Nợ khác; [] khi không chia nhóm."""
    gm = groups(c)
    return [['me', GN['me']], *sorted({v for v in gm.values()}, key=lambda x: x[1]), ['other', GN['other']]] if gm else []


def rows_of(kind, party, user):
    if kind == 'ncc':
        return [{k: v for k, v in r.items() if k != 'bal'} for r in sup_ledger(party, '', '', user)['rows']]
    c = Customer.objects.filter(pk=party).first()
    if not c:
        raise ApiError('not_found', 'Không có khách', status_code=404)
    return cust_rows(c)


def _net(r):
    return Decimal(str(r['inc'])) - Decimal(str(r['dec']))


def front(r):
    return {'no': r.no, 'kind': r.kind, 'id': r.party, 'from': r.frm and r.frm.isoformat(), 'to': r.to.isoformat(), 'amt': num(r.amt), 'who': r.who,
            'note': r.note, 'prev': r.prev, 'by': r.by.name, 'at': timezone.localtime(r.at).strftime('%d/%m/%Y %H:%M'), 'refs': r.refs, 'doc': r.doc}


def state(kind, party, user):
    """GET: sổ nợ đủ (client tự cắt kỳ) + các lần chốt (mới trước)."""
    _mgr(user)
    if kind not in ('ncc', 'kh'):
        raise ApiError('invalid', 'kind: ncc | kh')
    out = {'rows': rows_of(kind, party, user)}
    if kind == 'kh' and (grp := grp_of(Customer.objects.get(pk=party))):
        out['grp'] = grp
    return {**out, 'list': [front(r) for r in Recon.objects.filter(kind=kind, party=party).order_by('-to', '-id')]}


@transaction.atomic
def close(d, user, request=None):
    """POST {kind, id, to, amt (bên kia xác nhận), who, note, appr}: kỳ = (ngày sau lần chốt trước | từ đầu) → to."""
    _mgr(user)
    kind, party = d.get('kind'), str(d.get('id') or '')
    if kind not in ('ncc', 'kh'):
        raise ApiError('invalid', 'kind: ncc | kh')
    (Supplier if kind == 'ncc' else Customer).objects.select_for_update().filter(pk=party).first()  # hai máy chốt cùng lúc: xếp hàng
    try:
        to = date.fromisoformat(str(d.get('to'))[:10])
    except ValueError:
        raise ApiError('invalid', 'Ngày chốt không đúng dạng', {'field': 'to'}) from None
    if to > timezone.localdate():
        raise ApiError('invalid', 'Không chốt ngày sau hôm nay', {'field': 'to'})
    pc = last(kind, party)
    if pc and to <= pc.to:
        raise ApiError('invalid', f'Đã chốt đến {_dmy(pc.to)} ({pc.no}): chọn ngày sau đó', {'field': 'to'})
    who = str(d.get('who') or '').strip()[:120]
    if not who:
        raise ApiError('invalid', 'Gõ tên người bên kia xác nhận', {'field': 'who'})
    rows = rows_of(kind, party, user)
    upto = [r for r in rows if not r['d'] or r['d'] <= to.isoformat()]
    end = sum((_net(r) for r in upto), Z)
    try:
        amt = Decimal(str(d.get('amt')))
    except Exception:
        raise ApiError('invalid', 'Số nợ bên kia xác nhận không hợp lệ', {'field': 'amt'}) from None
    if amt != end:
        raise ApiError('mismatch', f'Lệch {num(amt - end):+,}đ so với sổ ({num(end):,}đ): ghi phiếu điều chỉnh "Lệch khi đối chiếu" rồi chốt'.replace(',', '.'),
                       {'field': 'amt', 'end': num(end), 'diff': num(amt - end)})
    by = use_appr(d.get('appr'), user, 'Chốt đối chiếu công nợ', chu=True)
    frm = date.fromordinal(pc.to.toordinal() + 1) if pc else None
    refs = {}
    for r in upto:
        refs[r['ref']] = num(Decimal(str(refs.get(r['ref'], 0))) + _net(r))
    head = pc.amt if pc else Z
    inn = [r for r in rows if r['d'] and (frm is None or r['d'] >= frm.isoformat()) and r['d'] <= to.isoformat()] if pc else upto
    if pc:  # E-3: chứng từ ghi sau lần chốt trước mà ngày trong kỳ cũ → vào kỳ này
        old = {}
        for r in rows:
            if not r['d'] or r['d'] <= pc.to.isoformat():
                old[r['ref']] = old.get(r['ref'], Z) + _net(r)
        late = [{'d': pc.to.isoformat(), 'k': 'late', 'ref': k, 'inc': num(max(v - Decimal(str(pc.refs.get(k, 0))), Z)),
                 'dec': num(max(Decimal(str(pc.refs.get(k, 0))) - v, Z)), 'why': 'ghi sau chốt ' + pc.no}
                for k, v in {**{k: Z for k in pc.refs}, **old}.items() if v != Decimal(str(pc.refs.get(k, 0)))]
        inn = late + inn
    bal, out = head, []
    for r in inn:
        bal += _net(r)
        out.append({**r, 'bal': num(bal)})
    rc = Recon.objects.create(no=next_no('BB', Recon), kind=kind, party=party, frm=frm, to=to, amt=end, who=who, note=str(d.get('note') or '').strip()[:200],
                              prev=f'{pc.no} ngày {_dmy(pc.to)}' if pc else '', refs=refs, doc={'head': num(head), 'rows': out, 'end': num(bal)},
                              appr={'by': by.name} if by != user else {}, by=user)
    if request:
        audit(request, 'recon', rc.no, None, {'kind': kind, 'id': party, 'to': to.isoformat(), 'amt': str(end), 'who': who})
    return front(rc)
