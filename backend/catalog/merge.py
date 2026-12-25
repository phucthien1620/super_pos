"""Gộp hàng đã có (DUYỆT WIREFRAME Gộp hàng, "đồng ý GH-1…GH-4"; brd BOM-01, ROADMAP H9) — đợt G1 gộp tay.
Kiểu: A vào hàng nhiều loại có sẵn · B thành hàng nhiều loại mới · C gộp trùng (giữ một hàng). Nguồn = hàng một loại.
- Hồ sơ hàng đích (A: hàng có sẵn + loại mới / giá; B: hàng mới) do máy khách dựng, kiểm như sửa hàng (save_product).
- Tồn chuyển bằng phiếu GH (sổ kho chỉ ghi thêm, giữ vốn); vốn loại đích = bình quân theo tồn; mã vạch hãng chuyển;
  hàng nguồn → Lưu trữ + merged.
- KHÔNG sửa chứng từ cũ: lịch sử khách (last_prices), giá nhập gần nhất (last_buys), Sổ chứng từ ("→ nay là") đọc qua follower();
  ghim, ghi chú khách × hàng, Cần mua, khách hỏi đổi sang đích.
- Chỉ Chủ + luôn PIN Chủ (use_appr force), sao lưu trước, nhật ký; hoàn tác khi hàng đích chưa có giao dịch mới (phiếu ngược)."""
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from core.auth import use_appr
from core.errors import ApiError
from core.models import audit

from .codes import code_sugs
from .combo import in_combos
from .models import Barcode, Merge, Product, Setting, StockMove, Variant
from .services import save_product, stock_map, to_front
from .models import StockDoc
from .split import _backup, open_refs

Z = Decimal(0)


def follower():
    """hàm (pid, vid) → (hàng, loại) đích hiện nay; hàng chưa gộp giữ nguyên, gộp nhiều lần thì đi hết chuỗi. Đọc bảng nối một lần."""
    mp = {p['id']: p['merged'] for p in Product.objects.filter(merged__isnull=False).values('id', 'merged')}

    def f(pid, vid=''):
        seen = set()
        while not vid and pid in mp and pid not in seen:
            seen.add(pid)
            pid, vid = mp[pid]['pid'], mp[pid].get('k') or ''
        return pid, vid
    return f


def _f(src, dst):
    """hệ số: 1 đơn vị gốc của hàng nguồn = f đơn vị gốc của hàng đích (cùng tên đơn vị gốc = 1; đích có đơn vị phụ trùng tên = hệ số đó)"""
    a, units = src.units[0]['n'], dst.get('units') or []
    if units and units[0]['n'] == a:
        return Decimal(1)
    u = next((x for x in units[1:] if x.get('n') == a and x.get('f')), None)
    return Decimal(str(u['f'])) if u else None


def _parse(d):
    kind = str(d.get('kind') or '')
    if kind not in ('A', 'B', 'C'):
        raise ApiError('invalid', 'Kiểu gộp: A, B hoặc C', {'field': 'kind'})
    rows = d.get('rows') or {}
    src = [str(x) for x in dict.fromkeys(d.get('src') or []) if x]
    ps = {p.id: p for p in Product.objects.filter(pk__in=src)}
    if len(ps) != len(src):
        raise ApiError('invalid', 'Có hàng nguồn không tồn tại', {'field': 'src'})
    return kind, [ps[x] for x in src], rows


def check(d):
    """Xem trước (không ghi): từng hàng nguồn → loại đích, tồn, vốn, hệ số, lỗi chặn / cảnh báo."""
    kind, src, rows = _parse(d)
    sm, out = stock_map(), []
    if kind == 'C':
        keep = Product.objects.filter(pk=d.get('keep')).first()
        if not keep or keep.id not in [p.id for p in src]:
            raise ApiError('invalid', 'Chọn hàng giữ lại trong các hàng gộp', {'field': 'keep'})
        dst, keys = to_front(keep, True, sm), {}
    else:
        dst = d.get('product') or {}
        if kind == 'A':
            t = Product.objects.filter(pk=dst.get('id')).first()
            if not t or t.attrs is None or t.st == 'luu':
                raise ApiError('invalid', 'Hàng đích phải là hàng nhiều loại đang dùng', {'field': 'product'})
            live = {v.key for v in t.vars.all() if not v.gone}
            if not live <= set((dst.get('variants') or {}).get('price') or {}):
                raise ApiError('invalid', 'Hồ sơ hàng đích thiếu loại đang có (tải lại rồi gộp)', {'field': 'product'})
        elif not dst.get('variants'):
            raise ApiError('invalid', 'Hàng mới phải là hàng nhiều loại', {'field': 'product'})
        elif not 1 <= len(dst['variants'].get('attrs') or []) <= 3:  # GHX-1 R1 (a): hàng mới tối đa 3 thuộc tính
            raise ApiError('invalid', 'Hàng mới: 1 đến 3 thuộc tính', {'field': 'product'})
        keys = set((dst.get('variants') or {}).get('price') or {})
    na = len((dst.get('variants') or {}).get('attrs') or []) if kind != 'C' else 0
    min_src = 2 if kind != 'A' else 1
    if len(src) < min_src:
        raise ApiError('invalid', f'Cần ít nhất {min_src} hàng nguồn', {'field': 'src'})
    seen = {}
    for p in src:
        iss = []
        if p.attrs is not None:
            iss.append(['chặn', 'hàng nhiều loại không gộp làm nguồn được (rã trước)'])
        if p.st == 'luu':
            iss.append(['chặn', 'hàng đã lưu trữ'])
        refs = open_refs(p.id, {''})
        if refs:
            iss.append(['chặn', 'còn chứng từ đang mở: ' + '; '.join(refs[:4])])
        cbs = in_combos([p.id])  # HH-5a
        if p.cb or cbs:
            iss.append(['chặn', 'là combo' if p.cb else 'đang nằm trong combo ' + ', '.join(cbs[:3]) + ' (sửa combo trước)'])
        k = '' if kind == 'C' else str(rows.get(p.id) or '')
        if kind != 'C' and (not k or k not in keys):
            iss.append(['chặn', 'chưa chọn loại đích'])
        elif kind != 'C' and (len(k.split('-')) != na or any(not x.strip() for x in k.split('-'))):  # GHX-1: loại = đủ giá trị mỗi thuộc tính
            iss.append(['chặn', 'chưa đủ giá trị loại'])
        f = Decimal(1) if kind == 'C' and p.id == d.get('keep') else _f(p, dst)
        if f is None:
            iss.append(['chặn', f'đơn vị "{p.units[0]["n"]}" khác "{(dst.get("units") or [{}])[0].get("n")}" của hàng đích, chưa có hệ số quy đổi'])
        if kind != 'C' and k and k in seen:
            iss.append(['trùng', f'cùng loại với {seen[k]}: gộp trùng, cộng tồn'])
        seen.setdefault(k, p.name)
        out.append({'pid': p.id, 'name': p.name, 'key': k, 'qty': float(sm.get((p.id, ''), Z)), 'f': float(f) if f else None,
                    'cost': float(p.cost_fix) if p.cost_fix is not None else None, 'issues': iss})
    return {'rows': out, 'ok': not any(i[0] == 'chặn' for r in out for i in r['issues'])}


def _doc(why, user, no=None):
    """phiếu GH-0001 (gộp) · GH-0001-H (hoàn tác GH-0001)"""
    n = no or f'GH-{StockDoc.objects.filter(kind="gh", no__regex=r"^GH-[0-9]+$").count() + 1:04d}'
    if StockDoc.objects.filter(no=n).exists():
        raise ApiError('busy', 'Đang có phiếu gộp khác cùng lúc, thử lại')
    return StockDoc.objects.create(no=n, kind='gh', why=why[:200], by=user)


def _repoint(moves):
    """ghim, ghi chú khách × hàng, Cần mua, khách hỏi: hàng nguồn → (hàng, loại) đích. moves = {src: (pid, k)}. Trả ảnh chụp để hoàn tác."""
    from purchase.models import Ask, Board
    from sales.models import Customer
    snap = {}
    s = Setting.objects.filter(pk='pinned').first()
    if s:
        snap['pinned'] = s.value
        def it(x):
            if x[:2] in ('p:', 'v:'):
                pid, _, k = x[2:].partition('|')
                if pid in moves and not k:
                    t, tk = moves[pid]
                    return f'v:{t}|{tk}' if tk else f'p:{t}'
            return x
        s.value = [{**g, 'items': list(dict.fromkeys(it(x) for x in g.get('items') or []))} for g in s.value]
        s.save(update_fields=['value'])
    cs = {}
    for c in Customer.objects.exclude(notes=[]):
        if any(n.get('pid') in moves and not n.get('vid') for n in c.notes):
            cs[c.id] = c.notes
            c.notes = [{**n, 'pid': moves[n['pid']][0], 'vid': moves[n['pid']][1] or None} if n.get('pid') in moves and not n.get('vid') else n
                       for n in c.notes]
            c.save(update_fields=['notes'])
    snap['notes'] = cs
    b = Board.objects.filter(pk='need').first()
    if b:
        snap['need'] = b.value
        b.value = [{**x, 'pid': moves[x['pid']][0], 'vid': moves[x['pid']][1] or None} if x.get('pid') in moves and not x.get('vid') else x for x in b.value]
        b.save(update_fields=['value'])
    asks = list(Ask.objects.filter(product_id__in=list(moves)).values('id', 'product_id', 'vk'))
    snap['asks'] = asks
    for a in asks:
        t, tk = moves[a['product_id']]
        Ask.objects.filter(pk=a['id']).update(product_id=t, vk=tk or a['vk'])
    return snap


def _unrepoint(snap):
    from purchase.models import Ask, Board
    from sales.models import Customer
    if 'pinned' in snap:
        Setting.objects.filter(pk='pinned').update(value=snap['pinned'])
    for cid, notes in (snap.get('notes') or {}).items():
        Customer.objects.filter(pk=cid).update(notes=notes)
    if 'need' in snap:
        Board.objects.filter(pk='need').update(value=snap['need'])
    for a in snap.get('asks') or []:
        Ask.objects.filter(pk=a['id']).update(product_id=a['product_id'], vk=a['vk'])


@transaction.atomic
def merge(d, user, request=None):
    """Gộp (ghi). d = {kind, src, rows {src: loại đích}, product (A / B), keep (C), appr}."""
    chk = check(d)
    if not chk['ok']:
        bad = next(f'{r["name"]}: {i[1]}' for r in chk['rows'] for i in r['issues'] if i[0] == 'chặn')
        raise ApiError('invalid', 'Chưa gộp được · ' + bad, {'rows': chk['rows']})
    kind, src, rows = _parse(d)
    by = use_appr(d.get('appr'), user, 'Gộp hàng', chu=True, force=True)
    doc = _doc(f'Gộp {len(src)} hàng: ' + ', '.join(p.name for p in src)[:150], user)
    no = doc.no
    bk = _backup('truoc-' + no)
    sm = stock_map()
    if kind == 'C':
        dst = Product.objects.select_for_update().get(pk=d['keep'])
        made, old_attrs, old_v = [], None, {}
    else:
        old = Product.objects.filter(pk=(d.get('product') or {}).get('id')).first() if kind == 'A' else None
        old_attrs = old.attrs if old else None
        before = {v.key: v for v in old.vars.all()} if old else {}
        old_v = {k: {'price': str(v.price), 'cost': str(v.cost) if v.cost is not None else None, 'gone': v.gone} for k, v in before.items()}
        pd = {**(d.get('product') or {})}
        if kind == 'B':  # hàng mới: máy cấp mã gợi nhớ từ tên khi máy khách để trống (như Nhập Excel)
            pd['id'] = ''
            if not str(pd.get('code') or '').strip():
                pd['code'] = (code_sugs(pd.get('name') or '', pd.get('brand') or '', set(Product.objects.values_list('code', flat=True))) or [''])[0]
        dst = save_product(pd, user, create=kind == 'B', src=no)
        made = [k for k in set(rows.values()) if k not in before or before[k].gone]
    moves, out = {}, []
    for p in src:
        if kind == 'C' and p.id == dst.id:
            continue
        k = '' if kind == 'C' else str(rows[p.id])
        var = dst.vars.get(key=k) if k else None
        f = _f(p, to_front(dst, True, {})) or Decimal(1)
        q, c = sm.get((p.id, ''), Z), p.cost_fix
        vq = sm.get((dst.id, k), Z) + sum(Decimal(str(r['q'])) * Decimal(str(r['f'])) for r in out if r['k'] == k)
        cur = var.cost if var else dst.cost_fix
        nc = c / f if c is not None else None
        if nc is not None and cur is not None and vq + q * f > 0:
            nc = (cur * vq + nc * q * f) / (vq + q * f)
        elif nc is None:
            nc = cur
        if var:
            var.cost = nc.quantize(Decimal('0.01')) if nc is not None else None
            var.save(update_fields=['cost'])
        else:
            dst.cost_fix = nc.quantize(Decimal('0.01')) if nc is not None else None
            dst.save(update_fields=['cost_fix'])
        if q:
            StockMove(doc=doc, product=p, variant=None, qty=-q, cost=c).save()
            StockMove(doc=doc, product=dst, variant=var, qty=q * f, cost=c / f if c is not None else None).save()
        bars = list(Barcode.objects.filter(product=p).exclude(src='auto').values_list('id', flat=True))
        Barcode.objects.filter(pk__in=bars).update(product=dst, variant=var)
        out.append({'pid': p.id, 'k': k, 'q': str(q), 'f': str(f), 'cost': str(c) if c is not None else None, 'bars': bars, 'st': p.st})
        p.st, p.merged = 'luu', {'pid': dst.id, 'k': k, 'no': no}
        p.save(update_fields=['st', 'merged'])
        moves[p.id] = (dst.id, k)
    snap = _repoint(moves)
    Merge.objects.create(no=no, kind=kind, dst=dst, rows=out, made=made, created=kind == 'B', attrs_old=old_attrs, vold=old_v,
                         cfg=snap, cost_old=str(dst.cost_fix) if kind == 'C' else None, by=user, ap=by.name)
    sm = stock_map()
    res = {'no': no, 'backup': bk, 'dst': to_front(dst, True, sm), 'src': [to_front(p, True, sm) for p in src if p.id != dst.id]}
    if request:
        audit(request, 'product_merge', dst.id, {'src': [p.id for p in src]}, {'no': no, 'kind': kind, 'rows': out})
    return res


@transaction.atomic
def undo(no, d, user, request=None):
    """Hoàn tác khi hàng đích chưa có giao dịch nào sau lúc gộp (ngoài phiếu GH): phiếu ngược, hàng nguồn bán lại, loại mới bỏ."""
    m = Merge.objects.select_for_update().filter(no=no).first()
    if not m or m.undone:
        raise ApiError('invalid', 'Không có phiếu gộp này, hoặc đã hoàn tác', {'field': 'no'})
    from sales.models import InvoiceLine
    dst = m.dst
    later = (StockMove.objects.filter(product=dst, doc__at__gt=m.at).exclude(doc__no=no).exists()
             or InvoiceLine.objects.filter(product=dst, inv__at__gt=m.at).exists())
    if later or (m.made and open_refs(dst.id, set(m.made))):  # chứng từ mở dùng loại có từ trước không bị ảnh hưởng (loại đó vẫn còn)
        raise ApiError('in_use', f'{dst.name} đã có giao dịch sau lúc gộp: không hoàn tác được', {'pid': dst.id})
    use_appr(d.get('appr'), user, f'Hoàn tác {no}', chu=True, force=True)
    doc = _doc(f'Hoàn tác {no}', user, no + '-H')
    for x in StockMove.objects.filter(doc__no=no):
        StockMove(doc=doc, product_id=x.product_id, variant_id=x.variant_id, qty=-x.qty, cost=x.cost).save()
    for r in m.rows:
        Barcode.objects.filter(pk__in=r['bars']).update(product_id=r['pid'], variant=None)
        Product.objects.filter(pk=r['pid']).update(st=r['st'] or 'ban', merged=None)
    if m.created:
        Product.objects.filter(pk=dst.id).update(st='luu')  # sổ kho chỉ ghi thêm: hàng mới thành Lưu trữ, tồn 0
    elif m.kind == 'C':
        Product.objects.filter(pk=dst.id).update(cost_fix=m.cost_old)
    else:
        for k, o in (m.vold or {}).items():
            Variant.objects.filter(product=dst, key=k).update(price=o['price'], cost=o['cost'], gone=o['gone'])
        Variant.objects.filter(product=dst, key__in=[k for k in m.made if k not in (m.vold or {})]).update(gone=True)
        Product.objects.filter(pk=dst.id).update(attrs=m.attrs_old)
    _unrepoint(m.cfg or {})
    m.undone, m.undone_at = doc.no, timezone.now()
    m.save(update_fields=['undone', 'undone_at'])
    if request:
        audit(request, 'product_merge_undo', dst.id, {'no': no}, {'undo': doc.no})
    sm = stock_map()
    return {'no': doc.no, 'dst': to_front(Product.objects.get(pk=dst.id), True, sm),
            'src': [to_front(p, True, sm) for p in Product.objects.filter(pk__in=[r['pid'] for r in m.rows])]}
