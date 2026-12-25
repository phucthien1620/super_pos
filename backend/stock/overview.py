"""KHO-2 ("đồng ý" 2026-12-02, wireframe kho-2.html): Kho › Tổng quan (Chủ / Người nhà) + Chọn nhanh cho đợt kiểm.
Một lượt cho cả danh mục (20.000 mã): tồn (sổ kho), bán gần nhất, lượt bán 7 ngày, kiểm gần nhất (lượt đếm đợt kiểm + Báo kho), lệch lần trước (90 ngày).
Ô: val giá trị tồn (vốn hiện tại, như báo cáo Hàng không bán) · am âm tồn · lech lệch lần trước · ke kệ chưa kiểm > N ngày · ngu không bán > N ngày
· min dưới tối thiểu · ban7 bán nhiều 7 ngày (50 mã) · dot đợt kiểm đang mở / Báo kho chờ duyệt. Chọn nhanh (sc.q) = các mã này, máy chủ tính món lúc tạo đợt."""
from datetime import timedelta
from decimal import Decimal

from django.db.models import Count as N, Max
from django.utils import timezone

from catalog.services import num, stock_map
from purchase.models import Count
from reports.services import _cost_now
from sales.models import InvoiceLine

from .models import Audit, Turn

Z = Decimal(0)
KE, NGU = (30, 60, 90), (90, 180, 365)
QK = {'am': 'Âm tồn', 'lech': 'Lệch lần trước', 'ke': 'Kệ chưa kiểm', 'ban7': 'Bán nhiều 7 ngày', 'min': 'Dưới tối thiểu'}
TOP7 = 50


def _n(v, ok, d):
    try:
        v = int(v)
    except (TypeError, ValueError):
        return d
    return v if v in ok else d


def facts(ke=30, ngu=90):
    """[{pid, vid, p, shelf, q, cost, sale, chk, diff, n7}] mọi món đang dùng (trừ lưu trữ, dịch vụ, combo bán kèm) + ngày mốc."""
    from .services import _prods, _shelf, _vkeys  # tránh vòng import
    now = timezone.now()
    ps, sm = _prods(), stock_map()
    sale = {(r['product_id'], r['variant__key'] or ''): r['m'] for r in InvoiceLine.objects.values('product_id', 'variant__key').annotate(m=Max('inv__at'))}
    n7 = {(r['product_id'], r['variant__key'] or ''): r['n'] for r in InvoiceLine.objects.filter(inv__at__gte=now - timedelta(days=7)).values('product_id', 'variant__key').annotate(n=N('id'))}
    chk = {}
    for r in Turn.objects.exclude(audit__st='huy').values('product_id', 'vid').annotate(m=Max('at')):
        chk[(r['product_id'], r['vid'] or '')] = r['m']
    for r in Count.objects.values('product_id', 'vid').annotate(m=Max('at')):
        k = (r['product_id'], r['vid'] or '')
        chk[k] = max(chk.get(k) or r['m'], r['m'])
    since = now - timedelta(days=90)
    diff = {}  # lệch ở lần kiểm / báo kho đã duyệt trong 90 ngày (lần mới nhất)
    for a in Audit.objects.filter(at__gte=since).exclude(done={}).only('done', 'at').order_by('at'):
        for k, adj in a.done.items():
            pid, _, vid = k.partition('|')
            if adj:
                diff[(pid, vid)] = True
    for c in Count.objects.filter(at__gte=since, st='duyet').only('product_id', 'vid', 'cnt', 'sys'):
        if c.cnt != c.sys:
            diff[(c.product_id, c.vid or '')] = True
    out = []
    for p in ps.values():
        vs = {v.key: v for v in p.vars.all()}
        for vid in _vkeys(p):
            k = (p.id, vid)
            v = vs.get(vid)
            mn = (v.min if v is not None and v.min is not None else p.min) or Z
            out.append({'pid': p.id, 'vid': vid, 'p': p, 'shelf': _shelf(p, vid) or '', 'q': sm.get(k, Z), 'cost': _cost_now(p, vid), 'min': mn,
                        'sale': sale.get(k), 'chk': chk.get(k), 'diff': diff.get(k, False), 'n7': n7.get(k, 0)})
    return out, now - timedelta(days=ke), now - timedelta(days=ngu)


def pick(fs, k, ke_at, ngu_at):
    """món của ô / mã Chọn nhanh k"""
    if k == 'am':
        return [f for f in fs if f['q'] < 0]
    if k == 'lech':
        return [f for f in fs if f['diff']]
    if k == 'ke':
        bad = {f['shelf'] for f in fs if f['shelf'] and (not f['chk'] or f['chk'] < ke_at)}
        return [f for f in fs if f['shelf'] in bad]
    if k == 'ngu':
        return [f for f in fs if f['q'] > 0 and f['p'].st == 'ban' and (not f['sale'] or f['sale'] < ngu_at)]
    if k == 'min':
        return [f for f in fs if f['min'] > 0 and f['q'] < f['min']]
    if k == 'ban7':
        return sorted((f for f in fs if f['n7']), key=lambda f: -f['n7'])[:TOP7]
    if k == 'val':
        return [f for f in fs if f['q'] > 0]
    return []


def quick_keys(q, ke=30):
    """sc.q → [[pid, vid]] lúc tạo đợt (danh sách chốt, không đổi theo ngày sau)"""
    fs, ke_at, ngu_at = facts(ke)
    seen, out = set(), []
    for k in q:
        for f in pick(fs, k, ke_at, ngu_at):
            if (f['pid'], f['vid']) not in seen:
                seen.add((f['pid'], f['vid']))
                out.append([f['pid'], f['vid']])
    return out


def _d(t):
    return timezone.localdate(t).isoformat() if t else None


def overview(prm):
    """GET stock/overview?ke=30&ngu=90 → số của các ô · &k=am|lech|ke|ngu|min|ban7|val → danh sách của ô đó"""
    ke, ngu = _n(prm.get('ke'), KE, 30), _n(prm.get('ngu'), NGU, 90)
    fs, ke_at, ngu_at = facts(ke, ngu)
    k = prm.get('k')
    if k:
        rows = pick(fs, k, ke_at, ngu_at)
        if k == 'ke':  # theo kệ
            g = {}
            for f in rows:
                x = g.setdefault(f['shelf'], {'shelf': f['shelf'], 'n': 0, 'chk': None})
                x['n'] += 1
                x['chk'] = max(x['chk'] or f['chk'], f['chk']) if f['chk'] else x['chk']
            return {'k': k, 'rows': sorted(({**x, 'chk': _d(x['chk'])} for x in g.values()), key=lambda x: (x['chk'] or '', x['shelf']))}
        if k == 'val':  # theo nhóm gốc
            from reports.services import _roots
            root, g = _roots(), {}
            for f in rows:
                c = root(f['p'].cat_id) or ''
                x = g.setdefault(c, {'cat': c, 'n': 0, 'val': Z})
                x['n'] += 1
                x['val'] += f['q'] * f['cost']
            return {'k': k, 'rows': sorted(({**x, 'val': num(x['val'])} for x in g.values()), key=lambda x: -x['val'])}
        rows = [{'pid': f['pid'], 'vid': f['vid'], 'shelf': f['shelf'], 'q': num(f['q']), 'sale': _d(f['sale']), 'chk': _d(f['chk']), 'diff': f['diff'],
                 **({'val': num(f['q'] * f['cost'])} if k == 'ngu' else {}), **({'n7': f['n7']} if k == 'ban7' else {})} for f in rows]
        if k == 'ngu':
            rows.sort(key=lambda r: -r['val'])
        return {'k': k, 'rows': rows}
    pos = [f for f in fs if f['q'] > 0]
    ke_rows = pick(fs, 'ke', ke_at, ngu_at)
    ngu_rows = pick(fs, 'ngu', ke_at, ngu_at)
    return {'th': {'ke': ke, 'ngu': ngu},
            'val': {'v': num(sum((f['q'] * f['cost'] for f in pos), Z)), 'n': len(pos), 'noCost': sum(1 for f in pos if not f['cost'])},
            'am': len(pick(fs, 'am', ke_at, ngu_at)), 'lech': len(pick(fs, 'lech', ke_at, ngu_at)),
            'ke': {'n': len({f['shelf'] for f in ke_rows}), 'items': len(ke_rows)},
            'ngu': {'n': len(ngu_rows), 'v': num(sum((f['q'] * f['cost'] for f in ngu_rows), Z))},
            'min': len(pick(fs, 'min', ke_at, ngu_at)), 'ban7': len(pick(fs, 'ban7', ke_at, ngu_at)),
            'dot': {'open': Audit.objects.filter(st__in=('dem', 'cho')).count(), 'cho': Audit.objects.filter(st='cho').count(),
                    'bk': Count.objects.filter(st='cho').count()},  # như số "Chờ duyệt tồn" ở Cần mua
            'qk': list(QK)}

