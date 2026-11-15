"""BH-1 khách báo giao thiếu (DUYỆT WIREFRAME 2026-11-01, "đồng ý BH-C1"): HĐ đã xong, khách gọi lại báo thiếu hàng.
Ghi nhận (SL thiếu ≤ SL bán − đã trả − đang báo thiếu) → kiểm rồi xử lý một lần: giao bù (phiếu giao không thu tiền, không trừ kho thêm) ·
hoàn tiền / trừ nợ (phiếu trả lý do giao thiếu; hàng còn ở cửa hàng → cộng lại kho · thất lạc → không cộng, ghi ai chịu; nhân viên cần PIN) ·
không thiếu (ghi lý do)."""
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from catalog.services import dec, num
from core.auth import use_appr
from core.errors import ApiError
from core.models import audit

from .models import Invoice, Short
from .services import Z, _ret_check, give, r0
from .ship import make_bu

HOW = {'bu': 'giao bù', 'tra': 'hoàn tiền', 'khong': 'không thiếu'}


def _name(ln):
    return ln.product.name + (' ' + ln.variant.key if ln.variant else '')


def _front(x, ls):
    return {'id': x.id, 'hd': x.inv.no, 'cust': x.inv.customer.name if x.inv.customer_id else (x.inv.walk.get('name') or 'Khách mua nhanh'),
            'rows': x.rows, 'what': ' · '.join(f'{_name(ls[r["i"]])} thiếu {r["qty"]} {ls[r["i"]].unit}' for r in x.rows if r['i'] < len(ls)),
            'note': x.note, 'st': x.st, 'end': x.end, 'ref': x.ref, 'by': x.by.name, 'at': timezone.localtime(x.at).isoformat(timespec='minutes'),
            'val': num(sum((r0(ls[r['i']].total * Decimal(str(r['qty'])) / ls[r['i']].qty) for r in x.rows if r['i'] < len(ls)), Z))}


def _lines(inv):
    return sorted(inv.lines.select_related('product', 'variant'), key=lambda x: x.id)


def listing(days=30):
    """Báo thiếu đang kiểm (mọi ngày) + đã xử lý trong `days` ngày."""
    since = timezone.now() - timedelta(days=days)
    qs = Short.objects.exclude(st__in=('bu', 'tra', 'khong'), at__lt=since).select_related('inv__customer', 'by')
    qs = qs.prefetch_related('inv__lines__product', 'inv__lines__variant')
    return [_front(x, sorted(x.inv.lines.all(), key=lambda y: y.id)) for x in qs.order_by('-at')[:300]]


@transaction.atomic
def create(d, user, request):
    inv = Invoice.objects.select_for_update().filter(no=d.get('hd')).first()
    if not inv:
        raise ApiError('invalid', 'Không có hoá đơn', {'field': 'hd'})
    ls, used = _lines(inv), {}
    for r in inv.returns.all():
        for x in r.rows:
            if 'k' in x:  # HH-5a trả lẻ thành phần combo: không tính vào dòng bộ
                continue
            used[x['i']] = used.get(x['i'], Z) + Decimal(str(x['qty']))
    for o in inv.shorts.filter(st='kiem'):
        for x in o.rows:
            used[x['i']] = used.get(x['i'], Z) + Decimal(str(x['qty']))
    rows = []
    for n, x in enumerate(d.get('rows') or []):
        i, q = int(x.get('i', -1)), dec(x.get('qty') or 0, 'qty', n)
        if q <= 0:
            continue
        if not 0 <= i < len(ls):
            raise ApiError('invalid', 'Dòng không có trong hoá đơn')
        left = ls[i].qty - used.get(i, Z)
        if q > left:
            raise ApiError('invalid', f'{_name(ls[i])}: thiếu tối đa {num(left)} {ls[i].unit} (đã trừ phần đã trả / đang báo thiếu)', {'row': i})
        rows.append({'i': i, 'qty': num(q)})
    if not rows:
        raise ApiError('invalid', 'Chưa nhập SL thiếu')
    x = Short.objects.create(inv=inv, rows=rows, note=str(d.get('note') or '')[:200], by=user)
    audit(request, 'short', inv.no, None, {'id': x.id, 'rows': rows})
    return _front(x, ls)


@transaction.atomic
def act(sid, d, user, request):
    """how bu | tra {back kho | mat, who, pay Tiền mặt | Chuyển khoản | Trừ nợ, appr} | khong {why}."""
    x = Short.objects.select_for_update(of=('self',)).select_related('inv', 'inv__customer').filter(pk=sid).first()
    if not x:
        raise ApiError('not_found', 'Không có báo thiếu', status_code=404)
    if x.st != 'kiem':
        raise ApiError('invalid', f'Báo thiếu HĐ {x.inv.no} đã xử lý: {x.end}')
    how, ls, out = d.get('how'), _lines(x.inv), {}
    if how == 'bu':
        s = make_bu(x.inv, x.rows, user)
        x.ref, x.end = s.no, f'giao bù {s.no}'
        out['ship'] = s.no
    elif how == 'tra':
        mat, who = d.get('back') == 'mat', str(d.get('who') or '').strip()[:80]
        if mat and not who:
            raise ApiError('invalid', 'Thất lạc: ghi ai chịu', {'field': 'who'})
        by = use_appr(d.get('appr'), user, f'Hoàn tiền giao thiếu HĐ {x.inv.no}', perm='hoan_thieu')
        rows = [{'i': r['i'], 'qty': r['qty'], 'refund': num(r0(ls[r['i']].total * Decimal(str(r['qty'])) / ls[r['i']].qty))} for r in x.rows]
        why = 'Giao thiếu' + (f' · thất lạc: {who} chịu' if mat else '')
        k = _ret_check({'hd': x.inv.no, 'rows': rows, 'reason': why}, by)  # by: người duyệt (đã duyệt quá hạn đổi / trả)
        k['back'] = 'mat' if mat else 'kho'
        r = give(k, str(d.get('pay') or 'Tiền mặt'), user, request)
        pay = d.get('pay') or 'Tiền mặt'
        x.ref, x.end = r['no'], f'hoàn {num(k["refund"])}đ ({pay}) · {r["no"]}' + (f' · thất lạc: {who} chịu' if mat else ' · cộng lại kho')
        out.update(r)
    elif how == 'khong':
        why = str(d.get('why') or '').strip()[:160]
        if not why:
            raise ApiError('invalid', 'Ghi lý do không thiếu', {'field': 'why'})
        x.end = 'không thiếu: ' + why
    else:
        raise ApiError('invalid', 'Chọn cách xử lý')
    x.st, x.done_by, x.done_at = how, user, timezone.now()
    x.save()
    audit(request, 'short_' + how, x.inv.no, None, {'id': x.id, 'ref': x.ref})
    return {'short': _front(x, ls), **out}
