"""RL-1 phiếu ra lẻ ("đồng ý" 2026-12-01, wireframe ra-le.html W5–W7). Không migration:
- phiếu đang giao lưu cài đặt nội bộ `rlJobs` (vài chục), số RL000001 theo `rlSeq`; phiếu giữ nguồn + vỏ (POS / đong tại chỗ không lấy phần đang giữ).
- nhận kết quả: một chứng từ kho Đóng bộ ("Ra lẻ RL…"): trừ nguồn DÙNG THẬT (chênh định mức = hao hụt / dư), trừ vỏ theo số làm được, cộng cỡ với vốn bình quân
  = phần nguồn dùng thật (kể cả hao) theo định mức + vỏ + công. Hao hụt > 3% cần mã duyệt Chủ. Công vào sổ công (dịch vụ hệ thống dv-rl "Công ra lẻ", nguồn 'rl') để trả đối tác.
Quyền: Chủ / Người nhà, nhân viên được tick "Trộn / chia gói" (sx)."""
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from core.auth import use_appr
from core.errors import ApiError
from core.models import audit

from .combo import _doc, bq, cost_of, flat, kids, show_of
from .models import Product, Setting, StockMove
from .services import dec, num, setting, stock_map

Z = Decimal(0)
HAO = Decimal('0.03')  # câu 8a: hao hụt > 3% cần PIN Chủ


def _can(user):
    if not (user.mgr or user.can('sx')):
        raise ApiError('forbidden', 'Ra lẻ: Chủ / Người nhà, nhân viên được tick quyền "Trộn / chia gói"', status_code=403)


def _save(jobs):
    Setting.objects.update_or_create(key='rlJobs', defaults={'value': jobs})


def hold():
    """{(pid, loại): lượng gốc} nguồn + vỏ đang giữ cho phiếu ra lẻ đã giao."""
    out = {}
    for j in setting('rlJobs'):
        for x in j['need']:
            k = (x['pid'], x['vid'] or '')
            out[k] = out.get(k, Z) + Decimal(str(x['q']))
    return out


def _sizes(lines):
    out = []
    for i, x in enumerate(lines or []):
        p = Product.objects.prefetch_related('vars').filter(pk=x.get('pid')).first()
        if not p or (p.cb or {}).get('rl') is None:
            raise ApiError('invalid', 'Dòng ra lẻ không phải cỡ ra lẻ', {'row': i})
        n = dec(x.get('n'), 'n', i)
        if n < 0:
            raise ApiError('invalid', f'{p.name}: số lượng không âm', {'row': i})
        out.append((p, n))
    if not out:
        raise ApiError('invalid', 'Chọn ít nhất một cỡ')
    return out


def parts(p):
    """nguồn của cỡ → [(khoá, hàng, loại, lượng / cỡ)]; CB-2: nguồn là công thức làm khi bán → từng thành phần của nó."""
    c, v, b, _ = kids(p)[p.cb['rl']]
    if c.cb and not c.cb.get('pack'):
        return [((c2.id, v2.key if v2 else ''), c2, v2, b * b2) for c2, v2, b2, _ in kids(c)]
    return [((c.id, v.key if v else ''), c, v, b)]


def secret(j, user):
    """CB-2 W3: nhân viên + nguồn là công thức Bí mật → bỏ lượng thành phần nguồn khỏi phiếu (chỉ còn vỏ); Chủ / Người nhà thấy đủ."""
    if user.mgr:
        return j
    hid = set()
    for x in j['lines']:
        p = Product.objects.filter(pk=x['pid']).first()
        c = p and kids(p)[p.cb['rl']][0]
        if c and c.cb and not c.cb.get('pack') and show_of(c.cb) == 'an':
            hid |= {k['pid'] for k in c.cb['items']}
    return {**j, 'need': [x for x in j['need'] if x['pid'] not in hid]} if hid else j


def _need(rows):
    """lượng gốc cần theo (hàng, loại) cho các cỡ × số lượng (định mức)"""
    need = {}
    for p, n in rows:
        for c, v, b, _ in flat(p):  # CB-2: nguồn công thức làm khi bán → giữ thẳng xăng + bóng
            k = (c.id, v.key if v else '')
            need[k] = need.get(k, Z) + b * n
    return need


@transaction.atomic
def create(d, user, request):
    """POST catalog/rl-jobs {lines [{pid, n}], who 'x:<đối tác>' | 'u:<nv>' | '', whoN, cong {k moi | khoan, x}}"""
    _can(user)
    Setting.objects.select_for_update().get_or_create(key='rlJobs', defaults={'value': []})
    rows = [(p, n) for p, n in _sizes(d.get('lines')) if n > 0]
    if not rows:
        raise ApiError('invalid', 'Gõ số cần ra lẻ')
    need, sm = _need(rows), stock_map()
    from .services import hold_front  # giữ của phiếu khác + trả NCC
    held = {tuple(k.split('|', 1)): Decimal(str(v)) for k, v in hold_front().items()}
    for (pid, vid), q in need.items():
        if sm.get((pid, vid), Z) - held.get((pid, vid), Z) < q:
            p = Product.objects.get(pk=pid)
            raise ApiError('short', f'{p.name}{" " + vid if vid else ""}: cần {num(q)}, còn {num(sm.get((pid, vid), Z) - held.get((pid, vid), Z))} (trừ phần đang giữ)', status_code=409)
    c = d.get('cong') or {}
    ck, cx = (c.get('k') if c.get('k') in ('moi', 'khoan') else 'moi'), dec(c.get('x') or 0, 'cong')
    if cx < 0:
        raise ApiError('invalid', 'Tiền công không âm', {'field': 'cong'})
    seq = int(setting('rlSeq') or 0) + 1
    Setting.objects.update_or_create(key='rlSeq', defaults={'value': seq})
    j = {'no': f'RL{seq:06d}', 'at': timezone.now().isoformat(), 'by': user.name, 'who': str(d.get('who') or '')[:20], 'whoN': str(d.get('whoN') or '')[:60],
         'cong': {'k': ck, 'x': num(cx)}, 'lines': [{'pid': p.id, 'n': num(n)} for p, n in rows],
         'need': [{'pid': pid, 'vid': vid, 'q': num(q)} for (pid, vid), q in need.items()]}
    jobs = setting('rlJobs')
    jobs.append(j)
    _save(jobs)
    audit(request, 'rl_job', j['no'], None, {'lines': j['lines'], 'who': j['whoN']})
    return secret(j, user)


def _one(no):
    jobs = setting('rlJobs')
    j = next((x for x in jobs if x['no'] == no), None)
    if not j:
        raise ApiError('not_found', f'Không có phiếu ra lẻ đang giao {no} (máy khác vừa nhận / huỷ?)', status_code=404)
    return jobs, j


@transaction.atomic
def cancel(no, user, request):
    _can(user)
    Setting.objects.select_for_update().get_or_create(key='rlJobs', defaults={'value': []})
    jobs, j = _one(no)
    _save([x for x in jobs if x is not j])
    audit(request, 'rl_cancel', no, j, None)
    return {'ok': True}


@transaction.atomic
def done(no, d, user, request):
    """POST catalog/rl-jobs/<no>/done {made {pid: n}, used {'pid|loại': lượng gốc nguồn dùng thật}, appr}"""
    _can(user)
    Setting.objects.select_for_update().get_or_create(key='rlJobs', defaults={'value': []})
    jobs, j = _one(no)
    made = d.get('made') or {}
    rows = _sizes([{'pid': x['pid'], 'n': made.get(x['pid'], x['n'])} for x in j['lines']])
    if not any(n > 0 for _, n in rows):
        raise ApiError('invalid', 'Chưa có cỡ nào làm được (huỷ phiếu nếu không làm)')
    dm, src = {}, {}  # định mức theo nguồn · nguồn của từng cỡ
    for p, n in rows:
        src[p.id] = parts(p)
        for k, c, v, b in src[p.id]:
            dm[k] = dm.get(k, Z) + b * n
    used = {}
    for k, q in dm.items():
        u = (d.get('used') or {}).get(f'{k[0]}|{k[1]}')
        used[k] = dec(u, 'used') if u not in (None, '') else next((Decimal(str(x['q'])) for x in j['need'] if (x['pid'], x['vid']) == k), q)
        if used[k] <= 0:
            raise ApiError('invalid', 'Nguồn dùng thật phải > 0', {'field': 'used'})
    hao = {k: used[k] - dm[k] for k in dm}
    big = [k for k in hao if hao[k] > 0 and hao[k] / used[k] > HAO]
    by = None
    if big:
        pct = max(hao[k] / used[k] for k in big) * 100
        by = use_appr(d.get('appr'), user, f'Ra lẻ {no}: hao hụt {num(pct.quantize(Decimal("0.1")))}%', chu=True).name
    sm = stock_map()
    vo = {}  # vỏ / bao bì theo số làm được
    for p, n in rows:
        for i, (c, v, b, _) in enumerate(kids(p)):
            if i != p.cb['rl']:
                kk = (c.id, v.key if v else '')
                vo[kk] = vo.get(kk, (c, v, Z))[:2] + (vo.get(kk, (c, v, Z))[2] + b * n,)
    for k, q in used.items():
        if sm.get(k, Z) < q:
            raise ApiError('short', f'{Product.objects.get(pk=k[0]).name}: chỉ còn {num(sm.get(k, Z))} (máy khác vừa bán?)', status_code=409)
    tot = sum((n for _, n in rows), Z)
    ck, cx = j['cong']['k'], Decimal(str(j['cong']['x']))
    cong_u = cx if ck == 'moi' else (cx / tot if tot else Z)
    doc = _doc('db', f'Ra lẻ {no}' + (f' · {j["whoN"]}' if j['whoN'] else ''), user)
    for k, q in used.items():
        p0 = Product.objects.get(pk=k[0])
        StockMove.objects.create(doc=doc, product=p0, variant=next((v for v in p0.vars.all() if v.key == k[1]), None) if k[1] else None, qty=-q,
                                 note=(f'ra lẻ {no} · ' + (f'hao {num(hao[k])}' if hao[k] > 0 else f'dư {num(-hao[k])}' if hao[k] < 0 else 'đúng định mức'))[:120])
    for (c, v, q) in vo.values():
        StockMove.objects.create(doc=doc, product=c, variant=v, qty=-q, note=f'vỏ ra lẻ {no}'[:120])
    for p, n in rows:
        if n <= 0:
            continue
        unit = sum((b * used[k] / dm[k] * cost_of(c, v) for k, c, v, b in src[p.id]), Z) + sum((cost_of(c2, v2) * b2 for i, (c2, v2, b2, _) in enumerate(kids(p)) if i != p.cb['rl']), Z) + cong_u
        bq(p, None, n, unit, sm, user, f'Ra lẻ {doc.no}')
        StockMove.objects.create(doc=doc, product=p, qty=n, note=f'ra lẻ {no}'[:120])
    if j['who'] and cx > 0:
        from sales.models import Work
        from .services import KHAC, cat_tree
        if not Product.objects.filter(pk='dv-rl').exists():  # dịch vụ hệ thống cho sổ công ra lẻ (Lưu trữ: không lên POS)
            cat_tree()
            Product.objects.create(id='dv-rl', code='DV-RL', name='Công ra lẻ', cat_id=KHAC, units=[{'n': 'cỡ', 'f': 1}], sale_unit='cỡ', buy_unit='cỡ',
                                   warranty='Không', svc=True, st='luu')
        Work.objects.create(inv=None, ref=no, i=0, k='rl', svc_id='dv-rl', name=f'Công ra lẻ {no} ({num(tot)} cỡ)'[:200], q=tot, src='rl', who=j['who'],
                            pay=(cx * tot if ck == 'moi' else cx).quantize(Decimal('1')))
    _save([x for x in jobs if x is not j])
    out = {'no': no, 'doc': doc.no, 'hao': {f'{k[0]}|{k[1]}': num(h) for k, h in hao.items()}, 'by': by}
    audit(request, 'rl_done', no, j, out)
    if not user.mgr and len(secret(j, user)['need']) < len(j['need']):  # CB-2: nhân viên + công thức Bí mật → không trả hao hụt từng thành phần
        out = {**out, 'hao': {}}
    return out
