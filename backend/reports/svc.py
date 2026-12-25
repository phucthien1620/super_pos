"""DV-11 Báo cáo › Dịch vụ ("đồng ý DV-11", wireframe dv-11-12.html): chỉ Chủ / Người nhà (views Mgr). Tính thẳng từ HĐ / phiếu sửa như R1.
C1 tổng quan (món nhận / trả / đang giữ, doanh thu dịch vụ, chi phí, lãi; còn dòng chưa có vốn → lãi "≈") · C2 hiệu quả · C3 theo người sửa / nơi gửi ·
C4 bảo hành theo hàng · C5 tồn đọng. Doanh thu dịch vụ = dòng hàng kiểu Dịch vụ (công POS, công sửa, phí kiểm tra / BH, tiền xe thu khách)
+ mọi dòng của HĐ trả sửa (linh kiện). Chi phí = vốn các dòng đó + tiền hãng / thợ ngoài (ext.cost) + chi phí đổi mới BH + tiền xe cửa hàng chịu."""
from collections import defaultdict
from datetime import date
from decimal import Decimal

from django.utils import timezone

from catalog.models import Product
from catalog.services import num, svc_print
from cash.models import Cash
from sales.models import InvoiceLine, Work
from sales.work import _names
from svc.models import ScItem
from svc.services import SHUT, ST, doi_cost

from .services import _lines, rng

Z = Decimal(0)


def _day(s):
    """Ngày theo giờ tiệm: mốc lưu ISO giờ UTC → đổi về giờ địa phương (trước đây cắt 10 ký tự: 0–7 giờ sáng rơi sang hôm trước)."""
    if not s:
        return None
    from django.utils.dateparse import parse_datetime
    t = parse_datetime(str(s))
    if t and timezone.is_aware(t):
        return timezone.localdate(t)
    try:
        return date.fromisoformat(str(s)[:10])
    except ValueError:
        return None


def _lb(it):
    """DV-13: vốn linh kiện bảo hành miễn tiền đã trừ kho lúc trả món."""
    return sum((Decimal(str(x['cv'])) for x in it.lk or [] if x.get('m') == 'mien' and x.get('cv') is not None), Z)


def _avg(xs):
    return round(sum(xs) / len(xs), 1) if xs else None


def svc_rep(p):
    d0, d1, a0, a1 = rng(p)
    today = timezone.localdate()
    within = lambda d: d is not None and d0 <= d <= d1  # noqa: E731
    its = list(ScItem.objects.select_related('sc', 'sc__customer', 'product'))
    sc_inv = {it.inv for it in its if it.inv}
    svc_ids = set(Product.objects.filter(svc=True).values_list('id', flat=True))
    _, ls = _lines(a0, a1)
    rows = [x for x in ls if x['pid'] in svc_ids or x['no'] in sc_inv]
    dt = sum((x['rev'] for x in rows), Z)
    miss = sum(1 for x in rows if x['cost'] is None)
    cp = sum((x['cost'] for x in rows if x['cost'] is not None), Z)
    ext = [it for it in its if within(_day(it.ext.get('back')))]
    hang = sum((Decimal(str(it.ext.get('cost') or 0)) for it in ext), Z)
    bh = sum((doi_cost(it) for it in its if it.doi and within(timezone.localdate(it.st_at))), Z)  # SN-1: NCC gửi hàng mới / trừ tiền → giảm
    bh += sum((_lb(it) for it in its if it.st == 'tra' and within(timezone.localdate(it.st_at))), Z)  # DV-13C4 linh kiện BH miễn tiền (vốn)
    hd = {f'{it.sc.no}-{it.i + 1}' for it in its if it.inv}  # DV-19: món trả bằng HĐ → tiền xe đã nằm trong vốn dòng HĐ (ext_cost)
    xe = -sum((c.amt for c in Cash.objects.filter(at__gte=a0, at__lt=a1, no__regex=r'^SC\d+-\d+-X\d+$') if c.no.rsplit('-', 1)[0] not in hd), Z)
    cp += sum((Decimal(str(it.ext.get('cost') or 0)) for it in ext if not it.inv), Z) + bh + xe  # món đã trả bằng HĐ: tiền hãng đã nằm trong vốn dòng (ext_cost)
    tra = [it for it in its if it.st == 'tra' and a0 <= it.st_at < a1]
    c1 = {'nhan': sum(1 for it in its if a0 <= it.sc.at < a1), 'tra': len(tra), 'giu': sum(1 for it in its if it.st not in SHUT),
          'dt': num(dt.quantize(Decimal(1))), 'cp': num(cp.quantize(Decimal(1))), 'lai': num((dt - cp).quantize(Decimal(1))), 'miss': miss,
          'hang': num(hang), 'bh': num(bh), 'xe': num(xe)}
    # C2 hiệu quả
    dong = tu = 0
    bgd = []
    for it in its:
        for b in it.bgs or []:
            if within(_day(b.get('kat'))):
                dong += b.get('kq') == 'dong' or bool(b.get('doi'))
                tu += b.get('kq') in ('tu', 'dung', 'tu_cu') and not b.get('doi')
        b0 = (it.bgs or [{}])[0]
        if within(_day(b0.get('at'))):
            bgd.append((_day(b0['at']) - timezone.localdate(it.sc.at)).days)
    c2 = {'tra': _avg([(timezone.localdate(it.st_at) - timezone.localdate(it.sc.at)).days for it in tra]), 'bg': _avg(bgd),
          'tre': sum(1 for it in tra if it.sc.hen and timezone.localdate(it.st_at) > it.sc.hen),
          'dong': round(dong * 100 / (dong + tu)) if dong + tu else None}
    # C3 theo người sửa (trong tiệm: vốn công) / nơi gửi (tiền hãng, ngày ở ngoài, quá hạn hỏi hãng)
    nm, c3 = _names(), defaultdict(lambda: {'n': 0, 'thu': Z, 'von': Z, 'out': [], 'late': 0, 'in': True})
    for w in Work.objects.filter(inv__at__gte=a0, inv__at__lt=a1, back=False, who__startswith='u:'):
        r = c3[nm.get(w.who, w.who)]
        r['n'] += 1
        r['thu'] += w.thu
        r['von'] += w.pay if w.von is None else w.von
    ask = int(svc_print().get('ask') or 7)
    for it in ext:
        r = c3[str(it.ext.get('to') or 'Không rõ nơi gửi')]
        out = (_day(it.ext['back']) - (_day(it.ext.get('d')) or _day(it.ext['back']))).days
        r.update(n=r['n'] + 1, thu=r['thu'] + (it.cong or Z), von=r['von'] + Decimal(str(it.ext.get('cost') or 0)), late=r['late'] + (out > ask))
        r['in'] = False
        r['out'].append(out)
    c3l = sorted(({'k': k, 'n': r['n'], 'thu': num(r['thu']), 'von': num(r['von']), 'out': None if r['in'] else _avg(r['out']),
                   'late': None if r['in'] else r['late'], 'in': r['in']} for k, r in c3.items()), key=lambda r: (not r['in'], -r['n']))
    # C4 bảo hành theo hàng (đã bán trong kỳ, số lần BH tiếp nhận trong kỳ, tỉ lệ, chi phí)
    g4 = defaultdict(lambda: {'n': 0, 'cost': Z, 'ncc': defaultdict(int), 'name': ''})
    for it in its:
        if it.kind == 'bh' and it.product_id and a0 <= it.sc.at < a1:
            r = g4[it.product_id]
            r['n'] += 1
            r['name'] = it.product.name
            r['cost'] += Decimal(str(it.ext.get('cost') or 0)) + doi_cost(it) + _lb(it)
            if it.ext.get('to'):
                r['ncc'][it.ext['to']] += 1
    sold = defaultdict(lambda: Z)
    for pid, q in InvoiceLine.objects.filter(inv__at__gte=a0, inv__at__lt=a1, product_id__in=list(g4)).values_list('product_id', 'base'):
        sold[pid] += q
    c4 = sorted(({'pid': k, 'name': r['name'], 'ncc': max(r['ncc'], key=r['ncc'].get) if r['ncc'] else '', 'sold': num(sold[k]), 'n': r['n'],
                  'pct': round(r['n'] * 100 / float(sold[k]), 1) if sold[k] else None, 'cost': num(r['cost'])} for k, r in g4.items()),
                key=lambda r: -(r['pct'] or 0))
    # C5 tồn đọng (món đang giữ), lâu nhất trước
    sp, c5 = svc_print(), []
    for it in its:
        if it.st in SHUT:
            continue
        days = (today - timezone.localdate(it.st_at)).days
        if it.st == 'xong':
            tag = f'Xong {days} ngày chưa lấy' + (' · gợi ý hỏi khách bỏ' if days >= int(sp.get('bo') or 30) else '')
        elif it.st == 'hang' and it.ext.get('c6') in ('cg', 'dg'):  # GN-1: quyết định gửi, món còn ở tiệm
            days = (today - (_day(it.ext.get('c6d')) or timezone.localdate(it.st_at))).days
            tag = f'{"Chờ đóng gói" if it.ext["c6"] == "cg" else "Đã đóng gói · chờ gửi"} {days} ngày ({it.ext.get("to") or "?"})'
        elif it.st == 'hang':
            days = (today - (_day(it.ext.get('d')) or timezone.localdate(it.st_at))).days
            tag = f'Ở ngoài {days} ngày ({it.ext.get("to") or "?"})'
        elif it.sc.hen and today > it.sc.hen:
            days = max(days, (today - it.sc.hen).days)
            tag = f'{ST.get(it.st, it.st)} · trễ hẹn {(today - it.sc.hen).days} ngày'
        else:
            tag = f'{ST.get(it.st, it.st)} {days} ngày'
        c = it.sc.customer
        c5.append({'no': it.sc.no, 'i': it.i, 'code': f'{it.sc.no}-{it.i + 1}', 'name': it.name, 'cust': c.name if c else (it.sc.walk or {}).get('name', ''),
                   'kind': it.kind, 'st': it.st, 'days': days, 'tag': tag})
    c5.sort(key=lambda r: -r['days'])
    return {'from': d0.isoformat(), 'to': d1.isoformat(), 'c1': c1, 'c2': c2, 'c3': c3l, 'c4': c4[:50], 'c5': c5[:100], 'n5': len(c5)}
