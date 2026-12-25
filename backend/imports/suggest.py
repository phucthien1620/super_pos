"""I2 gợi ý sắp xếp danh mục khi nhập Excel (DUYỆT WIREFRAME Hệ thống · Nhập/xuất dữ liệu 2026-10-11).
Chỉ xét dòng KHÔNG có Mã SP (file chép từ sổ tay); file xuất ra sửa lại có Mã SP nên không bị đụng.
Luật + từ điển (thuộc tính, thương hiệu) + so độ giống, chạy trong máy, không gửi dữ liệu ra ngoài. Không tự áp:
suggest() chỉ đề xuất; apply() áp đúng các gợi ý người dùng đồng ý ({id: {st: 'ok', val}}), còn lại giữ như file.
ponytail: id gợi ý = thứ tự sinh, ổn định khi file + danh mục không đổi giữa lúc kiểm tra và lúc ghi (ghi luôn kiểm tra lại từ file gốc)."""
import difflib
import re
from decimal import Decimal, InvalidOperation

T_MERGE, T_LINE, T_BRAND, T_CAT, T_UNIT, T_SPELL, T_DUP = range(7)
UNCAT = 'Chưa phân nhóm'
# thương hiệu hay gặp ở tiệm điện nước + viết tắt (BM = Bình Minh); cộng thêm thương hiệu đang có trong danh mục
KNOWN = ['Bình Minh', 'Hoa Sen', 'Tiền Phong', 'Đạt Hoà', 'Stoman', 'Kingblue', 'Dekko', 'Rạng Đông', 'Điện Quang', 'Cadivi', 'Panasonic', 'Sino', 'Senko',
         'Việt Tiệp', 'Jotun', 'Dulux', 'Kova', 'Inox Việt']
ABBR = {'bm': 'Bình Minh', 'tp': 'Tiền Phong', 'hs': 'Hoa Sen', 'rd': 'Rạng Đông', 'dq': 'Điện Quang', 'dh': 'Đạt Hoà'}
CONT = {'thung': 'thùng', 'bich': 'bịch', 'bo': 'bó', 'hop': 'hộp', 'cuon': 'cuộn', 'bao': 'bao',
        'kien': 'kiện', 'loc': 'lốc', 'vi': 'vỉ', 'tui': 'túi', 'can': 'can', 'ket': 'két'}
# đặt dấu kiểu cũ (người dùng chọn 2026-10-11, thống nhất hiển thị): khóa → khoá · khỏe → khoẻ · hủy → huỷ (vần không có âm cuối; 'quý' giữ)
TONE_A = dict(zip('òóỏõọ', 'àáảãạ', strict=True))
TONE_E = dict(zip('òóỏõọ', 'èéẻẽẹ', strict=True))
TONE_Y = dict(zip('ùúủũụ', 'ỳýỷỹỵ', strict=True))
NL = r'(?![^\W\d_])'


def _n(s):
    from .services import _n as n
    return n(s)


def fix(name):
    """Chuẩn cách viết: phi 21 / D21 / ø21 → Ø21 · 1,6 → 1.6 · khóa → khoá (đặt dấu kiểu cũ)."""
    s = re.sub(r'(?i)(?<![\w])(?:phi|d)\s*(\d{2,3})(?![\d.,])', r'Ø\1', str(name))
    s = re.sub(r'[øØ]\s*(\d)', r'Ø\1', s)
    s = re.sub(r'(\d),(\d)', r'\1.\2', s)
    s = re.sub(r'([òóỏõọ])a' + NL, lambda m: 'o' + TONE_A[m.group(1)], s)
    s = re.sub(r'([òóỏõọ])e' + NL, lambda m: 'o' + TONE_E[m.group(1)], s)
    s = re.sub(r'(?<![qQ])([ùúủũụ])y' + NL, lambda m: 'u' + TONE_Y[m.group(1)], s)
    return re.sub(r'\s+', ' ', s).strip()


def measures(name):
    """→ (Ø, dày) từ tên đã chuẩn: Ø21 · số thập phân nhỏ (1.6) là độ dày."""
    s = fix(name)
    phi = re.search(r'Ø(\d+)', s)
    day = re.search(r'(?<![\d.])(\d\.\d{1,2})(?![\d.])', s)
    return (phi.group(1) if phi else None, day.group(1) if day else None)


def _expand(s):
    return ' '.join(ABBR.get(_n(w), w) for w in s.split(' '))


def base_name(name):
    """Tên bỏ số đo (Ø, độ dày, chữ x / dày) + mở viết tắt thương hiệu: 'Ong BM phi 21x1.6' → 'Ong Bình Minh'."""
    s = fix(name)
    s = re.sub(r'Ø\d+', ' ', s)
    s = re.sub(r'(?<![\d.])\d\.\d{1,2}(?![\d.])', ' ', s)
    s = re.sub(r'(?i)(?<![\w])(?:x|×|dày|day)(?![\w])', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip(' -x×')
    return _expand(s)


def _title(s):
    s = re.sub(r'(?i)^ong\b', 'Ống', s.strip())
    return s[:1].upper() + s[1:]


def _price(v):
    try:
        return int(Decimal(str(v).replace('.', '').replace(',', ''))) if str(v or '').strip() else None
    except InvalidOperation:
        return None


def _fmt(n):
    return f'{n:,}'.replace(',', '.') if n is not None else ''


def _txt(v):
    from .services import txt
    return txt(v)


def suggest(rows, cat):
    """rows: dòng file đã đọc. cat: {'products': [{name, code, brand, line, cat (đường dẫn), keys}], 'brands': [...], 'attrs': [attrDef]}."""
    rs = [r for r in rows if not _txt(r.get('code')) and _txt(r.get('name'))]
    if not rs:
        return []
    out = []

    def add(t, rows_, val, **kw):
        out.append({'id': len(out), 't': t, 'rows': [r['r'] for r in rows_], 'names': [_txt(r.get('name')) for r in rows_],
                    'prices': [_fmt(_price(r.get('base'))) for r in rows_], 'val': val, **kw})

    attrs = cat['attrs']
    phi_def = next((a for a in attrs if a.get('pre') == 'Ø' or a.get('key') == 'phi'), None)
    day_def = next((a for a in attrs if 'day' in _n(a.get('label')).split(' ')), None)
    prods = {_n(p['name']): p for p in cat['products']}
    extra, grouped = set(), set()  # dòng sẽ bị gộp vào dòng khác (nghi trùng) · dòng đã thuộc gợi ý gộp / trùng
    # nhóm dòng theo tên gốc (bỏ số đo + mở viết tắt)
    groups = {}
    for r in rs:
        groups.setdefault(_n(base_name(r['name'])), []).append(r)
    # 7 · nghi trùng trong file: cùng tên gốc + cùng số đo
    for g in groups.values():
        same = {}
        for r in g:
            same.setdefault(measures(r['name']), []).append(r)
        for ms, d in same.items():
            if len(d) > 1:
                nm = _title(base_name(d[0]['name'])) + (f' Ø{ms[0]}' if ms[0] else '') + (f' x {ms[1]}' if ms[1] else '')
                st = sum((Decimal(str(_txt(x.get('stock')) or 0).replace(',', '.')) for x in d), Decimal(0))
                add(T_DUP, d, nm, note=f'gộp {len(d)} dòng thành 1, tồn cộng {st.normalize():f}'.replace('.', ','))
                extra.update(x['r'] for x in d[1:])
                grouped.update(x['r'] for x in d)
    # 1 · gộp thành hàng nhiều loại: ≥ 2 dòng cùng tên gốc, mỗi dòng có Ø, số đo khác nhau
    for g in groups.values():
        g = [r for r in g if r['r'] not in extra]
        ms = [measures(r['name']) for r in g]
        if len(g) < 2 or not all(m[0] for m in ms) or len(set(ms)) < len(ms) or not phi_def:
            continue
        has_day = [bool(m[1]) for m in ms]
        if any(has_day) and (not all(has_day) or not day_def):
            continue
        ex = prods.get(_n(base_name(g[0]['name'])))
        nm = ex['name'] if ex else _title(base_name(g[0]['name']))
        keys = [m[0] + (f'-{m[1]}' if m[1] else '') for m in ms]
        cells = {m[0] + '|' + (m[1] or ''): _fmt(_price(r.get('base'))) + (' mới' if ex and k not in ex['keys'] else '')
                 for r, m, k in zip(g, ms, keys, strict=True)}
        use = [phi_def] + ([day_def] if all(has_day) else [])
        add(T_MERGE, g, nm, note=(f'vào hàng có sẵn {ex["code"]}' if ex else 'hàng mới') + ' · ' + ' × '.join(a['label'] for a in use),
            code=ex['code'] if ex else '', grid={'cells': cells, 'day': all(has_day)}, attrs=[phi_def['key']] + ([day_def['key']] if all(has_day) else []))
        grouped.update(r['r'] for r in g)  # tên đã chuẩn theo hàng gộp
    # 6 · chuẩn cách viết (dòng không thuộc gợi ý gộp / trùng)
    sp = {}
    for r in rs:
        if r['r'] not in grouped and fix(r['name']) != r['name']:
            sp.setdefault(_n(base_name(r['name'])), []).append(r)
    for d in sp.values():
        add(T_SPELL, d, '; '.join(fix(r['name']) for r in d), note='phi / D → Ø · 1,6 → 1.6 · đặt dấu kiểu cũ (khóa → khoá)')
    # 3 · thương hiệu lấy từ tên
    brands = sorted({*KNOWN, *(b for b in cat['brands'] if b)}, key=len, reverse=True)
    by_b = {}
    for r in rs:
        if _txt(r.get('brand')) or r['r'] in extra:
            continue
        n = ' ' + _n(_expand(fix(r['name']))) + ' '
        b = next((b for b in brands if ' ' + _n(b) + ' ' in n), None)  # _n nhớ kết quả (services._n)
        if b:
            by_b.setdefault(b, []).append(r)
    for b, d in by_b.items():
        add(T_BRAND, d, b)
    # 2 · dòng hàng: tên bỏ thương hiệu giống hàng đang thuộc một dòng hàng
    nb = [(b, ' ' + _n(b) + ' ') for b in brands]  # IMP-P1: chuẩn hoá tên một lần mỗi dòng (trước: mỗi dòng × mỗi thương hiệu)

    def brand_in(s):
        x = ' ' + _n(base_name(s)) + ' '
        return next((b for b, k in nb if k in x), '')

    def stem(s, b):
        return re.sub(r'\s+', ' ', (' ' + _n(base_name(s)) + ' ').replace(' ' + _n(b) + ' ', ' ')).strip()
    lines = {}
    for p in cat['products']:
        if p.get('line'):
            lines.setdefault(stem(p['name'], p.get('brand') or brand_in(p['name'])), p['line'])
    for g in groups.values():
        r0 = g[0]
        if _txt(r0.get('line')) or prods.get(_n(base_name(r0['name']))):
            continue
        b = brand_in(r0['name'])
        ln = lines.get(stem(r0['name'], b)) if b else None
        if ln:
            same = sorted({p['brand'] for p in cat['products'] if p.get('line') == ln and p.get('brand')})[:4]
            add(T_LINE, g, ln, ref=_title(base_name(r0['name'])), note='cùng ' + ', '.join(same))
    # 4 · nhóm theo hàng tên giống (dòng chưa có nhóm); không đoán được → Chưa phân nhóm (cờ cần kiểm)
    by_c, none = {}, []
    for r in rs:
        if _txt(r.get('cat')) or r['r'] in extra:
            continue
        n = _n(base_name(r['name']))
        best = max(((difflib.SequenceMatcher(None, n, _n(base_name(p['name']))).ratio(), p) for p in cat['products'] if p.get('cat')),
                   key=lambda x: x[0], default=(0, None))
        if best[0] >= 0.6:
            by_c.setdefault((best[1]['cat'], best[1]['name']), []).append(r)
        else:
            none.append(r)
    for (c, ref), d in by_c.items():
        add(T_CAT, d, c, ref=ref)
    if none:
        add(T_CAT, none, UNCAT, none=True)
    # 5 · đơn vị phụ lấy từ tên: "thùng 24 cuộn", "bịch 100 sợi"
    for r in rs:
        if _txt(r.get('u1')) or r['r'] in extra:
            continue
        m = re.search(r'(?i)(?<![\w])(' + '|'.join(CONT) + r'|' + '|'.join(CONT.values()) + r')\s*(\d+(?:[.,]\d+)?)\s*([^\W\d_]+)?', fix(r['name']))
        if m:
            c = CONT.get(_n(m.group(1)), m.group(1).lower())
            u1 = (m.group(3) or 'cái').lower()
            add(T_UNIT, [r], f'{u1}; {c} = {m.group(2)} {u1}')
    return out


def apply(rows, sug, dec):
    """Áp gợi ý đã đồng ý. → (rows mới, gộp {dòng bị gộp: dòng giữ}, đã áp {dòng: [id gợi ý]})."""
    by_r = {r['r']: r for r in rows}
    merged, used = {}, {}
    ok = [s for s in sug if (dec.get(str(s['id'])) or {}).get('st') == 'ok']
    for s in ok:
        val = str((dec[str(s['id'])] or {}).get('val') or s['val']).strip()
        rs = [by_r[x] for x in s['rows'] if x in by_r]
        for r in rs:
            used.setdefault(r['r'], []).append(s['id'])
        if s['t'] == T_DUP:
            keep = rs[0]
            st = sum((Decimal(str(_txt(x.get('stock')) or 0).replace(',', '.')) for x in rs), Decimal(0))
            keep['name'], keep['stock'] = val, str(st)
            for x in rs[1:]:
                merged[x['r']] = keep['r']
        elif s['t'] == T_MERGE:
            code = s.get('code') or f'#sug{s["id"]}'
            labels = s['attrs']
            for i, r in enumerate(rs):
                phi, day = measures(r['name'])
                r['code'] = code
                r['name'] = val if i == 0 else ''
                r['a1'], r['v1'] = labels[0], phi
                if len(labels) > 1:
                    r['a2'], r['v2'] = labels[1], day
        elif s['t'] == T_SPELL:
            parts = [x.strip() for x in val.split(';')]
            if len(parts) != len(rs):
                for r in rs:
                    r['_err'] = ('name', f'Gợi ý chuẩn cách viết sửa sai: cần {len(rs)} tên cách nhau dấu ;')
                continue
            for r, p in zip(rs, parts, strict=True):
                r['name'] = p
        elif s['t'] == T_BRAND:
            for r in rs:
                r['brand'] = val
        elif s['t'] == T_LINE:
            for r in rs:
                r['line'] = val
        elif s['t'] == T_CAT:
            for r in rs:
                r['cat'] = val
        elif s['t'] == T_UNIT:
            m = re.fullmatch(r'\s*([^;=]+?)\s*;\s*([^;=]+?)\s*=\s*(\d+(?:[.,]\d+)?)\b.*', val)
            for r in rs:
                if not m:
                    r['_err'] = ('u1', 'Gợi ý đơn vị sửa sai dạng: cần "cuộn; thùng = 24 cuộn"')
                    continue
                r['u1'], r['u2'], r['f2'] = m.group(1), m.group(2), m.group(3)
    keep = [r for r in rows if r['r'] not in merged]
    return keep, merged, used
