"""R1 Báo cáo (DUYỆT WIREFRAME R1 bao-cao.html, "đồng ý R-C1"): chỉ Chủ / Người nhà (views Mgr). Mỗi lần mở tính thẳng từ HĐ / sổ (mặc định a:
không bảng tổng hợp; ponytail: đủ nhanh vài năm dữ liệu một tiệm — chậm thì thêm bảng tổng hợp theo ngày). Ngày theo giờ VN (b).
Doanh thu hàng = Σ dòng HĐ − giảm cả bill − đổi điểm − bớt lẻ (phí giao, cọc không tính) · hàng trả trừ vào ngày trả (2, c) ·
lãi = doanh thu − vốn chốt lúc bán (3); dòng dịch vụ: vốn = tiền trả thợ ở sổ công (4); dòng chưa có vốn: không tính lãi, liệt kê ·
combo theo dòng combo (d)."""
import io
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.core.exceptions import ObjectDoesNotExist
from django.db.models import Max, Sum
from django.utils import timezone

from catalog.models import Category, Product
from catalog.services import GO, num, stock_map
from core.errors import ApiError
from sales.models import Invoice, Return, Work

Z = Decimal(0)
VPP = 100  # = sales.services.POINT['valuePerPoint']
PAYN = {'cash': 'Tiền mặt', 'ck': 'Chuyển khoản', 'card': 'Thẻ', 'salary': 'Trừ lương', 'debt': 'Ghi nợ'}
BYN = {'ngay': 'Ngày', 'nhom': 'Nhóm hàng', 'th': 'Thương hiệu', 'nguoi': 'Người bán', 'tt': 'Thanh toán', 'khach': 'Khách hàng', 'nhomk': 'Nhóm khách'}
WALK = 'Khách mua nhanh'
NOBR = 'Chưa có thương hiệu'  # R2: hàng trống thương hiệu gom một dòng, luôn xếp cuối


def _br(p):
    """R2: thương hiệu HIỆN TẠI của hàng (đổi thương hiệu thì kỳ cũ đổi theo — đã nói khi duyệt mô tả)."""
    return (p.brand or '').strip() or NOBR if p else NOBR


def _brlast(rows, val):
    rows.sort(key=lambda r: (r['k'] == NOBR, -val(r)))


def _d(v, dflt):
    if not v:
        return dflt
    try:
        return date.fromisoformat(str(v)[:10])
    except ValueError:
        raise ApiError('invalid', 'Ngày không đúng dạng', {'field': 'from'}) from None


def rng(p):
    t = timezone.localdate()
    d0, d1 = _d(p.get('from'), t), _d(p.get('to'), t)
    if d1 < d0:
        raise ApiError('invalid', 'Ngày đến trước ngày từ', {'field': 'to'})
    if (d1 - d0).days > 800:
        raise ApiError('invalid', 'Kỳ tối đa 800 ngày', {'field': 'from'})
    tz = timezone.get_current_timezone()
    return d0, d1, datetime.combine(d0, time.min, tz), datetime.combine(d1 + timedelta(days=1), time.min, tz)


def _roots():
    cs = {c.id: c for c in Category.objects.all()}

    def root(cid):
        c = cs.get(cid)
        while c and c.parent_id and c.parent_id in cs:
            c = cs[c.parent_id]
        return c.name if c else 'Chưa phân loại'
    return root


def _lc(ln):
    """HM-1C4: vốn dòng HĐ lúc bán, thiếu thì lấy dòng Bổ sung vốn (None = vẫn chưa có)."""
    if ln.cost is not None:
        return ln.cost
    try:
        return ln.sup.cost
    except ObjectDoesNotExist:
        return None


def _lines(a0, a1):
    """Dòng doanh thu (+) của HĐ trong kỳ và dòng trả (−) của phiếu trả trong kỳ:
    [{d, no, pid, name, cat, who, pay (tỷ lệ theo hình thức), rev, cost (None = chưa có vốn), q (đơn vị nhỏ nhất)}]."""
    root, out = _roots(), []
    invs = list(Invoice.objects.filter(at__gte=a0, at__lt=a1).select_related('by').prefetch_related('lines__product', 'lines__sup', 'lines__variant'))
    pay = defaultdict(lambda: Z)
    for w in Work.objects.filter(inv__in=invs, back=False):
        pay[(w.inv_id, w.i)] += w.pay if w.von is None else w.von  # DV-12 vốn công nhân viên / để sau
    from svc.services import ext_cost
    xc = ext_cost(invs)  # tiền hãng / thợ ngoài của HĐ trả sửa
    for inv in invs:
        inf, ls = inv.info or {}, list(inv.lines.all())
        sub = sum((ln.total for ln in ls), Z)
        red = Decimal(str(inf.get('disc') or 0)) + Decimal(str(inf.get('pts') or 0)) * VPP + Decimal(str(inf.get('bot') or 0)) + Decimal(str((inf.get('pmh') or {}).get('v') or 0))  # UD-1: phiếu mua hàng trừ tiền hàng
        k = (sub - red) / sub if sub else Z  # giảm cả bill chia đều theo tiền dòng
        pm = {m: Decimal(str(v)) for m, v in (inf.get('pay') or {}).items() if m in PAYN}
        if 'cash' in pm:
            pm['cash'] -= Decimal(str(inf.get('change') or 0))
        tot = sum((v for v in pm.values() if v > 0), Z)
        shares = {m: v / tot for m, v in pm.items() if v > 0} if tot else {'cash': Decimal(1)}
        d = timezone.localdate(inv.at)
        for i, ln in enumerate(ls):
            p = ln.product
            lc = _lc(ln)
            cost = pay[(inv.id, i)] if p.svc and (inv.id, i) in pay and ln.cost is not None else (lc * ln.base if lc is not None else None)  # LT-1C3
            if cost is not None and (inv.id, i) in xc:
                cost += xc[(inv.id, i)]
            out.append({'d': d, 'h': timezone.localtime(inv.at).hour, 'vid': ln.variant.key if ln.variant_id else '', 'catid': p.cat_id,  # R3
                        'no': inv.no, 'inv': inv.id, 'cid': inv.customer_id, 'pid': p.id, 'name': p.name, 'cat': root(p.cat_id),
                        'br': _br(p), 'who': inv.by.name,
                        'pay': shares,
                        'rev': ln.total * k, 'cost': cost, 'q': ln.base,
                        **({'go': ln.note, 'pr': ln.total / ln.qty, 'at': inv.at} if p.id == GO else {})})  # LV-C3 hàng gõ tay: tên đã gõ
    for r in Return.objects.filter(at__gte=a0, at__lt=a1).select_related('inv__by').prefetch_related('inv__lines__product', 'inv__lines__sup', 'inv__lines__variant'):
        ls, d = list(r.inv.lines.all()), timezone.localdate(r.at)
        for x in r.rows:
            ln = ls[int(x['i'])] if 0 <= int(x['i']) < len(ls) else None
            if not ln or not ln.qty:
                continue
            q = Decimal(str(x['qty'])) * ln.base / ln.qty
            out.append({'d': d, 'h': timezone.localtime(r.at).hour, 'vid': ln.variant.key if ln.variant_id else '', 'catid': ln.product.cat_id,  # R3
                        'no': r.no, 'inv': None, 'cid': r.inv.customer_id, 'pid': ln.product_id, 'name': ln.product.name,
                        'cat': root(ln.product.cat_id), 'br': _br(ln.product), 'who': r.inv.by.name,
                        'pay': {'ret': Decimal(1)}, 'rev': -Decimal(str(x.get('refund') or 0)), 'cost': -_lc(ln) * q if _lc(ln) is not None else None, 'q': -q,
                        **({'go': ln.note} if ln.product_id == GO else {})})
    return invs, out


def _buckets(p, d0, d1):
    """Cột biểu đồ: cuts (GY-C2, frontend gửi ngày đầu từng tháng dương / âm lịch, tăng dần, mốc đầu = từ) → theo mốc;
    không có: kỳ > 62 ngày theo tuần (thứ Hai), còn lại theo ngày. Trả (ngày → mốc, các mốc, theo tuần?)."""
    if p.get('cuts'):
        cs = sorted({_d(x, None) for x in str(p['cuts']).split(',') if x.strip()})
        if not cs or len(cs) > 14 or cs[0] != d0 or cs[-1] > d1:
            raise ApiError('invalid', 'Mốc tháng không hợp lệ', {'field': 'cuts'})
        return (lambda d: next(c for c in reversed(cs) if c <= d)), cs, False
    wk = (d1 - d0).days > 62

    def key(d):
        return d - timedelta(days=d.weekday()) if wk else d
    keys, k = [], key(d0)
    while k <= d1:
        keys.append(k)
        k += timedelta(days=7 if wk else 1)
    return key, keys, wk


def _by_cust(ls, by):
    """GY-C2: chia theo khách (mọi khách mua nhanh gộp 1 dòng) / nhóm khách. Dòng có phần chưa có vốn: miss (lãi chỉ cộng phần đã có vốn)."""
    from sales.models import Customer
    from sales.services import balances
    walk = {x['cid'] for x in ls if not x['cid']} | {'walk'}
    cs = {c.id: c for c in Customer.objects.filter(pk__in={x['cid'] for x in ls} - walk)}
    bal = balances()
    rows = defaultdict(lambda: {'dt': Z, 'lai': Z, 'hd': set(), 'miss': False, 'cids': set()})
    for x in ls:
        c = cs.get(x['cid'])
        k = (c.id if c else 'walk') if by == 'khach' else (c.group or 'Lẻ') if c else WALK
        r = rows[k]
        r['dt'] += x['rev']
        r['lai'] += _lai(x)
        r['miss'] |= x['cost'] is None
        r['cids'].add(c.id if c else 'walk')
        if x['inv']:
            r['hd'].add(x['inv'])
    out = []
    for k, r in rows.items():
        o = {'dt': num(r['dt']), 'lai': num(r['lai']), 'hd': len(r['hd']), **({'miss': True} if r['miss'] else {})}
        if by == 'nhomk':
            ids = r['cids'] - {'walk'}
            o.update(k=k, n=len(ids), walk=k == WALK, **({} if k == WALK else {'no': num(sum((max(Z, bal.get(i, [Z])[0]) for i in ids), Z))}))
        elif k == 'walk':
            o.update(k=WALK, cid='walk', walk=True)
        else:
            c = cs[k]
            o.update(k=c.name, cid=c.id, grp=c.group or 'Lẻ', ph=' '.join(x.get('n', '') for x in c.phones or []) or c.phone or '',
                     no=num(max(Z, bal.get(c.id, [Z])[0])))
        out.append(o)
    out.sort(key=lambda r: -r['dt'])
    return out


def _lai(x):
    return x['rev'] - x['cost'] if x['cost'] is not None else Z


def _per(p, d0, d1, dt, lai, invs):
    """AVG-1: trung bình / ngày lịch tới hôm nay (nd), ngày có bán (ns); kỳ có mốc tháng: / tháng (tháng đang chạy tính phần ngày đã qua)."""
    t = timezone.localdate()
    e = min(d1, t)
    nd = (e - d0).days + 1 if e >= d0 else 0
    ns = len({timezone.localdate(i.at) for i in invs})
    o = {'nd': nd, 'ns': ns, 'sdt': num(dt / ns) if ns else 0,  # sdt: doanh thu / ngày có bán
         'dt': num(dt / nd) if nd else 0, 'lai': num(lai / nd) if nd else 0, 'hd': round(len(invs) / nd, 2 if len(invs) < nd else 1) if nd else 0}  # dưới 1 HĐ / ngày: 2 số lẻ (0,03)
    if p.get('cuts') and nd:
        cs = sorted({_d(x, None) for x in str(p['cuts']).split(',') if x.strip()}) + [d1 + timedelta(days=1)]
        nm = sum(min(1, max(0, ((min(b, e + timedelta(days=1)) - a).days) / (b - a).days)) for a, b in zip(cs, cs[1:]))
        o.update(nm=round(nm, 2), mdt=num(dt / Decimal(str(nm))) if nm else 0, mlai=num(lai / Decimal(str(nm))) if nm else 0)
    return o


def sales(p):
    """GET reports/sales?from=&to=&by=: thẻ số + theo ngày (kỳ > 62 ngày gộp theo tuần) + bảng chia theo + dòng chưa có vốn."""
    d0, d1, a0, a1 = rng(p)
    by = p.get('by') if p.get('by') in BYN else 'ngay'
    invs, ls = _lines(a0, a1)
    dt, lai = sum((x['rev'] for x in ls), Z), sum((_lai(x) for x in ls), Z)
    cards = {'dt': num(dt), 'lai': num(lai), 'hd': len(invs), 'avg': num(dt / len(invs)) if invs else 0,
             'giam': num(sum((Decimal(str((i.info or {}).get('disc') or 0)) for i in invs), Z)), 'km': num(sum((Decimal(str((i.info or {}).get('km') or 0)) for i in invs), Z)), 'no': num(sum((i.debt for i in invs), Z)),
             'ret': num(-sum((x['rev'] for x in ls if x['inv'] is None), Z))}
    cards['per'] = _per(p, d0, d1, dt, lai, invs)
    key, keys, wk = _buckets(p, d0, d1)
    series = defaultdict(lambda: [Z, Z])
    for x in ls:
        s = series[key(x['d'])]
        s[0] += x['rev']
        s[1] += _lai(x)
    days = [{'d': k.isoformat(), 'dt': num(series[k][0]), 'lai': num(series[k][1])} for k in keys]
    if by in ('khach', 'nhomk'):
        tab = _by_cust(ls, by)
    else:
        rows = defaultdict(lambda: [Z, Z, set()])
        for x in ls:
            if by == 'tt':
                for m, sh in x['pay'].items():
                    r = rows[PAYN.get(m, 'Hoàn trả hàng')]
                    r[0] += x['rev'] * sh
                    r[1] += _lai(x) * sh
                    if x['inv']:
                        r[2].add(x['inv'])
                continue
            day = key(x['d']) if p.get('cuts') else x['d']  # có mốc tháng: dòng = tháng
            r = rows[day.isoformat() if by == 'ngay' else x['cat'] if by == 'nhom' else x['br'] if by == 'th' else x['who']]
            r[0] += x['rev']
            r[1] += _lai(x)
            if x['inv']:
                r[2].add(x['inv'])
        tab = [{'k': k, 'dt': num(v[0]), 'lai': num(v[1]), 'hd': len(v[2])} for k, v in rows.items()]
        tab.sort(key=lambda r: r['k'], reverse=not p.get('cuts')) if by == 'ngay' else _brlast(tab, lambda r: r['dt'])  # theo tháng: tăng dần
    miss = [{'no': x['no'], 'name': x['name'], 'pid': x['pid']} for x in ls if x['cost'] is None]
    from .r3 import hours, prev
    extra = {**prev(p, by), **({'hours': hours(ls)} if d0 == d1 and not p.get('cuts') else {})}  # R3: kỳ trước · một ngày → theo giờ
    return {**extra, 'from': d0.isoformat(), 'to': d1.isoformat(), 'week': wk, 'cuts': bool(p.get('cuts')), 'cards': cards, 'days': days, 'by': by, 'rows': tab,
            'miss': miss[:50],
            'nMiss': len(miss)}


def go(p):
    """LV-C3 GET reports/go?from=&to=: Hàng gõ tay gom theo tên đã gõ (không phân biệt hoa thường, bỏ khoảng trắng thừa; trống tên một dòng):
    số lần bán, SL, tiền bán (sau giảm cả bill, trừ hàng trả), vốn tính, giá gần nhất, các bill (để bấm xem). Nhiều lần bán xếp trước."""
    d0, d1, a0, a1 = rng(p)
    _, ls = _lines(a0, a1)
    g = {}
    for x in ls:
        if 'go' not in x:
            continue
        nm = ' '.join(x['go'].split())
        r = g.setdefault(nm.lower(), {'name': nm, 'n': 0, 'q': Z, 'dt': Z, 'von': Z, 'pr': 0, 'at': None, 'nos': []})
        r['q'] += x['q']
        r['dt'] += x['rev']
        r['von'] += x['cost'] or Z
        if x['inv']:
            r['n'] += 1
            r['nos'].append({'no': x['no'], 'who': x['who'], 'd': x['d'].isoformat()})
            if r['at'] is None or x['at'] > r['at']:
                r['at'], r['pr'] = x['at'], num(x['pr'])
    rows = sorted(g.values(), key=lambda r: (-r['n'], -r['dt']))
    return {'from': d0.isoformat(), 'to': d1.isoformat(),
            'rows': [{'name': r['name'], 'n': r['n'], 'q': num(r['q']), 'dt': num(r['dt']), 'von': num(r['von']), 'pr': r['pr'],
                      'nos': sorted(r['nos'], key=lambda y: y['no'], reverse=True)[:30]} for r in rows]}


def _unit(p):
    return next((u['n'] for u in p.units or [] if float(u.get('f') or 0) == 1), p.sale_unit)


def items(p):
    """GET reports/items?from=&to=&sort=dt|sl|lai&cat=<nhóm gốc>&brand=<thương hiệu>: top 20 bán chạy (SL theo đơn vị nhỏ nhất)."""
    d0, d1, a0, a1 = rng(p)
    _, ls = _lines(a0, a1)
    agg, miss = defaultdict(lambda: [Z, Z, Z, '', '', '']), set()
    from catalog.codes import fold as _fold
    qq = _fold(str(p.get('q') or '')).lower().split()  # R3 đợt 2: tìm theo tên (không dấu, đủ mọi từ)
    for x in ls:
        if p.get('cat') and x['cat'] != p['cat'] or p.get('brand') and x['br'] != p['brand']:
            continue
        if qq and not all(t in _fold(x['name']).lower() for t in qq):
            continue
        a = agg[x['pid']]
        a[0] += x['q']
        a[1] += x['rev']
        a[2] += _lai(x)
        a[3], a[4], a[5] = x['name'], x['cat'], x['br']
        if x['cost'] is None:
            miss.add(x['pid'])
    ps = {q.id: q for q in Product.objects.filter(pk__in=agg)}
    k = {'sl': 0, 'lai': 2}.get(p.get('sort'), 1)
    lim = int(p.get('n') or 20) if str(p.get('n') or '20') in ('20', '50', '100') else 20  # R3 đợt 2: Xem thêm
    top = sorted(agg.items(), key=lambda kv: -kv[1][k])[:lim]
    return {'n': len(agg), 'rows': [{'pid': pid, 'name': a[3], 'cat': a[4], 'br': a[5], 'q': num(a[0]), 'unit': _unit(ps[pid]), 'dt': num(a[1]), 'lai': num(a[2]),
                      **({'miss': True} if pid in miss else {})} for pid, a in top],
            'cats': sorted({x['cat'] for x in ls} | {c.name for c in Category.objects.filter(parent=None)}),  # R2: mọi nhóm gốc (lọc cả bán chậm)
            'brands': _brands()}


def _brands():
    """R2: thương hiệu có hàng đang bán (cho ô lọc), "Chưa có thương hiệu" cuối."""
    bs = {(b or '').strip() for b in Product.objects.filter(st='ban').values_list('brand', flat=True)}
    return sorted(b for b in bs if b) + ([NOBR] if '' in bs else [])


def _cost_now(p, vid):
    v = next((x for x in p.vars.all() if x.key == vid), None) if vid else None
    c = v.cost if v and v.cost is not None else p.cost_fix
    return c or Z


def slow(p):
    """GET reports/slow?days=30|60|90&cat=&brand=: hàng đang bán còn tồn, không bán trong N ngày (hàng nhiều loại gộp cả hàng) + vốn nằm ở đó (vốn hiện tại).
    R2: lọc nhóm gốc / thương hiệu như Bán chạy."""
    n = int(p.get('days') or 30)
    since = timezone.now() - timedelta(days=n)
    last = dict(Invoice.objects.values('lines__product').annotate(m=Max('at')).values_list('lines__product', 'm'))
    st, out, root = stock_map(), [], _roots()
    for pr in Product.objects.filter(st='ban', svc=False).prefetch_related('vars'):
        if p.get('cat') and root(pr.cat_id) != p['cat'] or p.get('brand') and _br(pr) != p['brand']:
            continue
        q = val = Z
        for (pid, vid), v in st.items():
            if pid == pr.id and v > 0:
                q += v
                val += v * _cost_now(pr, vid)
        lt = last.get(pr.id)
        if q > 0 and (not lt or lt < since):
            out.append({'pid': pr.id, 'name': pr.name, 'br': _br(pr), 'q': num(q), 'unit': _unit(pr), 'val': num(val),
                        'last': timezone.localdate(lt).isoformat() if lt else None,
                        'days': (timezone.localdate() - timezone.localdate(lt)).days if lt else None})
    out.sort(key=lambda x: -x['val'])
    return {'days': n, 'rows': out[:100], 'val': num(sum((Decimal(str(x['val'])) for x in out), Z)), 'n': len(out)}


def debts(p=None):
    """GET reports/debts: khách nợ theo tuổi nợ (từng HĐ còn nợ; nợ không gắn HĐ tính 0 ngày) + top khách ·
    NCC quá hạn / đến hạn 7 ngày (hạn trả phiếu nhập)."""
    from purchase.models import Pn, Supplier
    from purchase.services import _paid
    from purchase.services import debts as sdebts
    from sales.models import Customer
    from sales.services import balances, owed
    bal, B = balances(), [0, 0, 0, 0]
    top = []
    for c in Customer.objects.filter(pk__in=[k for k, v in bal.items() if v[0] > 0]):
        os_, old = owed(c, bal[c.id][0]), 0
        for o in os_:
            a = o['age']
            B[0 if a <= 30 else 1 if a <= 60 else 2 if a <= 90 else 3] += o['left']
            if o['no']:
                old = max(old, a)
        top.append({'cid': c.id, 'name': c.name, 'debt': num(bal[c.id][0]), 'age': old})
    top.sort(key=lambda x: -x['debt'])
    t, by_no = timezone.localdate(), _paid()[0]
    sd, sups = sdebts(), {s.id: s for s in Supplier.objects.all()}
    over, due7, per = Z, Z, defaultdict(lambda: [Z, Z, None])
    for pn in Pn.objects.filter(st='nhap', supplier__isnull=False):
        left = Decimal(str(pn.data.get('payable') or 0)) - by_no.get(pn.no, Z)
        due = _d(pn.data.get('due'), None) if pn.data.get('due') else None
        if left <= 0 or not due:
            continue
        x = per[pn.supplier_id]
        if due < t:
            over += left
            x[0] += left
        elif due <= t + timedelta(days=7):
            due7 += left
            x[1] += left
        x[2] = min(x[2], due) if x[2] else due
    ns = [{'sid': k, 'name': sups[k].name, 'debt': num(v), 'over': num(per[k][0]), 'due7': num(per[k][1]), 'next': per[k][2].isoformat() if per[k][2] else None}
          for k, v in sd.items() if v > 0 and k in sups]
    ns.sort(key=lambda x: -x['debt'])
    return {'kh': {'total': num(sum((v[0] for v in bal.values() if v[0] > 0), Z)), 'age': [num(Decimal(str(x))) for x in B], 'top': top[:10], 'n': len(top)},
            'ncc': {'total': num(sum((v for v in sd.values() if v > 0), Z)), 'over': num(over), 'due7': num(due7), 'top': ns[:10], 'n': len(ns)}}


def overview(p):
    """GET reports/overview?from=&to=: số dư tiền mặt / ngân hàng (hiện tại), thu / chi trong kỳ (không tính chuyển quỹ) · tồn: giá trị theo vốn hiện tại,
    số hàng / loại dưới tối thiểu, tồn âm."""
    from cash.models import Cash
    from cash.services import balances as cb
    d0, d1, a0, a1 = rng(p)
    cq = Cash.objects.filter(acc__in=('tm', 'nh'), at__gte=a0, at__lt=a1).exclude(src='cq')
    thu = cq.filter(amt__gt=0).aggregate(a=Sum('amt'))['a'] or Z
    chi = cq.filter(amt__lt=0).aggregate(a=Sum('amt'))['a'] or Z
    st, ps = stock_map(), {x.id: x for x in Product.objects.filter(svc=False).exclude(st='luu').prefetch_related('vars')}
    val, low, neg = Z, 0, 0
    for (pid, vid), q in st.items():
        pr = ps.get(pid)
        if not pr:
            continue
        if q > 0:
            val += q * _cost_now(pr, vid)
        if q < 0:
            neg += 1
        v = next((x for x in pr.vars.all() if x.key == vid), None) if vid else None
        mn = v.min if v and v.min is not None else pr.min
        if mn and q < mn:
            low += 1
    return {'from': d0.isoformat(), 'to': d1.isoformat(), 'cash': cb(), 'thu': num(thu), 'chi': num(-chi), 'stock': num(val), 'low': low, 'neg': neg}


def buy(p):
    """GY-C2 · GET reports/buy?from=&to=&cuts=&by=ncc|nhom: tab Mua hàng. Mua = phiếu nhập đã xác nhận (phải trả NCC, sau chiết khấu) theo ngày nhập ·
    trả hàng = phiếu trả NCC đã chốt (NCC xác nhận) theo ngày chốt · đã trả = phiếu chi trả NCC trong kỳ · nợ hiện tại không theo kỳ ·
    phiếu nhập không NCC = 1 dòng "Mua lẻ" · nhóm hàng: tiền phiếu chia theo tiền từng dòng (nhóm gốc của hàng)."""
    from purchase.models import Pay, Pn, Supplier, Tn
    from purchase.services import debts as sdebts
    d0, d1, a0, a1 = rng(p)
    by = p.get('by') if p.get('by') in ('nhom', 'th') else 'ncc'  # R2: th = thương hiệu (chia tiền phiếu như nhóm hàng)
    key, keys, wk = _buckets(p, d0, d1)
    root, pids = _roots(), set()
    pns = list(Pn.objects.filter(st='nhap', at__gte=a0, at__lt=a1))
    tns = list(Tn.objects.filter(st='xong', st_at__gte=a0, st_at__lt=a1, val__gt=0))
    for x in [*pns, *tns]:
        pids |= {ln.get('pid') for ln in x.lines or []}
    pr = {x.id: x for x in Product.objects.filter(pk__in=pids)}
    grp = (lambda pid: _br(pr.get(pid))) if by == 'th' else (lambda pid: root(pr[pid].cat_id) if pid in pr else root(None))

    def split(tot, lines, val):
        """tiền phiếu → {nhóm gốc: tiền} theo tỷ lệ tiền dòng; dòng tặng (0đ) không nhận phần."""
        ws = [(grp(ln.get('pid')), val(ln)) for ln in lines or []]
        s_ = sum((w for _, w in ws), Z)
        out = defaultdict(lambda: Z)
        for k, w in ws:
            out[k] += tot * w / s_ if s_ else Z
        if not s_:
            out[NOBR if by == 'th' else 'Chưa phân loại'] += tot
        return out

    def v_pn(ln):
        return Decimal(str(ln.get('real') or ln.get('net') or ln.get('price') or 0)) * Decimal(str(ln.get('qty') or 0))

    def v_tn(ln):
        return Decimal(str(ln.get('price') or 0)) * Decimal(str(ln.get('qty') or 0))
    rows = defaultdict(lambda: {'pn': set(), 'mua': Z, 'tra': Z, 'paid': Z})
    series = defaultdict(lambda: Z)
    for pn in pns:
        amt = Decimal(str(pn.data.get('payable') or 0))
        series[key(timezone.localdate(pn.at))] += amt
        for k, v in (split(amt, pn.lines, v_pn).items() if by != 'ncc' else [(pn.supplier_id or '', amt)]):
            rows[k]['mua'] += v
            rows[k]['pn'].add(pn.no)
    for t in tns:
        for k, v in (split(t.val, t.lines, v_tn).items() if by != 'ncc' else [(t.supplier_id or '', t.val)]):
            rows[k]['tra'] += v
    paid = Pay.objects.filter(supplier__isnull=False, at__gte=a0, at__lt=a1)
    if by == 'ncc':
        for x in paid:
            rows[x.supplier_id]['paid'] += x.amt
    sd = sdebts()
    sups = {x.id: x for x in Supplier.objects.filter(pk__in=[k for k in rows if k])}
    tab = []
    for k, r in rows.items():
        o = {'pn': len(r['pn']), 'mua': num(r['mua']), 'tra': num(r['tra']), 'thuan': num(r['mua'] - r['tra'])}
        if by != 'ncc':
            o['k'] = k
        elif k:
            x = sups[k]
            o.update(k=x.name, sid=k, ph=' '.join(y.get('n', '') for y in x.phones or []) or x.phone or '', paid=num(r['paid']), no=num(max(Z, sd.get(k, Z))))
        else:
            o.update(k='Mua lẻ', sid='', le=True, paid=0)
        tab.append(o)
    _brlast(tab, lambda r: r['thuan'])
    mua = sum((Decimal(str(pn.data.get('payable') or 0)) for pn in pns), Z)
    cards = {'mua': num(mua), 'tra': num(sum((t.val for t in tns), Z)), 'paid': num(paid.aggregate(a=Sum('amt'))['a'] or Z),
             'no': num(sum((v for v in sd.values() if v > 0), Z)), 'pn': len(pns)}
    return {'from': d0.isoformat(), 'to': d1.isoformat(), 'week': wk, 'by': by, 'cards': cards,
            'days': [{'d': k.isoformat(), 'mua': num(series[k])} for k in keys], 'rows': tab}


def xlsx(tab, p):
    """POST reports/xlsx {tab, …bộ lọc}: bảng chính của tab đang xem. Trả (bytes, tên file)."""
    from openpyxl import Workbook
    from openpyxl.styles import Font
    wb = Workbook()
    ws = wb.active
    if tab == 'sales':
        r = sales(p)
        ws.title = 'Doanh thu · lãi'
        cu = r['by'] in ('khach', 'nhomk')
        ws.append([BYN[r['by']], 'Doanh thu', 'Lãi', 'Số HĐ', *(['Nhóm', 'Nợ hiện tại'] if r['by'] == 'khach' else ['Số khách'] if cu else [])])
        for x in r['rows']:
            ws.append([x['k'], x['dt'], x['lai'] if not x.get('miss') or r['by'] == 'nhomk' else None, x['hd'],
                       *([x.get('grp', ''), x.get('no')] if r['by'] == 'khach' else [x['n']] if cu else [])])
        ws.append(['Cộng', r['cards']['dt'], r['cards']['lai'], r['cards']['hd']])
        pe = r['cards']['per']
        ws.append([f"Trung bình / ngày ({pe['nd']} ngày, {pe['ns']} ngày có bán)", pe['dt'], pe['lai'], pe['hd']])
        ws.append([f"Doanh thu / ngày có bán ({pe['ns']} ngày)", pe['sdt'], None, None])
        if 'nm' in pe:
            ws.append([f"Trung bình / tháng ({str(pe['nm']).replace('.', ',')} tháng)", pe['mdt'], pe['mlai'], None])
    elif tab == 'ud':  # UD-1 đợt 3
        r = ud(p)
        ws.title = 'Phiếu mua hàng'
        ws.append(['Mã', 'Tiền', 'Trạng thái', 'Khách', 'HĐ phát', 'HĐ dùng', 'Ngày phát', 'Hạn'])
        for x in r['vcs']:
            ws.append([x['code'], x['v'], UDST[x['st']], x['cn'], x['inv'], x['used'], x['at'], x['exp']])
        w2 = wb.create_sheet('Hỗ trợ giao')
        w2.append(['HĐ', 'Ngày', 'Hỗ trợ giao'])
        for x in r['hds']:
            w2.append([x['no'], x['d'], x['giao']])
    elif tab == 'items':
        r = items(p)
        ws.title = 'Bán chạy'
        ws.append(['Hàng', 'Nhóm', 'Thương hiệu', 'SL', 'ĐVT', 'Doanh thu', 'Lãi'])
        for x in r['rows']:
            ws.append([x['name'], x['cat'], x['br'], x['q'], x['unit'], x['dt'], x['lai']])
        s = slow(p)
        w2 = wb.create_sheet(f'Bán chậm {s["days"]} ngày')
        w2.append(['Hàng', 'Thương hiệu', 'Tồn', 'ĐVT', 'Vốn', 'Bán gần nhất'])
        for x in s['rows']:
            w2.append([x['name'], x['br'], x['q'], x['unit'], x['val'], x['last'] or 'chưa bán'])
    elif tab == 'debts':
        r = debts()
        ws.title = 'Khách nợ'
        ws.append(['Khách', 'Nợ', 'HĐ nợ cũ nhất (ngày)'])
        for x in r['kh']['top']:
            ws.append([x['name'], x['debt'], x['age']])
        w2 = wb.create_sheet('NCC')
        w2.append(['NCC', 'Nợ', 'Quá hạn', 'Đến hạn 7 ngày'])
        for x in r['ncc']['top']:
            w2.append([x['name'], x['debt'], x['over'], x['due7']])
    elif tab == 'buy':
        r = buy(p)
        ws.title = 'Mua hàng'
        nh = r['by'] != 'ncc'
        ws.append([{'nhom': 'Nhóm hàng', 'th': 'Thương hiệu'}.get(r['by'], 'NCC'),
                   'Số phiếu nhập', 'Giá trị mua', 'Trả hàng', 'Mua thuần', *([] if nh else ['Đã trả trong kỳ', 'Nợ hiện tại'])])
        for x in r['rows']:
            ws.append([x['k'], x['pn'], x['mua'], x['tra'], x['thuan'], *([] if nh else [x['paid'], x.get('no')])])
        c = r['cards']
        ws.append(['Cộng', c['pn'], c['mua'], c['tra'], c['mua'] - c['tra'], *([] if nh else [c['paid'], c['no']])])
    elif tab == 'overview':
        r = overview(p)
        ws.title = 'Quỹ & tồn'
        for k, v in (('Tiền mặt', r['cash']['tm']), ('Ngân hàng', r['cash']['nh']), ('Thu trong kỳ', r['thu']), ('Chi trong kỳ', r['chi']),
                     ('Giá trị tồn (vốn)', r['stock']), ('Dưới tối thiểu', r['low']), ('Tồn âm', r['neg'])):
            ws.append([k, v])
    elif tab == 'svc':  # DV-11
        from .svc import svc_rep
        r = svc_rep(p)
        ws.title = 'Dịch vụ'
        c = r['c1']
        for k, v in (('Món nhận', c['nhan']), ('Món đã trả', c['tra']), ('Đang giữ', c['giu']), ('Doanh thu dịch vụ', c['dt']), ('Chi phí', c['cp']),
                     ('Lãi' + (f' (còn {c["miss"]} dòng chưa có vốn)' if c['miss'] else ''), c['lai'])):
            ws.append([k, v])
        w2 = wb.create_sheet('Theo người · nơi gửi')
        w2.append(['Người / nơi', 'Món', 'Tiền công', 'Vốn công / tiền hãng', 'Ngày ở ngoài TB', 'Quá hạn'])
        for x in r['c3']:
            w2.append([x['k'], x['n'], x['thu'], x['von'], x['out'], x['late']])
        w3 = wb.create_sheet('Bảo hành theo hàng')
        w3.append(['Hàng', 'NCC', 'Đã bán', 'Lần BH', 'Tỉ lệ BH %', 'Chi phí BH'])
        for x in r['c4']:
            w3.append([x['name'], x['ncc'], x['sold'], x['n'], x['pct'], x['cost']])
        w4 = wb.create_sheet('Tồn đọng')
        w4.append(['Mã món', 'Món', 'Khách', 'Tình trạng'])
        for x in r['c5']:
            w4.append([x['code'], x['name'], x['cust'], x['tag']])
    elif tab == 'pins':  # R3: bảng các bộ ghim; pin = id → chi tiết bộ đó (hàng + không bán)
        from .r3 import detail, pins
        if p.get('pin'):
            r = detail({**p, 'kind': 'pin', 'k': p['pin']})
            ws.title = 'Bộ ghim · hàng'
            ws.append(['Bộ ghim', r['name']])
            ws.append(['Hàng', 'Loại', 'SL', 'ĐVT', 'Doanh thu', 'Lãi'])
            for x in r['items']:
                ws.append([x['name'], x['vid'], x['q'], x['unit'], x['dt'], None if x.get('miss') else x['lai']])
            w2 = wb.create_sheet('Không bán')
            w2.append(['Hàng', 'Loại', 'Tồn', 'ĐVT', 'Vốn tồn', 'Bán gần nhất'])
            for x in r['none']:
                w2.append([x['name'], x['vid'], x['q'], x['unit'], x['val'], x['last'] or 'chưa bán'])
        else:
            r = pins(p)
            ws.title = 'Bộ ghim'
            ws.append(['Bộ ghim', 'Số hàng trong bộ', 'Số hàng có bán', 'Doanh thu', 'Lãi', 'Số HĐ'])
            for x in r['rows']:
                ws.append([x['name'], x['n'], x['nh'], x['dt'], None if x.get('miss') else x['lai'], x['hd']])
            t = r['tot']
            ws.append(['Cộng (hàng ở nhiều bộ tính 1 lần)', None, t['nh'], t['dt'], t['lai'], t['hd']])
    else:
        raise ApiError('invalid', 'Tab báo cáo không có', {'field': 'tab'})
    for w in wb.worksheets:
        if p.get('kyl'):  # GY-C2: tên kỳ (VD "Năm Bính Ngọ 2026 (17/02/2026 – 05/02/2027)")
            w.append([])
            w.append(['Kỳ', str(p['kyl'])[:120]])
        for c in w[1]:
            c.font = Font(bold=True)
        w.column_dimensions['A'].width = 36
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue(), f'bao-cao-{tab}-{timezone.localdate():%Y-%m-%d}.xlsx'


def km(p):
    """KM-1 đợt 2 W8: GET reports/km?from=&to= — hiệu quả bộ KM: lần áp (số HĐ), lần bỏ (HĐ POS báo bỏ), giá trị quà / giảm (tiền KM),
    vốn quà (dòng tặng), doanh thu hàng chính (dòng cha của quà + dòng giảm của bộ, sau KM). KM tay gộp một dòng."""
    from catalog.services import setting
    _, _, a0, a1 = rng(p)
    names = {s['id']: s['n'] for s in setting('kmSets')}
    rows = defaultdict(lambda: {'hd': set(), 'bo': 0, 'v': Z, 'c': Z, 'dt': Z})
    for inv in Invoice.objects.filter(at__gte=a0, at__lt=a1).prefetch_related('lines'):
        ls = list(inv.lines.all())
        for x in (inv.info or {}).get('kmx') or []:
            rows[x]['bo'] += 1
        for i, ln in enumerate(ls):
            k = ln.km or {}
            if not k.get('v'):
                continue
            r = rows[k.get('set') or '']
            r['hd'].add(inv.id)
            r['v'] += Decimal(str(k['v']))
            if k.get('k') in ('all', 'n'):
                lc = _lc(ln)
                r['c'] += lc * ln.base * (Decimal(1) if k.get('k') == 'all' else min(Decimal(1), Decimal(str(k.get('x') or 0)) / ln.qty)) if lc is not None else Z
            par = k.get('par')
            if k.get('set') and isinstance(par, int) and 0 <= par < len(ls):
                r['dt'] += ls[par].total
            elif k.get('set'):
                r['dt'] += ln.total
    out = [{'id': i, 'n': names.get(i) or ('KM tay' if not i else i), 'hd': len(r['hd']), 'bo': r['bo'], 'v': num(r['v']), 'c': num(r['c']), 'dt': num(r['dt']) if i else None}
           for i, r in rows.items()]
    return sorted(out, key=lambda x: (not x['id'], -x['v']))


UDST = {'con': 'Đang lưu hành', 'dung': 'Đã dùng', 'het': 'Hết hạn', 'huy': 'Huỷ'}


def ud(p):
    """UD-1 đợt 3 Báo cáo › Ưu đãi: GET reports/ud?from=&to=&prog= (tên chương trình, trống = tất cả).
    Phiếu phát trong kỳ: đã phát · khách quay lại dùng · hết hạn không dùng · huỷ · đang lưu hành. Hiệu quả quay lại (đơn dùng phiếu).
    Hỗ trợ giao (HĐ trong kỳ). Chi phí = hỗ trợ giao + phiếu đã dùng (HĐ dùng trong kỳ), so với lãi các đơn có ưu đãi.
    ponytail: đơn thiếu vốn tính lãi theo phần có vốn (như R1)."""
    from sales.models import Voucher
    _, _, a0, a1 = rng(p)
    t, prog = timezone.localdate(), str(p.get('prog') or '')

    def lai(inv):
        return sum((ln.total - _lc(ln) * ln.base for ln in inv.lines.all() if _lc(ln) is not None), Z) - Decimal(str((inv.info.get('pmh') or {}).get('v') or 0))
    vs = Voucher.objects.filter(at__gte=a0, at__lt=a1).select_related('inv', 'used', 'customer').prefetch_related('used__lines__sup').order_by('id')
    if prog:
        vs = vs.filter(prog=prog)
    vs = list(vs)

    def st(v):
        return 'dung' if v.st == 'dung' else 'huy' if v.st == 'huy' else 'het' if v.exp < t else 'con'
    g = {k: [0, Z] for k in ('all', 'dung', 'het', 'huy', 'con')}
    for v in vs:
        for k in ('all', st(v)):
            g[k][0] += 1
            g[k][1] += v.v
    us = [v for v in vs if v.used_id]
    nw = [v for v in vs if v.customer_id and v.inv.customer_id == v.customer_id and not Invoice.objects.filter(customer_id=v.customer_id, at__lt=v.inv.at).exists()]  # phiếu phát ở đơn đầu của khách
    back = {'dt': num(sum((u.used.total for u in us), Z)), 'lai': num(sum((lai(u.used) for u in us), Z)),
            'days': round(sum(((u.used_at or u.at) - u.at).days for u in us) / len(us)) if us else None,
            'new': len(nw), 'newBack': sum(1 for v in nw if v.used_id)}
    invs = list(Invoice.objects.filter(at__gte=a0, at__lt=a1).prefetch_related('lines__sup'))
    hs = [i for i in invs if (i.info.get('ud') or {}).get('giao') and (not prog or i.info['ud'].get('n') == prog)]
    giao = sum((Decimal(str(i.info['ud']['giao'])) for i in hs), Z)
    pm = [i for i in invs if i.info.get('pmh') and (not prog or Voucher.objects.filter(code=i.info['pmh'].get('code'), prog=prog).exists())]
    pmv = sum((Decimal(str(i.info['pmh'].get('v') or 0)) for i in pm), Z)
    out_ids = {v.inv_id for v in Voucher.objects.filter(inv__in=invs, **({'prog': prog} if prog else {}))}
    has = {i.id: i for i in [*hs, *pm, *(i for i in invs if i.id in out_ids)]}
    lu = sum((lai(i) for i in has.values()), Z)
    cost = giao + pmv
    progs = sorted(set(Voucher.objects.exclude(prog='').values_list('prog', flat=True).distinct()) | {(i.info.get('ud') or {}).get('n') for i in invs if (i.info.get('ud') or {}).get('n')})
    return {'ph': {k: {'n': n, 'v': num(v)} for k, (n, v) in g.items()}, 'back': back,
            'giao': {'n': len(hs), 'v': num(giao)}, 'cost': num(cost), 'lai': num(lu), 'pct': round(float(cost / lu * 100), 1) if lu > 0 else None, 'progs': progs,
            'vcs': [{'code': v.code, 'v': num(v.v), 'st': st(v), 'cn': v.customer.name if v.customer_id else '', 'inv': v.inv.no, 'used': v.used.no if v.used_id else '',
                     'at': timezone.localtime(v.at).date().isoformat(), 'exp': v.exp.isoformat()} for v in vs[:500]],
            'hds': [{'no': i.no, 'd': timezone.localtime(i.at).date().isoformat(), 'giao': num(Decimal(str(i.info['ud']['giao'])))} for i in hs[:500]]}


def prio(p=None):
    """UT-1 C4b GET reports/prio: hàng đang có cờ ưu tiên — bán từ ngày cắm tới hôm nay (n ngày) so với n ngày ngay trước ngày cắm.
    Cờ chỉ cho vài loại (vs): chỉ tính các loại đó. SL theo đơn vị nhỏ nhất, doanh thu đã trừ hàng trả."""
    from catalog.services import prio_live
    t = timezone.localdate()
    ps = [x for x in Product.objects.exclude(prio__isnull=True).exclude(st='luu') if prio_live(x.prio)]
    if not ps:
        return {'rows': []}
    win = {}
    for x in ps:
        at = _d(x.prio.get('at'), t)
        n = (t - at).days + 1
        win[x.id] = (at, n, at - timedelta(days=n), x.prio.get('vs'))
    tz = timezone.get_current_timezone()
    # ponytail: một lượt _lines từ ngày sớm nhất; cờ cắm rất lâu (> 1–2 năm) thì đọc nhiều HĐ — giới hạn cửa sổ nếu chậm
    _, ls = _lines(datetime.combine(min(w[2] for w in win.values()), time.min, tz), datetime.combine(t + timedelta(days=1), time.min, tz))
    agg = defaultdict(lambda: [Z, Z, Z])  # q, dt, q0
    for ln in ls:
        x = win.get(ln['pid'])
        if not x:
            continue
        vs = x[3]
        if vs and ln['vid'] not in vs:
            continue
        a = agg[ln['pid']]
        if ln['d'] >= x[0]:
            a[0] += ln['q']
            a[1] += ln['rev']
        elif ln['d'] >= x[2]:
            a[2] += ln['q']
    st = stock_map([x.id for x in ps])
    out = []
    for x in ps:
        pr, (at, n, _, _), a = x.prio, win[x.id], agg[x.id]
        vs = pr.get('vs')
        out.append({'pid': x.id, 'name': x.name, **{k: pr[k] for k in ('vs', 'why', 'until', 'by') if pr.get(k)}, 'at': at.isoformat(), 'days': n,
                    'q': num(a[0]), 'dt': num(a[1]), 'q0': num(a[2]), 'unit': _unit(x),
                    'stock': num(sum((v for (pid, k), v in st.items() if pid == x.id and (not vs or k in vs)), Z))})
    out.sort(key=lambda r: (r['at'], r['name']), reverse=True)
    return {'rows': out}
