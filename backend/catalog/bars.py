"""H7 Mã số + H8 mã vạch (DUYỆT WIREFRAME Hàng hoá 2026-10-11, hang-hoa.html nextNo / autoBar / issueBars; "đồng ý T-1…T-6").
Cùng quy tắc với frontend/src/lib/bars.ts (dữ liệu giả):
- Mã số = tiền tố (HH) + số tự tăng 5 chữ số: máy cấp khi tạo, không sửa, không dùng lại; loại = Mã số hàng + -01, -02… theo thứ tự khai.
- Mã vạch tự sinh EAN-13 = tiền tố (mặc định 20) + 5 số cuối Mã số + số loại 3 chữ số (hàng một loại 000) + đệm 0 + số kiểm tra.
Đổi tiền tố chỉ áp cho mã cấp sau (mã đã cấp lưu sẵn)."""
import re

from core.errors import ApiError

from . import memo

from .models import Barcode, Product, Setting

CODES = {'noPre': 'HH', 'barPre': '20', 'seq': 0}  # GH-PUB: mặc định 20 (dải mã nội bộ cửa hàng 20–29); tiệm đã cài giữ giá trị đã lưu
SRC = ('hang', 'cu', 'auto')  # thứ tự hiện: mã hãng, mã cũ (MV: mã phần mềm cũ, quét / tìm ra, không in tem), tự sinh


def ean(s12):
    t = sum(int(c) * (3 if i % 2 else 1) for i, c in enumerate(s12))
    return s12 + str((10 - t % 10) % 10)


def auto_bar(pre, no, vno=0):
    # ponytail: lấy 5 số cuối Mã số; quá 99.999 hàng thì mã tự sinh lặp lại (máy chặn trùng, hàng đó không có mã tự sinh)
    s = pre + re.sub(r'\D', '', no)[-5:].zfill(5) + str(vno).zfill(3)
    return ean(s.ljust(12, '0')[:12])


def cfg():
    m = memo.get()
    if m and 'codes' in m:  # IMP-P1: đang nhập, số cuối chưa ghi xuống
        return {**CODES, **m['codes'][1]}
    s = Setting.objects.filter(key='codes').first()
    return {**CODES, **(s.value if s else {})}


def _next_no():
    m = memo.get()
    if m is not None and 'codes' in m:  # IMP-P1: đang nhập Excel → tăng trong bộ nhớ (dòng Setting đã khoá), memo.flush() ghi một lần cuối lô
        s, v = m['codes']
    else:
        s, _ = Setting.objects.select_for_update().get_or_create(key='codes', defaults={'value': dict(CODES)})
        v = {**CODES, **s.value}
    v['seq'] += 1
    if m is not None:
        m['codes'] = (s, v)
    else:
        s.value = v
        s.save(update_fields=['value'])
    return v['noPre'] + str(v['seq']).zfill(5), dict(v)


def issue(p: Product, fresh=False):
    """Cấp Mã số (hàng mới), số loại (loại mới), mã vạch tự sinh còn thiếu. Gọi trong giao dịch sau khi lưu hàng + loại."""
    c = None
    if p.st == 'tam':  # HH-6: hàng tạm chỉ có mã TMP; Thành hàng bán (catalog/hh6.promote) mới cấp mã số + mã vạch
        return
    if not p.no:
        p.no, c = _next_no()
        p.save(update_fields=['no'])
    c = c or cfg()
    vs = [v for v in p.vars.order_by('pk') if not v.gone] if p.attrs is not None else []
    new = [v for v in vs if not v.no]
    for v in new:
        p.vseq += 1
        v.no = p.vseq
        v.save(update_fields=['no'])
    if new:
        p.save(update_fields=['vseq'])
    if p.attrs is not None and not fresh:  # hàng một loại vừa thành nhiều loại: bỏ mã tự sinh của cả hàng (mỗi loại có mã riêng)
        Barcode.objects.filter(product=p, variant=None, src='auto').delete()
    # LT-1C5: hàng vừa tạo chưa có mã nào → bỏ các truy vấn đọc mã cũ (nhập Excel 2.000 hàng)
    have = set() if fresh else set(Barcode.objects.filter(product=p, src='auto').values_list('variant_id', flat=True))
    u0 = p.units[0]['n']
    for v in vs if p.attrs is not None else [None]:
        if (v.pk if v else None) in have:
            continue
        code = auto_bar(c['barPre'], p.no, v.no if v else 0)
        if not Barcode.objects.filter(code=code).exists():  # trùng mã hãng có sẵn (rất hiếm): bỏ qua, tem dùng mã hãng
            Barcode.objects.create(code=code, product=p, variant=v, unit=u0, src='auto')


def front(p: Product):
    """→ (bars [{c, u, k, src}], mã chính). Mã chính = mã đầu của cả hàng (hãng trước tự sinh) — cột Mã vạch Excel, ô tìm cũ."""
    keys = {v.pk: (v.key, v.no, v.gone) for v in (p._vs if hasattr(p, '_vs') else p.vars.all())}  # PERF-1: catalog() gắn sẵn _vs / _bs
    out = []
    for b in (p._bs if hasattr(p, '_bs') else p.bars.all()):
        k, n, gone = keys.get(b.variant_id, ('', 0, False))
        if not gone:
            out.append((n, SRC.index(b.src) if b.src in SRC else 0, b.pk, {'c': b.code, 'u': b.unit, 'k': k, 'src': b.src}))
    bars = [x[3] for x in sorted(out, key=lambda x: x[:3])]
    head = next((b['c'] for b in bars if not b['k']), '') or next((b['c'] for b in bars if b['src'] != 'auto'), '')
    return bars, head


def save(p: Product, lst, head, fresh=False):
    """Lưu danh sách mã vạch máy khách gửi (mã hãng; mã tự sinh do máy chủ giữ). lst None = giữ nguyên.
    head = cột Mã vạch (Excel / API cũ): khác mã chính đang lưu thì thêm thành mã hãng của cả hàng
    (cùng mã chính = máy khách gửi lại như cũ, kể cả khi vừa bỏ mã đó khỏi danh sách). Chặn trùng với hàng khác."""
    was = '' if fresh else front(p)[1]  # LT-1C5 fresh: hàng vừa tạo, chưa có mã vạch
    vs = {v.key: v for v in p.vars.all() if not v.gone} if p.attrs is not None else {}
    cur = {} if fresh else {b.code: b for b in p.bars.exclude(src='auto')}
    units = lambda k: {u['n'] for u in p.units} | {x.get('n') for x in (vs[k].ov.get('us') or [] if k else [])}  # noqa: E731 · đơn vị riêng của loại (Lát V)
    if lst is None:
        want = {c: (b.variant, b.unit, b.src) for c, b in cur.items()}
    else:
        if not isinstance(lst, list):
            raise ApiError('invalid', 'Danh sách mã vạch sai dạng', {'field': 'barcode'})
        want = {}
        for b in lst:
            if not isinstance(b, dict) or b.get('src') == 'auto':
                continue
            c, k = str(b.get('c') or '').strip(), str(b.get('k') or '')
            if k and k not in vs:  # loại đã bỏ: bỏ mã theo
                continue
            if not c or len(c) > 40 or re.search(r'\s', c):
                raise ApiError('invalid', f'Mã vạch "{c}" sai dạng (không khoảng trắng, tối đa 40 ký tự)', {'field': 'barcode'})
            if c in want:
                raise ApiError('duplicate', f'Mã vạch {c} nhập hai lần', {'field': 'barcode'})
            u = str(b.get('u') or '')
            want[c] = (vs.get(k), u if u in units(k) else p.units[0]['n'], 'cu' if b.get('src') == 'cu' else 'hang')
    head = str(head or '').strip()
    if head and head != was and head not in want and (fresh or not p.bars.filter(code=head, src='auto').exists()):
        want[head] = (None, p.units[0]['n'], 'hang')
    taken = Barcode.objects.filter(code__in=list(want)).exclude(product=p).select_related('product').first()
    if taken:
        raise ApiError('duplicate', f'Mã vạch {taken.code} đã có ở {taken.product.name}', {'field': 'barcode'})
    if fresh:
        Barcode.objects.bulk_create([Barcode(code=c, product=p, variant=v, unit=u, src=src) for c, (v, u, src) in want.items()])
        return
    if p.bars.filter(code__in=list(want), src='auto').exists():
        raise ApiError('duplicate', 'Mã vạch trùng mã tự sinh của chính hàng này', {'field': 'barcode'})
    p.bars.exclude(src='auto').exclude(code__in=list(want)).delete()
    for c, (v, u, src) in want.items():
        Barcode.objects.update_or_create(code=c, defaults={'product': p, 'variant': v, 'unit': u, 'src': src})
