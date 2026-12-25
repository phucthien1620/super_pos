"""UD-1 Ưu đãi theo đơn ("đồng ý" 2026-12-09, wireframe ud-1.html mục 4). Đợt 1: hỗ trợ phí giao.

Chương trình (setting 'ud', chỉ Chủ / Người nhà đọc + sửa): [{id, n tên, on, from / to (yyyy-mm-dd, trống = không hạn),
  y (% lãi đơn vào quỹ ưu đãi — KÍN, nhân viên không nhận), tiers [{at tiền đơn từ, giao hỗ trợ giao tới, phieu phiếu tới}] (≤ 3),
  sc {all, cats, pids, xcats, xpids} phạm vi + loại trừ}].
Quỹ = y% × lãi các dòng trong phạm vi (dòng chưa có vốn: lãi 0). Hỗ trợ giao = min(mức mốc, quỹ). Nhiều chương trình khớp → lấy cái cho nhiều nhất.
Kết quả gửi POS không có lãi / y / quỹ."""
from datetime import timedelta
from decimal import ROUND_FLOOR, Decimal

from django.utils import timezone

from catalog.models import Category, Product
from catalog.services import setting, unit_f
from core.errors import ApiError

Z = Decimal(0)
MAXP = 20


def _num(v, f, n):
    try:
        x = Decimal(str(v if v not in (None, '') else 0))
    except Exception:  # noqa: BLE001
        raise ApiError('invalid', f'Ưu đãi {n}: {f} phải là số', {'field': 'ud', 'n': n}) from None
    if x < 0:
        raise ApiError('invalid', f'Ưu đãi {n}: {f} không âm', {'field': 'ud', 'n': n})
    return x


def check(v):
    """kiểm cấu hình trước khi lưu (put_setting)"""
    if not isinstance(v, list) or len(v) > MAXP:
        raise ApiError('invalid', f'Ưu đãi theo đơn: tối đa {MAXP} chương trình', {'field': 'ud'})
    out, names = [], set()
    for s in v:
        n = str((s or {}).get('n') or '').strip()[:60]
        if not n or n in names:
            raise ApiError('invalid', 'Ưu đãi theo đơn: cần tên, không trùng', {'field': 'ud', 'n': n})
        names.add(n)
        f, t = str(s.get('from') or ''), str(s.get('to') or '')
        if f and t and f > t:
            raise ApiError('invalid', f'Ưu đãi {n}: từ ngày phải trước đến ngày', {'field': 'ud', 'n': n})
        y = _num(s.get('y'), '% lãi', n)
        if y > 100:
            raise ApiError('invalid', f'Ưu đãi {n}: % lãi tối đa 100', {'field': 'ud', 'n': n})
        ts = s.get('tiers') or []
        if not ts or len(ts) > 3:
            raise ApiError('invalid', f'Ưu đãi {n}: cần 1 – 3 mốc', {'field': 'ud', 'n': n})
        tiers = sorted(({'at': int(_num(x.get('at'), 'tiền đơn', n)), 'giao': int(_num(x.get('giao'), 'hỗ trợ giao', n)),
                         'phieu': int(_num(x.get('phieu'), 'phiếu', n))} for x in ts), key=lambda x: x['at'])
        sc = s.get('sc') or {}
        lst = lambda k: [str(x)[:40] for x in (sc.get(k) or [])][:500]  # noqa: E731
        ph = s.get('ph') or {}  # đợt 2 phiếu: hạn (ngày) · đơn dùng ≥ minx × giá trị · phát từ · mỗi khách 1 phiếu / ngày
        days, minx, pfrom = int(_num(ph.get('days', 30), 'hạn phiếu', n)), _num(ph.get('minx', 2), 'đơn dùng phiếu', n), int(_num(ph.get('from', 10000), 'phát từ', n))
        if not 1 <= days <= 365 or minx > 20:
            raise ApiError('invalid', f'Ưu đãi {n}: hạn phiếu 1 – 365 ngày, đơn dùng phiếu ≤ 20 lần giá trị', {'field': 'ud', 'n': n})
        out.append({'id': str(s.get('id') or n)[:40], 'n': n, 'on': bool(s.get('on')), 'from': f[:10], 'to': t[:10], 'y': float(y), 'tiers': tiers,
                    'ph': {'days': days, 'minx': float(minx), 'from': pfrom, 'day1': ph.get('day1', True) is not False},
                    'sc': {'all': sc.get('all', True) is not False, 'cats': lst('cats'), 'pids': lst('pids'), 'xcats': lst('xcats'), 'xpids': lst('xpids')}})
    return out


def live(day=None):
    d = (day or timezone.localdate()).isoformat()
    return [s for s in setting('ud') or [] if s.get('on') and (not s.get('from') or s['from'] <= d) and (not s.get('to') or d <= s['to'])]


def _kids(ids):
    """nhóm + mọi nhóm con (tối đa 3 cấp)"""
    out, cur = set(ids), set(ids)
    while cur:
        cur = set(Category.objects.filter(parent_id__in=cur).values_list('id', flat=True)) - out
        out |= cur
    return out


def _in(sc, p, cache):
    k = id(sc)
    if k not in cache:
        cache[k] = (_kids(sc.get('cats') or []), _kids(sc.get('xcats') or []))
    cats, xcats = cache[k]
    if p.id in (sc.get('xpids') or []) or p.cat_id in xcats:
        return False
    return sc.get('all', True) or p.id in (sc.get('pids') or []) or p.cat_id in cats


def _k(x):
    return (Decimal(x) / 1000).quantize(Decimal(1), ROUND_FLOOR) * 1000  # làm tròn xuống 1.000 (khó suy ngược lãi)


def calc(rows, day=None, used=None):
    """rows: [(p, total, lãi | None)] → {id, n, giao, phieu, next?, _ph} chương trình cho nhiều nhất · None = không chương trình nào.
    used: hỗ trợ giao thật của đơn (phần quỹ còn lại ra phiếu); None = coi như dùng hết mức giao. _ph: cài đặt phiếu (nội bộ, không gửi POS)"""
    best, cache = None, {}
    for s in live(day):
        sub = lai = Z
        for p, total, l in rows:
            if _in(s['sc'], p, cache):
                sub += total
                lai += l if l is not None else Z
        quy = (Decimal(str(s['y'])) * max(lai, Z) / 100).quantize(Decimal(1), ROUND_FLOOR)
        hit = [t for t in s['tiers'] if sub >= t['at']]
        t = hit[-1] if hit else None
        giao = _k(min(Decimal(t['giao']), quy)) if t else Z
        ph = s.get('ph') or {'days': 30, 'minx': 2, 'from': 10000, 'day1': True}
        phieu = _k(min(Decimal(t['phieu']), quy - (min(Decimal(used), giao) if used is not None else giao))) if t and t.get('phieu') else Z
        phieu = phieu if phieu >= ph['from'] and phieu > 0 else Z
        nx = next((x for x in s['tiers'] if sub < x['at']), None)
        r = {'id': s['id'], 'n': s['n'], 'giao': int(giao), 'phieu': int(phieu), '_ph': ph,
             **({'next': {'need': int(nx['at'] - sub), 'giao': nx['giao'], 'phieu': nx['phieu']}} if nx else {})}
        if best is None or r['giao'] + r['phieu'] > best['giao'] + best['phieu'] or (r['giao'] + r['phieu'] == best['giao'] + best['phieu'] and not best.get('next') and r.get('next')):
            best = r
    return best


def rows_of(lines):
    """dòng giỏ (pid, vid, unit, qty, total) → [(p, total, lãi)]; dòng lạ bỏ qua (giỏ đang sửa dở)"""
    ids = {str(x.get('pid') or '') for x in lines}
    ps = {p.id: p for p in Product.objects.filter(pk__in=ids).prefetch_related('vars')}
    out = []
    for x in lines[:300]:
        p = ps.get(str(x.get('pid') or ''))
        try:
            qty, total = Decimal(str(x.get('qty') or 0)), Decimal(str(x.get('total') or 0))
        except Exception:  # noqa: BLE001
            continue
        if not p or qty <= 0 or total < 0:
            continue
        vid = x.get('vid') or ''
        var = next((v for v in p.vars.all() if v.key == vid), None) if p.attrs is not None else None
        f = unit_f(p, vid if var else None, x.get('unit'))
        cost = var.cost if var else p.cost_fix
        out.append((p, total, total - cost * qty * Decimal(str(f)) if cost is not None and f else None))
    return out


def quote(d):
    """POST sales/ud {lines, giao?} → ưu đãi đơn này (không lãi / y / quỹ). giao: hỗ trợ giao POS đang áp (phần quỹ còn lại ra phiếu)"""
    g = d.get('giao')
    r = calc(rows_of(d.get('lines') or []), used=g if isinstance(g, (int, float)) and g >= 0 else None) or {}
    return {k: v for k, v in r.items() if not k.startswith('_')}


# ---- đợt 2: phiếu mua hàng ----
PA = '0123456789BCGHKLMNPQTV'  # như mã phiếu soạn: bộ gõ tiếng Việt không đổi được chữ nào (PSD-1)


def new_code():
    import secrets
    from .models import Voucher
    while True:
        c = 'PMH' + ''.join(secrets.choice(PA) for _ in range(6))
        if not Voucher.objects.filter(code=c).exists():
            return c


def ready(v):
    """phiếu chờ (HĐ ghi nợ / COD) → còn dùng được khi HĐ gốc đã thu đủ (kiểm lúc xem / dùng, không cần móc vào thu nợ / giao)"""
    if v.st != 'cho':
        return v
    inv, ok = v.inv, True
    if inv.debt > 0 and inv.customer_id:
        from .services import owed
        ok = not any(o['no'] == inv.no for o in owed(inv.customer))
    if ok and (inv.info.get('pay') or {}).get('cod'):
        ok = inv.ships.filter(st__in=('nop', 'xong', 'tl')).exists()
    if ok:
        type(v).objects.filter(pk=v.pk, st='cho').update(st='con')
        v.st = 'con'
    return v


def why_not(v, c, goods):
    """lý do phiếu không dùng được cho đơn này ('' = dùng được)"""
    from .services import vnd
    v = ready(v)
    why = {'huy': 'đã huỷ', 'dung': f'đã dùng ở HĐ {v.used.no if v.used_id else ""}', 'cho': f'chưa phát (HĐ {v.inv.no} chưa thu đủ)'}.get(v.st, '')
    if not why and v.exp < timezone.localdate():
        why = 'hết hạn ' + v.exp.strftime('%d/%m/%Y')
    if not why and v.customer_id and (not c or c.id != v.customer_id):
        why = f'là phiếu của khách {v.customer.name}'
    if not why and goods < v.min:
        why = f'cần đơn từ {vnd(v.min)}đ tiền hàng'
    return why


def take(code, c, goods):
    """khoá phiếu để dùng ở HĐ đang lưu (lỗi = báo lý do)"""
    from .models import Voucher
    k = str(code or '').strip().upper()[:12]
    v = Voucher.objects.select_for_update(of=('self',)).select_related('inv', 'used', 'customer').filter(code=k).first()
    if not v:
        raise ApiError('invalid', f'Không có phiếu mua hàng {k}', {'field': 'pmh'})
    if why := why_not(v, c, goods):
        raise ApiError('invalid', f'Phiếu {v.code} {why}', {'field': 'pmh'})
    return v


def vc_out(v):
    return {'code': v.code, 'v': int(v.v), 'min': int(v.min), 'exp': v.exp.isoformat(), 'st': v.st, 'prog': v.prog, 'prn': v.prn,
            'inv': v.inv.no, 'used': v.used.no if v.used_id else '', 'cid': v.customer_id or '', 'cn': v.customer.name if v.customer_id else '',
            'at': timezone.localtime(v.at).date().isoformat(), **({'ua': timezone.localtime(v.used_at).date().isoformat()} if v.used_at else {})}


def used_v(v):
    """tiền phiếu đã trừ thật ở HĐ dùng (đơn nhỏ hơn phiếu thì trừ ít hơn)"""
    return Decimal(str(((v.used.info or {}).get('pmh') or {}).get('v') or v.v)) if v.used_id else v.v


def ret_cut(inv, gross, full):
    """UD-1 đợt 3 trả hàng HĐ đã phát phiếu: phiếu chưa dùng → huỷ · đã dùng → trừ vào tiền hoàn · trả hết đơn có hỗ trợ giao → trừ phần hỗ trợ.
    Mỗi phiếu xử lý một lần (Voucher.ret). Trả về (info lưu phiếu trả, tiền trừ ≤ gross).
    ponytail: trả một phần nhỏ cũng huỷ / trừ cả phiếu (đúng wireframe); tính lại theo mốc khi cần."""
    vc, left = [], gross
    for v in inv.vc_out.select_for_update(of=('self',)).select_related('used').filter(ret='').exclude(st='huy').order_by('id'):
        if v.st == 'dung':
            a = min(left, used_v(v))
            left -= a
            vc.append({'code': v.code, 'st': 'tru', 'cut': int(a)})
        else:
            vc.append({'code': v.code, 'st': 'huy', 'cut': 0})
    u = min(left, Decimal(str((inv.info.get('ud') or {}).get('giao') or 0))) if full else Z
    left -= u
    info = {**({'vc': vc} if vc else {}), **({'ud': int(u)} if u else {})}
    return ({**info, 'gross': int(gross)} if info else {}), gross - left


def soon(days=3):
    """Việc cần làm: phiếu còn dùng được, hết hạn trong `days` ngày, khách có SĐT, chưa báo"""
    from .models import Voucher
    t = timezone.localdate()
    qs = (Voucher.objects.select_related('inv', 'customer').filter(st__in=('cho', 'con'), ret='', bao__isnull=True, customer__isnull=False,
                                                                     exp__gte=t, exp__lte=t + timedelta(days=days)).exclude(customer__phone='').order_by('exp'))
    return [{**vc_out(v), 'left': (v.exp - t).days, 'phone': v.customer.phone} for v in qs[:200] if ready(v).st == 'con']
