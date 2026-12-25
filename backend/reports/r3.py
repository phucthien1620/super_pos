"""R3 Báo cáo ("đồng ý" 2026-11-29, wireframe r3.html): số kỳ trước (frontend gửi pf / pt) · một ngày → theo giờ ·
chi tiết một dòng (Hàng · Hoá đơn) · báo cáo theo bộ ghim (thành phần bộ HIỆN TẠI; bộ theo nhóm hàng = hàng đúng nhóm đó, như POS)."""
from collections import defaultdict
from decimal import Decimal

from django.utils import timezone

from catalog.models import Product
from catalog.services import num, setting, stock_map
from core.errors import ApiError
from sales.models import Customer

from .services import PAYN, WALK, Z, _buckets, _cost_now, _lai, _lines, _unit, rng


def prev(p, by):
    """{'prev': thẻ + doanh thu từng dòng 'chia theo'} của kỳ pf…pt; không gửi pf → {}."""
    if not p.get('pf'):
        return {}
    from .services import sales
    b = by if by not in ('khach', 'nhomk', 'ngay') else 'nhom'
    r = sales({'from': p['pf'], 'to': p.get('pt') or p['pf'], 'by': b})
    return {'prev': {'from': r['from'], 'to': r['to'], 'cards': {k: r['cards'][k] for k in ('dt', 'lai', 'hd', 'avg', 'per')},
                     'rows': {x['k']: x['dt'] for x in r['rows']} if b == by else {}}}


def hours(ls):
    """Theo giờ có bán: [{h, dt, lai, hd}] tăng dần."""
    m = defaultdict(lambda: [Z, Z, set()])
    for x in ls:
        r = m[x['h']]
        r[0] += x['rev']
        r[1] += _lai(x)
        if x['inv']:
            r[2].add(x['inv'])
    return [{'h': h, 'dt': num(v[0]), 'lai': num(v[1]), 'hd': len(v[2])} for h, v in sorted(m.items())]


def _sets():
    return [s for s in (setting('pinned') or []) if isinstance(s, dict) and s.get('id')]


def _member(items):
    """items 'p:pid' (mọi loại) · 'v:pid|vid' · 'c:catid' → hàm (pid, vid, catid) → có trong bộ."""
    ps, vs, cs = set(), set(), set()
    for it in items or []:
        t, v = str(it)[:1], str(it)[2:]
        if t == 'p':
            ps.add(v)
        elif t == 'v':
            vs.add(tuple(v.split('|', 1)) if '|' in v else (v, ''))
        elif t == 'c':
            cs.add(v)
    return lambda pid, vid, cid: pid in ps or (pid, vid) in vs or cid in cs


def _members(s):
    """[(Product, vid | None)] của bộ: 'p' / nhóm → cả hàng (None), 'v' → từng loại."""
    out, seen = [], set()
    for it in s.get('items') or []:
        t, v = str(it)[:1], str(it)[2:]
        if t == 'c':
            for pr in Product.objects.filter(cat_id=v).exclude(st='luu'):
                if (pr.id, None) not in seen:
                    seen.add((pr.id, None))
                    out.append((pr.id, None))
        elif t in 'pv':
            pid, vid = (v.split('|', 1) + [''])[:2] if t == 'v' else (v, None)
            if (pid, vid) not in seen:
                seen.add((pid, vid))
                out.append((pid, vid or None))
    return out


def _sum(ls):
    inv = {x['inv'] for x in ls if x['inv']}
    return {'dt': num(sum((x['rev'] for x in ls), Z)), 'lai': num(sum((_lai(x) for x in ls), Z)), 'hd': len(inv),
            'nh': len({(x['pid'], x['vid']) for x in ls}), **({'miss': True} if any(x['cost'] is None for x in ls) else {})}


def pins(p):
    """GET reports/pins?from=&to=[&pf=&pt=]: mỗi bộ ghim (mọi bộ) doanh thu / lãi / số HĐ / số hàng có bán / số hàng trong bộ,
    Cộng = dòng thuộc ít nhất một bộ (không tính trùng), all = tổng doanh thu kỳ."""
    _, _, a0, a1 = rng(p)
    _, ls = _lines(a0, a1)
    pv = []
    if p.get('pf'):
        _, _, b0, b1 = rng({'from': p['pf'], 'to': p.get('pt') or p['pf']})
        _, pv = _lines(b0, b1)
    sets, rows, inany, pany = _sets(), [], set(), set()
    for s in sets:
        m = _member(s.get('items'))
        mine = [i for i, x in enumerate(ls) if m(x['pid'], x['vid'], x['catid'])]
        inany.update(mine)
        r = {'id': s['id'], 'name': s.get('name') or '', 'n': len(_members(s)), **_sum([ls[i] for i in mine])}
        if p.get('pf'):
            pm = [i for i, x in enumerate(pv) if m(x['pid'], x['vid'], x['catid'])]
            pany.update(pm)
            r['pv'] = num(sum((pv[i]['rev'] for i in pm), Z))
        rows.append(r)
    rows.sort(key=lambda r: -r['dt'])
    tot = _sum([ls[i] for i in inany])
    if p.get('pf'):
        tot['pv'] = num(sum((pv[i]['rev'] for i in pany), Z))
    return {'rows': rows, 'tot': tot, 'all': num(sum((x['rev'] for x in ls), Z)), 'nMulti': _multi(sets)}


def _multi(sets):
    """số hàng / loại (theo mục ghim) nằm ở ≥ 2 bộ."""
    c = defaultdict(int)
    for s in sets:
        for k in set(_members(s)):
            c[k] += 1
    return sum(1 for v in c.values() if v > 1)


KINDS = ('all', 'nhom', 'th', 'nguoi', 'tt', 'gio', 'pin', 'hang')  # hang: k = mã hàng (Bán chạy → chi tiết)


def detail(p):
    """GET reports/detail?from=&to=&kind=&k=: một dòng báo cáo → items (hàng + loại) · invs (HĐ / phiếu trả, tiền phần thuộc dòng) · days (biểu đồ)
    · pin: thêm none (hàng trong bộ không bán trong kỳ: tồn, vốn tồn, lần bán gần nhất)."""
    d0, d1, a0, a1 = rng(p)
    kind, k = p.get('kind') or 'all', str(p.get('k') or '')
    if kind not in KINDS:
        raise ApiError('invalid', 'Loại chi tiết không có', {'field': 'kind'})
    _, ls = _lines(a0, a1)
    s = None
    if kind == 'pin':
        s = next((x for x in _sets() if x['id'] == k), None)
        if not s:
            raise ApiError('not_found', 'Không có bộ ghim này', status_code=404)
        m = _member(s.get('items'))
    tt = {v: m for m, v in PAYN.items()}

    def w(x):  # phần của dòng (0 = không thuộc); tt chia theo tỷ lệ hình thức trả
        if kind == 'tt':
            return x['pay'].get(tt.get(k, 'ret' if k == 'Hoàn trả hàng' else '?'), Z)
        ok = (kind == 'all' or kind == 'nhom' and x['cat'] == k or kind == 'th' and x['br'] == k or kind == 'nguoi' and x['who'] == k
              or kind == 'gio' and str(x['h']) == k or kind == 'pin' and m(x['pid'], x['vid'], x['catid']) or kind == 'hang' and x['pid'] == k)
        return Decimal(1) if ok else Z
    sel = [(x, w(x)) for x in ls]
    sel = [(x, f) for x, f in sel if f]
    it = defaultdict(lambda: {'q': Z, 'dt': Z, 'lai': Z, 'miss': False})
    iv = {}
    for x, f in sel:
        a = it[(x['pid'], x['vid'])]
        a['name'] = x['name']
        a['q'] += x['q'] * f
        a['dt'] += x['rev'] * f
        a['lai'] += _lai(x) * f
        a['miss'] |= x['cost'] is None
        v = iv.setdefault(x['no'], {'no': x['no'], 'd': x['d'].isoformat(), 'h': x['h'], 'who': x['who'], 'cid': x['cid'], 'ret': x['inv'] is None, 'dt': Z, 'n': 0})
        v['dt'] += x['rev'] * f
        v['n'] += 1
    ps = {q.id: q for q in Product.objects.filter(pk__in={pid for pid, _ in it})}
    items = sorted(({'pid': pid, 'vid': vid, 'name': a['name'], 'unit': _unit(ps[pid]) if pid in ps else '', 'q': num(a['q']), 'dt': num(a['dt']),
                     'lai': num(a['lai']), **({'miss': True} if a['miss'] else {})} for (pid, vid), a in it.items()), key=lambda r: -r['dt'])
    cn = dict(Customer.objects.filter(pk__in={v['cid'] for v in iv.values() if v['cid']}).values_list('id', 'name'))
    invs = sorted(iv.values(), key=lambda v: (v['d'], v['h'], v['no']), reverse=True)
    cu = defaultdict(lambda: {'n': 0, 'dt': Z})  # khách mua (theo HĐ, khách mua nhanh gộp)
    for v in iv.values():
        c = cu[v['cid'] or '']
        c['n'] += 0 if v['ret'] else 1
        c['dt'] += v['dt']
    out_inv = [{**{k2: v[k2] for k2 in ('no', 'd', 'h', 'who', 'ret', 'n')}, 'cust': cn.get(v['cid'], WALK), 'dt': num(v['dt'])} for v in invs[:300]]
    key, keys, wk = _buckets(p, d0, d1)
    ser = defaultdict(lambda: [Z, Z])
    for x, f in sel:
        g = ser[key(x['d'])]
        g[0] += x['rev'] * f
        g[1] += _lai(x) * f
    xs = [x for x, _ in sel]
    out = {'kind': kind, 'k': k, 'sum': {**_sum(xs), 'dt': num(sum((x['rev'] * f for x, f in sel), Z)), 'lai': num(sum((_lai(x) * f for x, f in sel), Z))},
           'items': items, 'invs': out_inv, 'nInv': len(invs), 'week': wk,
           'custs': sorted(({'cid': c, 'name': cn.get(c, WALK) if c else WALK, 'n': v['n'], 'dt': num(v['dt'])} for c, v in cu.items()), key=lambda r: -r['dt'])[:100],
           'days': [{'d': d.isoformat(), 'dt': num(ser[d][0]), 'lai': num(ser[d][1])} for d in keys],
           **({'hours': hours([x for x, f in sel])} if d0 == d1 and kind != 'tt' else {})}
    if s is not None:
        out['name'] = s.get('name') or ''
        out['none'] = _none(s, {(pid, vid) for pid, vid in it}, {pid for pid, _ in it})
    return out


def _none(s, sold, soldp):
    """hàng / loại trong bộ không bán trong kỳ: tồn, vốn tồn (vốn hiện tại), lần bán gần nhất (mọi lúc)."""
    from django.db.models import Max

    from sales.models import InvoiceLine
    st, out = stock_map(), []
    mem = _members(s)
    prs = {q.id: q for q in Product.objects.filter(pk__in={pid for pid, _ in mem}).prefetch_related('vars')}
    last = dict(InvoiceLine.objects.filter(product_id__in=prs).values('product_id').annotate(m=Max('inv__at')).values_list('product_id', 'm'))
    for pid, vid in mem:
        pr = prs.get(pid)
        if not pr or pr.svc or (pid in soldp if vid is None else (pid, vid) in sold):
            continue
        q = val = Z
        for (a, b), v in st.items():
            if a == pid and (vid is None or b == vid) and v > 0:
                q += v
                val += v * _cost_now(pr, b)
        lt = last.get(pid)
        out.append({'pid': pid, 'vid': vid or '', 'name': pr.name, 'unit': _unit(pr), 'q': num(q), 'val': num(val),
                    'last': timezone.localdate(lt).isoformat() if lt else None})
    out.sort(key=lambda r: -r['val'])
    return out[:200]


def bdetail(p):
    """GET reports/bdetail?from=&to=&by=nhom|th&k=: Mua hàng một nhóm hàng / thương hiệu → items (hàng + loại, SL, tiền mua) · invs (phiếu nhập: số, ngày, NCC,
    tiền phần thuộc dòng; phiếu trả NCC ghi âm) — cùng cách chia tiền phiếu theo tiền dòng như reports/buy."""
    from purchase.models import Pn, Tn

    from .services import NOBR, _br, _roots
    d0, d1, a0, a1 = rng(p)
    by, k = (p.get('by') if p.get('by') in ('nhom', 'th') else 'nhom'), str(p.get('k') or '')
    root = _roots()
    pns = list(Pn.objects.filter(st='nhap', at__gte=a0, at__lt=a1).select_related('supplier'))
    tns = list(Tn.objects.filter(st='xong', st_at__gte=a0, st_at__lt=a1, val__gt=0).select_related('supplier'))
    pr = {x.id: x for x in Product.objects.filter(pk__in={ln.get('pid') for x in [*pns, *tns] for ln in x.lines or []})}
    grp = (lambda pid: _br(pr.get(pid))) if by == 'th' else (lambda pid: root(pr[pid].cat_id) if pid in pr else root(None))
    it, iv = defaultdict(lambda: {'q': Z, 'dt': Z, 'name': ''}), []
    key, keys, wk = _buckets(p, d0, d1)
    ser = defaultdict(lambda: Z)

    def take(doc, tot, val, sign, d):
        ls = doc.lines or []
        s_ = sum((val(ln) for ln in ls), Z)
        part = Z
        for ln in ls:
            if grp(ln.get('pid')) != k or not s_:
                continue
            v = tot * val(ln) / s_ * sign
            part += v
            a = it[(ln.get('pid'), ln.get('vid') or '')]
            a['name'] = pr[ln['pid']].name if ln.get('pid') in pr else str(ln.get('name') or '')
            a['q'] += Decimal(str(ln.get('qty') or 0)) * sign
            a['dt'] += v
            a['unit'] = ln.get('unit') or ''
        if part:
            iv.append({'no': doc.no, 'd': d.isoformat(), 'h': 0, 'who': doc.supplier.name if doc.supplier_id else 'Mua lẻ', 'ret': sign < 0, 'n': 0, 'cust': '', 'dt': num(part)})
            ser[key(d)] += part

    def v_pn(ln):
        return Decimal(str(ln.get('real') or ln.get('net') or ln.get('price') or 0)) * Decimal(str(ln.get('qty') or 0))

    def v_tn(ln):
        return Decimal(str(ln.get('price') or 0)) * Decimal(str(ln.get('qty') or 0))
    for pn in pns:
        take(pn, Decimal(str(pn.data.get('payable') or 0)), v_pn, 1, timezone.localdate(pn.at))
    for t in tns:
        take(t, t.val, v_tn, -1, timezone.localdate(t.st_at))
    iv.sort(key=lambda v: (v['d'], v['no']), reverse=True)
    items = sorted(({'pid': pid, 'vid': vid, 'name': a['name'], 'unit': a.get('unit', ''), 'q': num(a['q']), 'dt': num(a['dt']), 'lai': 0}
                    for (pid, vid), a in it.items()), key=lambda r: -r['dt'])
    tot = sum((Decimal(str(v['dt'])) for v in iv), Z)
    return {'kind': 'mua', 'k': k, 'week': wk, 'sum': {'dt': num(tot), 'lai': 0, 'hd': len(iv), 'nh': len(items)}, 'items': items, 'invs': iv[:300], 'nInv': len(iv),
            'days': [{'d': d.isoformat(), 'dt': num(ser[d]), 'lai': 0} for d in keys], 'nobr': k == NOBR}
