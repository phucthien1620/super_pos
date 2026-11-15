"""Hồ sơ v4 · T-3 Khung & giá theo dải ("đồng ý K-1…K-6"): thuộc tính kiểu Số (thuộc tính cuối) có kh {rnd, rows}; mỗi dòng một dải số của
một nhánh (b = giá trị các thuộc tính trước nối '|'). Máy chủ sinh loại cho mỗi số trong dải và tính giá lẻ: giá sợi = cả dải một giá,
theo số = số × đơn giá làm tròn lên rnd. Loại có ov.po (giá sửa tay) giữ giá. Bỏ số khỏi khung không xoá loại. Giống frontend lib/khung.ts."""
import math

from core.errors import ApiError

KMAX, VMAX, RND = 1000, 3000, (100, 500, 1000)


def _err(m):
    return ApiError('invalid', 'Khung & giá: ' + m, {'field': 'attrs.kh'})


def clean(attrs, mgr=True):
    """Kiểm khung trong attrs (sửa tại chỗ thành dạng chuẩn). Trả (vị trí thuộc tính Số, kh) — (None, None) khi không có."""
    idx = [i for i, a in enumerate(attrs) if a.get('kind') == 'so']
    if any(a.get('kh') is not None and i not in idx for i, a in enumerate(attrs)):
        raise _err('chỉ thuộc tính kiểu Số có khung')
    if not idx or not attrs[idx[0]].get('kh'):
        return (idx[0] if idx else None), None
    i = idx[0]
    if len(idx) > 1 or i != len(attrs) - 1:
        raise _err('thuộc tính kiểu Số phải là thuộc tính cuối (chỉ một)')
    kh = attrs[i]['kh']
    if not isinstance(kh, dict) or kh.get('rnd') not in RND:
        raise _err('làm tròn phải là 100, 500 hoặc 1.000đ')
    vals = [set(map(str, a.get('values') or [])) for a in attrs[:i]]
    rows = []
    for n, r in enumerate(kh.get('rows') or [], 1):
        try:
            b, f, t, how, amt = str(r['b']), int(r['f']), int(r['t']), r['how'], int(r['amt'])
        except (KeyError, TypeError, ValueError):
            raise _err(f'dòng {n} không hợp lệ') from None
        if how not in ('soi', 'so') or f < 1 or t < f or t - f + 1 > KMAX or amt <= 0:
            raise _err(f'dòng {n}: dải {f}–{t} (tối đa {KMAX} số) hoặc số tiền không hợp lệ')
        ps = b.split('|') if i else []
        if (not i and b) or len(ps) != i or any(x not in vals[j] for j, x in enumerate(ps)):
            raise _err(f'dòng {n}: nhánh "{b.replace("|", " ")}" chưa khai')
        x = {'b': b, 'f': f, 't': t, 'how': how, 'amt': amt}
        if mgr and r.get('cv') not in (None, '', 0):  # O-2: vốn theo dải (cùng cách tính với giá) — chỉ Chủ / Người nhà gửi được
            try:
                x['cv'] = int(r['cv'])
            except (TypeError, ValueError):
                raise _err(f'dòng {n}: vốn không hợp lệ') from None
            if x['cv'] < 0:
                raise _err(f'dòng {n}: vốn không âm')
        rows.append(x)
    # KX ("đồng ý KX-1…KX-4"): xếp theo thứ tự giá trị nhánh ở Khai loại (lạ → cuối) rồi Từ số, giống frontend lib/khung.ts kSort
    pos = [{v: n for n, v in enumerate(map(str, a.get('values') or []))} for a in attrs[:i]]
    rows.sort(key=lambda r: ([pos[j].get(x, 10**9) for j, x in enumerate(r['b'].split('|') if i else [])], r['f']))
    by = {}
    for r in rows:
        by.setdefault(r['b'], []).append(r)
    for b, ls in by.items():
        ls.sort(key=lambda r: r['f'])
        for x, y in zip(ls, ls[1:], strict=False):
            if y['f'] <= x['t']:
                raise _err(f'{b.replace("|", " ")}: dải {x["f"]}–{x["t"]} và {y["f"]}–{y["t"]} chồng nhau')
    attrs[i]['kh'] = {'rnd': kh['rnd'], 'rows': rows, **({'pend': True} if kh.get('pend') else {})}  # O-2: pend = Chủ chọn "chỉ lưu khung, chưa áp"
    return i, attrs[i]['kh']


def price(r, n, rnd):
    return r['amt'] if r['how'] == 'soi' else math.ceil(n * r['amt'] / rnd) * rnd


def apply(attrs, v, mgr=True):
    """Sinh loại + tính giá vào v (dạng frontend {attrs, price, stock, ov}) trước khi lưu; cập nhật giá trị thuộc tính Số theo loại.
    O-2: khung đang "chưa áp" (pend) thì giữ nguyên loại / giá như máy khách gửi."""
    i, kh = clean(attrs, mgr)
    if not kh:
        return
    pr, st, ov = v.setdefault('price', {}), v.setdefault('stock', {}), v.get('ov') or {}
    for r in ([] if kh.get('pend') else kh['rows']):
        pre = r['b'].split('|') if i else []
        for n in range(r['f'], r['t'] + 1):
            k = '-'.join([*pre, str(n)])
            if k not in pr and k not in st:
                st[k] = 0
            if not (ov.get(k) or {}).get('po'):
                pr[k] = price(r, n, kh['rnd'])
    keys = set(pr) | set(st)
    if len(keys) > VMAX:
        raise _err(f'tối đa {VMAX} loại mỗi hàng')
    attrs[i]['values'] = sorted({k.split('-')[i] for k in keys}, key=lambda x: (not x.isdigit(), int(x) if x.isdigit() else 0, x))


def mark_own(attrs, v):
    """Nhập Excel không có trang Khung & giá cho hàng này: giá lẻ gõ trong file khác giá theo khung = giá sửa tay (● riêng), khung không đè."""
    i = next((j for j, a in enumerate(attrs) if a.get('kind') == 'so'), None)
    kh = attrs[i].get('kh') if i is not None else None
    if not kh:
        return
    ov = v.setdefault('ov', {})
    for k, p in (v.get('price') or {}).items():
        ps = k.split('-')
        b, n = '|'.join(ps[:i]), int(ps[i]) if ps[i].isdigit() else -1
        r = next((r for r in kh.get('rows') or [] if r['b'] == b and r['f'] <= n <= r['t']), None)
        if r and p and int(p) != price(r, n, kh['rnd']):
            ov.setdefault(k, {})['po'] = True


# ---------- Excel: trang tính "Khung & giá" trong file Danh mục hàng ----------
SHEET = 'Khung & giá'
# KV: cột Vốn theo dải (chỉ Chủ / Người nhà)
COLS = [('code', 'Mã SP'), ('br', 'Nhánh'), ('f', 'Từ số'), ('t', 'Đến số'), ('how', 'Cách tính'), ('amt', 'Số tiền'), ('cv', 'Vốn'), ('rnd', 'Làm tròn lên')]
HOW = {'soi': 'Giá sợi', 'so': 'Theo số'}


def rows(ids=None, mgr=True):
    from .models import Product
    qs = Product.objects.filter(attrs__isnull=False).order_by('code')
    out = []
    for p in qs.filter(pk__in=ids) if ids is not None else qs:
        kh = next((a.get('kh') for a in p.attrs or [] if isinstance(a, dict) and a.get('kind') == 'so'), None)
        for r in (kh or {}).get('rows') or []:
            out.append({'code': p.code, 'br': r['b'].replace('|', ' · '), 'f': r['f'], 't': r['t'], 'how': HOW[r['how']], 'amt': r['amt'],
                        'cv': (r.get('cv') or '') if mgr else '', 'rnd': kh['rnd']})
    return out


def from_rows(rs):
    """Dòng trang tính → {Mã SP: kh}; dòng sai gom vào lỗi theo Mã SP (hàng đó báo lỗi khi nhập)."""
    out, bad = {}, {}
    for r in rs:
        code = str(r.get('code') or '').strip()
        if not code:
            continue
        try:
            how = 'so' if str(r.get('how') or '').strip().lower() in ('theo số', 'theo so', 'so', 'số') else 'soi'
            amt = int(float(str(r.get('amt')).replace('.', '').replace(',', '.')))
            b = '|'.join(x.strip() for x in str(r.get('br') or '').split('·') if x.strip())
            row = {'b': b, 'f': int(float(r['f'])), 't': int(float(r['t'])), 'how': how, 'amt': amt}
            rnd = int(float(r.get('rnd') or 500))
            if 'cv' in r:  # KV: có cột Vốn → ô trống = dải không có vốn; không có cột (file cũ) → giữ vốn cũ (keep_cv)
                cv = str(r['cv'] if r['cv'] is not None else '').strip().replace('.', '').replace(',', '.')
                row['cv'] = int(float(cv)) if cv else None
                if row['cv'] is not None and row['cv'] < 0:
                    raise ValueError
        except (TypeError, ValueError, KeyError):
            bad.setdefault(code, f'Khung & giá dòng {r.get("r")}: Từ số / Đến số / Số tiền / Vốn phải là số (Vốn không âm)')
            continue
        kh = out.setdefault(code, {'rnd': rnd, 'rows': []})
        kh['rows'].append(row)
    return out, bad


def keep_cv(kh, old_attrs, mgr):
    """KV: dòng khung từ Excel không có cột Vốn (file cũ) hoặc người nhập không xem được vốn → giữ vốn của dải cũ cùng nhánh + cùng dải số."""
    old = next((a.get('kh') for a in old_attrs or [] if isinstance(a, dict) and a.get('kind') == 'so' and a.get('kh')), None) or {}
    by = {(r['b'], r['f'], r['t']): r['cv'] for r in old.get('rows') or [] if r.get('cv')}
    for r in kh['rows']:
        if not mgr or 'cv' not in r:
            r.pop('cv', None)
            if (r['b'], r['f'], r['t']) in by:
                r['cv'] = by[(r['b'], r['f'], r['t'])]
        elif r['cv'] is None:
            del r['cv']
    return kh
