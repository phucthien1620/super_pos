"""Bước 9 · nhiều máy (DUYỆT WIREFRAME POS · nhiều máy, 2026-10-11; "đồng ý NM-1…NM-3, NM-5", 2026-10-25).
P18 bill dùng chung: bill đang mở của mỗi máy đã nằm ở kho nháp (Draft pos-bills-<mã máy>); máy khác Xem / Nhận bill; Gửi bill sang quầy khác.
P19 xin duyệt từ xa: tới Chủ / Người nhà đang đăng nhập; người duyệt nhập PIN của mình → mã duyệt dùng một lần (như PIN tại quầy) trả về người gửi.
Mỗi máy gọi POST mm/sync ~3 giây / lần. ponytail: hỏi định kỳ thay WebSocket — đủ cho vài quầy trong tiệm; đổi sang đẩy khi cần nhanh hơn."""
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.decorators import method_decorator
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .auth import appr_token, lv_key, verify
from .errors import ApiError
from .models import ApprReq, Draft, MmOrder, Moved, Seat, User, audit

ONLINE, LIFE = 10, 300  # giây: quá ONLINE không thấy máy = đã thoát; yêu cầu duyệt hết hạn sau LIFE


def _may(d):
    m = str(d.get('may') or '')[:20]
    if not m:
        raise ApiError('invalid', 'Thiếu mã máy')
    return m


def _online():
    return Seat.objects.filter(at__gte=timezone.now() - timedelta(seconds=ONLINE)).select_related('user')


def _st(r):
    return 'het' if r.st == 'cho' and timezone.now() > r.exp else r.st


def _rq(r, me):
    """người duyệt nhận đủ bối cảnh; người gửi chỉ nhận kết quả + mã duyệt"""
    o = {'id': r.id, 'kind': r.kind, 'text': r.text, 'note': r.note, 'val': r.val, 'unit': r.unit, 'st': _st(r),
         'from': {'user': r.frm.name, 'quay': r.src_quay}, 'to': r.to.name, 'at': int(r.at.timestamp() * 1000), 'exp': int(r.exp.timestamp() * 1000),
         'by': r.by_quay, 'val2': r.val2, 'why': r.why}
    if me.id == r.to_id:
        o['ctx'] = r.ctx
    if me.id == r.frm_id and r.st in ('ok', 'muc'):
        o['tok'] = r.tok
    return o


def _bills(mine):
    """bill đang mở ở máy khác: từ kho nháp pos-bills-<mã máy>; tên quầy + người theo máy đang dùng"""
    seats = {s.may: s for s in Seat.objects.select_related('user')}
    on = {s.may for s in _online()}
    out = []
    for d in Draft.objects.filter(kind='pos', id__startswith='pos-bills-').exclude(id='pos-bills-' + mine):
        may, s = d.id[10:], seats.get(d.id[10:])
        for b in (d.data or {}).get('bills') or []:
            if b.get('lines'):
                out.append({'may': may, 'quay': s.quay if s else d.quay, 'user': s.user.name if s else d.by, 'on': may in on,
                            'at': int(d.at.timestamp() * 1000), 'paying': bool(s and may in on and s.paying == b.get('id')), 'bill': b})
    return out


def _ord(o):
    """đơn chờ tính tiền: bill quầy khác gửi (bill) · P20 đơn soạn (sd = {cust, lines} không giá, st, ai đang tính)"""
    x = {'id': o.id, 'kind': o.kind, 'from': {'may': o.src, 'quay': o.src_quay, 'user': o.by.name}, 'msg': o.msg,
         'at': int(o.at.timestamp() * 1000), 'to': o.to}
    if o.kind == 'soan':
        x.update(sd=o.data, st=o.st, by=f'{o.taker.name} · {o.tk_quay}' if o.taker else '', back=o.back, hd=o.hd)
    else:
        x['bill'] = o.data
    return x


class Sync(APIView):
    """POST {may, quay, paying, ack[]}: ghi máy đang dùng; trả máy đang dùng, bill máy khác, bill gửi tới, bill của máy này đã bị nhận đi, yêu cầu duyệt."""
    def post(self, request):
        u, d = request.user, request.data
        may = _may(d)
        Seat.objects.update_or_create(may=may, defaults={'quay': str(d.get('quay') or may)[:60], 'user': u, 'at': timezone.now(),
                                                         'paying': d.get('paying') if isinstance(d.get('paying'), int) else None})
        if d.get('ack'):
            Moved.objects.filter(may=may, id__in=[x for x in d['ack'] if isinstance(x, int)]).delete()
        ApprReq.objects.filter(at__lt=timezone.now() - timedelta(hours=1)).delete()
        on = [{'may': s.may, 'quay': s.quay, 'user': s.user.name, 'uid': s.user_id, 'role': s.user.role} for s in _online() if s.may != may]
        reqs = ApprReq.objects.select_related('frm', 'to').filter(to=u) if u.mgr else ApprReq.objects.none()
        MmOrder.objects.filter(kind='soan', st='xong', upd__lt=timezone.now() - timedelta(days=2)).delete()
        soan = Q(kind='soan', st__in=('cho', 'dang')) & (Q(to='') | Q(to=may)) & ~Q(src=may)
        from .ver import vers
        return Response({'ver': vers(), 'now': timezone.now().isoformat(), 'online': on, 'bills': _bills(may),
                         'orders': [_ord(o) for o in MmOrder.objects.select_related('by', 'taker').filter(Q(kind='bill', to=may) | soan).order_by('at')],
                         'moved': [{'id': m.id, 'bid': m.bid, 'to': m.to} for m in Moved.objects.filter(may=may)],
                         'reqs': [_rq(r, u) for r in reqs if _st(r) == 'cho'],
                         'mine': [_rq(r, u) for r in ApprReq.objects.select_related('frm', 'to').filter(frm=u, src=may)]})


class Grab(APIView):
    """P18 Nhận bill: POST {may: máy này, from: máy kia, bid}. Bill rời kho nháp máy kia (máy kia thấy "đã chuyển cho …"); đang thu tiền thì không nhận được."""
    @transaction.atomic
    def post(self, request):
        me, src, bid = _may(request.data), str(request.data.get('from') or ''), request.data.get('bid')
        d = Draft.objects.select_for_update().filter(pk='pos-bills-' + src).first()
        b = next((x for x in ((d.data or {}).get('bills') or []) if x.get('id') == bid), None) if d else None
        if not b:
            raise ApiError('gone', 'Bill không còn (đã thanh toán hoặc đã chuyển)', status_code=409)
        s = _online().filter(may=src).first()
        if s and s.paying == bid:
            raise ApiError('busy', f'{s.quay} đang thu tiền bill này, chưa nhận được', status_code=409)
        d.data = {**d.data, 'bills': [x for x in d.data['bills'] if x.get('id') != bid]}
        d.save(update_fields=['data'])
        seat = Seat.objects.filter(may=me).first()
        Moved.objects.create(may=src, bid=bid, to=f'{request.user.name} · {seat.quay if seat else me}')
        audit(request, 'mm_grab', f'{src}#{bid}', after={'to': me})
        return Response({'bill': b})


def moved_out(may, bills):
    """kho nháp pos-bills-<máy>: bỏ bill máy khác đã nhận (máy cũ chưa kịp biết mà ghi lại)"""
    gone = set(Moved.objects.filter(may=may).values_list('bid', flat=True))
    return [b for b in bills if b.get('id') not in gone] if gone else bills


class Send(APIView):
    """P18 Gửi bill: POST {may, to, msg, bill} → máy nhận thấy ở Các quầy › Đơn chờ tính tiền. DELETE mm/send/<id> = hoàn tác khi máy kia chưa mở."""
    def post(self, request):
        d = request.data
        may, to = _may(d), str(d.get('to') or '')[:20]
        if not to or to == may or not isinstance(d.get('bill'), dict):
            raise ApiError('invalid', 'Chọn quầy nhận')
        seat = Seat.objects.filter(may=may).first()
        o = MmOrder.objects.create(src=may, src_quay=seat.quay if seat else may, by=request.user, to=to, msg=str(d.get('msg') or '')[:200], data=d['bill'])
        audit(request, 'mm_send', o.id, after={'from': may, 'to': to})
        return Response({'id': o.id})

    def delete(self, request, oid):
        n, _ = MmOrder.objects.filter(pk=oid, by=request.user, kind='bill').delete()
        if not n:
            raise ApiError('gone', 'Quầy kia đã mở bill, không hoàn tác được', status_code=409)
        return Response(status=204)


class Take(APIView):
    """Nhận bill quầy khác gửi: POST mm/take/<id> {may} → trả bill, xoá đơn (chỉ máy được gửi tới).
    P20 đơn soạn: quầy nào rảnh / quầy được gửi tới nhận trước → st 'dang' (người soạn thấy "Đang tính"); quầy khác nhận sau bị báo."""
    @transaction.atomic
    def post(self, request, oid):
        may = _may(request.data)
        o = (MmOrder.objects.select_for_update(of=('self',)).select_related('by', 'taker')
             .filter(Q(kind='bill', to=may) | Q(kind='soan', to__in=('', may)), pk=oid).first())
        if o and o.kind == 'soan':
            if o.st != 'cho':
                why = f'Đơn đã được {o.taker.name} · {o.tk_quay} nhận trước' if o.st == 'dang' and o.taker else 'Đơn không còn chờ'
                raise ApiError('gone', why, status_code=409)
            seat = Seat.objects.filter(may=may).first()
            o.st, o.taker, o.tk_quay = 'dang', request.user, seat.quay if seat else may
            o.save(update_fields=['st', 'taker', 'tk_quay', 'upd'])
            audit(request, 'sd_take', o.id, after={'may': may})
            return Response({**_ord(o), 'user': o.by.name})
        if not o:
            raise ApiError('gone', 'Đơn không còn (đã nhận hoặc người gửi lấy lại)', status_code=409)
        b = o.data
        o.delete()
        return Response({'bill': b, 'from': o.src_quay, 'user': o.by.name, 'msg': o.msg})


class Back(APIView):
    """P20 ↩ Trả lại sửa: POST mm/back/<id> {may, msg (bắt buộc)} → người soạn thấy lời nhắn, sửa rồi gửi lại."""
    @transaction.atomic
    def post(self, request, oid):
        may, msg = _may(request.data), str(request.data.get('msg') or '').strip()[:200]
        if not msg:
            raise ApiError('invalid', 'Cần lời nhắn để người soạn biết sửa gì', {'field': 'msg'})
        o = MmOrder.objects.select_for_update().filter(pk=oid, kind='soan', st__in=('cho', 'dang')).first()
        if not o or (o.st == 'dang' and o.taker_id != request.user.id):
            raise ApiError('gone', 'Đơn không còn chờ (đã trả lại, đã thanh toán hoặc quầy khác đang tính)', status_code=409)
        seat = Seat.objects.filter(may=may).first()
        o.st, o.back, o.taker, o.tk_quay = 'tra', msg, request.user, seat.quay if seat else may
        o.save(update_fields=['st', 'back', 'taker', 'tk_quay', 'upd'])
        audit(request, 'sd_back', o.id, after={'msg': msg})
        return Response(_ord(o))


def _ctx(d, user):
    """bối cảnh cho người duyệt (máy chủ tự lấy, không tin quầy gửi): khách · nợ / hạn mức · hàng, giá xin, sàn, niêm yết, vốn, lãi · tóm tắt bill"""
    from catalog.models import Product
    from catalog.services import num, unit_need
    from sales.models import Customer
    from sales.services import _floor, balances
    rows = []
    c = Customer.objects.filter(pk=d.get('cid')).first() if d.get('cid') not in (None, '', 'walk') else None
    rows.append({'k': 'Khách', 't': (c.name if c else 'Khách mua nhanh') + (f" · nhóm giá {d.get('group')}" if d.get('group') else '')})
    if c:
        rows.append({'k': 'Nợ', 't': f'{num(balances([c.id]).get(c.id, (Decimal(0), 0))[0]):,.0f}đ / hạn mức {num(c.limit):,.0f}đ'.replace(',', '.')})
    ln = d.get('line') if isinstance(d.get('line'), dict) else None
    val, unit = None, ''
    if ln:
        p = Product.objects.filter(pk=ln.get('pid')).prefetch_related('vars').first()
        if not p:
            raise ApiError('invalid', 'Không có hàng')
        var = next((v for v in p.vars.all() if v.key == (ln.get('vid') or '')), None) if p.attrs is not None else None
        unit, f = str(ln.get('unit') or '')[:20], unit_need(p, var.key if var else None, ln.get('unit'))
        val = int(Decimal(str(ln.get('v') or 0)))
        cost = (var.cost if var else p.cost_fix)
        cost = int(cost * f) if cost is not None else None
        base = int((var.price if var else p.base or 0) * f)
        vn = lambda x: f'{x:,.0f}'.replace(',', '.')  # noqa: E731
        rows += [{'k': 'Hàng', 't': p.name + (f' {var.key}' if var else '') + f" × {ln.get('qty')} {unit}"}, {'k': 'Giá xin', 't': f'{vn(val)}đ/{unit}'},
                 {'k': 'Giá sàn · niêm yết', 't': f'{vn(int(_floor(p, var) * f))} · {vn(base)}đ'}]
        if cost is not None:
            pct = f' ({round((val - cost) * 100 / val)}%)' if val else ''
            rows += [{'k': 'Vốn', 'c': cost, 't': f'đ/{unit}'}, {'k': 'Lãi nếu duyệt', 'c': val - cost, 't': f'đ/{unit}{pct}'}]
    if d.get('bill'):
        rows.append({'k': 'Bill', 't': str(d['bill'])[:120]})
    return rows, val, unit


class Req(APIView):
    """P19 gửi xin duyệt: POST {may, to (id người duyệt đang đăng nhập), kind, text, note, cid, group, line?{pid,vid,unit,qty,v}, bill}."""
    def post(self, request):
        d = request.data
        may = _may(d)
        to = User.objects.filter(pk=d.get('to'), role__in=('chu', 'nha'), is_active=True).first()
        if not to or not _online().filter(user=to).exists():
            raise ApiError('invalid', 'Người duyệt không còn đăng nhập: nhập PIN tại quầy hoặc gọi điện', {'field': 'to'})
        ctx, val, unit = _ctx(d, request.user)
        seat = Seat.objects.filter(may=may).first()
        r = ApprReq.objects.create(kind=str(d.get('kind') or 'Cần duyệt')[:40], text=str(d.get('text') or '')[:300], note=str(d.get('note') or '')[:200],
                                   ctx=ctx, val=val, unit=unit, src=may, src_quay=seat.quay if seat else may, frm=request.user, to=to,
                                   key=lv_key(d['line'].get('pid'), d['line'].get('vid'), unit) if isinstance(d.get('line'), dict) else '',
                                   exp=timezone.now() + timedelta(seconds=LIFE))
        return Response(_rq(r, request.user))


@method_decorator(transaction.non_atomic_requests, name='dispatch')  # đếm sai PIN phải lưu dù trả lỗi (ATOMIC_REQUESTS sẽ hoàn tác)
class ReqOne(APIView):
    """POST mm/req/<id> {a}: người gửi a=huy; người duyệt a=ok | muc (val2) | no (why) + pin của mình → mã duyệt dùng một lần cho người gửi.
    Kiểm PIN nằm ngoài giao dịch: PIN sai vẫn được đếm và khoá như đăng nhập (giao dịch huỷ thì không mất lần đếm)."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'pin'

    def post(self, request, rid):
        u, d, a = request.user, request.data, request.data.get('a')
        r = ApprReq.objects.select_related('frm', 'to').filter(pk=rid).first()
        if not r:
            raise ApiError('gone', 'Yêu cầu không còn', status_code=409)
        if a == 'huy':
            if r.frm_id != u.id:
                raise ApiError('forbidden', 'Chỉ người gửi huỷ được', status_code=403)
            ApprReq.objects.filter(pk=r.id, st='cho').update(st='huy')
            r.refresh_from_db()
            return Response(_rq(r, u))
        if a not in ('ok', 'muc', 'no') or r.to_id != u.id:
            raise ApiError('forbidden', 'Yêu cầu không gửi tới bạn', status_code=403)
        if a == 'muc' and not (int(d.get('val2') or 0) > 0):
            raise ApiError('invalid', 'Gõ giá duyệt', {'field': 'val2'})
        if a == 'no' and not str(d.get('why') or '').strip():
            raise ApiError('invalid', 'Gõ lý do để quầy biết', {'field': 'why'})
        verify(request, u, str(d.get('pin', '')))
        seat = Seat.objects.filter(may=str(d.get('may') or '')).first()
        with transaction.atomic():
            r = ApprReq.objects.select_for_update(of=('self',)).select_related('frm', 'to').get(pk=r.id)
            if _st(r) != 'cho':
                raise ApiError('gone', {'het': 'Yêu cầu đã hết hạn', 'huy': 'Người gửi đã huỷ yêu cầu'}.get(_st(r), 'Yêu cầu đã được xử lý'), status_code=409)
            r.st, r.by_quay = a, f"{u.name} · {seat.quay if seat else 'từ xa'}"
            if a == 'muc':
                r.val2 = int(d['val2'])
            if a == 'no':
                r.why = str(d['why']).strip()[:200]
            if a in ('ok', 'muc'):
                r.tok = appr_token(u, r.frm, {r.key: r.val2 if a == 'muc' else r.val} if r.key and (r.val2 if a == 'muc' else r.val) else None)
            r.save()
        audit(request, 'approve_remote', r.id, after={'kind': r.kind, 'st': a, 'for': r.frm.name, 'val2': r.val2, 'by': r.by_quay}, user=u)
        return Response(_rq(r, u))
