"""Kho K1 ("đồng ý K1-1…K1-4", wireframe kho.html).
Đợt kiểm KK…: phạm vi Nhóm (gồm nhóm con) · Kệ · NCC (theo phiếu nhập trong m tháng) · Hàng, các cách cộng lại; giao người đếm; đếm mù.
Nhân viên ngoài chỉ nhận danh sách món + lượt đếm: không phạm vi, NCC, ghi chú riêng, tồn máy, vốn (máy chủ không gửi).
Không khoá POS: tồn sau duyệt = đếm + biến động sau lúc đếm. Lệch ≥ 200.000đ (theo vốn) chỉ Chủ duyệt; duyệt luôn gõ PIN → một phiếu ĐC.
Xuất huỷ / dùng nội bộ XH… (StockDoc xh / nb, lưu vốn lúc xuất); huỷ phiếu = phiếu ngược cùng loại, PIN Chủ. Thẻ kho theo hàng / loại."""
import re
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from catalog.models import Category, Product, StockDoc, StockMove
from catalog.services import adjust, dec, num, unit_need
from core.auth import use_appr
from core.errors import ApiError
from core.models import User, audit, next_no
from purchase.models import Pn, Supplier

from .models import Audit, Turn
from .overview import KE, QK, quick_keys

BIG = 200000  # cùng ngưỡng Chờ duyệt tồn (lib/pur.ts BIG)
Z = Decimal(0)
MS = (0, 3, 6, 12)  # NCC: lần nhập trong m tháng (0 = mọi lúc)
nat = lambda s: [int(x) if x.isdigit() else x.lower() for x in re.split(r'(\d+)', s or '')]  # noqa: E731 — Ø9 trước Ø10
K = lambda pid, vid: f'{pid}|{vid or ""}'  # noqa: E731


def _prods(ids=None):
    qs = Product.objects.prefetch_related('vars')
    ps = qs.filter(pk__in=ids) if ids is not None else qs.exclude(st__in=('luu', 'ncc'))  # HHD-1: hàng chưa bán không kiểm kho
    # HH-5a: combo bán kèm không có tồn riêng → không kiểm kho · HH-5b: dịch vụ không tồn
    return {p.id: p for p in ps if not p.svc and (ids is not None or not (p.cb and not p.cb.get('pack')))}


def _vkeys(p):
    return [v.key for v in p.vars.all() if not v.gone and (v.ov or {}).get('st') != 'ncc'] if p.attrs is not None else ['']  # HHG-1: loại Chưa bán không kiểm kho


def _var(p, vid):
    return next((v for v in p.vars.all() if v.key == vid), None) if vid else None


def _shelf(p, vid):
    v = _var(p, vid)
    return ((v.ov or {}).get('shelf') if v else '') or p.shelf


def _cost(p, vid):
    v = _var(p, vid)
    return (v.cost if v else p.cost_fix) or Z


def _cur(p, vid):
    qs = StockMove.objects.filter(product=p, **({'variant__key': vid} if vid else {'variant__isnull': True}))
    return qs.aggregate(q=Sum('qty'))['q'] or Z


def pour_size(p, vid):
    """VAR-10: lít mỗi lon của loại (hàng đong lẻ); 0 = loại này không đong lẻ. Giống lib/small.ts pourSize / pourVids."""
    pr = p.pour or {}
    ix = next((i for i, a in enumerate(p.attrs or []) if a.get('key') == pr.get('key')), -1)
    if not vid or ix < 0:
        return Z
    k = vid.split('-')[ix] if ix < len(vid.split('-')) else ''
    return Decimal(str(pr.get('size', {}).get(k) or 0)) if k in (pr.get('on') or []) else Z


def _item(p, vid, row=None):
    if vid not in _vkeys(p):
        raise ApiError('invalid', f'{p.name}: không có loại "{vid}"' if vid else f'{p.name}: chọn loại', {'row': row, 'field': 'vid'})


def ncc_keys(m, sids=None):
    """{mã NCC: [[pid, vid]…]} các món đã nhập từ NCC theo phiếu nhập đã xác nhận, ngày HĐ NCC (thiếu: ngày lập) trong m tháng."""
    cut = (timezone.localdate() - timedelta(days=30 * m)).isoformat() if m else ''
    qs = Pn.objects.filter(st='nhap', supplier__isnull=False)
    if sids is not None:
        qs = qs.filter(supplier_id__in=sids)
    out = {}
    for pn in qs.only('supplier_id', 'inv_date', 'at', 'lines'):
        if cut and (pn.inv_date or timezone.localtime(pn.at).date().isoformat()) < cut:
            continue
        s = out.setdefault(pn.supplier_id, [])
        for x in pn.lines:
            k = [x.get('pid'), x.get('vid') or '']
            if k not in s:
                s.append(k)
    return out


def _desc(cats):
    """nhóm đã chọn + mọi nhóm con (cây 3 cấp)"""
    ids, rows = set(cats), list(Category.objects.values_list('id', 'parent_id'))
    while add := {i for i, par in rows if par in ids and i not in ids}:
        ids |= add
    return ids


def _sc(d):
    sc = d if isinstance(d, dict) else {}
    ls = lambda k: [str(x)[:80] for x in sc.get(k) or [] if isinstance(x, str)][:500]  # noqa: E731
    m = sc.get('m', 6)
    return {'cats': ls('cats'), 'shelves': ls('shelves'), 'ncc': ls('ncc'), 'm': m if m in MS else 6,
            'picks': [[str(x[0]), str(x[1] or '')] for x in sc.get('picks') or [] if isinstance(x, list) and len(x) == 2][:20000],  # KHO-2: tạo đợt từ danh sách Tổng quan
            **({'q': q, 'ke': sc.get('ke') if sc.get('ke') in KE else 30} if (q := [x for x in sc.get('q') or [] if x in QK]) else {})}  # KHO-2 Chọn nhanh


def scope_keys(sc, ps):
    """món trong phạm vi (cộng các cách); hàng chọn tay không ghi loại = mọi loại"""
    cats, shelves, picks = _desc(sc['cats']), set(sc['shelves']), {K(*x) for x in sc['picks']}
    nk = {K(*k) for ks in (ncc_keys(sc['m'], sc['ncc']).values() if sc['ncc'] else []) for k in ks}
    qk = {K(*k) for k in quick_keys(sc['q'], sc.get('ke', 30))} if sc.get('q') else set()
    return [[p.id, v] for p in ps.values() for v in _vkeys(p)
            if p.cat_id in cats or _shelf(p, v) in shelves or K(p.id, v) in picks or K(p.id, '') in picks or K(p.id, v) in nk or K(p.id, v) in qk]


def _sort(keys, ps):
    return sorted(keys, key=lambda k: (nat(_shelf(ps[k[0]], k[1])), nat(ps[k[0]].name), nat(k[1])))


def sc_txt(sc):
    a, names = [], dict(Supplier.objects.filter(pk__in=sc.get('ncc') or []).values_list('id', 'name'))
    cn = dict(Category.objects.filter(pk__in=sc.get('cats') or []).values_list('id', 'name'))
    if sc.get('cats'):
        a.append('Nhóm: ' + ', '.join(cn.get(c, c) for c in sc['cats']))
    if sc.get('shelves'):
        a.append('Kệ: ' + ', '.join(sc['shelves']))
    if sc.get('ncc'):
        a.append('NCC: ' + ', '.join(names.get(s, s) for s in sc['ncc']) + (f' (nhập trong {sc["m"]} tháng)' if sc.get('m') else ' (mọi lần nhập)'))
    if sc.get('q'):
        a.append('Nhanh: ' + ', '.join(QK[x] + (f' > {sc.get("ke", 30)} ngày' if x == 'ke' else '') for x in sc['q']))
    if sc.get('picks'):
        a.append(f'Chọn tay {len(sc["picks"])} món')
    return ' + '.join(a) or '—'


def _can(a, user):
    if not (user.mgr or (user.id in a.who and a.st == 'dem')):
        raise ApiError('forbidden', 'Đợt kiểm này không giao cho bạn', status_code=403)


def _lines(a, mgr):
    """dòng đợt kiểm: lượt đếm + (Chủ / Người nhà) tồn máy lúc đếm, tồn hiện tại, vốn, lệch, tồn sau duyệt"""
    keys = a.keys + a.ext
    ps = _prods({k[0] for k in keys})
    ts, us = {}, {}
    for t in a.turns.order_by('at', 'id').select_related('by'):
        ts.setdefault(K(t.product_id, t.vid), []).append(t)
    out, z = [], {K(*k) for k in a.z}
    for pid, vid in keys:
        p = ps.get(pid)
        if not p:
            continue
        tt = ts.get(K(pid, vid), [])
        us.update({t.by_id: t.by.name for t in tt})
        cnt = sum((t.q for t in tt), Z) if tt else None
        x = {'pid': pid, 'vid': vid or None, 'name': p.name, 'shelf': _shelf(p, vid), 'ext': [pid, vid] in a.ext,
             't': [{'by': t.by.name, 'uid': t.by_id, 'shelf': t.shelf, 'q': num(t.q), **({'ol': num(t.ol)} if t.ol is not None else {})} for t in tt],
             'cnt': num(cnt) if tt else None}
        if (sz := pour_size(p, vid)):  # VAR-10: lon đang khui — lượt đếm mới nhất có ghi lít
            x['size'] = num(sz)
            ol = [t.ol for t in tt if t.ol is not None]
            if ol:
                x['ol'] = num(ol[-1])
            if mgr:
                x['olSys'] = num(Decimal(str((p.pour.get('open') or {}).get(vid, 0))))
        if K(pid, vid) in a.done:  # KK-3: món đã duyệt — khoá, không tính lệch nữa (tồn máy đã gồm phiếu điều chỉnh)
            x['dn'] = a.done[K(pid, vid)] or 'không lệch'
            if mgr:
                x['cur'] = num(_cur(p, vid))
            out.append(x)
            continue
        if mgr:
            cur, cost = _cur(p, vid), _cost(p, vid)
            if tt:
                sys = tt[0].sys
                x.update(sys=num(sys), mv=num(cur - sys), neu=num(cnt + cur - sys), d=num(cnt - sys), val=int(round((cnt - sys) * cost)))
            elif K(pid, vid) in z:
                x.update(sys=num(cur), mv=0, neu=0, d=num(-cur), val=int(round(-cur * cost)), zero=True)
            x.update(cur=num(cur), cost=num(cost))
        out.append(x)
    return out


def detail(a, user):
    mgr = user.mgr
    ls = _lines(a, mgr)
    o = {'no': a.no, 'st': a.st, 'blind': a.blind, 'lines': ls, 'n': len(ls), 'done': sum(1 for x in ls if x['t'])}
    # KK-1 ("đồng ý KK-C1"): món đang ở đợt khác chưa duyệt — mọi vai trò (người đếm cũng cần biết); chỉ số đợt, trạng thái, tên người đếm
    busy, aud = {}, {}
    for b in Audit.objects.filter(st__in=('dem', 'cho')).exclude(pk=a.pk).only('no', 'st', 'who', 'keys', 'ext'):
        aud[b.no] = b
        for k in b.keys + b.ext:
            busy.setdefault(K(*k), []).append(b.no)
    for x in ls:
        if K(x['pid'], x['vid']) in busy:
            x['other'] = busy[K(x['pid'], x['vid'])]
    nos = {n for x in ls for n in x.get('other', ())}
    o['adjs'] = sorted({v for v in a.done.values() if v} | ({a.adj} if a.adj else set()))  # KK-3: mọi phiếu điều chỉnh của đợt
    o['others'] = {n: {'st': aud[n].st, 'who': list(User.objects.filter(pk__in=aud[n].who).values_list('name', flat=True))} for n in sorted(nos)}
    if mgr:
        vs = [x['val'] for x in ls if 'val' in x]
        names = dict(User.objects.filter(pk__in=a.who).values_list('id', 'name'))
        o.update(sc=a.sc, scTxt=sc_txt(a.sc), note=a.note, who=[names.get(i, '?') for i in a.who], whoIds=a.who, by=a.by.name,
                 at=timezone.localtime(a.at).strftime('%d/%m %H:%M'), adj=a.adj, ap=a.ap, z=a.z, why=a.why,
                 tot=sum(vs), big=any(abs(v) >= BIG for v in vs), nd=sum(1 for x in ls if x.get('d')))
    return o


def audits(user):
    """GET danh sách: Chủ / Người nhà mọi đợt (100 mới nhất); người khác chỉ đợt đang đếm giao cho mình (không phạm vi / NCC / ghi chú)."""
    qs = list(Audit.objects.order_by('-at').select_related('by')[:100])
    if not user.mgr:
        qs = [a for a in qs if a.st == 'dem' and user.id in a.who]
    done = {}
    for aid, _, _ in Turn.objects.filter(audit__in=qs).values_list('audit_id', 'product_id', 'vid').distinct():
        done[aid] = done.get(aid, 0) + 1
    names = dict(User.objects.values_list('id', 'name'))
    out = []
    for a in qs:
        o = {'no': a.no, 'st': a.st, 'blind': a.blind, 'n': len(a.keys) + len(a.ext), 'done': done.get(a.id, 0)}
        if user.mgr:
            o.update(scTxt=sc_txt(a.sc), note=a.note, who=[names.get(i, '?') for i in a.who], at=timezone.localtime(a.at).strftime('%d/%m %H:%M'),
                     adj=a.adj, ap=a.ap,
                     tot=None if a.st == 'dem' else sum(x.get('val', 0) for x in _lines(a, True)))
        out.append(o)
    return out


def create(d, user, request):
    sc = _sc(d.get('sc'))
    ps = _prods()
    off = {K(*x) for x in d.get('off') or [] if isinstance(x, list) and len(x) == 2}
    keys = [k for k in scope_keys(sc, ps) if K(*k) not in off]
    if not keys:
        raise ApiError('invalid', 'Danh sách kiểm đang trống: chọn phạm vi', {'field': 'sc'})
    who = list(User.objects.filter(pk__in=[x for x in d.get('who') or [] if isinstance(x, int)], is_active=True).values_list('id', flat=True))
    if not who:
        raise ApiError('invalid', 'Chọn người đếm', {'field': 'who'})
    a = Audit.objects.create(no=next_no('KK', Audit), sc=sc, keys=_sort(keys, ps), who=who, blind=d.get('blind') is not False,
                             note=str(d.get('note') or '').strip()[:300], by=user)
    audit(request, 'kk_new', a.no, None, {'n': len(keys), 'sc': sc_txt(sc), 'who': who})
    return detail(a, user)


def _get(no, lock=False):
    a = (Audit.objects.select_for_update() if lock else Audit.objects).filter(no=no).first()
    if not a:
        raise ApiError('not_found', 'Không có đợt kiểm ' + no, status_code=404)
    return a


def one(no, user):
    a = _get(no)
    _can(a, user)
    return detail(a, user)


@transaction.atomic
def count(no, d, user):
    """ghi lượt đếm của người đang đăng nhập ở một kệ: q = số mới (trống = bỏ lượt), add = cộng thêm (quét mã). Món ngoài đợt → thêm, nhãn ngoài phạm vi."""
    a = _get(no, lock=True)  # khoá đợt: nhiều máy quét cùng lúc vẫn cộng đúng
    _can(a, user)
    if a.st != 'dem':
        raise ApiError('invalid', f'{a.no} đã xong đếm')
    p = Product.objects.prefetch_related('vars').filter(pk=d.get('pid')).first()
    if not p:
        raise ApiError('invalid', 'Không có hàng', {'field': 'pid'})
    vid = str(d.get('vid') or '')
    _item(p, vid)
    if K(p.id, vid) in a.done:
        raise ApiError('invalid', f'{p.name}: đã duyệt ({a.done[K(p.id, vid)] or "không lệch"}), không đếm lại')
    if [p.id, vid] not in a.keys and [p.id, vid] not in a.ext:
        a.ext = [*a.ext, [p.id, vid]]
        a.save(update_fields=['ext'])
    shelf = str(d.get('shelf') or '').strip()[:60] or _shelf(p, vid)
    t = Turn.objects.filter(audit=a, product=p, vid=vid, by=user, shelf=shelf).first()
    if 'ol' in d:  # VAR-10: lít còn trong lon đang khui (đi cùng lượt đếm lon nguyên)
        sz = pour_size(p, vid)
        if not sz:
            raise ApiError('invalid', f'{p.name}: loại này không đong lẻ', {'field': 'ol'})
        ol = None if d['ol'] in (None, '') else dec(d['ol'], 'ol')
        if ol is not None and not (Z <= ol < sz):
            raise ApiError('invalid', f'Lon đang khui: gõ từ 0 tới dưới {num(sz)} lít', {'field': 'ol'})
        if not t:
            raise ApiError('invalid', 'Đếm số lon nguyên trước rồi gõ lít lon đang khui', {'field': 'ol'})
        t.ol = ol
        t.save(update_fields=['ol'])
        return detail(a, user)
    if d.get('q') in (None, '') and not d.get('add'):
        if t:
            t.delete()
    else:
        n = dec(d.get('q'), 'q')
        if not n.is_finite() or n > 10 ** 9:
            raise ApiError('invalid', 'Số đếm không hợp lệ', {'field': 'q'})
        if t:
            t.q = t.q + n if d.get('add') else n
            t.save(update_fields=['q'])
        else:
            Turn.objects.create(audit=a, product=p, vid=vid, by=user, shelf=shelf, q=n, sys=_cur(p, vid))
    return detail(a, user)


@transaction.atomic
def done(no, user, request):
    a = _get(no, lock=True)
    _can(a, user)
    if a.st != 'dem':
        raise ApiError('invalid', f'{a.no} đã xong đếm')
    if not a.turns.exists():
        raise ApiError('invalid', 'Chưa đếm món nào')
    a.st = 'cho'
    a.save(update_fields=['st'])
    audit(request, 'kk_done', a.no)
    return detail(a, user)


@transaction.atomic
def act(no, d, user, request):
    """Chủ / Người nhà: lai (đếm tiếp) · huy · duyet {appr (PIN), z [[pid, vid]] chưa đếm coi là 0, why {pid|vid: lý do}, keys [[pid, vid]]}.
    KK-3 ("đồng ý KK-C3"): keys = duyệt từng phần các món đã đếm này (đợt vẫn Chờ duyệt tới khi duyệt hết); bỏ trống = phần còn lại → Đã duyệt."""
    a, k = _get(no, lock=True), d.get('a')
    if k == 'lai' and a.st == 'cho':
        a.st = 'dem'
    elif k == 'huy' and a.st in ('dem', 'cho'):
        a.st = 'huy'
    elif k == 'duyet' and a.st == 'cho':
        a.z = [[str(x[0]), str(x[1] or '')] for x in d.get('z') or [] if isinstance(x, list) and len(x) == 2]
        a.why = {str(x)[:120]: str(y)[:60] for x, y in (d.get('why') or {}).items()} if isinstance(d.get('why'), dict) else {}
        o = detail(a, user)
        part = d.get('keys') is not None
        sel = {K(*x) for x in d.get('keys') or [] if isinstance(x, list) and len(x) == 2}
        lines = [x for x in o['lines'] if 'dn' not in x and (not part or K(x['pid'], x['vid']) in sel)]
        if part and (not lines or any('neu' not in x for x in lines)):
            raise ApiError('invalid', 'Chọn món đã đếm, chưa duyệt để duyệt trước')
        big = any(abs(x.get('val', 0)) >= BIG for x in lines)
        by = use_appr(d.get('appr'), user, f'Duyệt kiểm kho {a.no}' + (f' ({len(lines)} món)' if part else ''), chu=big, force=True)
        ls = [{'pid': x['pid'], 'vid': x['vid'], 'v': x['neu']} for x in lines if 'neu' in x]
        adj = adjust(ls, f'Kiểm kho · {a.no}', user, request=request) if ls else ''
        for x in lines:  # VAR-10: lít lon đang khui ngoài sổ kho → ghi thẳng vào hàng, có vết
            if 'ol' in x and x['ol'] != x.get('olSys'):
                p = Product.objects.select_for_update().get(pk=x['pid'])
                p.pour.setdefault('open', {})[x['vid']] = float(x['ol'])
                p.save(update_fields=['pour'])
                audit(request, 'kk_ol', a.no, x.get('olSys'), {'pid': x['pid'], 'vid': x['vid'], 'ol': x['ol']})
        a.done = {**a.done, **{K(x['pid'], x['vid']): adj if 'neu' in x and x['neu'] != x['cur'] else '' for x in lines}}
        a.adj = a.adj or adj
        if not part or all(K(*k) in a.done for k in a.keys + a.ext):
            a.st, a.ap = 'duyet', by.name
        audit(request, 'kk_ok', a.no, None, {'adj': adj, 'ap': by.name, 'n': len(lines), 'part': part and a.st == 'cho'})
    else:
        raise ApiError('invalid', f'{a.no} đang "{a.get_st_display()}": không làm được việc này')
    a.save()
    if k != 'duyet':
        audit(request, 'kk_' + k, a.no)
    return detail(a, user)


# ---------- xuất huỷ / dùng nội bộ ----------
XK = ('xh', 'nb')


def _xh_row(s, mgr, rev, undo):
    ls = [{'pid': m.product_id, 'vid': m.variant.key if m.variant_id else None, 'q': num(-m.qty), **({'cost': num(m.cost or Z)} if mgr else {})}
          for m in s.moves.all()]
    return {'no': s.no, 'kind': s.kind, 'at': timezone.localtime(s.at).strftime('%d/%m %H:%M'), 'by': s.by.name, 'why': s.why, 'lines': ls,
            **({'val': int(round(sum((-m.qty * (m.cost or Z) for m in s.moves.all()), Z)))} if mgr else {}), 'rev': rev, 'undo': undo}


def xh_list(user):
    qs = list(StockDoc.objects.filter(kind__in=XK).order_by('-at').select_related('by').prefetch_related('moves__variant')[:100])
    undo = {s.why[len('Huỷ phiếu '):]: s.no for s in StockDoc.objects.filter(kind__in=XK, why__startswith='Huỷ phiếu ')}
    return [_xh_row(s, user.mgr, s.why[len('Huỷ phiếu '):] if s.why.startswith('Huỷ phiếu ') else '', undo.get(s.no, '')) for s in qs]


@transaction.atomic
def xh_add(d, user, request):
    kind, why, note = d.get('kind'), str(d.get('why') or '').strip()[:120], str(d.get('note') or '').strip()[:70]
    if kind not in XK:
        raise ApiError('invalid', 'Chọn Huỷ / hao hụt hoặc Dùng nội bộ', {'field': 'kind'})
    if not why or why.startswith('Huỷ phiếu'):
        raise ApiError('invalid', 'Cần lý do xuất', {'field': 'why'})
    moves = []
    for i, x in enumerate(d.get('lines') or []):
        p = Product.objects.prefetch_related('vars').filter(pk=x.get('pid')).first()
        if not p:
            raise ApiError('invalid', 'Không có hàng', {'row': i, 'field': 'pid'})
        vid = str(x.get('vid') or '')
        _item(p, vid, i)
        q = dec(x.get('qty'), 'qty', i) * unit_need(p, vid, x.get('unit') or p.units[0]['n'], i)
        if q <= 0 or not q.is_finite():
            raise ApiError('invalid', f'{p.name}: số lượng phải > 0', {'row': i, 'field': 'qty'})
        moves.append(StockMove(product=p, variant=_var(p, vid), qty=-q, cost=_cost(p, vid)))
    if not moves:
        raise ApiError('invalid', 'Thêm hàng cần xuất', {'field': 'lines'})
    doc = StockDoc.objects.create(no=next_no('XH', StockDoc), kind=kind, why=why + (f' · {note}' if note else ''), by=user)
    for m in moves:
        m.doc = doc
        m.save()
    ls = [{'pid': m.product_id, 'vid': m.variant.key if m.variant else '', 'qty': str(m.qty)} for m in moves]
    audit(request, 'stock_' + kind, doc.no, None, {'why': doc.why, 'lines': ls})
    return {'no': doc.no, 'list': xh_list(user)}


@transaction.atomic
def xh_undo(no, d, user, request):
    s = StockDoc.objects.select_for_update().filter(no=no, kind__in=XK).first()
    if not s or s.why.startswith('Huỷ phiếu '):
        raise ApiError('invalid', 'Không huỷ được phiếu này')
    if StockDoc.objects.filter(kind__in=XK, why='Huỷ phiếu ' + no).exists():
        raise ApiError('invalid', f'{no} đã huỷ')
    by = use_appr(d.get('appr'), user, f'Huỷ phiếu xuất {no}', chu=True, force=True)
    r = StockDoc.objects.create(no=next_no('XH', StockDoc), kind=s.kind, why='Huỷ phiếu ' + no, by=user)
    for m in s.moves.all():
        StockMove(doc=r, product_id=m.product_id, variant_id=m.variant_id, qty=-m.qty, cost=m.cost).save()
    audit(request, 'stock_undo', r.no, None, {'of': no, 'ap': by.name})
    return {'no': r.no, 'list': xh_list(user)}


# ---------- thẻ kho ----------
KN = dict(StockDoc.KIND)


def _day(v, dflt):
    try:
        return date.fromisoformat(str(v)[:10]) if v else dflt
    except ValueError:
        raise ApiError('invalid', 'Ngày không đúng dạng', {'field': 'from'}) from None


def card(prm, user):
    """GET thẻ kho: pid, vid, from, to (yyyy-mm-dd; mặc định đầu tháng → hôm nay). Tồn đầu kỳ + từng dòng sổ (nhập / xuất / tồn sau) + tồn cuối kỳ."""
    p = Product.objects.prefetch_related('vars').filter(pk=prm.get('pid')).first()
    if not p:
        raise ApiError('invalid', 'Chọn hàng', {'field': 'pid'})
    vid = str(prm.get('vid') or '')
    _item(p, vid)
    t = timezone.localdate()
    f, to = _day(prm.get('from'), t.replace(day=1)), _day(prm.get('to'), t)
    tz = timezone.get_current_timezone()
    lo, hi = datetime.combine(f, time.min, tz), datetime.combine(to + timedelta(days=1), time.min, tz)
    qs = StockMove.objects.filter(product=p, **({'variant__key': vid} if vid else {'variant__isnull': True}))
    b = o = qs.filter(doc__at__lt=lo).aggregate(q=Sum('qty'))['q'] or Z
    rows, ti, tout = [], Z, Z
    for m in qs.filter(doc__at__gte=lo, doc__at__lt=hi).select_related('doc__by').order_by('doc__at', 'id')[:3000]:  # ponytail: tối đa 3.000 dòng / kỳ
        b += m.qty
        ti, tout = (ti + m.qty, tout) if m.qty > 0 else (ti, tout - m.qty)
        k = m.doc.kind
        kn = ('Kiểm kho' if k == 'dc' and m.doc.why.startswith('Kiểm kho')
              else 'Huỷ phiếu xuất' if k in XK and m.doc.why.startswith('Huỷ phiếu') else KN.get(k, k))
        rows.append({'at': timezone.localtime(m.doc.at).strftime('%d/%m/%Y %H:%M'), 'no': m.doc.no, 'k': kn,
                     'why': m.doc.why + (f' · {m.note}' if m.note else ''), 'by': m.doc.by.name,
                     'q': num(m.qty), 'bal': num(b),
                     **({'cost': num(m.cost)} if user.mgr and m.cost is not None else {})})
    return {'pid': p.id, 'vid': vid or None, 'from': f.isoformat(), 'to': to.isoformat(), 'open': num(o), 'rows': rows,
            'tin': num(ti), 'tout': num(tout), 'close': num(b),
            **({'costNow': num(_cost(p, vid))} if user.mgr else {})}


def ncc(prm):
    """GET cho ô phạm vi: NCC còn dùng + các món đã nhập trong m tháng (máy tạo đợt dựng danh sách xem trước; tạo đợt máy chủ tính lại)"""
    m = next((x for x in MS if str(x) == str(prm.get('m', 6))), 6)
    ks = ncc_keys(m)
    return [{'id': s.id, 'name': s.name, 'n': len(ks.get(s.id, [])), 'keys': ks.get(s.id, [])} for s in Supplier.objects.filter(arch=False).order_by('name')]
