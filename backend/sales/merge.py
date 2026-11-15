"""DT-2C1 Gộp hồ sơ khách trùng (wireframe hm-lt-dt.html, chỉ Chủ + PIN): hồ sơ bị gộp (src) chuyển hết vào hồ sơ giữ lại (dst) — HĐ (cả vai mua hộ /
giới thiệu), sổ nợ + điểm, phiếu thu, điều chỉnh, báo giá / đơn đặt, phiếu sửa, liên kết thợ / xe, NCC liên kết, SĐT (tối đa 3, số thừa vào ghi chú),
địa chỉ, ghi chú hàng × khách. Giữ tên, nhóm giá, hạn mức của dst. src lưu trữ, ghi "đã gộp vào"; nhật ký đủ số dòng chuyển. Không có huỷ gộp."""
from django.db import transaction
from django.db.models import Q

from catalog.services import num
from core import phones as ph
from core.auth import use_appr
from core.errors import ApiError
from core.models import audit

from .models import Customer, CustMove, DebtAdj, Driver, HhPay, Invoice, Receipt
from .services import Z, balances, cust_front


def _pair(d, lock=False):
    q = Customer.objects.select_for_update() if lock else Customer.objects
    src, dst = q.filter(pk=d.get('src')).first(), q.filter(pk=d.get('dst')).first()
    if not src or not dst:
        raise ApiError('invalid', 'Chọn hồ sơ giữ lại', {'field': 'dst'})
    if src.id == dst.id:
        raise ApiError('invalid', 'Không gộp hồ sơ vào chính nó', {'field': 'dst'})
    if src.arch or dst.arch:
        raise ApiError('invalid', 'Hồ sơ đã lưu trữ: không gộp được', {'field': 'dst'})
    if src.sup_id and dst.sup_id and src.sup_id != dst.sup_id:
        raise ApiError('invalid', 'Cả hai hồ sơ đều liên kết NCC khác nhau: bỏ liên kết một bên trước', {'field': 'dst'})
    return src, dst


def _plan(src, dst):
    seen, ps = set(), []
    for p in ph.of(dst) + ph.of(src):
        k = ph.digits(p['n'])[-9:]
        if k and k not in seen:
            seen.add(k)
            ps.append(p)
    ps = [{**p, 'lb': f'Số {i + 1}'} if i and p.get('lb') == 'Chính' else p for i, p in enumerate(ps)]  # chỉ một số "Chính" (số 1 của hồ sơ giữ lại)
    keep, extra = ps[:ph.MAX], ps[ph.MAX:]
    have = {str(a.get('addr') or '').strip().lower() for a in dst.addrs or []}
    addrs = list(dst.addrs or []) + [a for a in src.addrs or [] if str(a.get('addr') or '').strip().lower() not in have]
    nk = {(n.get('pid'), n.get('vid'), n.get('text')) for n in dst.notes or []}
    notes = list(dst.notes or []) + [n for n in src.notes or [] if (n.get('pid'), n.get('vid'), n.get('text')) not in nk]
    return keep, extra, addrs, notes


def preview(d, user):
    """GET-như POST sales/merge/preview {src, dst}: số liệu sau gộp để Chủ xem trước."""
    if user.role != 'chu':
        raise ApiError('forbidden', 'Gộp hồ sơ: chỉ Chủ', status_code=403)
    src, dst = _pair(d)
    bal = balances([src.id, dst.id])
    keep, extra, addrs, _ = _plan(src, dst)
    n = lambda c: Invoice.objects.filter(Q(customer=c) | Q(khach=c) | Q(buyer=c) | Q(ref=c)).count()  # noqa: E731
    return {'src': {'id': src.id, 'name': src.name, 'hd': n(src)}, 'dst': {'id': dst.id, 'name': dst.name, 'hd': n(dst)},
            'hd': n(src) + n(dst), 'debt': num(bal.get(src.id, (Z, 0))[0] + bal.get(dst.id, (Z, 0))[0]),
            'pts': bal.get(src.id, (Z, 0))[1] + bal.get(dst.id, (Z, 0))[1], 'phones': keep, 'extra': [p['n'] for p in extra], 'addrs': len(addrs),
            'keep': {'group': dst.group, 'limit': num(dst.limit)},
            'diff': [k for k, a, b in (('Nhóm giá', src.group, dst.group), ('Hạn mức', src.limit, dst.limit)) if a != b]}


@transaction.atomic
def merge(d, user, request):
    """POST sales/merge {src, dst, appr}: chỉ Chủ, luôn cần PIN Chủ (mã duyệt) kể cả đang đăng nhập Chủ."""
    if user.role != 'chu':
        raise ApiError('forbidden', 'Gộp hồ sơ: chỉ Chủ', status_code=403)
    src, dst = _pair(d, lock=True)
    by = use_appr(d.get('appr'), user, f'Gộp hồ sơ {src.name} vào {dst.name}', chu=True, force=True)
    from quotes.models import Doc
    from svc.models import Sc
    before = cust_front(src, balances([src.id]))
    moved = {}
    for m, f in ((Invoice, 'customer'), (Invoice, 'khach'), (Invoice, 'buyer'), (Invoice, 'ref'), (CustMove, 'customer'), (Receipt, 'customer'),
                 (DebtAdj, 'customer'), (HhPay, 'customer'), (Doc, 'customer'), (Sc, 'customer'), (Driver, 'cust')):
        moved[f'{m.__name__}.{f}'] = m.objects.filter(**{f: src}).update(**{f: dst})  # ponytail: đổi người của chứng từ (cùng một người), nội dung giữ
    Invoice.objects.filter(customer=dst, khach=dst).update(khach=None)  # HĐ người mua hộ (src) chịu nợ cho chính dst
    keep, extra, addrs, notes = _plan(src, dst)
    ph.put(dst, keep)
    dst.addrs, dst.notes, dst.member = addrs, notes, dst.member or src.member
    if extra:
        dst.memo = (dst.memo + ' · ' if dst.memo else '') + 'SĐT từ hồ sơ gộp: ' + ', '.join(p['n'] for p in extra)
        dst.memo = dst.memo[:300]
    if src.sup_id and not dst.sup_id:
        sid = src.sup_id
        src.sup = None
        src.save(update_fields=['sup'])
        dst.sup_id = sid
    dst.save()
    src.arch, src.merged = True, dst.id
    src.memo = ((src.memo + ' · ') if src.memo else '') + f'Đã gộp vào {dst.name}'
    src.memo = src.memo[:300]
    src.save(update_fields=['arch', 'merged', 'memo'])
    audit(request, 'cust_merge', src.id, before, {'into': dst.id, 'name': dst.name, 'moved': moved, 'appr': by.name, 'extraPhones': [p['n'] for p in extra]})
    return {'cust': cust_front(dst, balances([dst.id])), 'moved': moved}
