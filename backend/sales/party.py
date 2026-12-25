"""DT-1 Đối tác (DUYỆT WIREFRAME DT-1, "đồng ý DT-C1"): hồ sơ khách đầy đủ (HĐ, HĐ khách lẻ cùng SĐT, phiếu khác, mua 12 tháng,
NCC liên kết, thợ ngoài) · cấn trừ khách ↔ NCC (2 phiếu điều chỉnh cùng lúc, không thêm loại phiếu) · danh sách xe / nhà xe / thợ ngoài."""
from datetime import timedelta

from django.db import transaction
from django.db.models import Count, F, Max, Q, Sum
from django.utils import timezone

from catalog.services import dec, num
from core import phones as ph
from core.auth import use_appr
from core.errors import ApiError
from core.models import audit

from .models import Customer, Driver, Invoice, Return, Ship, Work
from .services import Z, _adj, balances, cust_front, owed

N = 100  # HĐ / HĐ khách lẻ hiện trong hồ sơ (mặc định c: 100 gần nhất)


def _cust(cid, lock=False):
    q = Customer.objects.select_for_update() if lock else Customer.objects
    c = q.filter(pk=cid).first()
    if not c:
        raise ApiError('not_found', 'Không có khách', status_code=404)
    return c


def _d(at):
    return timezone.localdate(at).isoformat()


def _tho(c):
    return Driver.objects.filter(cust=c, kind='th', arch=False).first()


SC_END = {'tra', 'kho', 'huy'}  # phiếu sửa đã khép: không còn "quá hẹn"
QOPEN = {'Chưa gửi', 'Đã gửi'}  # báo giá còn mở (quá hiệu lực → "Quá hạn")


def _src(i, scs):
    """DT-3 nhãn nguồn HĐ: báo giá / đơn đặt (đợt) / phiếu sửa / giao tận nơi / bán tại quầy."""
    s = i.info.get('src') or {}
    if s.get('no'):
        return f"Từ báo giá {s['no']}" if s.get('kind') == 'quote' else f"Đơn đặt {s['no']}" + (f" · lần {s['batch']}" if s.get('batch') else '')
    if i.no in scs:
        return f'Từ phiếu sửa {scs[i.no]}'
    return 'Giao tận nơi' if i.info.get('delivery') else 'Bán tại quầy'


def _doc(x):
    """Báo giá / đơn đặt cho tab Phiếu khác: trạng thái, cờ dễ quên (quá hạn · còn cọc), tóm tắt."""
    from quotes.services import _today
    d, ls = x.data, x.data.get('lines') or []
    st, dl = d.get('status') or '', x.dl or Z
    if x.kind == 'quote':
        late = st in QOPEN and isinstance(d.get('expOff'), int) and d['expOff'] < _today()
        return {'no': x.no, 'k': 'Báo giá', 'st': 'Quá hạn' if late else st, 'd': _d(x.at), 'hot': late, 'x': f'{len(ls)} mặt hàng'}
    cc = f' · còn cọc {num(dl):,}'.replace(',', '.') if dl > 0 else ''
    return {'no': x.no, 'k': 'Đơn đặt', 'st': st, 'd': _d(x.at), 'hot': dl > 0, 'x': f'{len(ls)} mặt hàng{cc}'}


def _cong(code):
    """Công thợ ngoài chưa trả (sổ công HH-5b): phải trả − đã trả."""
    return Work.objects.filter(who=code).aggregate(a=Sum(F('pay') - F('paid')))['a'] or Z


def _hd(c, qs):  # qs đã xếp + cắt trang, kèm select_related('buyer')
    """Dòng tab Hoá đơn (DT-3 nguồn · có trả hàng · NL-1C3 người lấy · MHH-1 A2 người mua hộ), mới nhất trước."""
    from svc.models import ScItem
    invs = list(qs)
    nos = [i.no for i in invs]
    rets = set(Return.objects.filter(inv__no__in=nos).values_list('inv__no', flat=True))
    scs = dict(ScItem.objects.filter(inv__in=nos).values_list('inv', 'sc__no'))
    left = {o['no']: o['left'] for o in owed(c) if o['no']} if any(i.debt > 0 and i.customer_id == c.id for i in invs) else {}
    return [{'no': i.no, 'd': _d(i.at), 'total': num(i.total), 'left': left.get(i.no, 0), 'src': _src(i, scs), 'ret': i.no in rets,
             'pick': ((i.info or {}).get('pick') or {}).get('n', ''), **_who(c, i)} for i in invs]


def _who(c, i):
    """MHH-1 A2: HĐ người khác mua hộ c → "Mua hộ bởi" · HĐ c mua hộ người khác (c chịu nợ) → "Mua hộ cho" (người dùng 2026-11-21)."""
    if not i.buyer_id:
        return {}
    if i.buyer_id == c.id:
        return {'for': i.khach.name if i.khach_id else (i.walk.get('name') or 'Khách mua nhanh'), 'fid': i.khach_id or 'walk'}
    return {'by': i.buyer.name, 'bid': i.buyer_id}


def hd(cid, p):
    """GET sales/customers/<cid>/hd?by=self|<id người mua hộ>&o= (MHH-1 A2): lọc ở máy chủ, mọi HĐ (không chỉ 100 gần nhất), 100 mỗi lần."""
    c = _cust(cid)
    qs = Invoice.objects.filter(Q(customer=c) | Q(khach=c))
    by = str(p.get('by') or '')
    if by == 'self':
        qs = qs.filter(buyer__isnull=True)
    elif by.startswith('c:'):  # c mua hộ cho khách này (c chịu nợ)
        qs = qs.filter(buyer=c, khach__isnull=True) if by == 'c:walk' else qs.filter(buyer=c, khach_id=by[2:])
    elif by:
        qs = qs.filter(buyer_id=by)
    o = max(0, int(p.get('o') or 0))
    rows = _hd(c, qs.select_related('buyer', 'khach').order_by('-at', '-id')[o:o + N + 1])
    return {'rows': rows[:N], 'more': len(rows) > N}


def card(cid, user):
    """GET sales/customers/<cid>/card. Tiền mua 12 tháng, nợ NCC liên kết, công thợ: chỉ Chủ / Người nhà."""
    from quotes.models import Doc
    from svc.models import Sc
    from svc.services import ST
    c = _cust(cid)
    mine = Invoice.objects.filter(Q(customer=c) | Q(khach=c))  # KH-1: cả HĐ người mua hộ chịu nợ cho khách này
    hd = _hd(c, mine.select_related('buyer', 'khach').order_by('-at', '-id')[:N])
    ds = {ph.digits(p['n'])[-9:] for p in ph.of(c)} - {''}
    walk = []
    if ds:  # SĐT lưu có / không dấu cách: lọc thô 3 số cuối rồi so 9 số cuối. ponytail: 500 HĐ khách lẻ khớp thô mới nhất
        cond = Q()
        for x in ds:
            cond |= Q(walk__phone__icontains=x[-3:])
        for i in Invoice.objects.filter(cond, customer__isnull=True).order_by('-at')[:500]:
            if ph.digits(i.walk.get('phone'))[-9:] in ds and len(walk) < N:
                walk.append({'no': i.no, 'd': _d(i.at), 'name': i.walk.get('name') or '', 'phone': i.walk.get('phone') or '', 'total': num(i.total)})
    docs = [_doc(x) for x in Doc.objects.filter(customer=c).annotate(dl=Sum('deps__amt')).order_by('-at')[:50]]
    today = timezone.localdate()
    for s in Sc.objects.filter(customer=c).prefetch_related('items').order_by('-at')[:50]:
        its = list(s.items.all())
        late = bool(s.hen) and s.hen < today and any(i.st not in SC_END for i in its)
        docs.append({'no': s.no, 'k': 'Phiếu sửa / BH', 'st': 'Quá hẹn' if late else ' · '.join(dict.fromkeys(ST.get(i.st, i.st) for i in its)), 'd': _d(s.at),
                     'hot': late, 'x': ' · '.join(i.name for i in its)[:120] + (f' · hẹn {s.hen:%d/%m}' if s.hen else ' · chưa hẹn')})
    docs += [{'no': s.no, 'k': 'Phiếu giao', 'st': s.get_st_display(), 'd': _d(s.at), 'hot': s.st == 'cho', 'x': f'{s.inv.no} · {s.addr}'[:120]}
             for s in Ship.objects.filter(inv__customer=c).select_related('inv').order_by('-at')[:50]]
    docs.sort(key=lambda x: x['d'], reverse=True)
    t = _tho(c)
    by = [{'id': x['buyer_id'] or '', 'name': x['buyer__name'] or '', 'n': x['n']} for x in mine.exclude(buyer=c)
          .values('buyer_id', 'buyer__name').annotate(n=Count('id')).order_by('-n')]  # MHH-1 A2 chip lọc: tự mua ('') + từng người đã mua hộ
    by += [{'id': 'c:' + (x['khach_id'] or 'walk'), 'name': x['khach__name'] or 'Khách mua nhanh', 'n': x['n'], 'cho': True} for x in mine.filter(buyer=c)
           .values('khach_id', 'khach__name').annotate(n=Count('id')).order_by('-n')]  # c mua hộ cho người khác (c chịu nợ)
    out = {'hd': hd, 'hdBy': by if len(by) > 1 or (by and by[0]['id']) else [], 'walk': walk, 'docs': docs,
           **({'tho': {'id': f'x:{t.id}', 'name': t.name}} if t else {}),
           'drv': [{'id': f'x:{x.id}', 'kind': x.kind, 'name': x.name, **({'cong': num(_cong(f'x:{x.id}'))} if user.mgr and x.kind == 'th' else {})}
                   for x in Driver.objects.filter(cust=c, arch=False).order_by('kind')]}
    ow = {}  # MHH-2 C4: HĐ người khác mua hộ c và chịu nợ → nợ nằm ở sổ người đó (chỉ xem, không cộng vào nợ / hạn mức của c)
    for x in Invoice.objects.filter(khach=c, buyer=F('customer'), debt__gt=0).values('no', 'customer_id', 'customer__name'):
        ow.setdefault(x['customer_id'], [x['customer__name'], set()])[1].add(x['no'])
    na = [{'id': b, 'name': nm, 'amt': v} for b, (nm, nos) in ow.items() if (v := sum(o['left'] for o in owed(Customer(pk=b)) if o['no'] in nos)) > 0]
    if na:
        out['noAt'] = sorted(na, key=lambda x: -x['amt'])
    if user.mgr:
        since = timezone.now() - timedelta(days=365)
        buy = Invoice.objects.filter(customer=c, at__gte=since).aggregate(a=Sum('total'))['a'] or Z
        ret = Return.objects.filter(inv__customer=c, at__gte=since).aggregate(a=Sum('refund'))['a'] or Z
        out['buy'] = num(buy - ret)
        if c.sup_id:
            from purchase.services import debts
            out['sup'] = {'id': c.sup_id, 'name': c.sup.name, 'debt': num(debts().get(c.sup_id, Z))}
        if t:
            out['tho']['cong'] = num(_cong(f'x:{t.id}'))
    return out


@transaction.atomic
def offset(d, user, request):
    """POST sales/offset {cid, amt, note, appr}: giảm cùng lúc nợ khách (DCK) và nợ NCC liên kết (DC), không quá khoản nhỏ hơn.
    Chủ ghi ngay; Người nhà cần mã duyệt PIN Chủ (dùng một lần cho cả hai phiếu); nhân viên ngoài bị chặn."""
    from purchase import services as ps
    from purchase.models import Supplier
    if not user.mgr:
        raise ApiError('forbidden', 'Cấn trừ: chỉ Chủ / Người nhà', status_code=403)
    c = _cust(d.get('cid'), lock=True)
    s = Supplier.objects.select_for_update().filter(pk=c.sup_id).first()
    if not s:
        raise ApiError('invalid', 'Khách chưa liên kết NCC', {'field': 'cid'})
    amt = dec(d.get('amt'), 'amt')
    oc, os_ = balances([c.id]).get(c.id, (Z, 0))[0], ps.debts().get(s.id, Z)
    mx = min(oc, os_)
    if amt <= 0:
        raise ApiError('invalid', 'Nhập số tiền cấn trừ', {'field': 'amt'})
    if amt > mx:
        raise ApiError('invalid', f'Tối đa {num(max(mx, Z)):,}đ (khoản nhỏ hơn của hai bên)'.replace(',', '.'), {'field': 'amt', 'max': num(max(mx, Z))})
    by = use_appr(d.get('appr'), user, f'Cấn trừ {c.name} ↔ {s.name}', chu=True)
    note = str(d.get('note') or '').strip()[:100]
    a = _adj(c, -amt, '', f'Cấn trừ với NCC {s.name}' + (f' · {note}' if note else ''), None, user, request, ok=by)
    b = ps._adj(s, -amt, '', f'Cấn trừ với khách {c.name} · {a.no}' + (f' · {note}' if note else ''), None, user, request, ok=by)
    audit(request, 'offset', a.no, {'cust': num(oc), 'sup': num(os_)}, {'cid': c.id, 'sid': s.id, 'amt': num(amt), 'dck': a.no, 'dc': b.no})
    return {'dck': a.no, 'dc': b.no, 'amt': num(amt), 'cust': cust_front(c, balances([c.id])), 'supDebt': num(ps.debts().get(s.id, Z)),
            'by': by.name, 'at': timezone.localtime(a.at).strftime('%d/%m/%Y %H:%M')}


def drivers(user):
    """GET sales/drivers: xe ngoài · nhà xe · thợ ngoài (cả lưu trữ) + việc gần nhất (phiếu giao / sổ công) + khách liên kết;
    công chưa trả chỉ Chủ / Người nhà."""
    ship = dict(Ship.objects.exclude(drv='').values('drv').annotate(m=Max('at')).values_list('drv', 'm'))
    work = dict(Work.objects.exclude(who='').values('who').annotate(m=Max('at')).values_list('who', 'm'))
    out, (uses, mo) = [], _uses()
    ds = list(Driver.objects.select_related('cust').order_by('arch', 'kind', 'name'))
    bal = balances([x.cust_id for x in ds if x.cust_id]) if user.mgr else {}
    for x in ds:
        k = f'x:{x.id}'
        last = max([t for t in (ship.get(k), work.get(k)) if t], default=None)
        o = {'id': k, 'kind': x.kind, 'name': x.name, 'phone': x.phone, 'plate': x.plate, 'ben': x.ben, 'tuyen': x.tuyen, 'arch': x.arch,
             'cid': x.cust_id or '', 'cname': x.cust.name if x.cust else '', 'last': _d(last) if last else None, 'note': x.note,
             'viec': uses.get(x.id, 0), 'mo': mo.get(x.id, 0)}
        if user.mgr and x.cust_id:
            o['cdebt'] = num(bal.get(x.cust_id, (Z, 0))[0])
        if user.mgr and x.kind == 'th':
            o['cong'] = num(_cong(k))
        out.append(o)
    return out


def _uses():
    """Số việc của từng đối tác (phiếu giao, sổ công, đơn mua / trả NCC gửi nhà xe, phiếu sửa gửi thợ ngoài) → (tất cả, chưa xong).
    Có việc thì không xoá được; danh sách chỉ hiện việc chưa xong (hiện tất cả thì lâu ngày thành số lớn, không có ý nghĩa).
    Sổ công không tính chưa xong (việc đã làm lúc lập HĐ; công chưa trả hiện riêng)."""
    from collections import Counter

    from purchase.models import Po, Tn
    from purchase.services import OPEN_PO
    from svc.models import ScItem
    n, o = Counter(), Counter()

    def add(code, op):
        if code.startswith('x:') and code[2:].isdigit():
            n[int(code[2:])] += 1
            o[int(code[2:])] += op
    for code, st in Ship.objects.filter(drv__startswith='x:').values_list('drv', 'st'):
        add(code, st in ('cho', 'dang', 'nop'))
    for code in Work.objects.filter(who__startswith='x:').values_list('who', flat=True):
        add(code, 0)
    for i in ScItem.objects.only('ext', 'who', 'st'):
        op = i.st in ('nhan', 'kiem', 'cho', 'bg', 'xl', 'hang')
        add(i.ext.get('ref') or '', op)
        add(i.who, op)
    for j, op in [*((x, st in OPEN_PO) for x, st in Po.objects.exclude(xe={}).values_list('xe', 'st')),
                  *((x, st not in ('xong', 'huy')) for x, st in Tn.objects.exclude(ship={}).values_list('ship', 'st'))]:
        if str(j.get('xe') or '').isdigit():
            add('x:' + str(j['xe']), op)
    o += Counter()  # bỏ số 0
    return n, o


KINDS = {'xe': 'xe ngoài', 'nx': 'nhà xe', 'th': 'thợ ngoài'}


def _fill(x, d):
    """Tên / SĐT / biển số / bến / tuyến / ghi chú / khách liên kết (cid) · kiểm trùng SĐT cùng loại, một khách một đối tác mỗi loại."""
    name = str(d.get('name', x.name) or '').strip()[:80]
    if not name:
        raise ApiError('invalid', 'Gõ tên', {'field': 'name'})
    x.name = name
    for k, n in (('phone', 20), ('plate', 20), ('ben', 120), ('tuyen', 120), ('note', 200)):
        if k in d:
            setattr(x, k, str(d.get(k) or '').strip()[:n])
    p = ph.digits(x.phone)
    if len(p) >= 9:
        for y in Driver.objects.filter(kind=x.kind).exclude(pk=x.pk):
            if ph.digits(y.phone)[-9:] == p[-9:]:
                raise ApiError('invalid', f'SĐT trùng {KINDS[x.kind]} "{y.name}"', {'field': 'phone'})
    if 'cid' in d:
        x.cust = _cust(d['cid']) if d.get('cid') else None
        if x.cust and Driver.objects.filter(kind=x.kind, cust=x.cust, arch=False).exclude(pk=x.pk).exists():
            raise ApiError('invalid', f'Khách {x.cust.name} đã gắn {KINDS[x.kind]} khác', {'field': 'cid'})


@transaction.atomic
def add_drv(d, user, request):
    """POST sales/drivers {kind xe | nx | th, ...}: DT-3 thêm ngay ở Đối tác (mọi vai trò, như hộp Giao hàng / Người làm)."""
    if d.get('kind') not in KINDS:
        raise ApiError('invalid', 'Chọn loại', {'field': 'kind'})
    x = Driver(kind=d['kind'])
    _fill(x, d)
    x.save()
    audit(request, 'partner_new', f'x:{x.id}', None, {'kind': x.kind, 'name': x.name, 'phone': x.phone, 'cid': x.cust_id or ''})
    return {'id': f'x:{x.id}', 'drivers': drivers(user)}


def _drv(did, lock=False):
    i = str(did).removeprefix('x:')
    x = (Driver.objects.select_for_update() if lock else Driver.objects).filter(pk=i).first() if i.isdigit() else None
    if not x:
        raise ApiError('not_found', 'Không có', status_code=404)
    return x


@transaction.atomic
def del_driver(did, user, request):
    """DELETE sales/drivers/<id>: chỉ Chủ / Người nhà, chỉ khi chưa có việc nào (có việc: dùng Lưu trữ, lịch sử còn nguyên)."""
    if not user.can('xe_tho'):
        raise ApiError('forbidden', 'Xoá xe / nhà xe / thợ: Người nhà / Chủ', status_code=403)
    x = _drv(did, lock=True)
    n = _uses()[0].get(x.id, 0)
    if n:
        raise ApiError('invalid', f'{x.name} đã có {n} việc: dùng Lưu trữ (lịch sử còn nguyên)')
    before = {k: getattr(x, k) for k in ('kind', 'name', 'phone', 'plate', 'ben', 'tuyen', 'note')} | {'cid': x.cust_id or ''}
    audit(request, 'partner_del', f'x:{x.id}', before, None)
    x.delete()
    return drivers(user)


def save_driver(did, d, user, request):
    """PUT sales/drivers/<id>: sửa tên / SĐT / biển số / bến / tuyến / ghi chú / khách liên kết, lưu trữ (chỉ Chủ / Người nhà)."""
    if not user.can('xe_tho'):
        raise ApiError('forbidden', 'Sửa xe / nhà xe / thợ: Người nhà / Chủ', status_code=403)
    x = _drv(did, lock=True)
    before = {k: getattr(x, k) for k in ('kind', 'name', 'phone', 'plate', 'ben', 'tuyen', 'note', 'arch', 'cust_id')}
    x.arch = bool(d.get('arch', x.arch))
    k = d.get('kind') or x.kind
    if k != x.kind:  # DT-4: xe ngoài ⇄ nhà xe (cùng đối tác, phiếu cũ giữ; biển số / bến / tuyến loại cũ giữ, ẩn). Thợ ngoài có sổ công riêng: không đổi
        if {k, x.kind} != {'xe', 'nx'}:
            raise ApiError('invalid', 'Thợ ngoài không đổi loại' if 'th' in (k, x.kind) else 'Loại không hợp lệ', {'field': 'kind'})
        x.kind = k
    _fill(x, d)  # kiểm trùng SĐT / khách theo loại mới
    x.save()
    audit(request, 'driver_edit', f'x:{x.id}', before, {k: getattr(x, k) for k in before})
    return drivers(user)
