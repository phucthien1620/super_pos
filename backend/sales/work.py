"""HH-5b Dịch vụ · công thợ ("đồng ý HH-C5b", wireframe dich-vu-cong.html). Sổ công (Work) lập khi bán dòng dịch vụ (lẻ hoặc trong combo bán kèm):
người làm = nhân viên (ghi công, không chi) | đối tác ngoài (Driver: thợ th / xe / nhà xe; phải trả) | để sau (Việc cần làm "Chưa giao thợ").
Trả công: tiền mặt / CK → phiếu chi PC "Trả công thợ" · trừ nợ (đối tác gắn khách nhóm Thợ) → phiếu điều chỉnh giảm nợ DCK. Trừ việc cũ trước.
Giao hàng xe ngoài: phí trả xe nằm trên phiếu giao (Ship.xfee), trả ở Giao nhận › Nộp tiền (mặc định a) — ở đây chỉ hiện, không trả lần hai."""
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from catalog.models import Setting
from catalog.services import dec, num, sv_of
from cash.services import post as cash
from core.errors import ApiError
from core.models import User, audit, next_no

from .models import Customer, Driver, Ship, Work

Z = Decimal(0)


def who_of(code):
    """'u:<id>' nhân viên đang dùng | 'x:<id>' đối tác ngoài | '' để sau."""
    k, _, i = str(code or '').partition(':')
    if not code:
        return ''
    if (k == 'u' and User.objects.filter(pk=i, is_active=True).exists()) or (k == 'x' and Driver.objects.filter(pk=i, arch=False).exists()):
        return f'{k}:{i}'
    raise ApiError('invalid', 'Người làm không có (chọn lại)', {'field': 'who'})


def unit_pay(p, w, user):
    """Tiền trả đối tác / 1 đơn vị: Chủ / Người nhà sửa được, nhân viên ngoài theo mặc định (vốn dịch vụ)."""
    return dec(w['pay'], 'who.pay') if user.mgr and isinstance(w, dict) and w.get('pay') is not None else (p.cost_fix or Z)


WAGE = Decimal(30000)  # DV-12C2 mức chung mặc định (đ / giờ), Chủ sửa


def wage_all():
    s = Setting.objects.filter(key='wage').first()
    return Decimal(str(s.value)) if s else WAGE


def wage(who):
    """Lương / giờ người làm 'u:<id>' (trống = mức chung); người khác / để sau = mức chung."""
    u = User.objects.filter(pk=who[2:]).only('wage').first() if str(who).startswith('u:') else None
    return u.wage if u and u.wage else wage_all()


def tm_cost(tm, who):
    return (Decimal(tm) * wage(who) / 60).quantize(Decimal(1)) if tm else None


def _von(c, x, w, who, tm, user, sc):
    """DV-12C4 vốn cả việc lúc bán (None = chưa có → Bổ sung vốn). Đối tác ngoài: theo tiền trả (pay, không ở đây).
    Chủ / Người nhà gõ vốn (w.v / lần) · nhân viên bán công gõ giá / ngoài danh mục qua hộp Thêm công → Chủ chốt (trừ HĐ trả sửa: tính theo thời gian) ·
    vốn cố định / thợ ngoài để sau = costFix · theo thời gian = phút × lương / giờ."""
    m, q = sv_of(c), w.get('_q')
    if user.mgr and 'v' in w:
        return None if w['v'] in (None, '') else dec(w['v'], 'who.v') * q
    if not user.mgr and 'tm' in w and (x.get('ad') or m['pm'] == 'go') and not sc:
        return None
    if m['vm'] == 'cd' or (m['vm'] == 'ng' and not who.startswith('u:')):
        return (c.cost_fix or Z) * q
    if tm:
        return tm_cost(tm, who)
    return False  # cách cũ: nhân viên 0, để sau = mặc định (dòng công ngoài danh mục: thiếu vốn)


def line_works(inv, i, x, p, qty, total, user, kids, sc=False):
    """Dòng HĐ → sổ công + vốn / đơn vị của phần dịch vụ (đối tác: trả đối tác · nhân viên / để sau: DV-12 theo cách tính vốn, _von).
    Dịch vụ lẻ: một việc (khoá ''). Combo bán kèm: mỗi thành phần dịch vụ một việc (khoá = mã hàng dịch vụ), tiền thu chia theo giá lẻ.
    w.tm = phút / lần (thiếu = thời gian chuẩn)."""
    ws, note = x.get('who') if isinstance(x.get('who'), dict) else {}, str(x.get('note') or '').strip()
    if p.svc:
        parts = [(p, '', Decimal(1), total, p.name + (f' · {note}' if note else ''))]
    else:
        le = sum((Decimal(str(k['le'])) for k in kids), Z)
        svc = {c.id: c for c in type(p).objects.filter(pk__in=[k['pid'] for k in kids if k.get('svc')])}
        parts = [(svc[k['pid']], k['pid'], Decimal(str(k['base'])), total * Decimal(str(k['le'])) / le if le else Z, k['name'])
                 for k in kids if k.get('svc')]
    cost, miss = Z, False
    for c, k, b, thu, name in parts:
        w = ws.get(k) if isinstance(ws.get(k), dict) else {}
        who = who_of(w.get('w'))
        u, q = unit_pay(c, w, user), b * qty
        try:
            tm = int(round(float(w['tm']) * float(q))) if w.get('tm') not in (None, '') else int(round(sv_of(c)['t'] * float(q)))
        except (TypeError, ValueError):
            raise ApiError('invalid', 'Thời gian làm: số phút', {'field': 'who.tm'}) from None
        if not 0 <= tm <= 100000:
            raise ApiError('invalid', 'Thời gian làm: 0–100.000 phút', {'field': 'who.tm'})
        v = None if who.startswith('x:') else _von(c, x, {**w, '_q': q}, who, tm, user, sc)
        if who.startswith('x:'):  # đối tác ngoài: vốn = tiền trả; công ngoài danh mục chưa ghi tiền trả → thiếu vốn (LT-1C3)
            miss |= bool(x.get('ad')) and not (user.mgr and w.get('pay') is not None)
            cost += b * u
        elif v is False:  # cách cũ (không gửi thời gian, không cách tính): nhân viên 0 · để sau = mặc định
            v = Z if who.startswith('u:') else None
            # LT-1C3 dòng "Công ngoài danh mục" (POS gửi ad) chưa ghi vốn công: thợ ngoài / để sau → dòng HĐ thiếu vốn (Bổ sung vốn)
            miss |= bool(x.get('ad')) and not who.startswith('u:') and not (user.mgr and w.get('pay') is not None)
            cost += Z if who.startswith('u:') else b * u
        elif v is None:
            miss = True
        else:
            cost += v / qty
        Work.objects.create(inv=inv, i=i, k=k, svc=c, name=name[:200], q=q, who=who, thu=thu.quantize(Decimal(1)), pay=u * q, tm=tm, von=v)
    return None if p.svc and miss else cost


def ret_back(inv, i, k, q, qty):
    """Khách trả dòng công ("Chưa làm"): bớt tiền thu + phải trả theo phần trả; đã trả đối tác thì còn âm (trừ lần trả sau)."""
    for w in Work.objects.filter(inv=inv, i=i, k=k or '', back=False):
        f = min(Decimal(1), q / qty) if qty else Decimal(1)
        w.thu, w.pay = (w.thu * (1 - f)).quantize(Decimal(1)), (w.pay * (1 - f)).quantize(Decimal(1))
        w.von = None if w.von is None else (w.von * (1 - f)).quantize(Decimal(1))
        w.back = f >= 1
        w.save(update_fields=['thu', 'pay', 'von', 'back'])


def _names():
    us = {f'u:{u.id}': u.name for u in User.objects.all()}
    return us | {f'x:{d.id}': d.name for d in Driver.objects.all()}


def _day(s, dflt):
    try:
        return date.fromisoformat(str(s)) if s else dflt
    except ValueError:
        raise ApiError('invalid', 'Ngày không hợp lệ (yyyy-mm-dd)') from None


def rows(user, frm=None, to=None):
    """Sổ công trong kỳ (mặc định tháng này) + phí xe ngoài trên phiếu giao. Việc chưa giao thợ: mọi kỳ.
    Nhân viên ngoài không nhận tiền trả / đã trả (rules/security.md)."""
    t = timezone.localdate()
    a, b = _day(frm, t.replace(day=1)), _day(to, t)
    tz = timezone.get_current_timezone()
    lo, hi = timezone.make_aware(datetime.combine(a, time.min), tz), timezone.make_aware(datetime.combine(b + timedelta(days=1), time.min), tz)
    nm, out = _names(), []
    from svc.models import ScItem
    qs = (Work.objects.filter(at__gte=lo, at__lt=hi) | Work.objects.filter(who='', back=False)).select_related('inv').order_by('at', 'id')
    # người dùng 2026-12-07 (SC gửi ngoài đã trả khách vẫn "Chưa giao thợ"): dòng không người làm của HĐ trả sửa không phải việc cần giao —
    # người sửa đã ghi ở phiếu sửa (thợ ngoài: sổ công riêng lúc nhận về; thợ trong tiệm: theo dòng công); phí kiểm tra / BH, tiền xe, LK mua ngoài không phải công
    qs = qs.exclude(who='', inv__no__in=ScItem.objects.exclude(inv='').values('inv'))
    for w in qs.distinct():
        o = {'id': w.id, 'no': w.inv.no if w.inv_id else w.ref, 'at': timezone.localtime(w.at).strftime('%d/%m'), 'src': w.src, 'name': w.name, 'q': num(w.q),
             'who': w.who, 'whoName': nm.get(w.who, ''), 'thu': num(w.thu), 'wty': num(w.wty), 'back': w.back}
        if user.mgr:
            o.update(pay=num(w.pay), paid=num(w.paid))
        out.append(o)
    for s in Ship.objects.filter(at__gte=lo, at__lt=hi, drv__startswith='x:', xfee__gt=0).select_related('inv').order_by('at'):
        o = {'id': 'pg:' + s.no, 'no': s.inv.no, 'at': timezone.localtime(s.at).strftime('%d/%m'), 'src': 'giao', 'name': f'Phí giao hàng · {s.no}', 'q': 1,
             'who': s.drv, 'whoName': nm.get(s.drv, ''), 'thu': num(s.fee if s.fee_by == 'Khách' else Z), 'wty': 0, 'back': False, 'ro': True}
        if user.mgr:
            o.update(pay=num(s.xfee), paid=num(s.xfee if s.st == 'xong' else Z), nop=s.nop)
        out.append(o)
    return {'rows': out, 'from': a.isoformat(), 'to': b.isoformat(), **partners(user)}


def partners(user):
    """Người làm: nhân viên đang dùng + đối tác ngoài (thợ, xe, nhà xe). Khách nhóm Thợ chưa gắn đối tác: gợi ý (chọn = tạo đối tác thợ)."""
    from .services import balances
    ds = list(Driver.objects.filter(arch=False).select_related('cust'))
    linked = {d.cust_id for d in ds if d.cust_id}
    tho = [c for c in Customer.objects.filter(group='Thợ', arch=False) if c.id not in linked]
    bal = balances([d.cust_id for d in ds if d.cust_id] + [c.id for c in tho]) if user.mgr else {}

    def debt(cid):
        return num(bal.get(cid, (Z, 0))[0]) if cid and user.mgr else 0
    wa = wage_all()  # DV-12C2: Chủ / Người nhà nhận lương / giờ để gợi ý vốn (POS Chủ mới hiện mức lương)
    us = User.objects.filter(is_active=True).order_by('id')
    return {'users': [{'id': f'u:{u.id}', 'name': u.name, **({'wg': num(u.wage or wa)} if user.mgr else {})} for u in us],
            **({'wg': num(wa)} if user.mgr else {}),
            'partners': [{'id': f'x:{d.id}', 'name': d.name, 'phone': d.phone, 'kind': d.kind, 'cid': d.cust_id or '', 'debt': debt(d.cust_id)} for d in ds],
            'tho': [{'cid': c.id, 'name': c.name, 'phone': c.phone, 'debt': debt(c.id)} for c in tho]}


@transaction.atomic
def add_partner(d, user, request):
    """Thêm thợ ngoài (từ hộp Người làm): gõ tên / SĐT, hoặc chọn khách nhóm Thợ (cid) → đối tác gắn khách đó (trả công trừ nợ được)."""
    c = Customer.objects.filter(pk=d.get('cid')).first() if d.get('cid') else None
    name = (c.name if c else str(d.get('name') or '')).strip()[:80]
    if not name:
        raise ApiError('invalid', 'Gõ tên thợ', {'field': 'name'})
    x = Driver.objects.create(name=name, phone=str((c.phone if c else d.get('phone')) or '')[:20], kind='th', cust=c)
    audit(request, 'partner_new', f'x:{x.id}', None, {'name': name, 'cid': c.id if c else ''})
    return {**partners(user), 'id': f'x:{x.id}'}


@transaction.atomic
def assign(wid, d, user, request):
    """Giao thợ sau (Việc cần làm) / đổi người làm. Đã trả công thì không đổi."""
    w = Work.objects.select_for_update().filter(pk=wid).first()
    if not w or w.back:
        raise ApiError('not_found', 'Không có việc này', status_code=404)
    if w.paid:
        raise ApiError('invalid', 'Việc đã trả công, không đổi người làm')
    before = {'who': w.who, 'pay': num(w.pay)}
    w.who = who_of(d.get('who'))
    if user.mgr and d.get('pay') is not None:
        w.pay = dec(d['pay'], 'pay') * w.q
    if w.who.startswith('x:'):  # DV-12: đối tác ngoài → vốn = tiền trả · nhân viên → theo thời gian (nếu có), giữ vốn đã chốt nếu không có thời gian
        w.von = None
    elif w.who.startswith('u:') and w.tm and sv_of(w.svc)['vm'] != 'cd':
        w.von = tm_cost(w.tm, w.who)
    w.save(update_fields=['who', 'pay', 'von'])
    audit(request, 'work_who', w.inv.no if w.inv_id else w.ref, before, {'who': w.who, 'pay': num(w.pay), 'id': w.id})
    return {'ok': True}


@transaction.atomic
def pay(d, user, request):
    """POST sales/work/pay {drv, amt, how: tm | ck | no, appr}: Chủ + Người nhà. Trừ nợ: Người nhà cần mã duyệt PIN Chủ (như điều chỉnh nợ)."""
    from purchase.models import Pay
    from .services import _adj
    if not user.mgr:
        raise ApiError('forbidden', 'Trả công: Chủ + Người nhà', status_code=403)
    drv = who_of(d.get('drv'))
    x = Driver.objects.select_related('cust').filter(pk=drv[2:]).first() if drv.startswith('x:') else None
    if not x:
        raise ApiError('invalid', 'Chọn đối tác ngoài', {'field': 'drv'})
    ws = list(Work.objects.select_for_update().filter(who=drv).order_by('at', 'id'))
    due, amt, how = sum((w.pay - w.paid for w in ws), Z), dec(d.get('amt'), 'amt'), d.get('how')
    if amt <= 0 or amt > due:
        raise ApiError('invalid', f'Số trả phải > 0 và không quá {num(due):,}đ còn phải trả'.replace(',', '.'), {'field': 'amt', 'due': num(due)})
    if how == 'no':
        if not x.cust:
            raise ApiError('invalid', f'{x.name} chưa gắn khách nhóm Thợ: không trừ nợ được', {'field': 'how'})
        no = _adj(x.cust, -amt, '', f'Trừ công thợ {x.name}', d.get('appr'), user, request).no
    elif how in ('tm', 'ck'):
        no = next_no('PC', Pay)
        cash(no, 'cong', 'tm' if how == 'tm' else 'nh', -amt, 'Trả công thợ', user, x.name)
    else:
        raise ApiError('invalid', 'Chọn cách trả', {'field': 'how'})
    rest = amt
    for w in ws:  # trừ việc cũ trước
        y = min(rest, w.pay - w.paid)
        if y > 0:
            w.paid += y
            rest -= y
            w.save(update_fields=['paid'])
    audit(request, 'work_pay', no, {'due': num(due)}, {'drv': drv, 'amt': num(amt), 'how': how})
    return {'no': no, 'amt': num(amt), **rows(user, d.get('from'), d.get('to'))}
