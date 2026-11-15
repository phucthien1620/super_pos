"""Lát 0 (DUYỆT WIREFRAME Hàng hoá · Lát 0, 2026-10-19): quy tắc mã gọn, bản Python của frontend/src/lib/codes.ts.
Hai bản chạy chung bộ ví dụ frontend/src/lib/code_cases.json. normVal 370w → 370W, 1.60 → 1.6 · valCode mã trong SKU · codeSugs gợi ý Mã SP ≤ 8."""
import re
import unicodedata

UNIT = {'w': 'W', 'kw': 'kW', 'v': 'V', 'a': 'A', 'mm': 'mm', 'cm': 'cm', 'm': 'm', 'kg': 'kg', 'g': 'g', 'l': 'L', 'ml': 'ml', 'hp': 'HP',
        'in': 'in', 'inch': 'inch'}


def fold(s):
    s = unicodedata.normalize('NFD', str(s or ''))
    return re.sub('[̀-ͯ]', '', s).replace('đ', 'd').replace('Đ', 'D')


def _num(s):
    x = s.replace(',', '.', 1)
    return re.sub(r'\.$', '', re.sub('0+$', '', x)) if '.' in x else x


def norm_val(v):
    s = re.sub(r'\s+', ' ', str(v or '').strip())
    m = re.fullmatch(r'(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)', s)
    if m:
        return _num(m[1]) + UNIT.get(m[2].lower(), m[2])
    return _num(s) if re.fullmatch(r'\d+(?:[.,]\d+)?', s) else s


def clean_code(s):
    return re.sub('[^a-zA-Z0-9]', '', fold(str(s or '').strip())).upper()


def val_code(v, pre=''):
    s = str(v or '').strip()
    if pre and s.startswith(pre):
        s = s[len(pre):].strip()
    s = fold(s)
    m = re.fullmatch(r'(\d+(?:[.,]\d+)?)\s*[a-zA-Z]*', s)
    if m:
        return re.sub('[.,]', '', m[1])
    if re.match(r'[a-zA-Z]{1,2}\d', s):
        return re.sub('[^a-zA-Z0-9]', '', s).upper()
    w = re.sub('[^a-zA-Z0-9 ]', ' ', s).split()
    if not w:
        return ''
    return w[0][:2].upper() if len(w) == 1 else ''.join(x[0] for x in w[:3]).upper()


def code_of(a, v):
    return (a.get('codes') or {}).get(v) or val_code(v, a.get('pre') or '')


def code_clash(a, extra=()):
    m = {}
    for v in [*(a.get('values') or []), *extra]:
        vs = m.setdefault(code_of(a, v), [])
        if v not in vs:
            vs.append(v)
    return {c: vs for c, vs in m.items() if len(vs) > 1}


def code_sugs(name, brand='', used=()):
    w = re.sub('[^a-zA-Z0-9.,øØ ]', ' ', fold(name)).split()
    if not w:
        return []
    ini = ''.join(x[0].upper() for x in w if re.match('[a-zA-Z]', x))[:4]
    nm = next((re.sub('[.,]', '', m[1]) for x in w if (m := re.search(r'(\d+(?:[.,]\d+)?)', x)) and not re.match('[a-zA-Z]{2,}', x)), '')[:5]
    b2 = re.sub('[^a-zA-Z]', '', fold(brand))[:2].upper()
    out = []

    def add(c):
        if c and len(c) <= 8 and c not in out and c not in used:
            out.append(c)

    def mk(sfx):
        return ini[:max(1, 8 - len(nm) - len(sfx))] + nm + sfx
    add(mk(''))
    if b2:
        add(mk('-' + b2))
    n = 2
    while len(out) < 3 and n < 20:
        add(mk(f'-{n}'))
        n += 1
    return out[:3]


def old_code(v):
    return str(v).replace('.', '')


def freeze(defs, attr_lists):
    """T-2 (một lần, dữ liệu có trước Lát 0): giá trị hàng đang dùng mà mã mới ≠ mã cũ → ghi mã cũ thành mã đặt tay, SKU đã in tem không đổi.
    Giống freeze() ở frontend/src/lib/codes.ts. Trả về số giá trị đã giữ mã."""
    by, n = {d.get('key'): d for d in defs if isinstance(d, dict)}, 0
    for attrs in attr_lists:
        for a in attrs:
            d = by.get(a.get('key')) if a.get('key') else None
            for v in a.get('values') or []:
                if ((d or a).get('codes') or {}).get(v) or (a.get('codes') or {}).get(v) or val_code(v, a.get('pre') or '') == old_code(v):
                    continue
                for x in ([d, a] if d else [a]):
                    x.setdefault('codes', {})[v] = old_code(v)
                n += 1
    for attrs in attr_lists:
        for a in attrs:
            d = by.get(a.get('key')) if a.get('key') else None
            if d and d.get('codes'):
                a['codes'] = d['codes']
    return n
