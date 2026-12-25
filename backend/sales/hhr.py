"""MHH-1 B1 · B2 mức hưởng người mua hộ / người giới thiệu (wireframe mhh-1.html, "DUYỆT MÔ TẢ" Q1–Q7):
Customer.hhr = {how: sau | ngay, pct, cats {nhóm: %}, items {pid: %}, per {khách: %}}; {} = chưa đặt.
Một dòng hàng: riêng hàng → nhóm hàng (nhóm con kế thừa nhóm cha) → ngoại lệ theo khách được mua hộ → % chung.
Chưa đặt: người giới thiệu dùng % hoa hồng chung của tiệm (KH-1C5, Q7), người mua hộ 0.
Tính trên tiền dòng sau giảm (giảm cả bill chia theo tỉ lệ tiền dòng), làm tròn tới đồng, % chốt lúc bán."""
from decimal import ROUND_HALF_UP, Decimal

from catalog.models import Category
from catalog.services import dec, num, setting
from core.errors import ApiError
from core.models import audit

Z, C = Decimal(0), Decimal(100)


def r0(d):
    return d.quantize(Decimal(1), ROUND_HALF_UP)


def _pc(v, f):
    x = dec(v, f)
    if x > C:
        raise ApiError('invalid', 'Phần trăm từ 0 tới 100', {'field': f})
    return x


def clean(d):
    """Kiểm + chuẩn hoá mức hưởng gửi lên (bỏ ô trống)."""
    how = d.get('how') or 'sau'
    if how not in ('sau', 'ngay'):
        raise ApiError('invalid', 'Cách nhận: hưởng sau / trừ ngay', {'field': 'how'})
    out = {'how': how, 'pct': num(_pc(d.get('pct') or 0, 'pct'))}
    for k in ('cats', 'items', 'per'):
        m = {str(a)[:40]: num(_pc(v, f'{k}.{a}')) for a, v in (d.get(k) or {}).items() if v not in (None, '')}
        if m:
            out[k] = m
    return out


def save(cid, d, user, request):
    """PUT sales/customers/<cid>/hhr (Chủ / Người nhà): lưu mức hưởng, ghi nhật ký cũ → mới. Chỉ áp cho HĐ bán sau đó."""
    from .models import Customer
    if not user.mgr:
        raise ApiError('forbidden', 'Mức hưởng: chỉ Chủ / Người nhà', status_code=403)
    c = Customer.objects.select_for_update().filter(pk=cid).first()
    if not c:
        raise ApiError('not_found', 'Không có khách', status_code=404)
    old, c.hhr = c.hhr, clean(d) if d else {}
    c.save(update_fields=['hhr'])
    audit(request, 'hhr', c.id, old, c.hhr)
    return c.hhr


def _chain(par, cid):
    seen = set()
    while cid and cid not in seen:
        seen.add(cid)
        yield cid
        cid = par.get(cid)


def rate(p, kid, prod, par, fb):
    """% hưởng của người p cho một dòng hàng prod (khách được mua hộ kid)."""
    r = p.hhr or {}
    if not r:
        return fb
    if prod.id in (r.get('items') or {}):
        return Decimal(str(r['items'][prod.id]))
    for c in _chain(par, prod.cat_id):
        if c in (r.get('cats') or {}):
            return Decimal(str(r['cats'][c]))
    if kid and kid in (r.get('per') or {}):
        return Decimal(str(r['per'][kid]))
    return Decimal(str(r.get('pct') or 0))


def calc(who, kid, prods, totals, disc, ov=None):
    """who {'b': người mua hộ, 'r': người giới thiệu}; prods / totals từng dòng; ov {i: %} % người mua hộ quầy sửa.
    Trả (lines [{b: [%, đ], r: [%, đ]}], tot {b, r}, raised [dòng tăng quá mức đặt], goods [tiền dòng sau giảm])."""
    sub = sum(totals, Z)
    goods = [t - (disc * t / sub if sub else Z) for t in totals]
    lines, tot, raised = [{} for _ in totals], {'b': Z, 'r': Z}, []
    if not any(who.values()):
        return lines, tot, raised, goods
    par = dict(Category.objects.values_list('id', 'parent_id'))
    shop = Decimal(str(setting('shop').get('hh') or 0))
    for k, p in who.items():
        if not p:
            continue
        for i, (pr, g) in enumerate(zip(prods, goods, strict=True)):
            pc = rate(p, kid, pr, par, shop if k == 'r' else Z)
            if k == 'b' and ov and str(i) in ov:
                o = _pc(ov[str(i)], f'hhp.{i}')
                if o > pc:
                    raised.append(i)
                pc = o
            if pc:
                a = r0(g * pc / C)
                lines[i][k] = [num(pc), num(a)]
                tot[k] += a
    return lines, tot, raised, goods


def quote(d, user):
    """POST sales/hh/quote {cid, buyer, ref, lines[{pid, total}], discount, hhp}: POS xem hưởng của bill đang bán (máy chủ tính, một nguồn).
    Nhân viên ngoài chỉ nhận tổng hưởng người mua hộ khi cách nhận là Trừ ngay (Q4)."""
    from catalog.models import Product

    from .models import Customer
    ids = {k: d.get(k) for k in ('buyer', 'ref') if d.get(k)}
    ps = {c.id: c for c in Customer.objects.filter(pk__in=ids.values())}
    who = {'b': ps.get(ids.get('buyer')), 'r': ps.get(ids.get('ref'))}
    ls = d.get('lines') or []
    pm = Product.objects.in_bulk({str(x.get('pid')) for x in ls})
    prods, totals = [], []
    for x in ls:
        if str(x.get('pid')) not in pm:
            raise ApiError('invalid', 'Hàng không có', {'field': 'lines'})
        prods.append(pm[str(x['pid'])])
        totals.append(dec(x.get('total') or 0, 'total', min0=False))
    sub = sum(totals, Z)
    dc = d.get('discount') or {}
    dv = dec(dc.get('val') or 0, 'discount')
    disc = min(sub, r0(sub * min(dv, C) / C) if dc.get('type') == 'pct' else dv)
    cid = d.get('cid') if d.get('cid') not in (None, '', 'walk') else None
    lines, tot, raised, _ = calc(who, cid, prods, totals, disc, (d.get('hhp') or None) if user.mgr else None)
    b = who['b']
    how = (b.hhr or {}).get('how', 'sau') if b else 'sau'
    if not user.mgr:
        return {'how': how, **({'b': num(tot['b'])} if how == 'ngay' or d.get('now') else {})}  # quầy chọn Trừ ngay
    return {'how': how, 'b': num(tot['b']), 'r': num(tot['r']), 'lines': lines, 'raised': raised}
