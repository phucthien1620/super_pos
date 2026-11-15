"""Giao nhận (DUYỆT WIREFRAME Giao nhận, "đồng ý GN-1…GN-4"; BRD DLV-01..10). Phiếu giao tự lập khi lưu bill (make, gọi từ sell);
chuyển bước start → done / fail; tiền COD nằm ở người giao tới khi Nộp tiền (Chủ / Người nhà) → phiếu thu "Thu COD" + phiếu chi "Phí xe ngoài" vào Sổ quỹ.
Mặc định đã đồng ý: tồn trừ khi lập bill (không giữ chỗ); thu thiếu → nợ khách (khách mua nhanh: chỉ ghi lý do); giao thất bại → huỷ phần COD,
hàng về bằng phiếu trả hàng (không hoàn phần COD).
Giao nhận v2 (DUYỆT WIREFRAME 2026-10-31, "đồng ý GN-C1…C6"): GN2-1 khách CK lúc giao → CK chờ, chỉ Chủ / Người nhà xác nhận (phiếu thu "Thu COD (CK)"
ngay, không tính vào tiền nộp) · GN2-2 thu thiếu: Khách nợ (ghi vào HĐ gốc; vượt hạn mức / khách mua nhanh cần duyệt — khách mua nhanh tìm theo SĐT
hoặc tạo khách thân thiết) hoặc Lý do khác (cần duyệt) · GN2-3 SĐT người giao · GN2-4 Sửa đơn (HĐ sửa gắn vào phiếu Chờ giao, COD cộng / trừ) và
khách trả lại khi giao (số cần thu giảm; phiếu trả hàng về kho lúc Nộp tiền)."""
import re
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from cash.models import Cash
from cash.services import acc_of
from cash.services import post as cash
from catalog.services import dec, num
from core.errors import ApiError
from core.auth import use_appr
from core.models import User, audit, next_no

from .models import CustMove, Customer, Driver, Invoice, Ship

Z = Decimal(0)
MODE = {'ship': 'giao', 'bus': 'xe'}


def make(inv, dl, docx, batch, cod):
    """Bill có giao tận nơi (POS: delivery.on) hoặc đơn đặt nhận kiểu Giao tận nơi / Gửi xe → phiếu giao. Không giao → None."""
    r = (docx.data.get('recv') or {}) if docx else {}
    if dl and dl.get('on'):
        how, fee, by = 'giao', dl.get('fee') or 0, dl.get('feeBy') or 'Khách'
        name, phone, addr, zone, note, when = dl.get('name'), dl.get('phone'), dl.get('addr'), dl.get('zone'), dl.get('note'), dl.get('when')
    elif r.get('mode') in MODE:
        how, fee, by = MODE[r['mode']], r.get('fee') or 0, r.get('feeBy') or 'Khách'
        name, phone, addr, zone, note, when = r.get('name'), r.get('phone'), r.get('addr'), r.get('zone'), r.get('note'), r.get('when')
        if r.get('wt'):  # GH-1: ngày hẹn + giờ hẹn (đơn đặt); chưa chọn ngày = hôm nay
            when = f"{when or timezone.localdate().isoformat()} {r['wt']}"
    else:
        if cod:
            raise ApiError('invalid', 'COD (thu khi giao) chỉ dùng cho bill có giao hàng')
        return None
    who = inv.customer.name if inv.customer_id else (inv.walk.get('name') or 'Khách mua nhanh')
    s = Ship(no=next_no('PG', Ship), inv=inv, src=inv.no + (f' · {docx.no} đợt {batch}' if docx and batch else f' · {docx.no}' if docx else ''),
             name=str(name or who)[:120], phone=str(phone or (inv.customer.phone if inv.customer_id else inv.walk.get('phone') or ''))[:40],
             addr=str(addr or '')[:200], zone=str(zone or '')[:40], note=str(note or '')[:200], when=when_of(when), how=how,
             fee=dec(fee, 'fee'), fee_by='Cửa hàng' if by == 'Cửa hàng' else 'Khách', cod=cod, log=[_ev('cho', inv.by)])
    k, _, i = str((dl or {}).get('driver') or '').partition(':')  # POS hộp Giao hàng đã chọn người giao: gắn sẵn (vẫn ở Chờ giao)
    if (k == 'u' and User.objects.filter(pk=i, is_active=True).exists()) or (k == 'x' and Driver.objects.filter(pk=i, arch=False).exists()):
        s.drv = f'{k}:{i}'
        if k == 'x':  # HH-5b: POS ghi sẵn Trả xe (mặc định = phí thu khách); Giao nhận vẫn sửa được lúc giao
            s.xfee = dec(dl['xfee'] if dl.get('xfee') is not None else s.fee, 'xfee')
    s.save()
    return s


WHEN = re.compile(r'^\d{4}-\d{2}-\d{2}( ([01]\d|2[0-3]):[0-5]\d| Sáng| Chiều| Tối)?$')


def when_of(w):
    """GH-1 hẹn giao: 'YYYY-MM-DD' | 'YYYY-MM-DD HH:MM' | 'YYYY-MM-DD Sáng|Chiều|Tối' | ''."""
    w = str(w or '').strip()
    if w and not WHEN.match(w):
        raise ApiError('invalid', 'Giờ hẹn giao chưa đúng (VD 14:30, Sáng, Chiều, Tối)', {'field': 'when'})
    return w


def _ev(st, user, **kw):
    return {'st': st, 'at': timezone.now().isoformat(timespec='minutes'), 'by': user.name, **kw}


def _drv_of(code, users, drivers):
    k, _, i = (code or '').partition(':')
    return (users.get(i) if k == 'u' else drivers.get(i)) or ('', '')


def _rows(s):
    """Dòng hàng của phiếu: HĐ gốc + HĐ sửa đơn (more), trừ phần đã trả (phiếu trả). k = "HĐ:dòng", giá = đơn giá đã bán."""
    from .services import r0
    invs = [s.inv] + list(Invoice.objects.filter(no__in=s.more).prefetch_related('lines__product', 'lines__variant', 'returns')) if s.more else [s.inv]
    out = []
    for inv in invs:
        done = {}
        for r in inv.returns.all():
            for x in r.rows:
                if 'k' in x:  # HH-5a trả lẻ thành phần combo
                    continue
                done[x['i']] = done.get(x['i'], Z) + Decimal(str(x['qty']))
        for i, ln in enumerate(sorted(inv.lines.all(), key=lambda x: x.id)):
            q = ln.qty - done.get(i, Z) if not s.bu else Decimal(str(s.bu.get(str(i), 0)))  # BH-1 giao bù: chỉ các dòng thiếu
            if q > 0:
                out.append({'k': f'{inv.no}:{i}', 'name': ln.product.name + (' ' + ln.variant.key if ln.variant else ''), 'qty': num(q), 'unit': ln.unit,
                            'price': num(r0(ln.total / ln.qty)), 'q': q, 'ln': ln, 'inv': inv, 'i': i,
                            'note': ln.note if 's' in ln.npr else ''})  # GC-1: ghi chú dòng chọn in phiếu giao
    return out


def _ret_val(s, rows=None):
    from .services import r0
    rs = {r['k']: r for r in (rows if rows is not None else _rows(s))}
    return sum((r0(rs[k]['ln'].total * Decimal(str(q)) / rs[k]['ln'].qty) for k, q in (s.ret or {}).items() if k in rs), Z)


def need(s, rows=None):
    """Số cần thu khi giao sau khi trừ hàng khách trả lại (GN2-4)."""
    return max(Z, s.cod - _ret_val(s, rows))


def front(s, users, drivers):
    rows = _rows(s)
    dn, dp = _drv_of(s.drv, users, drivers)
    return {'no': s.no, 'hd': s.inv.no, 'src': s.src, 'name': s.name, 'phone': s.phone, 'addr': s.addr, 'zone': s.zone, 'note': s.note, 'when': s.when,
            'how': s.how, 'fee': num(s.fee), 'feeBy': s.fee_by, 'cod': num(s.cod), 'got': num(s.got) if s.got is not None else None, 'why': s.why,
            'fail': s.fail, 'st': s.st, 'drv': s.drv, 'drvName': dn, 'drvPhone': dp, 'xfee': num(s.xfee), 'nop': s.nop,
            'ckw': num(s.ckw), 'ck': num(s.ck), 'debt': num(s.debt), 'ret': s.ret or {}, 'more': s.more, 'need': num(need(s, rows)),
            'walk': not s.inv.customer_id, 'paid': num(_paid(s.inv)),
            'log': s.log, 'at': s.at.isoformat(), 'n': len(rows),
            'lines': [{k: r[k] for k in ('k', 'name', 'qty', 'unit', 'price')} | ({'note': r['note']} if r['note'] else {}) for r in rows[:40]],
            **({'hdNote': s.inv.note} if s.inv.info.get('nship') and s.inv.note else {})}  # GC-1C3


def state(days=7):
    """Phiếu chưa xong (mọi ngày) + phiếu xong trong `days` ngày · người giao (nhân viên đang dùng + xe ngoài), kèm SĐT (GN2-3)."""
    users = {str(u.id): (u.name, u.phone) for u in User.objects.filter(is_active=True)}
    ds = list(Driver.objects.filter(arch=False).exclude(kind='th'))  # HH-5b thợ ngoài không giao hàng
    drivers = {str(d.id): (d.name + (f' · {d.plate}' if d.plate else ''), d.phone) for d in ds}
    more = {str(d.id): {'kind': d.kind, 'ben': d.ben, 'tuyen': d.tuyen} for d in ds}  # MH-6 nhà xe
    since = timezone.now() - timedelta(days=max(1, min(int(days or 7), 90)))
    qs = (Ship.objects.exclude(st__in=('xong', 'tl', 'huy'), at__lt=since).select_related('inv', 'inv__customer')
          .prefetch_related('inv__lines__product', 'inv__lines__variant', 'inv__returns').order_by('-at')[:500])
    return {'ships': [front(s, users, drivers) for s in qs],
            'drivers': [{'id': 'u:' + i, 'name': n, 'phone': p, 'kind': 'nv'} for i, (n, p) in users.items()]
            + [{'id': 'x:' + i, 'name': n, 'phone': p, **more[i]} for i, (n, p) in drivers.items()]}


def _get(no, st):
    s = Ship.objects.select_for_update(of=('self',)).select_related('inv', 'inv__customer').filter(no=no).first()
    if not s:
        raise ApiError('not_found', 'Không có phiếu giao ' + no)
    if s.st not in st:
        raise ApiError('invalid', f'Phiếu {no} đang ở bước "{s.get_st_display()}"')
    return s


def _drv(code):
    k, _, i = str(code or '').partition(':')
    ok = (k == 'u' and User.objects.filter(pk=i, is_active=True).exists()) or (k == 'x' and Driver.objects.filter(pk=i, arch=False).exists())
    if not ok:
        raise ApiError('invalid', 'Chọn người giao', {'field': 'drv'})
    return f'{k}:{i}'


def _ret_in(s, raw, rows):
    """Khách trả lại khi giao: {"HĐ:dòng": SL} trong phạm vi hàng trên phiếu."""
    rs, out = {r['k']: r for r in rows}, {}
    for k, v in (raw or {}).items():
        q = dec(v or 0, 'ret')
        if q <= 0:
            continue
        if k not in rs:
            raise ApiError('invalid', 'Dòng trả lại không có trên phiếu', {'field': 'ret'})
        if q > rs[k]['q']:
            raise ApiError('invalid', f'{rs[k]["name"]}: trả lại tối đa {rs[k]["qty"]}', {'field': 'ret'})
        out[k] = num(q)
    return out


def _walk_cust(s):
    """GN2-2: khách mua nhanh xin nợ → tìm khách theo SĐT trên phiếu; chưa có thì tạo khách thân thiết (hạn mức 0)."""
    dg = re.sub(r'\D', '', s.phone)
    if len(dg) >= 8:
        for c in Customer.objects.filter(phone__icontains=dg[-4:]):
            if re.sub(r'\D', '', c.phone) == dg:
                return c
    return Customer.objects.create(id='g' + s.no.lower(), name=s.name or 'Khách', type='than', group='Lẻ', phone=s.phone[:20])


def _short(s, sh, d, user):
    """Thu thiếu sh khi giao (GN2-2): no = khách nợ (ghi vào HĐ gốc) · khac = lý do khác (cần duyệt)."""
    from .services import balances
    kind, why, inv = d.get('short'), s.why, s.inv
    if kind == 'khac':
        if not why:
            raise ApiError('invalid', 'Lý do khác: ghi lý do', {'field': 'why'})
        use_appr(d.get('appr'), user, f'Thu thiếu {num(sh):,}đ ({why})'.replace(',', '.'), perm='thu_thieu')
        return
    if kind != 'no':
        raise ApiError('invalid', f'Thu thiếu {num(sh):,}đ: chọn Khách nợ hoặc Lý do khác'.replace(',', '.'), {'field': 'short'})
    c = inv.customer
    if not c:
        use_appr(d.get('appr'), user, f'Khách mua nhanh nợ {num(sh):,}đ'.replace(',', '.'), perm='no_vuot')
        c = _walk_cust(s)
        Invoice.objects.filter(pk=inv.pk).update(customer=c)
    elif balances([c.id]).get(c.id, (Z, 0))[0] + sh > c.limit:
        use_appr(d.get('appr'), user, f'Nợ {c.name} vượt hạn mức {num(c.limit):,}đ'.replace(',', '.'), perm='no_vuot')
    Invoice.objects.filter(pk=inv.pk).update(debt=inv.debt + sh)  # nợ gắn HĐ gốc: sổ nợ / Thu nợ thấy đúng HĐ
    CustMove.objects.create(customer=c, kind='bh', ref=inv.no, amt=sh, by=user)
    s.debt = sh


@transaction.atomic
def act(no, d, user, request):
    """d = {do: start, drv, xfee} | {do: done, got, why, ret, short, appr} | {do: fail, why}
    | {do: ck, amt} (người giao: khách CK) | {do: ckok | ckno} (Chủ / Người nhà) | {do: ckx} (huỷ CK chờ) | {do: when, when} (GH-1 đổi hẹn)
    | {do: tl, pay: cash | ck | debt, appr} (GY-C4 khách tự lấy) | {do: huy, why, how: Tiền mặt | CK, appr} (GY-C4 huỷ đơn)."""
    do, extra = d.get('do'), {}
    if do in ('tl', 'huy'):
        return _gy(no, do, d, user, request)
    if do == 'start':
        s = _get(no, ('cho',))
        s.drv = _drv(d.get('drv'))
        s.xfee = dec(d.get('xfee') or 0, 'xfee') if s.drv.startswith('x:') else Z
        s.st = 'dang'
    elif do == 'ck':
        s = _get(no, ('dang',))
        amt, left = dec(d.get('amt') or 0, 'amt'), need(s) - s.ck
        if not Z < amt <= left:
            raise ApiError('invalid', f'Số CK từ 1 đến {num(left):,}đ'.replace(',', '.'), {'field': 'amt'})
        s.ckw = amt
        extra = {'amt': num(amt)}
    elif do in ('ckok', 'ckno'):
        if not user.can('ck_ok'):  # GN2-1: Chủ / Người nhà xem được tài khoản ngân hàng · QNV: nhân viên được tick
            raise ApiError('forbidden', 'Chỉ Chủ / Người nhà xác nhận tiền chuyển khoản', status_code=403)
        s = _get(no, ('dang',))
        if not s.ckw:
            raise ApiError('invalid', f'Phiếu {no} không có chuyển khoản chờ xác nhận')
        extra = {'amt': num(s.ckw)}
        if do == 'ckok':
            nt = next_no('NT', Cash)
            cash(nt, 'gh', acc_of('ck'), s.ckw, 'Thu COD (CK)', user, s.name, s.no)
            s.ck, extra['no'] = s.ck + s.ckw, nt
        s.ckw = Z
    elif do == 'ckx':
        s = _get(no, ('dang',))
        s.ckw = Z
    elif do == 'done':
        s = _get(no, ('dang',))
        if s.ckw:
            raise ApiError('invalid', f'Đang chờ xác nhận CK {num(s.ckw):,}đ: chờ cửa hàng hoặc huỷ CK'.replace(',', '.'))
        rows = _rows(s)
        s.ret = _ret_in(s, d.get('ret'), rows)
        nd = need(s, rows)
        got, s.why = dec(d.get('got') if d.get('got') not in (None, '') else nd - s.ck, 'got'), str(d.get('why') or '').strip()[:200]
        if got + s.ck > nd:
            raise ApiError('invalid', 'Không thu quá số cần thu', {'field': 'got'})
        if got + s.ck < nd:
            _short(s, nd - s.ck - got, d, user)
        s.got = got
        s.st = 'nop' if got or s.xfee or s.ret else 'xong'
    elif do == 'when':  # GH-1 Đổi hẹn: ai mở được phiếu thì đổi được, ghi nhật ký (từ → mới)
        s = _get(no, ('cho', 'dang'))
        w = when_of(d.get('when'))
        if w == s.when:
            raise ApiError('invalid', 'Giờ hẹn chưa đổi')
        extra, s.when = {'from': s.when, 'to': w}, w
    elif do == 'fail':
        s = _get(no, ('cho', 'dang'))
        why = str(d.get('why') or '').strip()[:200]
        if not why:
            raise ApiError('invalid', 'Ghi lý do giao thất bại', {'field': 'why'})
        if s.ck or s.ckw:
            raise ApiError('invalid', 'Khách đã chuyển khoản: không ghi giao thất bại, dùng "Khách trả lại" từng món')
        s.fail, s.why, s.got = True, why, Z  # phần COD huỷ; hàng về bằng phiếu trả hàng
        s.st = 'nop' if s.xfee and s.st == 'dang' else 'xong'
    else:
        raise ApiError('invalid', 'Thao tác không hợp lệ')
    s.log = [*s.log, _ev(s.st, user, do=do, **extra)]
    s.save()
    audit(request, 'ship_' + do, s.no, None, {'st': s.st, 'drv': s.drv, 'got': num(s.got) if s.got is not None else None, 'why': s.why,
                                              'ck': num(s.ck), 'debt': num(s.debt), 'ret': s.ret, **extra})
    if do == 'done' and d.get('nop') and s.st == 'nop':  # GN-7C1: người giao nộp tiền luôn (chỉ phiếu này) → thẳng Xong
        if not user.mgr:
            raise ApiError('forbidden', 'Chỉ Chủ / Người nhà nhận tiền nộp', status_code=403)
        return _settle([s], s.drv, d['nop'] if isinstance(d['nop'], dict) else {}, user, request)
    return state()


def _paid(inv):
    """Khách đã trả lúc lập bill (tiền mặt / CK / thẻ / trừ lương, trừ tiền thối) — GY-C4 huỷ đơn hoàn số này."""
    inf = inv.info or {}
    pm = inf.get('pay') or {}
    return max(Z, sum((Decimal(str(pm.get(m) or 0)) for m in ('cash', 'ck', 'card', 'salary')), Z) - Decimal(str(inf.get('change') or 0)))


def _fee_k(s):
    """Phí giao khách trả (đã nằm trong tiền HĐ / COD); cửa hàng chịu phí = 0."""
    return s.fee if s.fee_by == 'Khách' else Z


def _gy(no, do, d, user, request):
    """GY-C4 ("đồng ý GY-C1…C4", gop-y-1.html phần 5) — chỉ phiếu Chờ giao (hàng chưa rời cửa hàng), ghi log + nhật ký.
    tl = Khách tự lấy · không giao: phiếu → tl, phí giao khách trả bỏ (HĐ ghi feeOff, tiền HĐ gốc giữ nguyên để đối chiếu);
      còn phải thu = COD − phí → thu tại quầy (tiền mặt / CK: phiếu thu) hoặc ghi nợ (như thu thiếu khi giao); COD < phí (khách đã trả phí) → phiếu chi hoàn.
    huy = Huỷ đơn: lý do bắt buộc, nhân viên ngoài cần PIN Chủ / Người nhà; phiếu trả toàn bộ hàng về kho, hoàn tiền khách đã trả
      (tiền mặt / CK), gạch phần ghi nợ của HĐ; COD chưa thu thì thôi; phiếu → huy."""
    from .services import POINT, _ret_check, _ret_save, r0
    s = _get(no, ('cho',))
    inv, fee = s.inv, _fee_k(s)
    if do == 'tl':
        left, pay, extra = need(s) - fee, d.get('pay') or 'cash', {}
        if left > 0 and pay == 'debt':
            _short(s, left, {'short': 'no', 'appr': d.get('appr')}, user)
        elif left > 0:
            nt = next_no('NT', Cash)
            cash(nt, 'gh', acc_of(pay), left, 'Thu tại quầy (khách tự lấy)', user, s.name, s.no)
            s.got, extra['no'] = left, nt
        elif left < 0:  # khách đã trả cả phí giao lúc lập bill → hoàn phần phí
            nt = next_no('NT', Cash)
            cash(nt, 'gh', acc_of(pay), left, 'Hoàn phí giao (khách tự lấy)', user, s.name, s.no)
            extra['no'] = nt
        if fee:
            Invoice.objects.filter(pk=inv.pk).update(info={**(inv.info or {}), 'feeOff': num(fee)})  # HĐ chỉ ghi thêm: như _short
        s.st, s.why, s.xfee = 'tl', 'Khách tự lấy · không giao', Z
        extra.update(fee=num(fee), left=num(left), pay=pay)
    else:
        why = str(d.get('why') or '').strip()[:200]
        if not why:
            raise ApiError('invalid', 'Ghi lý do huỷ đơn', {'field': 'why'})
        if s.more or s.bu or (inv.info or {}).get('dep'):
            raise ApiError('invalid', 'Phiếu đã sửa đơn / giao bù / đơn có cọc: huỷ từng HĐ ở Hoá đơn (đổi / trả)')
        if not user.mgr:
            use_appr(d.get('appr'), user, f'Huỷ đơn {inv.no} ({why})', perm='huy_don')
        from .services import balances
        rows, inf = [r for r in _rows(s) if r['inv'].pk == inv.pk], inv.info or {}
        ls = list(inv.lines.all())
        back = _paid(inv)
        debt = min(inv.debt, max(Z, balances([inv.customer_id]).get(inv.customer_id, (Z, 0))[0])) if inv.customer_id else Z  # nợ HĐ còn
        sub = sum((x.total for x in ls), Z)
        red = Decimal(str(inf.get('disc') or 0)) + Decimal(str(inf.get('pts') or 0)) * POINT['valuePerPoint'] + Decimal(str(inf.get('bot') or 0))
        kk = (sub - red) / sub if sub else Z  # phiếu trả ghi giá hàng sau giảm cả bill (như báo cáo) → doanh thu về 0; tiền đi riêng bên dưới
        k = _ret_check({'hd': inv.no, 'rows': [{'i': r['i'], 'qty': r['qty'], 'refund': num(r0(r['ln'].total * r['q'] / r['ln'].qty * kk))} for r in rows],
                        'back': 'kho', 'reason': 'Huỷ đơn: ' + why, 'appr': d.get('appr')}, user) if rows else None
        how = 'CK' if d.get('how') == 'CK' else 'Tiền mặt'
        txt = f'Huỷ đơn · hoàn {num(back):,}đ {how}' + (f' · gạch nợ {num(debt):,}đ' if debt else '')
        ret = _ret_save(k, user, txt.replace(',', '.')) if k else None
        ref = ret.no if ret else s.no
        if debt:
            CustMove.objects.create(customer=inv.customer, kind='tr', ref=ref, amt=-debt, by=user)
        if back:
            cash(ref, 'th', acc_of(how), -back, 'Hoàn tiền huỷ đơn', user, s.name, s.no)
        s.st, s.why = 'huy', why
        extra = {'ret': ret.no if ret else '', 'back': num(back), 'debt': num(debt), 'how': how}
    s.log = [*s.log, _ev(s.st, user, do=do, **extra)]
    s.save()
    audit(request, 'ship_' + do, s.no, None, {'st': s.st, 'hd': inv.no, 'why': s.why, **extra})
    return state()


def amend(no, inv, need_, cod, rh, user):
    """GN2-4 Sửa đơn: HĐ đổi / thêm hàng lúc phiếu còn Chờ giao gắn vào phiếu cũ (giữ người giao, khu, giờ hẹn); COD cộng phần mua thêm
    hoặc trừ phần hoàn (rh = "Trừ COD")."""
    s = _get(no, ('cho',))
    if s.inv.customer_id != inv.customer_id:
        raise ApiError('invalid', f'HĐ sửa đơn phải cùng khách với phiếu {no}')
    delta = cod if need_ >= 0 else (need_ if rh == 'Trừ COD' else Z)
    if s.cod + delta < 0:
        raise ApiError('invalid', f'Hoàn vượt số cần thu khi giao ({num(s.cod):,}đ): chọn hoàn tiền mặt / CK'.replace(',', '.'))
    s.cod += delta
    s.more = [*s.more, inv.no]
    s.log = [*s.log, _ev('cho', user, do='sua', hd=inv.no, cod=num(s.cod))]
    s.save()
    return s


@transaction.atomic
def settle(d, user, request):
    """Nộp tiền (Chủ / Người nhà): mọi phiếu "chờ nộp" của một người giao. how: du = nộp đủ, trả phí xe riêng · tru = nộp phần còn lại sau trừ phí.
    Cả hai cách đều ghi đủ phiếu thu COD + phiếu chi phí xe (sổ quỹ đúng số thật); acc: tiền mặt / CK."""
    code = _drv(d.get('drv'))
    ps = list(Ship.objects.select_for_update().filter(drv=code, st='nop'))
    if not ps:
        raise ApiError('invalid', 'Người giao này không còn tiền chờ nộp')
    return _settle(ps, code, d, user, request)


def _settle(ps, code, d, user, request):
    """Nộp tiền cho các phiếu ps của người giao code (settle: mọi phiếu chờ nộp · GN-7: chỉ phiếu vừa giao)."""
    cod, xf = sum((s.got or Z for s in ps), Z), sum((s.xfee for s in ps), Z)  # chỉ tiền mặt: CK đã vào tài khoản lúc xác nhận
    rets = {s.no: _ret_doc(s, user) for s in ps if s.ret}  # GN2-4: hàng khách trả lại mang về → phiếu trả hàng, nhập lại kho
    no, acc, how = next_no('NT', Cash), acc_of(d.get('acc') or 'tm'), 'tru' if d.get('how') == 'tru' else 'du'
    who = state()['drivers']
    who = next((x['name'] for x in who if x['id'] == code), code)
    nos = ', '.join(s.no for s in ps)
    cash(no, 'gh', acc, cod, 'Thu COD', user, who, nos)
    cash(no, 'gh', acc, -xf, 'Phí xe ngoài', user, who, nos + (' · trừ vào tiền nộp' if how == 'tru' and cod else ''))
    for s in ps:
        s.st, s.nop, s.log = 'xong', no, [*s.log, _ev('xong', user, do='nop', no=no, **({'th': rets[s.no]} if s.no in rets else {}))]
        s.save()
    audit(request, 'ship_nop', no, None, {'drv': code, 'cod': num(cod), 'xfee': num(xf), 'how': how, 'ships': [s.no for s in ps]})
    return {**state(), 'no': no, 'cod': num(cod), 'xfee': num(xf), 'net': num(cod - xf), 'th': list(rets.values())}


def _ret_doc(s, user):
    """Phiếu trả hàng cho phần khách trả lại khi giao (không hoàn tiền: phần đó đã trừ khỏi số cần thu)."""
    from .services import _ret_check, _ret_save, r0
    rs, nos = {r['k']: r for r in _rows(s)}, []
    by = {}
    for k, q in s.ret.items():
        if k in rs:
            by.setdefault(rs[k]['inv'].no, []).append({'i': rs[k]['i'], 'qty': q, 'refund': num(r0(rs[k]['ln'].total * Decimal(str(q)) / rs[k]['ln'].qty))})
    for hd, rows in by.items():
        k = _ret_check({'hd': hd, 'rows': rows, 'reason': f'Khách trả lại khi giao {s.no}'}, user)
        nos.append(_ret_save(k, user, f'Trừ COD · {s.no}').no)
    return ', '.join(nos)


def add_driver(d):
    name, nx = str(d.get('name') or '').strip()[:80], d.get('kind') == 'nx'
    if not name:
        raise ApiError('invalid', 'Gõ tên ' + ('nhà xe' if nx else 'xe ngoài'), {'field': 'name'})
    x = Driver.objects.create(name=name, phone=str(d.get('phone') or '')[:20], plate=str(d.get('plate') or '')[:20], kind='nx' if nx else 'xe',
                              ben=str(d.get('ben') or '').strip()[:120], tuyen=str(d.get('tuyen') or '').strip()[:120])
    return {**state(), 'id': f'x:{x.id}'}


def make_bu(inv, rows, user):
    """BH-1 giao bù phần khách báo thiếu: phiếu giao mới cho cùng HĐ, chỉ các dòng thiếu, không thu tiền (COD 0), không trừ kho thêm.
    Địa chỉ / người nhận lấy theo phiếu giao trước của HĐ (nếu có), không thì theo khách."""
    old = inv.ships.order_by('-at').first()
    c = inv.customer
    a0 = (c.addrs[0] if c and c.addrs and isinstance(c.addrs[0], dict) else {})
    who = c.name if c else (inv.walk.get('name') or 'Khách mua nhanh')
    s = Ship(no=next_no('PG', Ship), inv=inv, src=f'{inv.no} · giao bù', name=old.name if old else str(a0.get('recv') or who)[:120],
             phone=old.phone if old else str(a0.get('phone') or (c.phone if c else inv.walk.get('phone')) or '')[:40],
             addr=old.addr if old else str(a0.get('addr') or '')[:200],
             zone=old.zone if old else '', note='Giao bù hàng thiếu', how=old.how if old else 'giao', cod=Z, bu={str(x['i']): x['qty'] for x in rows},
             log=[_ev('cho', user, do='bu')])
    s.save()
    return s
