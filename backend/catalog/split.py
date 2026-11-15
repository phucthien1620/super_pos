"""Hồ sơ v3 · GĐ4 (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v3; H-2…H-5 đồng ý 2026-10-18):
- Rã (tắt "nhiều loại") / Tách một số loại ra hàng thường: mỗi loại thành 1 hàng thường; tồn chuyển bằng phiếu "Rã hàng" (giữ vốn);
  rã hết thì hàng cũ thành Lưu trữ; tách vài loại thì loại đó "đã tách" (giữ sổ kho, không hiện). Hoàn tác được khi hàng mới chưa có giao dịch.
- Chuyển hàng thường thành hàng nhiều loại: tồn, vốn, giá vào loại đầu tiên bằng phiếu "Chuyển loại".
Hồ sơ hàng mới do máy khách dựng sẵn (đúng giá như POS đang tính) và được kiểm như thêm hàng; tồn, vốn, chứng từ đang mở do máy chủ tính.
Chỉ Chủ. Chặn khi còn chứng từ đang mở dùng các loại đó. Máy tự sao lưu trước (BACKUP_CMD) và ghi nhật ký."""
from decimal import Decimal

from django.db import IntegrityError, transaction

from core.errors import ApiError
from core.models import Draft, audit

from .combo import no_combo
from .models import Barcode, Product, Split, StockDoc, StockMove, Variant
from .services import save_product, stock_map, to_front


def _no(kind):
    pre = {'ra': 'RH', 'cl': 'CL'}[kind]
    return f'{pre}-{StockDoc.objects.filter(kind=kind).count() + 1:04d}'


def _doc(kind, why, user):
    for _ in range(3):  # trùng số (2 máy cùng lúc) thì lấy số kế
        try:
            with transaction.atomic():
                return StockDoc.objects.create(no=_no(kind), kind=kind, why=why[:200], by=user)
        except IntegrityError:
            continue
    raise ApiError('busy', 'Đang có phiếu khác cùng lúc, thử lại')


def open_refs(pid, keys):
    """H-2: chứng từ đang mở dùng hàng pid, loại thuộc keys ('' = hàng một loại): báo giá / đơn đặt chưa xong, phiếu nhập chờ xác nhận,
    nháp phiếu nhập, bill đang giữ. ponytail: quét toàn bộ chứng từ đang mở (cửa hàng nhỏ); đánh chỉ mục pid khi chậm."""
    from purchase.models import Pn
    from quotes.models import Doc

    def hit(o):
        if isinstance(o, dict):
            if o.get('pid') == pid and (o.get('vid') or '') in keys:
                return True
            return any(hit(v) for v in o.values())
        return isinstance(o, list) and any(hit(v) for v in o)
    out = []
    for d in Doc.objects.all():
        if d.data.get('closedOff') is None and hit(d.data):
            out.append(f'{d.no} ({"báo giá chưa chốt" if d.kind == "quote" else "đơn đặt chưa giao xong"})')
    out += [f'{x.no} (phiếu nhập chờ xác nhận)' for x in Pn.objects.filter(st='cho') if hit(x.lines)]
    for x in Draft.objects.all():
        if hit(x.data):
            out.append(f'{x.title or x.id} ({"bill đang giữ" if x.id.startswith("pos-bills") else "nháp phiếu nhập" if x.kind == "pn" else "nháp"})')
    return out


def _need_chu(user):
    if user.role != 'chu':
        raise ApiError('forbidden', 'Chỉ Chủ rã / tách / chuyển loại hàng', status_code=403)


def _backup(tag):
    from imports.services import _backup as b
    return b(tag)


def _code(c):
    """mã SP chưa ai dùng (rã → hoàn tác → rã lại: hàng cũ đã lưu trữ vẫn giữ mã)"""
    c, i = str(c).strip(), 1
    while Product.objects.filter(code=c if i == 1 else f'{c}-{i}').exists():
        i += 1
    return c if i == 1 else f'{c}-{i}'


@transaction.atomic
def split(pid, keys, news, user, request=None):
    """keys = các loại tách; tách hết các loại đang có = rã. news = {mã loại: hồ sơ hàng thường (dạng frontend)}."""
    _need_chu(user)
    p = Product.objects.select_for_update().filter(pk=pid).first()
    if not p or p.attrs is None:
        raise ApiError('invalid', 'Không phải hàng nhiều loại', {'field': 'pid'})
    live = {v.key: v for v in p.vars.all() if not v.gone}
    keys = [k for k in dict.fromkeys(keys or []) if k]
    if not keys or any(k not in live for k in keys):
        raise ApiError('invalid', 'Loại không có (hoặc đã tách)', {'field': 'keys'})
    refs = open_refs(p.id, set(keys))
    if refs:
        raise ApiError('in_use', 'Còn chứng từ đang mở: ' + '; '.join(refs[:6]) + ' → xử lý trước rồi rã / tách', {'refs': refs})
    no_combo([p.id], set(keys), 'Rã / tách loại')
    whole = len(keys) == len(live)
    before = to_front(p, True, stock_map())
    no_hint = _no('ra')
    bk = _backup('truoc-' + no_hint)
    sm, made = stock_map(), {}
    doc = _doc('ra', f'{"Rã" if whole else "Tách"} {p.name}', user)
    for k in keys:
        d = dict(news.get(k) or {})
        if not d.get('name'):
            raise ApiError('invalid', f'Thiếu hồ sơ hàng mới cho loại {k}', {'field': 'news', 'key': k})
        d.update(id='', code=_code(d.get('code') or f'{p.code}-{k}'), variants=None, barcode='', bars=[], st='ban', cut=None)
        n = save_product(d, user, create=True, src=doc.no)
        v, q = live[k], sm.get((p.id, k), Decimal(0))
        n.cost_fix = v.cost
        n.save(update_fields=['cost_fix'])
        if q:
            StockMove(doc=doc, product=p, variant=v, qty=-q, cost=v.cost).save()
            StockMove(doc=doc, product=n, variant=None, qty=q, cost=v.cost).save()
        v.gone = True
        v.save(update_fields=['gone'])
        # H8: mã hãng của loại theo sang hàng mới (cùng món hàng); mã tự sinh của loại ở lại (loại đã tách)
        Barcode.objects.filter(variant=v).exclude(src='auto').update(product=n, variant=None)
        made[k] = n.id
    st_old = p.st
    if whole:
        p.st = 'luu'
    else:  # thuộc tính chỉ còn giá trị của loại đang có
        rest = [k.split('-') for k in live if k not in keys]
        p.attrs = [{**a, 'values': [x for x in a.get('values', []) if any(r[i] == str(x) for r in rest)]} for i, a in enumerate(p.attrs)]
    p.save()
    Split.objects.create(no=doc.no, product=p, news=made, all=whole, st_old=st_old, by=user)
    sm = stock_map()
    after = {'src': to_front(p, True, sm), 'news': made}
    if request:
        audit(request, 'product_split', p.id, before, after)
    return {'no': doc.no, 'backup': bk, 'all': whole, 'src': after['src'], 'news': [to_front(Product.objects.get(pk=i), True, sm) for i in made.values()]}


@transaction.atomic
def undo(no, user, request=None):
    """H-3: hoàn tác rã / tách khi các hàng mới chưa có giao dịch nào ngoài phiếu Rã hàng (không giới hạn thời gian)."""
    _need_chu(user)
    sp = Split.objects.select_for_update().filter(no=no).first()
    if not sp or sp.undone:
        raise ApiError('invalid', 'Không có phiếu rã / tách này, hoặc đã hoàn tác', {'field': 'no'})
    from sales.models import InvoiceLine
    for pid in sp.news.values():
        moved = StockMove.objects.filter(product_id=pid).exclude(doc__no=sp.no).exists()
        if moved or InvoiceLine.objects.filter(product_id=pid).exists() or open_refs(pid, {''}):
            raise ApiError('in_use', f'Hàng mới {Product.objects.get(pk=pid).name} đã có giao dịch: không hoàn tác được', {'pid': pid})
    p = sp.product
    doc = _doc('ra', f'Hoàn tác {sp.no} · {p.name}', user)
    for m in StockMove.objects.filter(doc__no=sp.no):
        StockMove(doc=doc, product_id=m.product_id, variant_id=m.variant_id, qty=-m.qty, cost=m.cost).save()
    Variant.objects.filter(product=p, key__in=list(sp.news)).update(gone=False)
    vals = [set() for _ in p.attrs or []]
    for v in p.vars.filter(gone=False):
        for i, x in enumerate(v.key.split('-')[:len(vals)]):
            vals[i].add(x)
    p.attrs = [{**a, 'values': [x for x in a.get('values', []) if x in vals[i]] + sorted(vals[i] - set(map(str, a.get('values', []))))}
               for i, a in enumerate(p.attrs or [])]
    p.st = sp.st_old or 'ban'
    p.save()
    Product.objects.filter(pk__in=list(sp.news.values())).update(st='luu')  # sổ kho chỉ ghi thêm: hàng mới thành Lưu trữ, tồn 0
    for k, pid in sp.news.items():  # H8: mã hãng về lại loại
        Barcode.objects.filter(product_id=pid).exclude(src='auto').update(product=p, variant=p.vars.get(key=k))
    sp.undone = doc.no
    sp.save(update_fields=['undone'])
    if request:
        audit(request, 'product_split_undo', p.id, {'no': sp.no}, {'undo': doc.no})
    sm = stock_map()
    return {'no': doc.no, 'src': to_front(p, True, sm), 'news': [to_front(x, True, sm) for x in Product.objects.filter(pk__in=list(sp.news.values()))]}


@transaction.atomic
def to_multi(pid, d, key, user, request=None):
    """Hàng thường → hàng nhiều loại: d = hồ sơ hàng nhiều loại (1 loại `key`) do máy khách dựng; tồn + vốn sang loại đầu tiên (phiếu Chuyển loại)."""
    _need_chu(user)
    p = Product.objects.select_for_update().filter(pk=pid).first()
    if not p or p.attrs is not None:
        raise ApiError('invalid', 'Chỉ chuyển được hàng một loại', {'field': 'pid'})
    no_combo([p.id], None, 'Chuyển thành hàng nhiều loại')
    if p.cb:
        raise ApiError('invalid', 'Combo là hàng một loại')
    refs = open_refs(p.id, {''})
    if refs:
        raise ApiError('in_use', 'Còn chứng từ đang mở: ' + '; '.join(refs[:6]) + ' → xử lý trước rồi chuyển', {'refs': refs})
    v = d.get('variants') or {}
    if list((v.get('price') or {}).keys()) != [key]:
        raise ApiError('invalid', 'Chuyển loại: hàng mới phải có đúng 1 loại', {'field': 'variants'})
    q, cost = stock_map().get((p.id, ''), Decimal(0)), p.cost_fix
    before = to_front(p, True, stock_map())
    p = save_product({**d, 'id': p.id}, user, src='Chuyển loại')
    var = p.vars.get(key=key)
    Barcode.objects.filter(product=p, variant=None).update(variant=var)  # H8: mã hãng của hàng thường sang loại đầu (mã tự sinh của cả hàng đã bỏ)
    var.cost = cost
    var.save(update_fields=['cost'])
    no = ''
    if q:
        doc = _doc('cl', f'Chuyển {p.name} thành nhiều loại', user)
        StockMove(doc=doc, product=p, variant=None, qty=-q, cost=cost).save()
        StockMove(doc=doc, product=p, variant=var, qty=q, cost=cost).save()
        no = doc.no
    sm = stock_map()
    after = to_front(p, True, sm)
    if request:
        audit(request, 'product_to_multi', p.id, before, after)
    return {'no': no, 'src': after}
