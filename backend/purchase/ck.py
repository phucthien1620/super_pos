"""MH-5 (DUYỆT WIREFRAME 2026-11-01, "đồng ý MH-C5"): chiết khấu NCC theo kỳ (tháng / quý) + chốt kỳ.
Doanh số kỳ = phiếu nhập NCC có ngày HĐ trong kỳ (giá sau CK dòng × (1 − CK tổng / tiền hàng); dòng giá 0 = hàng tặng không tính)
− trả NCC đã xong trong kỳ (trừ nợ / NCC hoàn tiền). Mốc số lượng: quy về ĐVT của mốc, mọi loại của hàng.
Chủ khai / sửa; Chủ + Người nhà xem; chốt: Người nhà cần mã duyệt PIN Chủ; nhân viên ngoài không có gì (giá nhập).
ponytail: tính lại từ phiếu mỗi lần đọc trạng thái (vài chục chương trình × phiếu một quý); lưu tổng kỳ khi phiếu lên hàng chục nghìn."""
from datetime import date, timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from catalog.models import Product
from catalog.services import dec, num, unit_f
from cash.services import post as cash
from core.auth import use_appr
from core.errors import ApiError
from core.models import audit, next_no
from sales.models import Receipt
from sales.services import Z, r0

from .models import CkClose, CkProg, Pn, Supplier, Tn

HOW = {'no': 'Trừ nợ NCC', 'tien': 'Nhận tiền', 'hang': 'Nhận hàng'}


def per_of(per, back=0, today=None):
    """Kỳ chứa hôm nay lùi `back` kỳ → (k '2026-Q4' | '2026-11', nhãn, ngày đầu, ngày cuối)."""
    t = today or timezone.localdate()
    n = 3 if per == 'q' else 1
    m = (t.month - 1) // n * n - back * n
    a = date(t.year + m // 12, m % 12 + 1, 1)
    e = date(a.year + (a.month - 1 + n) // 12, (a.month - 1 + n) % 12 + 1, 1) - timedelta(days=1)
    q = (a.month - 1) // 3 + 1
    return (f'{a.year}-Q{q}', f'Quý {q}/{a.year}', a, e) if per == 'q' else (f'{a.year}-{a.month:02d}', f'Tháng {a.month}/{a.year}', a, e)


def _cfg(p, k):
    return (p.by_k or {}).get(k) if p.redo else {'tiers': p.tiers, 'items': p.items}


def _tier(ts, x):
    got = nx = None
    for t in ts or []:
        if x >= Decimal(str(t['at'])):
            got = t
        elif not nx:
            nx = t
    return got, nx


def _rew(t, money):
    return Z if not t else r0(money * Decimal(str(t['v'])) / 100) if t['u'] == '%' else Decimal(str(t['v']))


def _lines(sid, a, e):
    """Dòng phiếu nhập NCC trong kỳ (theo ngày HĐ) đã tính phần CK tổng đơn: [(pid, vid, unit, qty, tiền)]."""
    out = []
    for pn in Pn.objects.filter(supplier_id=sid, st='nhap', inv_date__gte=a.isoformat(), inv_date__lte=e.isoformat()):
        g = Decimal(str(pn.data.get('goods') or 0))
        k = 1 - Decimal(str(pn.data.get('od') or 0)) / g if g else 1
        out += [(x['pid'], x.get('vid') or '', x['unit'], Decimal(str(x['qty'])), Decimal(str(x.get('net') or 0)) * Decimal(str(x['qty'])) * k)
                for x in pn.lines if Decimal(str(x.get('price') or 0)) > 0]
    return out


def _back(sid, a, e):
    s = Z
    for t in Tn.objects.filter(supplier_id=sid, st='xong', how__in=('debt', 'cash')).filter(
            Q(st_at__date__gte=a, st_at__date__lte=e) | Q(st_at__isnull=True, at__date__gte=a, at__date__lte=e)):
        s += t.val
    return s


def evaluate(p, back=0, today=None):
    k, lbl, a, e = per_of(p.per, back, today)
    t = today or timezone.localdate()
    o = {'k': k, 'lbl': lbl, 'left': (e - t).days, 'base': 0, 'amt': 0}
    cf = _cfg(p, k)
    if not cf:
        return {**o, 'miss': True}
    ls = _lines(p.supplier_id, a, e)
    if p.kind != 'sl':
        base = max(Z, r0(sum((x[4] for x in ls), Z) - _back(p.supplier_id, a, e)))
        got, nx = _tier(cf.get('tiers'), base)
        return {**o, 'base': num(base), 'amt': num(_rew(got, base)), 'got': got, 'nx': nx, 'need': num(Decimal(str(nx['at'])) - base) if nx else 0}
    prods = {x.id: x for x in Product.objects.filter(pk__in=[it['pid'] for it in cf.get('items') or []]).prefetch_related('vars')}
    its, tot = [], Z
    for it in cf.get('items') or []:
        pp = prods.get(it['pid'])
        if not pp:
            continue
        q = money = Z
        for pid, vid, u, qty, m in ls:
            if pid == pp.id:
                fl, fm = unit_f(pp, vid or None, u), unit_f(pp, vid or None, it['unit'])
                q += qty * Decimal(str(fl or 1)) / Decimal(str(fm or 1))
                money += m
        q = q.quantize(Decimal('0.01'))
        got, nx = _tier(it.get('tiers'), q)
        amt = _rew(got, money)
        tot += amt
        its.append({'pid': pp.id, 'nm': pp.name, 'unit': it['unit'], 'qty': num(q), 'money': num(r0(money)), 'amt': num(amt), 'got': got, 'nx': nx,
                    'need': num(Decimal(str(nx['at'])) - q) if nx else 0})
    return {**o, 'base': num(sum((Decimal(str(x['qty'])) for x in its), Z)), 'amt': num(tot), 'items': its}


def _front(p):
    return {'id': p.id, 'sid': p.supplier_id, 'name': p.name, 'per': p.per, 'kind': p.kind, 'redo': p.redo, 'tiers': p.tiers, 'items': p.items,
            'byK': p.by_k, 'off': p.off, 'cu': evaluate(p), 'pv': evaluate(p, 1),
            'done': [{'k': c.k, 'base': num(c.base), 'calc': num(c.calc), 'amt': num(c.amt), 'how': c.how, 'why': c.why, 'ref': c.ref,
                      'by': c.by.name + (f' (PIN {c.appr["by"]})' if c.appr.get('by') else ''), 'at': timezone.localtime(c.at).strftime('%d/%m/%Y')}
                     for c in sorted(p.closes.all(), key=lambda c: c.k, reverse=True)]}


def state():
    return [_front(p) for p in CkProg.objects.filter(off=False).prefetch_related('closes__by').order_by('supplier_id', 'id')]


def _tiers(ts, row, sl=False):
    if not isinstance(ts, list) or not ts or len(ts) > 20:
        raise ApiError('invalid', 'Cần ít nhất một mốc', {'row': row, 'field': 'tiers'})
    out = []
    for t in ts:
        at, v, u = dec(t.get('at') or 0, 'at', row), dec(t.get('v'), 'v', row), '%' if t.get('u', '%') == '%' else 'đ'
        if v <= 0 or (u == '%' and v > 100):
            raise ApiError('invalid', 'Thưởng phải > 0 (% không quá 100)', {'row': row, 'field': 'v'})
        out.append({'at': num(at), 'v': num(v), 'u': u})
    out.sort(key=lambda t: t['at'])
    if len({t['at'] for t in out}) < len(out):
        raise ApiError('invalid', 'Hai mốc trùng nhau', {'row': row, 'field': 'tiers'})
    return out


def _clean(kind, d):
    if kind == 'fix':
        v = dec(d.get('pct') if d.get('pct') is not None else (d.get('tiers') or [{}])[0].get('v'), 'pct')
        if not 0 < v <= 100:
            raise ApiError('invalid', 'Chiết khấu từ 0 đến 100%', {'field': 'pct'})
        return {'tiers': [{'at': 0, 'v': num(v), 'u': '%'}], 'items': []}
    if kind == 'tien':
        return {'tiers': _tiers(d.get('tiers'), None), 'items': []}
    its = d.get('items')
    if not isinstance(its, list) or not its or len(its) > 50:
        raise ApiError('invalid', 'Chọn ít nhất một hàng', {'field': 'items'})
    out = []
    for i, it in enumerate(its):
        p = Product.objects.filter(pk=it.get('pid')).first()
        if not p:
            raise ApiError('invalid', 'Không có hàng', {'row': i, 'field': 'pid'})
        if not any(u['n'] == it.get('unit') for u in p.units):
            raise ApiError('invalid', f'{p.name}: không có đơn vị "{it.get("unit")}"', {'row': i, 'field': 'unit'})
        if any(x['pid'] == p.id for x in out):
            raise ApiError('invalid', f'{p.name}: chọn hai lần', {'row': i, 'field': 'pid'})
        out.append({'pid': p.id, 'unit': it['unit'], 'tiers': _tiers(it.get('tiers'), i)})
    return {'tiers': [], 'items': out}


@transaction.atomic
def save(d, user, request, pid=None):
    """POST purchase/cks {sid, name, per, kind, redo, tiers | pct | items} · PUT purchase/cks/<id> (cùng trường; off: true = ngừng;
    k: chỉ nhập mức kỳ k của chương trình đổi mỗi kỳ). Chỉ Chủ."""
    from .services import state as pur_state  # vòng import: services dùng ck.state
    if user.role != 'chu':
        raise ApiError('forbidden', 'Chỉ Chủ khai chương trình chiết khấu', status_code=403)
    p = CkProg.objects.select_for_update().filter(pk=pid).first() if pid else None
    if pid and not p:
        raise ApiError('not_found', 'Không có chương trình', status_code=404)
    old = _front(p) if p else None
    if p and d.get('off'):
        p.off = True
        p.save(update_fields=['off'])
        audit(request, 'ck_off', str(p.id), {'name': p.name}, None)
        return {'pur': pur_state(user)}
    if p and d.get('k'):  # mức kỳ này (đổi mỗi kỳ)
        if not p.redo:
            raise ApiError('invalid', 'Chương trình không đổi mức theo kỳ')
        k = d['k'] if d['k'] in (per_of(p.per, b)[0] for b in (1, 0, -1)) else None  # kỳ trước (chưa chốt) · kỳ này · kỳ tới
        if not k or p.closes.filter(k=k).exists():
            raise ApiError('invalid', 'Chỉ nhập mức kỳ trước (chưa chốt), kỳ này hoặc kỳ tới', {'field': 'k'})
        p.by_k = {**(p.by_k or {}), k: _clean(p.kind, d)}
        p.save(update_fields=['by_k'])
        audit(request, 'ck_k', str(p.id), None, {'k': k, **p.by_k[k]})
        return {'pur': pur_state(user)}
    sp = p.supplier if p else Supplier.objects.filter(pk=d.get('sid'), arch=False).first()
    if not sp:
        raise ApiError('invalid', 'Chọn NCC', {'field': 'sid'})
    name = str(d.get('name') or '').strip()[:120]
    if not name:
        raise ApiError('invalid', 'Gõ tên chương trình', {'field': 'name'})
    per, kind, redo = 'm' if d.get('per') == 'm' else 'q', d.get('kind') if d.get('kind') in ('fix', 'tien', 'sl') else 'tien', bool(d.get('redo'))
    if p and p.closes.exists() and (per != p.per or kind != p.kind):
        raise ApiError('invalid', 'Đã có kỳ chốt: không đổi kỳ / cách tính (ngừng chương trình rồi lập mới)')
    cf = _clean(kind, d)
    p = p or CkProg(supplier=sp, by=user)
    p.name, p.per, p.kind, p.redo = name, per, kind, redo
    if redo:  # mức nhập ở hộp sửa = mức kỳ này
        p.by_k = {**(p.by_k or {}), per_of(per)[0]: cf}
        p.tiers, p.items = [], []
    else:
        p.tiers, p.items = cf['tiers'], cf['items']
    p.save()
    audit(request, 'ck_save', str(p.id), old and {k: old[k] for k in ('name', 'per', 'kind', 'redo', 'tiers', 'items')},
          {'sid': sp.id, 'name': name, 'per': per, 'kind': kind, 'redo': redo, **cf})
    return {'pur': pur_state(user), 'id': p.id}


@transaction.atomic
def close(pid, d, user, request):
    """POST purchase/cks/<id>/close {back (1 = kỳ trước, 0 = kỳ này đã hết?), amt, how no | tien | hang, why, appr}.
    Chỉ kỳ đã hết; mỗi kỳ chốt một lần; số khác máy tính cần lý do; Người nhà cần mã duyệt PIN Chủ."""
    from .services import _adj, _mgr, state as pur_state  # vòng import: services dùng ck.state
    _mgr(user)
    p = CkProg.objects.select_for_update(of=('self',)).filter(pk=pid).select_related('supplier').first()
    if not p:
        raise ApiError('not_found', 'Không có chương trình', status_code=404)
    back = 1 if d.get('back') is None else int(d['back'])
    k, lbl, _a, e = per_of(p.per, back)
    if back < 1 or e >= timezone.localdate():
        raise ApiError('invalid', 'Kỳ chưa hết, chưa chốt được')
    if p.closes.filter(k=k).exists():
        raise ApiError('invalid', f'{lbl} đã chốt')
    ev = evaluate(p, back)
    if ev.get('miss'):
        raise ApiError('invalid', f'{lbl}: chưa nhập mức CK')
    amt, how, why = dec(d.get('amt'), 'amt'), d.get('how'), str(d.get('why') or '').strip()[:200]
    if how not in HOW:
        raise ApiError('invalid', 'Chọn cách nhận', {'field': 'how'})
    if amt != Decimal(str(ev['amt'])) and not why:
        raise ApiError('invalid', 'Số khác máy tính: ghi lý do', {'field': 'why', 'calc': ev['amt']})
    by = use_appr(d.get('appr'), user, f'Chốt CK {p.supplier.name} {lbl}', chu=True)
    txt, ref = f'Chiết khấu NCC · {p.name} · {lbl}', ''
    if amt > 0 and how == 'no':
        ref = _adj(p.supplier, -amt, e.isoformat(), txt, None, by, request).no  # đã có duyệt Chủ (by): không hỏi lại
    elif amt > 0 and how == 'tien':
        ref = _pt(p, amt, txt, user)
    try:
        with transaction.atomic():
            c = CkClose.objects.create(prog=p, k=k, base=Decimal(str(ev['base'])), calc=Decimal(str(ev['amt'])), amt=amt, how=how, why=why, ref=ref,
                                       appr={'by': by.name} if by != user else {}, by=user)
    except IntegrityError:
        raise ApiError('invalid', f'{lbl} đã chốt') from None
    audit(request, 'ck_close', f'{p.id}:{k}', None, {'sid': p.supplier_id, 'k': k, 'calc': ev['amt'], 'amt': num(amt), 'how': how, 'why': why, 'ref': ref,
                                                     'appr': c.appr.get('by')})
    return {'pur': pur_state(user), 'ref': ref}


def _pt(p, amt, txt, user):
    no = next_no('PT', Receipt)
    cash(no, 'ncc', 'tm', amt, 'Chiết khấu NCC', user, p.supplier.name, txt)
    return no
