"""KH-1C5 · C6 hoa hồng giới thiệu (wireframe kh-1.html): % chốt lúc bán trên tiền hàng sau giảm (Invoice.hh) · trả hàng trừ theo phần trả
(tính khi xem, không sửa HĐ) · trả hoa hồng chỉ Chủ: trừ vào nợ (phiếu DCK) / tiền mặt / CK (phiếu chi) · nhân viên ngoài không nhận số tiền."""
from decimal import Decimal

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone

from catalog.services import dec, num
from cash.services import post as cash
from core.errors import ApiError
from core.models import audit

from .models import Customer, HhPay, Invoice, Return
from .services import Z, _adj, _make, balances, r0


def _back(invs):
    """{inv_id: hoa hồng trừ do trả hàng} = hh × tiền trả / tiền hàng sau giảm (tối đa hh)."""
    rf = dict(Return.objects.filter(inv__in=[i.id for i in invs]).values('inv_id').annotate(a=Sum('refund')).values_list('inv_id', 'a'))
    out = {}
    for i in invs:
        base = Decimal(str(i.info.get('sub', 0))) - Decimal(str(i.info.get('disc', 0)))
        if i.hh and rf.get(i.id) and base > 0:
            out[i.id] = min(i.hh, r0(i.hh * rf[i.id] / base))
    return out


def _paid(ids):
    return dict(HhPay.objects.filter(customer_id__in=ids).values('customer_id').annotate(a=Sum('amt')).values_list('customer_id', 'a'))


def roles(cid, user):
    """GET sales/customers/<cid>/roles: HĐ người này mua hộ hoặc giới thiệu, mới nhất trước (tab "Mua hộ / Giới thiệu")."""
    c = Customer.objects.filter(pk=cid).first()
    if not c:
        raise ApiError('not_found', 'Không có khách', status_code=404)
    invs = list(Invoice.objects.filter(Q(buyer=c) | Q(ref=c)).select_related('customer', 'khach').order_by('-at')[:300])
    bk = _back(invs) if user.mgr else {}
    rows = []
    for i in invs:
        kh = i.khach or i.customer
        r = {'no': i.no, 'd': timezone.localtime(i.at).strftime('%d/%m/%Y'), 'k': 'ref' if i.ref_id == c.id else 'buyer',
             'kh': kh.name if kh and kh.id != c.id else (i.walk.get('name') or 'Khách mua nhanh'), 'total': num(i.total),
             'goods': num(Decimal(str(i.info.get('sub', 0))) - Decimal(str(i.info.get('disc', 0)))), 'payer': i.customer_id == c.id}
        if user.mgr and r['k'] == 'ref' and i.hh:
            r.update(pct=num(i.hh_pct), hh=num(i.hh), back=num(bk.get(i.id, Z)))
        rows.append(r)
    out = {'rows': rows}
    if user.mgr:
        due = sum((i.hh - bk.get(i.id, Z) for i in Invoice.objects.filter(ref=c, hh__gt=0)), Z)  # mọi HĐ, không chỉ 300 dòng hiện
        paid = _paid([c.id]).get(c.id, Z)
        out.update(hh=num(due), paid=num(paid), left=num(max(Z, due - paid)), debt=num(balances([c.id]).get(c.id, (Z, 0))[0]),
                   pays=[{'no': p.no, 'd': timezone.localtime(p.at).strftime('%d/%m/%Y'), 'amt': num(p.amt), 'how': p.how, 'doc': p.doc, 'by': p.by.name}
                         for p in c.hh_pays.select_related('by').order_by('-at')[:50]])
    return out


def report(d0, d1):
    """GET sales/hh?from=&to= (Chủ / Người nhà): mỗi người giới thiệu một dòng — HĐ · tiền hàng · hoa hồng (đã trừ trả hàng) · đã trả · còn (tổng mọi kỳ)."""
    invs = list(Invoice.objects.filter(ref__isnull=False, at__date__gte=d0, at__date__lte=d1).select_related('ref'))
    bk = _back(invs)
    by = {}
    for i in invs:
        x = by.setdefault(i.ref_id, {'cid': i.ref_id, 'name': i.ref.name, 'n': 0, 'goods': Z, 'hh': Z})
        x['n'] += 1
        x['goods'] += Decimal(str(i.info.get('sub', 0))) - Decimal(str(i.info.get('disc', 0)))
        x['hh'] += i.hh - bk.get(i.id, Z)
    ids = list(by)
    alls = list(Invoice.objects.filter(ref_id__in=ids, hh__gt=0))
    ab, due = _back(alls), {}
    for i in alls:
        due[i.ref_id] = due.get(i.ref_id, Z) + i.hh - ab.get(i.id, Z)
    paid = _paid(ids)
    rows = [{**x, 'goods': num(x['goods']), 'hh': num(x['hh']), 'paid': num(paid.get(k, Z)), 'left': num(max(Z, due.get(k, Z) - paid.get(k, Z)))}
            for k, x in by.items()]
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
    doc = _adj(c, -amt, timezone.localdate().isoformat(), 'Trừ hoa hồng giới thiệu', None, user, request, ok=user).no if how == 'no' else ''
    p = _make(HhPay, 'HHG', customer=c, amt=amt, how=how, doc=doc, note=note, by=user)
    if how != 'no':
        cash(p.no, 'hh', 'tm' if how == 'tm' else 'nh', -amt, 'Trả hoa hồng giới thiệu', user, c.name, note)
    audit(request, 'hh_pay', p.no, {'left': num(left)}, {'cid': c.id, 'amt': num(amt), 'how': how, 'doc': doc})
    return {'no': p.no, **roles(c.id, user)}
