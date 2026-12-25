"""TT-1 (DUYỆT WIREFRAME tt-1.html, "đồng ý" C4–C5): gộp giá trị thuộc tính khai trùng trên máy chủ · Mã SP cũ thành "mã cũ".
- Gộp src → to của thuộc tính key: đổi mã loại TẠI CHỖ (Variant.key) nên tồn, sổ kho, mã vạch, số loại, dòng hoá đơn (khoá ngoại) đi theo;
  chứng từ / cấu hình lưu mã loại trong JSON (phiếu nhập, đơn mua, báo giá / đơn đặt, giỏ mẫu, combo, phiếu sửa, tem chờ in, nháp bill,
  ghim, kiểm kho…) đổi bằng một hàm duyệt chung (_rw) trong cùng giao dịch. Nhật ký giữ nguyên (lịch sử).
- Hàng có cả loại src lẫn loại to → chặn, liệt kê hàng (gộp hai loại trước ở Gộp mã).
- Tên hiển thị / giá trị / tên khác của src thành tên khác của to; Mã SP cũ (khác mã mới) lưu thành mã vạch "mã cũ" (quét / tìm vẫn ra).
- Chỉ Chủ, sao lưu trước (tuỳ chọn, mặc định có), ghi nhật ký."""
import copy
import json

from django.apps import apps
from django.db import models, transaction

from core.errors import ApiError
from core.models import audit

from .codes import als, code_of, vlab
from .models import Barcode, Product, Setting, Variant

SKIP = {('core', 'auditlog'), ('imports', 'batch'), ('core', 'ver')}  # nhật ký / lô nhập: giữ như lúc ghi


def sku(p_code, attrs, key):
    return '-'.join([p_code, *(code_of(a, v) for a, v in zip(attrs or [], key.split('-'), strict=False))])


def keep_old(p, before):
    """C5: before = {khoá loại: Mã SP cũ} → Mã SP đổi (đổi tên trong mã / gộp) thì lưu mã cũ thành mã vạch src 'cu' (không in tem)."""
    u0 = p.units[0]['n']
    for v in p.vars.filter(gone=False):
        o = before.get(v.key)
        if o and o != sku(p.code, p.attrs, v.key) and not Barcode.objects.filter(code=o).exists():
            Barcode.objects.create(code=o[:40], product=p, variant=v, unit=u0, src='cu')


def skus(p):
    return {v.key: sku(p.code, p.attrs, v.key) for v in p.vars.filter(gone=False)} if p.attrs else {}


def _rs(s, f):
    """'p:pid|vid' · 'v:pid|vid' · 'pid|vid' (ghim, tem chờ in, khoá kiểm kho)"""
    pre = s[:2] if s[:2] in ('p:', 'v:', 'c:') else ''
    pid, sep, vid = s[len(pre):].partition('|')
    return pre + pid + sep + f(pid, vid) if sep and vid else s


def _rw(o, f):
    """Duyệt JSON: dict có pid → đổi vid / k / vk / key; cặp [pid, vid]; chuỗi / khoá dạng pid|vid. f(pid, vid) → vid mới (không đổi thì như cũ)."""
    if isinstance(o, list):
        if len(o) == 2 and all(isinstance(x, str) for x in o) and o[1] and '|' not in o[0] + o[1]:
            return [o[0], f(o[0], o[1])]
        return [_rw(x, f) for x in o]
    if isinstance(o, dict):
        out = {(_rs(k, f) if isinstance(k, str) and '|' in k else k): _rw(v, f) for k, v in o.items()}
        pid = o.get('pid') or o.get('product')
        if isinstance(pid, str):
            for k in ('vid', 'k', 'vk', 'key'):
                if isinstance(out.get(k), str) and out[k]:
                    out[k] = f(pid, out[k])
        return out
    if isinstance(o, str) and '|' in o:
        return _rs(o, f)
    return o


def _scan(pids, f):
    """Mọi trường JSON của mọi bảng (trừ SKIP) có nhắc tới hàng bị đổi → ghi lại bằng update() (bảng chỉ ghi thêm cũng đổi được mã loại)."""
    n = 0
    for m in apps.get_models():
        if (m._meta.app_label, m._meta.model_name) in SKIP:
            continue
        fs = [x.name for x in m._meta.get_fields() if isinstance(x, models.JSONField)]
        if not fs:
            continue
        for row in m.objects.values('pk', *fs).iterator(chunk_size=2000):
            ch = {}
            for x in fs:
                v = row[x]
                if v in (None, {}, []):
                    continue
                t = json.dumps(v, ensure_ascii=False)
                if not any(p in t for p in pids):
                    continue
                nv = _rw(v, f)
                if nv != v:
                    ch[x] = nv
            if ch:
                m.objects.filter(pk=row['pk']).update(**ch)
                n += 1
    return n


def _chars(f, idx):
    """Cột chữ mã loại cạnh khoá ngoại hàng: kiểm kho (Turn, Count), phiếu sửa (ScItem), khách hỏi (Ask.vk), hàng đi kèm (ProductLink)."""
    n = 0
    for lab, mn, pf, vf in (('stock', 'turn', 'product_id', 'vid'), ('purchase', 'count', 'product_id', 'vid'), ('svc', 'scitem', 'product_id', 'vid'),
                            ('purchase', 'ask', 'product_id', 'vk'), ('catalog', 'productlink', 'a_id', 'av'), ('catalog', 'productlink', 'b_id', 'bv')):
        try:
            m = apps.get_model(lab, mn)
        except LookupError:
            continue
        if pf not in {x.attname for x in m._meta.concrete_fields} or vf not in {x.attname for x in m._meta.concrete_fields}:
            continue
        for pk, pid, v in m.objects.filter(**{pf + '__in': list(idx)}).exclude(**{vf: ''}).values_list('pk', pf, vf):
            nv = f(pid, v or '')
            if v and nv != v:
                m.objects.filter(pk=pk).update(**{vf: nv})
                n += 1
    return n


@transaction.atomic
def merge_val(key, src, to, user, request=None, backup=True):
    if user.role != 'chu':
        raise ApiError('forbidden', 'Chỉ Chủ gộp giá trị thuộc tính', status_code=403)
    row = Setting.objects.select_for_update().filter(pk='attrDefs').first()
    defs = copy.deepcopy(row.value if row else [])
    d = next((a for a in defs if a.get('key') == key), None)
    src, to = str(src or ''), str(to or '')
    if not d or src not in (d.get('values') or []) or to not in (d.get('values') or []) or src == to:
        raise ApiError('invalid', 'Chọn hai giá trị khác nhau của cùng một thuộc tính', {'field': 'to'})
    ps = [p for p in Product.objects.select_for_update().exclude(attrs=None) if any(isinstance(a, dict) and a.get('key') == key for a in p.attrs or [])]
    idx = {p.id: next(i for i, a in enumerate(p.attrs) if isinstance(a, dict) and a.get('key') == key) for p in ps}

    def f(pid, vid):
        i = idx.get(pid)
        if i is None or not vid:
            return vid
        q = vid.split('-')
        if i < len(q) and q[i] == src:
            q[i] = to
        return '-'.join(q)
    vs = list(Variant.objects.filter(product_id__in=list(idx)))
    have = {(v.product_id, v.key) for v in vs}
    clash = sorted({p.name for p in ps for v in vs if v.product_id == p.id and f(p.id, v.key) != v.key and (p.id, f(p.id, v.key)) in have})
    if clash:
        raise ApiError('in_use', f'Chưa gộp được: {len(clash)} hàng có cả loại {src} và {to} ({", ".join(clash[:5])}). Gộp hai loại của hàng đó trước (Gộp mã)',
                       {'field': 'to', 'names': clash[:30]})
    bk = None
    if backup:
        from .split import _backup
        bk = _backup('gop-gia-tri')
    old = {p.id: skus(p) for p in ps}
    moved = [v for v in vs if f(v.product_id, v.key) != v.key]
    for v in moved:
        v.key = f(v.product_id, v.key)
    Variant.objects.bulk_update(moved, ['key'])
    for p in ps:  # giá trị trong thuộc tính của hàng: src → to · ảnh loại (imgs v) · đong lẻ (pour key)
        a = p.attrs[idx[p.id]]
        if src in (a.get('values') or []):
            a['values'] = list(dict.fromkeys(to if x == src else x for x in a['values']))
            for k in ('codes', 'names', 'alias'):
                (a.get(k) or {}).pop(src, None)
            p.imgs = [{**x, 'v': f(p.id, x['v'])} if isinstance(x, dict) and x.get('v') else x for x in p.imgs or []]
            if isinstance(p.pour, dict) and p.pour.get('key'):
                p.pour = {**p.pour, 'key': f(p.id, p.pour['key'])}
            p.save(update_fields=['attrs', 'imgs', 'pour'])
    mk = {p.id: {f(p.id, k): s for k, s in old[p.id].items()} for p in ps}
    for p in ps:
        keep_old(p, mk[p.id])
    mp = sorted({v.product_id for v in moved})
    n = (_scan(mp, f) + _chars(f, {k: idx[k] for k in mp})) if mp else 0
    # thuộc tính dùng chung: src bỏ; tên của src thành tên khác của to
    names = [x for x in dict.fromkeys([vlab(d, src), src, *als(d, src), *als(d, to)]) if x and x != vlab(d, to)]
    d['values'] = [x for x in d['values'] if x != src]
    for k in ('codes', 'names', 'alias'):
        (d.get(k) or {}).pop(src, None)
    if names:
        d.setdefault('alias', {})[to] = ', '.join(names)[:120]
    for pr in d.get('presets') or []:
        pr['vals'] = list(dict.fromkeys(to if x == src else x for x in pr.get('vals') or []))
    before = row.value if row else []
    Setting.objects.update_or_create(key='attrDefs', defaults={'value': defs})  # sau _scan: ghi đè bản đã duyệt
    out = {'key': key, 'src': src, 'to': to, 'products': len(mp), 'vars': len(moved), 'docs': n, 'backup': bk or ''}
    if request:
        audit(request, 'attr:merge', key, {'attrDefs': before}, out)
    return out


@transaction.atomic
def merge_many(key, srcs, to, user, request=None, backup=True):
    """TT-2: gộp nhiều giá trị vào một đích trong MỘT giao dịch, một bản sao lưu; một giá trị bị chặn → không gộp gì (ApiError rollback cả lượt).
    ponytail: mỗi giá trị duyệt JSON mọi bảng một lần (n giá trị = n lượt _scan); gom một lượt nếu gộp hàng chục giá trị thấy chậm."""
    srcs = [s for s in dict.fromkeys(str(x or '') for x in srcs or []) if s and s != str(to or '')]
    if not srcs:
        raise ApiError('invalid', 'Chọn ít nhất một giá trị để gộp', {'field': 'to'})
    if user.role != 'chu':
        raise ApiError('forbidden', 'Chỉ Chủ gộp giá trị thuộc tính', status_code=403)
    bk = ''
    if backup:
        from .split import _backup
        bk = _backup('gop-gia-tri')
    out = {'key': key, 'src': srcs, 'to': to, 'products': 0, 'vars': 0, 'docs': 0, 'backup': bk}
    for s in srcs:
        r = merge_val(key, s, to, user, request, backup=False)
        for k in ('products', 'vars', 'docs'):
            out[k] += r[k]
    return out
