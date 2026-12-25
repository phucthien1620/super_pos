"""Excel từng danh mục (DUYỆT WIREFRAME Excel từng danh mục · "đồng ý T-1…T-6", 2026-10-24): Thuộc tính dùng chung (tt) và Nhóm hàng (nhom).
Chỉ thêm + sửa, không xoá (D-4: xoá làm ở màn, máy chủ chặn xoá cái đang dùng). Lô tt / nhom chưa hoàn tác được (D-5).
Chạy trong services.run (kiểm tra = cùng đường ghi trong giao dịch rồi hoàn tác). Ô trống = giữ nguyên; "-" = bỏ giá trị riêng (về kế thừa)."""
import copy
import re

from catalog.codes import code_clash, name_clash, norm_val
from catalog.models import Category, Product
from catalog.services import cat_tree, put_setting, setting

COLS = {
    'tt': [('attr', 'Thuộc tính'), ('pre', 'Tiền tố'), ('suf', 'Hậu tố'), ('sp', 'Hậu tố cách khoảng'), ('syn', 'Tên gọi khác ký hiệu'), ('kind', 'Kiểu'),
           ('val', 'Giá trị'), ('name', 'Tên hiển thị'), ('code', 'Mã giá trị (SKU)'), ('alias', 'Tên gọi khác'),
           ('arch', 'Lưu trữ')],
    'nhom': [('path', 'Đường dẫn nhóm'), ('id', 'Mã nhóm'), ('cm', 'Cách tính vốn'), ('war', 'Bảo hành'), ('wn', 'Điều kiện BH'), ('pre', 'Bộ mẫu hàng mới'),
             ('n', 'Số hàng (chỉ xem)')],
}
REQ = {'tt': ['Thuộc tính'], 'nhom': ['Đường dẫn nhóm']}
NOTE = {
    'tt': {'attr': 'Tên thuộc tính dùng chung (vd Đường kính (Ø)). Mỗi giá trị một dòng, lặp lại tên thuộc tính. Chưa có thì máy tạo',
           'pre': 'Ký hiệu đứng trước giá trị trong tên loại (vd Ø). Trống = giữ nguyên',
           'suf': 'Ký hiệu đứng sau giá trị (vd mm, Tấn). Trống = giữ nguyên · "-" = bỏ',
           'sp': 'Có = hậu tố cách một khoảng (5 Tấn) · Không = viết liền (4mm). Trống = giữ nguyên',
           'syn': 'Tên khác của ký hiệu để gõ tìm, cách dấu phẩy (vd phi, D cho Ø; t cho Tấn). "-" = bỏ',
           'kind': 'Chữ hoặc Số (Số: không khai từng giá trị, dải số khai ở Khung & giá). Trống = giữ nguyên; thuộc tính đang dùng không đổi kiểu',
           'val': 'Một giá trị (21, 1.6, Inox). Giá trị chưa có thì máy thêm. Không xoá giá trị qua file (xoá ở màn Thuộc tính)',
           'name': 'Tên hiện ở POS, bill, tem (vd Phi 21 (DN15)). Trống = tiền tố + giá trị + hậu tố · "-" = bỏ tên đặt riêng',
           'code': 'Mã của giá trị trong mã SKU, chữ / số không dấu ≤ 8 ký tự (vd IN). Trống = máy tự tạo / giữ nguyên',
           'alias': 'Tên khác để gõ tìm, nhiều tên cách dấu phẩy (vd DN15, 1/2"). Không in. "-" = bỏ',
           'arch': 'Có = lưu trữ (ẩn khi chọn cho hàng mới) · Không = dùng lại. Trống = giữ nguyên'},
    'nhom': {'path': 'Đường dẫn đầy đủ, tối đa 3 cấp (Điện nước > Ống nhựa > PPR). Chưa có thì máy tạo. Đổi tên: sửa chữ cuối, giữ Mã nhóm',
             'id': 'Máy cấp, khoá để sửa (đổi tên). Thêm nhóm mới: để trống. Đổi nhóm cha làm ở màn Nhóm hàng',
             'cm': 'BQ (bình quân) hoặc CĐ (cố định). Trống = giữ nguyên · "-" = theo nhóm cha / cửa hàng',
             'war': 'Gõ như ở Hàng hoá: 12 (tháng), 7n (ngày), 1 năm, Không. "-" = theo nhóm cha',
             'wn': 'Điều kiện bảo hành riêng của nhóm, in dưới tên món (≤ 150 chữ). Trống = giữ nguyên · "-" = theo nhóm cha',
             'pre': 'Bộ giá trị gợi ý khi thêm hàng mới vào nhóm, dạng "Thuộc tính: Tên bộ" (vd Cỡ ren: Bu lông thông dụng). "-" = bỏ',
             'n': 'Chỉ để xem, máy không đọc cột này'},
}
YES, NO_ = ('co', 'x', '1', 'luu tru', 'yes'), ('khong', '0', 'no', 'dung', 'ko')


def war_parse(s):
    """Giống frontend lib/war.ts warParse: → chữ lưu ('12 tháng', '7 ngày', 'Không') hoặc lỗi."""
    from .services import RowErr, _n
    t = _n(s)
    if re.fullmatch(r'0|k|ko|khong|khong bao hanh|khong bh', t):
        return 'Không'
    m = re.fullmatch(r'(\d+)\s*([a-z]*)', t)
    if not m:
        raise RowErr('war', f'Không hiểu "{s}": gõ VD 12, 7n, 6 tháng, 1 năm, Không')
    n, w = int(m[1]), m[2]
    if not n:
        return 'Không'
    if not w or w in ('t', 'th', 'thg', 'thang', 'm'):
        u = 'tháng'
    elif w in ('n', 'ng', 'ngay', 'd'):
        u = 'ngày'
    elif w in ('nam', 'y'):
        n, u = n * 12, 'tháng'
    else:
        raise RowErr('war', f'Không hiểu đơn vị "{w}": dùng n (ngày), t (tháng), năm')
    if (u == 'ngày' and n > 365) or (u == 'tháng' and n > 120):
        raise RowErr('war', 'Quá dài: tối đa 365 ngày / 120 tháng')
    return f'{n} {u}'


# ---------------- Thuộc tính dùng chung ----------------
def _akey(label, defs):
    from .services import _n
    b = (_n(label).replace(' ', '') or 'tt')[:12]
    k, i = b, 1
    while any(a['key'] == k for a in defs):
        i += 1
        k = f'{b}{i}'
    return k


def tt_run(rows, mode, user, request, write=True):
    """→ (out, created, before, doc, extra). extra.newattrs = [{key, label, vals, new}] để bước Kiểm tra báo "Thuộc tính mới (n)"
    và hoàn tác lô danh mục bỏ đúng phần lô tạo. Chỉ thêm khi mode == 'add' (không sửa cái đã có)."""
    from .services import RowErr, _n, txt
    before = setting('attrDefs')
    defs, by, out, newattrs = copy.deepcopy(before), {}, [], {}
    for a in defs:
        by.setdefault(_n(a.get('label') or a['key']), a)
        by.setdefault(_n(a['key']), a)
    old_clash = {a['key']: code_clash(a) for a in before}
    old_names = {a['key']: name_clash(a) for a in before}
    for r in rows:
        lb, val = txt(r.get('attr')), txt(r.get('val'))
        x = {'r': r['r'], 'k': 'same', 'name': lb, 'attrs': val, 'code': txt(r.get('code'))}
        out.append(x)
        a = snap = None
        try:
            if not lb:
                raise RowErr('attr', 'Thiếu tên thuộc tính')
            if len(lb) > 40:
                raise RowErr('attr', 'Tên thuộc tính tối đa 40 ký tự')
            a = by.get(_n(lb))
            snap, new_a = copy.deepcopy(a), a is None
            if new_a:
                a = {'key': _akey(lb, defs), 'label': lb, 'values': []}
            ok_edit = new_a or mode != 'add'
            ch = []
            pre = txt(r.get('pre'))
            if pre and pre != (a.get('pre') or '') and ok_edit:
                a['pre'] = '' if pre == '-' else pre[:6]
                ch.append('pre')
            suf = txt(r.get('suf'))
            if suf and ok_edit and ('' if suf == '-' else suf[:6]) != (a.get('suf') or ''):
                a['suf'] = '' if suf == '-' else suf[:6]
                ch.append('suf')
            sp = _n(r.get('sp'))
            if sp:
                if sp not in YES + NO_:
                    raise RowErr('sp', 'Hậu tố cách khoảng: ghi Có hoặc Không')
                if bool(a.get('sp')) != (sp in YES) and ok_edit:
                    a['sp'] = sp in YES
                    ch.append('sp')
            syn = txt(r.get('syn'))
            if syn and ok_edit:
                sv = [] if syn == '-' else [y.strip() for y in syn.split(',') if y.strip()]
                if len(sv) > 6 or any(len(y) > 8 for y in sv):
                    raise RowErr('syn', 'Tên gọi khác ký hiệu: tối đa 6 tên, mỗi tên ≤ 8 ký tự')
                if sv != (a.get('syn') or []):
                    a['syn'] = sv
                    ch.append('syn')
            kind = _n(r.get('kind'))
            if kind:
                if kind not in ('chu', 'so'):
                    raise RowErr('kind', 'Kiểu: ghi Chữ hoặc Số')
                k2 = 'so' if kind == 'so' else None
                if k2 != a.get('kind') and ok_edit:
                    if not new_a and _used(a['key']):
                        raise RowErr('kind', f'{a["label"]} đang có hàng dùng: không đổi kiểu được (tạo thuộc tính mới)')
                    if k2:
                        a['kind'] = k2
                    else:
                        a.pop('kind', None)
                    ch.append('kind')
            arch = _n(r.get('arch'))
            if arch:
                if arch not in YES + NO_:
                    raise RowErr('arch', 'Lưu trữ: ghi Có hoặc Không')
                if bool(a.get('arch')) != (arch in YES) and ok_edit:
                    a['arch'] = arch in YES
                    ch.append('arch')
            new_v = False
            if val:
                v = val[len(a['pre']):].strip() if a.get('pre') and val.startswith(a['pre']) else val
                v = norm_val(v)
                if v not in a['values']:
                    a['values'].append(v)
                    new_v = True
                    ch.append('val')
                code = txt(r.get('code')).upper()
                if code and (new_v or ok_edit) and (a.get('codes') or {}).get(v) != code:
                    if not re.fullmatch(r'[A-Z0-9]{1,8}', code):
                        raise RowErr('code', 'Mã giá trị: chữ / số không dấu, tối đa 8 ký tự')
                    a.setdefault('codes', {})[v] = code
                    ch.append('code')
                for f, n in (('alias', 120), ('name', 40)):  # TT-1: tên khác (nhiều tên) · tên hiển thị
                    al, k = txt(r.get(f)), 'names' if f == 'name' else f
                    if al and (new_v or ok_edit) and (a.get(k) or {}).get(v, '') != ('' if al == '-' else al):
                        if al == '-':
                            (a.get(k) or {}).pop(v, None)
                        else:
                            a.setdefault(k, {})[v] = al[:n]
                        ch.append(f)
                for n, vs in name_clash(a).items():
                    if v in vs and not set(vs) <= set(old_names.get(a['key'], {}).get(n, [])):
                        raise RowErr('name', f'{a["label"]}: tên "{n}" trùng giữa giá trị {" và ".join(vs)}, đặt tên khác')
                for c, vs in code_clash(a).items():
                    if v in vs and not set(vs) <= set(old_clash.get(a['key'], {}).get(c, [])):
                        raise RowErr('code', f'{a["label"]}: {" và ".join(vs)} cùng mã {c} trong SKU, đặt mã khác cho một giá trị')
            elif not new_a and not ch and mode == 'add':
                x['k'] = 'skip'
                continue
            if new_a:
                defs.append(a)
                by[_n(lb)] = a
            if new_a or new_v:
                m = newattrs.setdefault(a['key'], {'key': a['key'], 'label': a['label'], 'vals': [], 'new': new_a})
                if new_v:
                    m['vals'].append(v)
            x['k'] = 'new' if new_a or new_v else 'upd' if ch else ('skip' if mode == 'add' and val else 'same')
        except RowErr as e:
            if snap is not None and a is not None:  # trả thuộc tính về như trước dòng lỗi (dòng lỗi không làm bẩn lô)
                a.clear()
                a.update(snap)
            x['k'], x['err'] = 'err', {'col': e.col, 'm': e.m}
    if write and defs != before:
        put_setting('attrDefs', defs, user, request)
    return out, [], {}, '', {'newattrs': list(newattrs.values())}


def _used(key):
    from catalog.models import Product
    return any(isinstance(x, dict) and x.get('key') == key for p in Product.objects.exclude(attrs=None).only('attrs') for x in p.attrs or [])


def tt_rows(keys=None):
    out = []
    from catalog.services import attr_defs
    for a in attr_defs():
        if keys is not None and a['key'] not in keys:
            continue
        base = {'attr': a.get('label') or a['key'], 'pre': a.get('pre') or '', 'suf': a.get('suf') or '', 'sp': 'Có' if a.get('sp') else '',
                'syn': ', '.join(a.get('syn') or []), 'kind': 'Số' if a.get('kind') == 'so' else 'Chữ', 'arch': 'Có' if a.get('arch') else ''}
        if not a.get('values'):
            out.append(base)
        for v in a.get('values') or []:
            out.append(base | {'val': v, 'name': (a.get('names') or {}).get(v, ''), 'code': (a.get('codes') or {}).get(v, ''),
                               'alias': (a.get('alias') or {}).get(v, '')})
    return out


def tt_undo(newattrs, user, request=None):
    """Hoàn tác lô danh mục: bỏ giá trị / thuộc tính lô đã tạo nếu không hàng nào còn dùng.
    Hàng của lô chỉ chuyển lưu trữ (không xoá) nên vẫn tính là đang dùng (đúng quy tắc máy chủ chặn xoá thuộc tính đang dùng)."""
    if not newattrs:
        return
    used = {}
    for p in Product.objects.exclude(attrs=None):
        for x in p.attrs or []:
            if isinstance(x, dict) and x.get('key'):
                used.setdefault(x['key'], set()).update(map(str, x.get('values') or []))
    defs = copy.deepcopy(setting('attrDefs'))
    for m in newattrs:
        a = next((y for y in defs if y['key'] == m['key']), None)
        if not a:
            continue
        a['values'] = [v for v in a['values'] if v not in m['vals'] or v in used.get(a['key'], ())]
        if m['new'] and not a['values'] and a['key'] not in used:
            defs.remove(a)
    put_setting('attrDefs', defs, user, request)


# ---------------- Nhóm hàng ----------------
def _presets():
    return {f'{a.get("label")}: {x["n"]}'.lower(): f'{a["key"]}|{x["n"]}' for a in setting('attrDefs') for x in a.get('presets') or []}


def _pre_txt(v):
    k, _, n = str(v or '').partition('|')
    a = next((a for a in setting('attrDefs') if a['key'] == k), None)
    return f'{a.get("label")}: {n}' if a and n else ''


def _path(c):
    p = []
    while c:
        p.insert(0, c.name)
        c = c.parent
    return p


def nhom_run(rows, mode, user, request, write=True):
    from .services import Cats, RowErr, _n, txt
    cats, out, pres = Cats(), [], _presets()
    for r in rows:
        path, cid = txt(r.get('path')), txt(r.get('id'))
        x = {'r': r['r'], 'k': 'same', 'name': path, 'code': cid}
        out.append(x)
        try:
            parts = [p.strip() for p in re.split(r'\s*[>›]\s*', path) if p.strip()]
            if not parts:
                raise RowErr('path', 'Thiếu đường dẫn nhóm')
            if len(parts) > 3:
                raise RowErr('path', f'"{" > ".join(parts)}" quá 3 cấp: tối đa 3 cấp')
            # kiểm các ô cấu hình TRƯỚC khi tạo nhóm: dòng lỗi không để lại nhóm mới
            cm, w, pr = _n(r.get('cm')), txt(r.get('war')), txt(r.get('pre'))
            set_ = {}
            if cm:
                v = '' if cm == '-' else {'bq': 'bq', 'binh quan': 'bq', 'cd': 'cd', 'co dinh': 'cd'}.get(cm)
                if v is None:
                    raise RowErr('cm', 'Cách tính vốn: BQ hoặc CĐ ("-" = theo nhóm cha)')
                set_['cost'] = v
            if w:
                set_['war'] = '' if w == '-' else war_parse(w)
            if (wn := txt(r.get('wn')).strip()):  # DV-4
                set_['warN'] = '' if wn == '-' else wn[:150]
            if pr:
                v = '' if pr == '-' else pres.get(re.sub(r'\s*:\s*', ': ', pr).lower())
                if v is None:
                    raise RowErr('pre', f'Không có bộ mẫu "{pr}" (ghi "Thuộc tính: Tên bộ", vd Cỡ ren: Bu lông thông dụng)')
                set_['pre'] = v
            c, ch = (Category.objects.select_related('parent__parent').filter(pk=cid).first() if cid else None), []
            if cid and not c:
                raise RowErr('id', f'Không có nhóm mã "{cid}" (thêm nhóm mới: để trống Mã nhóm)')
            if c:
                cur = _path(c)
                if [_n(p) for p in cur[:-1]] != [_n(p) for p in parts[:-1]] or len(cur) != len(parts):
                    raise RowErr('path', f'Nhóm {cid} đang ở "{" > ".join(cur)}": đổi nhóm cha làm ở màn Nhóm hàng, không qua Excel')
                if parts[-1] != c.name and mode != 'add':
                    c.name = parts[-1][:80]
                    ch.append('name')
            else:
                hit = cats.paths.get(_n(' > '.join(parts)))
                c = Category.objects.get(pk=hit if hit else cats.get(' > '.join(parts)))
                if not hit:
                    x['k'], x['code'] = 'new', c.id
            cfg = dict(c.cfg or {})
            if x['k'] == 'new' or mode != 'add':
                for k, v in set_.items():
                    if (cfg.get(k) or '') != v:
                        cfg.pop(k, None) if not v else cfg.update({k: v})
                        ch.append(k)
            if ch:
                c.cfg = cfg
                c.save(update_fields=['name', 'cfg'])
                if x['k'] != 'new':
                    x['k'] = 'upd'
            elif x['k'] == 'same' and mode == 'add':
                x['k'] = 'skip'
        except RowErr as e:
            x['k'], x['err'] = 'err', {'col': e.col, 'm': e.m}
    return out, [], {}, '', {'newcats': [{'path': k, 'n': v['n']} for k, v in cats.new.items()], 'cats': [v['id'] for v in cats.new.values()]}


def nhom_rows(ids=None):
    out, cnt = [], {}
    for cid in Product.objects.exclude(st='luu').values_list('cat_id', flat=True):
        cnt[cid] = cnt.get(cid, 0) + 1

    def walk(ns, pre):
        tot = 0
        for nd in ns:
            p = pre + [nd['name']]
            row = {'path': ' > '.join(p), 'id': nd['id']}
            out.append(row)
            sub = walk(nd.get('children') or [], p) + cnt.get(nd['id'], 0)
            cfg = nd.get('cfg') or {}
            row |= {'cm': {'bq': 'BQ', 'cd': 'CĐ'}.get(cfg.get('cost'), ''), 'war': cfg.get('war') or '', 'wn': cfg.get('warN') or '',
                    'pre': _pre_txt(cfg.get('pre')), 'n': sub}
            tot += sub
        return tot
    walk(cat_tree(), [])
    return [r for r in out if ids is None or r['id'] in ids]
