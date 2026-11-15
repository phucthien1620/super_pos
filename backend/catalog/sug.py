"""Gộp hàng G2 · Gợi ý sắp xếp ở Hàng hoá (DUYỆT WIREFRAME Gộp hàng mục 3, "đồng ý GH2-1…GH2-4").
Cùng luật Nhập Excel I2 (imports/suggest.py: chuẩn cách viết, số đo, mở viết tắt BM = Bình Minh), áp lên hàng lẻ đang có:
A gộp vào hàng nhiều loại có sẵn · B thành hàng nhiều loại mới · C nghi trùng · ren chuẩn cách viết (đổi tên, không gộp).
Chỉ đề xuất, không tự áp: Đồng ý mở popup Gộp hàng (G1) điền sẵn. Bỏ qua nhớ ở máy chủ theo đúng nhóm hàng (chữ ký = kiểu + mã hàng),
nhóm có thêm hàng thì chữ ký đổi → hiện lại."""
import difflib
import re

from imports.services import _n
from imports.suggest import _title, base_name, fix, measures

from .models import Product, Setting

SKIP = 'sugskip'
SIM = 0.85  # nghi trùng: tên giống từ 85%


def _parts(name):
    """→ (phần chữ của tên gốc, giá trị số đo): 'Ống BM phi 21x1.6' → ('ong binh minh', ('21', '1.6'))"""
    toks = [t for t in _n(base_name(name)).split() if t != 'phi']  # 'phi 1210' (4 chữ số) không thành Ø ở fix(): bỏ chữ phi khỏi tên gốc
    phi, day = measures(name)
    vals = tuple(x for x in (phi, day) if x) + tuple(t for t in toks if any(c.isdigit() for c in t))
    return ' '.join(t for t in toks if not any(c.isdigit() for c in t)), vals


def _like(sa, sb, na, nb):
    """giống từ 85%, hoặc tên này chứa trọn tên kia (≥ 2 chữ) chỉ thừa 1 chữ: "Keo dán ống" / "Keo dán ống PVC" """
    wa, wb = set(sa.split()), set(sb.split())
    lo, hi = sorted((wa, wb), key=len)
    return difflib.SequenceMatcher(None, na, nb).ratio() >= SIM or (len(lo) >= 2 and lo < hi and len(hi - lo) == 1)


def skipped():
    s = Setting.objects.filter(pk=SKIP).first()
    return set(s.value) if s else set()


def skip(sig=None, reset=False):
    s = set() if reset else skipped() | ({str(sig)} if sig else set())
    Setting.objects.update_or_create(pk=SKIP, defaults={'value': sorted(s)})


def suggest():
    ps = list(Product.objects.exclude(st='luu').filter(merged__isnull=True).order_by('code'))
    lone = [p for p in ps if p.attrs is None]
    multi = [(set(_parts(p.name)[0].split()), p) for p in ps if p.attrs is not None]
    from .services import setting
    phi_def = next((a for a in setting('attrDefs') if a.get('pre') == 'Ø' or a.get('key') == 'phi'), None)
    out, used = [], set()

    def add(t, ids, **kw):
        out.append({'sig': t + ':' + ','.join(sorted(ids)), 't': t, 'ids': ids, **kw})
    info = {p.id: _parts(p.name) for p in lone}
    groups = {}
    for p in lone:
        if info[p.id][0]:
            groups.setdefault(info[p.id][0], []).append(p)
    # C · nghi trùng: cùng tên gốc + cùng số đo
    dup = set()
    for g in groups.values():
        same = {}
        for p in g:
            same.setdefault(info[p.id][1], []).append(p)
        for d in same.values():
            if len(d) > 1:
                add('C', [p.id for p in d], keep=d[0].id, names=[p.name for p in d], pct=100)
                dup.update(p.id for p in d)
    # C · tên giống nhau (cùng số đo, chữ khác chút: "Keo dán ống" / "Keo dán ống PVC")
    # ponytail: so từng cặp trong cùng chữ đầu — đủ nhanh vài nghìn hàng; nhiều hơn thì đánh chỉ mục n-gram
    by1 = {}
    for p in lone:
        if p.id not in dup and info[p.id][0]:
            by1.setdefault(info[p.id][0].split()[0], []).append(p)
    for g in by1.values():
        for i, a in enumerate(g):
            if a.id in dup:
                continue
            na = _n(fix(a.name))
            d = [b for b in g[i + 1:] if b.id not in dup and info[b.id][1] == info[a.id][1] and _like(info[a.id][0], info[b.id][0], na, _n(fix(b.name)))]
            if d:
                pct = round(min(difflib.SequenceMatcher(None, na, _n(fix(b.name))).ratio() for b in d) * 100)
                add('C', [a.id, *(b.id for b in d)], keep=a.id, names=[a.name, *(b.name for b in d)], pct=pct)
                dup.update([a.id, *(b.id for b in d)])
    # A · vào hàng nhiều loại có sẵn: chữ của tên gốc nằm trong tên hàng nhiều loại (ít chữ thừa nhất); B · ≥ 2 hàng lẻ, số đo khác nhau
    for stem, g in groups.items():
        g = [p for p in g if info[p.id][1]]
        if not g:
            continue
        w = set(stem.split())
        tg = min((m for m in multi if len(w) >= 2 and w <= m[0]), key=lambda m: len(m[0] - w), default=None)
        if tg:
            add('A', [tg[1].id, *(p.id for p in g)], tgt=tg[1].id, tname=tg[1].name, names=[p.name for p in g])
        elif len({info[p.id][1] for p in g}) >= 2:
            only_phi = phi_def and all(len(info[p.id][1]) == 1 and measures(p.name)[0] for p in g)
            add('B', [p.id for p in g], name=_title(re.sub(r'\s+', ' ', re.sub(r'\S*\d\S*', ' ', base_name(g[0].name))).strip()),
                label=phi_def['label'] if only_phi else 'Mã', vals={p.id: '-'.join(info[p.id][1]) for p in g}, names=[p.name for p in g])
        else:
            continue
        used.update(p.id for p in g)
    # chuẩn cách viết: phi 21 / D21 → Ø21 · 1,6 → 1.6 · khóa → khoá (hàng không nằm trong gợi ý gộp)
    ren = [{'id': p.id, 'old': p.name, 'new': fix(p.name)} for p in ps if p.id not in used and fix(p.name) != p.name]
    if ren:
        add('ren', [r['id'] for r in ren], ren=ren)
    sk = skipped()
    vis = [s for s in out if s['sig'] not in sk]
    return {'sug': vis, 'skipped': len(out) - len(vis)}
