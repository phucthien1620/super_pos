"""DC-1 ("đồng ý" 2026-11-22, wireframe dc-1.html bản 2): đối chiếu công nợ chi tiết trong Sổ nợ khách / NCC (chỉ Chủ / Người nhà).
detail: từng chứng từ → món + dòng thêm (giảm giá bill, phí giao, làm tròn, trả ngay…) — cộng các dòng của một chứng từ = tăng − giảm của chứng từ đó trong sổ.
owed: HĐ (phiếu nhập) còn nợ + các lần trả từng HĐ + nợ không gắn HĐ + trả trước còn dư (cộng = số nợ cả sổ).
xlsx: trang "Đối chiếu" (bảng máy khách đang xem — như lệnh in) + trang "Chi tiết hàng" (máy chủ dựng từ chứng từ). Khách không có vốn."""
import re
import unicodedata
from sales.ship import ln_name
from datetime import timedelta
from decimal import Decimal
from io import BytesIO

from django.utils import timezone

from catalog.models import Product
from core.errors import ApiError
from core.xl import freeze
from purchase.models import Adj, Pay, Pn, Supplier, SupMove, Tn
from sales.models import Customer, DebtAdj, Invoice, Receipt, Return
from sales.services import PAY_TXT, POINT, balances, gof, groups, owed as cust_owed

from .recon import _mgr, num, rows_of

Z = Decimal(0)
MAXREF = 3000  # một lần hỏi chi tiết


def _slug(s):
    s = unicodedata.normalize('NFD', str(s or '')).replace('đ', 'd').replace('Đ', 'D')
    return re.sub(r'[^a-z0-9]+', '-', ''.join(c for c in s if not unicodedata.combining(c)).lower()).strip('-')[:40]


def _d(v):
    return Decimal(str(v or 0))


def _it(n, t, **kw):
    """dòng chi tiết: n tên · t tiền theo chiều sổ (+ tăng nợ, − giảm nợ) · c mã · u ĐVT · q SL · p đơn giá · x = dòng thêm (không phải món)"""
    return {'n': n, 't': num(t), **{k: (num(v) if isinstance(v, Decimal) else v) for k, v in kw.items() if v not in (None, '')}}


def _vn(v):
    return f'{int(round(v)):,}'.replace(',', '.')


def _fit(items, net, n):
    """dòng cân: sổ ghi khác tổng các dòng (trả ngay, hoàn tiền mặt, làm tròn…) → thêm một dòng để cộng khớp"""
    rest = net - sum((_d(i['t']) for i in items), Z)
    if rest:
        items.append(_it(n, rest, x=1))
    return items


def _inv(inv, net):
    pn = {p.id: p for p in Product.objects.filter(pk__in=[ln.product_id for ln in inv.lines.all()])}
    its = []
    for ln in inv.lines.all().select_related('variant'):
        p = pn[ln.product_id]
        nm = p.name + (' ' + ln.variant.key if ln.variant else '') + (f' ({ln.as_txt})' if ln.as_txt else '')
        its.append(_it(nm, ln.total, c=p.code, u=ln.unit, q=ln.qty, p=ln.total / ln.qty if ln.qty else Z))
    f = inv.info or {}
    sub = sum((_d(i['t']) for i in its), Z)
    for k, n, sg in (('disc', 'Giảm giá bill', -1), ('fee', 'Phí giao', 1), ('dep', 'Trừ cọc', -1), ('ret', 'Trừ hàng trả (đổi hàng)', -1)):
        if _d(f.get(k)):
            its.append(_it(n, sg * _d(f[k]), x=1))
    if f.get('pts'):
        its.append(_it('Dùng điểm', -_d(f['pts']) * POINT['valuePerPoint'], x=1))
    _fit(its, inv.total, 'Làm tròn')  # bớt lẻ / làm tròn bill, phí giao bỏ (khách tự lấy)…
    paid = inv.total - net
    if paid:
        _fit(its, net, 'Đã trả lúc mua' + (f' ({_pt(f)})' if paid > 0 and _pt(f) else ''))
    return its, {'sub': num(sub), 'total': num(inv.total), 'paid': num(paid), 'debt': num(net), 'by': inv.by.name}


def _ret(r, net):
    ls = list(r.inv.lines.all().select_related('product', 'variant'))
    its = []
    for x in r.rows:
        i = int(x['i'])
        if not 0 <= i < len(ls):
            continue
        ln = ls[i]
        nm = ln_name(ln) + (f' ({ln.as_txt})' if ln.as_txt else '') + ' (trả)'
        q = _d(x['qty'])
        its.append(_it(nm, -_d(x['refund']), c=ln.product.code, u=ln.unit, q=-q, p=_d(x['refund']) / q if q else Z))
    _fit(its, net, f'Hoàn {r.how}' if r.how else 'Hoàn tiền (không trừ nợ)')
    return its, {'hd': r.inv.no, 'why': r.reason}


def _pt(info, amt=True):
    """hình thức đã trả lúc mua (bỏ phần ghi nợ); amt=False chỉ tên hình thức"""
    pay = (info or {}).get('pay') or {}
    return ' · '.join(f'{n} {_vn(_d(pay[k]))}' if amt else n for k, n in PAY_TXT if k not in ('debt', 'cod') and _d(pay.get(k)))


def _al(alloc):
    return ' · '.join(f"{a['no'] or 'nợ không gắn HĐ'} {_vn(_d(a['amt']))}" for a in alloc or [] if _d(a.get('amt')))


def _kh(c, refs, nets):
    out, gm = {}, groups(c)
    # DC-2 T1: gạch dạng thô + nhóm từng HĐ → máy khách chỉ hiện HĐ của phần đang xem; tot = cả phiếu giảm nợ bao nhiêu
    als = lambda al: [{'no': a['no'], 'amt': num(_d(a['amt'])), **({'g': gof(gm, a['no'])[0]} if gm else {})} for a in al or [] if _d(a.get('amt'))]  # noqa: E731
    invs = {i.no: i for i in Invoice.objects.filter(no__in=refs).select_related('by').prefetch_related('lines')}
    rets = {r.no: r for r in Return.objects.filter(no__in=refs).select_related('inv')}
    rcs = {r.no: r for r in Receipt.objects.filter(no__in=refs, customer=c).select_related('by')}
    ads = {a.no: a for a in DebtAdj.objects.filter(no__in=refs, customer=c).select_related('by')}
    for ref in refs:
        net = nets.get(ref, Z)
        if ref in invs:
            its, s = _inv(invs[ref], net)
        elif ref in rets:
            its, s = _ret(rets[ref], net)
        elif ref in rcs:
            r = rcs[ref]
            how = ' · '.join(f'{n}' for k, n in PAY_TXT if (r.info.get('pay') or {}).get(k)) or r.how
            its, s = [_it('Thu nợ · ' + how, net, x=1)], {'by': r.by.name, 'al': _al(r.alloc), 'als': als(r.alloc), 'tot': num(-net), 'how': how,
                                                         **({'disc': num(_d(r.info.get('disc')))} if _d(r.info.get('disc')) else {})}
        elif ref in ads:
            a = ads[ref]
            its, s = [_it('Điều chỉnh · ' + a.why, net, x=1)], {'by': a.by.name, 'why': a.why, 'al': _al(a.alloc), 'als': als(a.alloc), 'tot': num(-net)}
        else:
            its, s = [_it(ref, net, x=1)], {}
        out[ref] = {'items': its, **s}
    return out


def _ncc(sp, refs, nets):
    out = {}
    pns = {p.no: p for p in Pn.objects.filter(no__in=refs, supplier=sp).select_related('by')}
    tns = {t.no: t for t in Tn.objects.filter(no__in=refs, supplier=sp)}
    pcs = {p.no: p for p in Pay.objects.filter(no__in=refs, supplier=sp).select_related('by')}
    ads = {a.no: a for a in Adj.objects.filter(no__in=refs, supplier=sp).select_related('by')}
    pids = {ln['pid'] for p in pns.values() for ln in p.lines} | {ln['pid'] for t in tns.values() for ln in t.lines}
    pm = {p.id: p for p in Product.objects.filter(pk__in=pids)}
    nm = lambda ln: (pm[ln['pid']].name if ln['pid'] in pm else ln['pid']) + (' ' + ln['vid'] if ln.get('vid') else '')  # noqa: E731
    for ref in refs:
        net = nets.get(ref, Z)
        if ref in pns:
            p, its = pns[ref], []
            for ln in p.lines:
                q, pr = _d(ln['qty']), _d(ln.get('net') if ln.get('net') is not None else ln.get('price'))
                its.append(_it(nm(ln), (pr * q).quantize(Decimal(1)), c=pm[ln['pid']].code if ln['pid'] in pm else '', u=ln['unit'], q=q, p=pr))
            dt = p.data or {}
            if _d(dt.get('od')):
                its.append(_it('Chiết khấu phiếu', -_d(dt['od']), x=1))
            if _d(dt.get('fee')) and dt.get('feeTo') == 'ncc':
                its.append(_it('Phí vận chuyển (trả NCC)', _d(dt['fee']), x=1))
            if (dt.get('vat') or {}).get('amt'):
                its.append(_it('VAT', _d(dt['vat']['amt']), x=1))
            _fit(its, net, 'Làm tròn / khác')
            out[ref] = {'items': its, 'inv': p.inv, 'by': p.by.name}
        elif ref in tns:
            t, its = tns[ref], []
            for ln in t.lines:
                q = _d(ln['qty'])
                its.append(_it(nm(ln) + ' (trả)', -(q * _d(ln['price'])), c=pm[ln['pid']].code if ln['pid'] in pm else '', u=ln['unit'], q=-q, p=_d(ln['price'])))
            _fit(its, net, 'NCC hoàn tiền (không trừ nợ)')
            out[ref] = {'items': its, 'pn': t.src, 'why': t.why}
        elif ref in pcs:
            p = pcs[ref]
            out[ref] = {'items': [_it('Đã trả · ' + p.m, net, x=1)], 'by': p.by.name, 'how': p.m, 'al': _al(p.alloc)}
        elif ref in ads:
            a = ads[ref]
            out[ref] = {'items': [_it('Điều chỉnh · ' + a.why, net, x=1)], 'by': a.by.name, 'why': a.why, 'al': _al(a.alloc)}
        else:
            out[ref] = {'items': [_it(ref, net, x=1)]}
    return out


def _party(kind, pid):
    m = Customer if kind == 'kh' else Supplier if kind == 'ncc' else None
    if not m:
        raise ApiError('invalid', 'kind: ncc | kh')
    x = m.objects.filter(pk=pid).first()
    if not x:
        raise ApiError('not_found', 'Không có ' + ('khách' if kind == 'kh' else 'NCC'), status_code=404)
    return x


def _nets(kind, pid, user):
    nets = {}
    for r in rows_of(kind, pid, user):
        nets[r['ref']] = nets.get(r['ref'], Z) + _d(r['inc']) - _d(r['dec'])
    return nets


def detail(kind, pid, refs, user):
    """GET …/detail?refs=a,b → {d: {ref: {items, …}}}; chứng từ không thuộc sổ này bị bỏ."""
    _mgr(user)
    x = _party(kind, pid)
    nets = _nets(kind, pid, user)
    refs = [r for r in dict.fromkeys(str(refs or '').split(',')) if r in nets][:MAXREF]
    return {'d': (_kh if kind == 'kh' else _ncc)(x, refs, nets)}


def owed(kind, pid, user):
    """HĐ (phiếu nhập) còn nợ, cũ trước: {no, d, age, total, paid, left, pays[{d, no, how, amt}], g?, gn?}; no '' = nợ không gắn HĐ;
    credit (âm) = trả trước còn dư; khác = phần lệch còn lại (NCC: trả hàng trừ nợ / điều chỉnh phiếu chưa gạch phiếu) để cộng = nợ cả sổ."""
    _mgr(user)
    x, today = _party(kind, pid), timezone.localdate()
    if kind == 'kh':
        bal = balances([x.id]).get(x.id, (Z, 0))[0]
        ow = cust_owed(x, bal)
        pays = {}
        for r in Receipt.objects.filter(customer=x):
            for a in r.alloc:
                pays.setdefault(a['no'], []).append({'d': timezone.localdate(r.at).isoformat(), 'no': r.no, 'how': r.how, 'amt': num(_d(a['amt']))})
        for a in DebtAdj.objects.filter(customer=x).exclude(alloc=[]):
            for y in a.alloc:
                pays.setdefault(y['no'], []).append({'d': (a.d or timezone.localdate(a.at)).isoformat(), 'no': a.no, 'how': 'Điều chỉnh: ' + a.why, 'amt': num(_d(y['amt']))})
        for r in Return.objects.filter(inv__customer=x, how='Trừ nợ').select_related('inv'):
            pays.setdefault(r.inv.no, []).append({'d': timezone.localdate(r.at).isoformat(), 'no': r.no, 'how': 'Trả hàng trừ nợ', 'amt': num(r.refund)})
        invs = {i.no: i for i in Invoice.objects.filter(no__in=[o['no'] for o in ow if o['no']])}
        rows = []
        for o in ow:
            i = invs.get(o['no'])
            ps = pays.get(o['no'], []) if o['no'] else []
            if i and i.total > i.debt:  # trả ngay lúc mua
                ps = [{'d': timezone.localdate(i.at).isoformat(), 'no': i.no, 'how': ('Trả lúc mua · ' + _pt(i.info, False)).strip(' ·'),
                       'amt': num(i.total - i.debt)}, *ps]
            rows.append({'no': o['no'], 'd': timezone.localdate(i.at).isoformat() if i else None, 'age': o['age'], 'total': o['total'],
                         'paid': num(_d(o['total']) - _d(o['left'])), 'left': o['left'], 'pays': ps, **({'g': o['g'], 'gn': o['gn']} if 'g' in o else {})})
        rest = bal - sum((_d(o['left']) for o in rows), Z)
        return {'rows': rows, 'credit': num(min(rest, Z)), 'other': 0, 'debt': num(bal)}
    from purchase.services import _opening, _paid, debts
    paid, popen = _paid()
    pays = {}
    for p in Pay.objects.filter(supplier=x).exclude(alloc=[]):
        for a in p.alloc:
            pays.setdefault(a['no'], []).append({'d': timezone.localdate(p.at).isoformat(), 'no': p.no, 'how': p.m, 'amt': num(_d(a['amt']))})
    for a in Adj.objects.filter(supplier=x).exclude(alloc=[]):
        for y in a.alloc:
            pays.setdefault(y['no'], []).append({'d': (a.d or timezone.localdate(a.at)).isoformat(), 'no': a.no, 'how': 'Điều chỉnh: ' + a.why, 'amt': num(_d(y['amt']))})
    rows = []
    op = max(Z, _opening().get(x.id, Z) - popen.get(x.id, Z))
    if op:
        rows.append({'no': '', 'd': None, 'age': 0, 'total': num(op), 'paid': 0, 'left': num(op), 'pays': []})
    dd = dict(SupMove.objects.filter(supplier=x, kind='pn').values_list('ref', 'd'))
    for p in Pn.objects.filter(supplier=x, st='nhap').order_by('at'):
        tot = _d((p.data or {}).get('payable'))
        left = tot - paid.get(p.no, Z)
        if left > 0:
            d = dd.get(p.no) or timezone.localdate(p.at)
            rows.append({'no': p.no, 'd': d.isoformat(), 'age': (today - d).days, 'total': num(tot), 'paid': num(tot - left), 'left': num(left),
                         'inv': p.inv, 'pays': pays.get(p.no, [])})
    bal = debts().get(x.id, Z)
    rest = bal - sum((_d(o['left']) for o in rows), Z)
    return {'rows': rows, 'credit': num(min(rest, Z)), 'other': num(max(rest, Z)), 'debt': num(bal)}


def xlsx(d, user):
    """POST books/recons/xlsx {kind, id, title, sub[], head, rows[{d, ref, name, sub, inc, dec, bal, g?}], end, cols?} → (bytes, tên file).
    Trang 1 = bảng máy khách đang xem (như lệnh in, đã tính kỳ / lọc nhóm / HĐ chọn); trang 2 = chi tiết các chứng từ đó do máy chủ dựng."""
    _mgr(user)
    from openpyxl import Workbook
    from openpyxl.styles import Font
    kind, pid = d.get('kind'), d.get('id')
    x = _party(kind, pid)
    rows = d.get('rows') if isinstance(d.get('rows'), list) else []
    if len(rows) > 20000:
        raise ApiError('invalid', 'Quá nhiều dòng')
    refs = [r for r in dict.fromkeys(str(r.get('ref') or '') for r in rows if isinstance(r, dict)) if r]
    det = detail(kind, pid, ','.join(refs), user)['d'] if refs else {}
    M, Q = '#,##0', '#,##0.###'
    wb = Workbook()
    ws = wb.active
    ws.title = 'Đối chiếu'
    ws.append([str(d.get('title') or 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ')[:120]])
    ws['A1'].font = Font(bold=True, size=13)
    for s in (d.get('sub') or [])[:8]:
        ws.append([str(s)[:200]])
    if d.get('head') is not None:
        ws.append(['', 'Nợ đầu kỳ', '', '', '', '', _d(d.get('head'))])
    hr = ws.max_row + 1
    cs = [str(x)[:20] for x in d['cols'][:3]] if isinstance(d.get('cols'), list) and len(d['cols']) == 3 else ['Tăng', 'Giảm', 'Còn nợ']  # theo HĐ còn nợ: Tổng · Đã trả · Còn nợ
    ws.append(['Ngày', 'Chứng từ', 'Diễn giải', 'Mua cho', *cs])
    for c in ws[hr]:
        c.font = Font(bold=True)
    for r in rows:
        if not isinstance(r, dict):
            continue
        ws.append([str(r.get('d') or '')[:10], str(r.get('ref') or '')[:20], ' · '.join(str(v) for v in (r.get('name'), r.get('sub')) if v)[:300],
                   str(r.get('g') or '')[:80], _d(r.get('inc')) or None, _d(r.get('dec')) or None, _d(r['bal']) if r.get('bal') is not None else None])
    ws.append(['', str(d.get('endName') or 'NỢ CUỐI KỲ')[:60], '', '', '', '', _d(d.get('end'))])
    ws.cell(ws.max_row, 2).font = ws.cell(ws.max_row, 7).font = Font(bold=True)
    ho = [r for r in d.get('ho') or [] if isinstance(r, dict)][:500]
    if ho:  # C6 khách được mua hộ: HĐ người mua hộ chịu nợ thay — tham khảo, không cộng nợ
        ws.append([])
        ws.append(['', str(d.get('hoName') or 'Tham khảo — người mua hộ đang chịu nợ thay (không cộng nợ)')[:120]])
        ws.cell(ws.max_row, 2).font = Font(bold=True, italic=True)
        for r in ho:
            ws.append([str(r.get('d') or '')[:10], str(r.get('no') or '')[:20], f"Người chịu nợ: {str(r.get('who') or '')[:80]} · tổng {_vn(_d(r.get('total')))} · đã trả {_vn(_d(r.get('paid')))}",
                       '', None, None, _d(r.get('left'))])
            ws.cell(ws.max_row, 7).number_format = M
    ws.append([])
    ws.append(['', 'Khách hàng' if kind == 'kh' else 'Nhà cung cấp', '', '', 'Cửa hàng'])
    for row in ws.iter_rows(min_row=hr + 1):
        for c in row[4:7]:
            c.number_format = M
    for col, w in zip('ABCDEFG', (12, 14, 60, 22, 14, 14, 14), strict=True):
        ws.column_dimensions[col].width = w
    freeze(ws, f'A{hr + 1}')
    w2 = wb.create_sheet('Chi tiết hàng')
    w2.append(['Ngày', 'Chứng từ', 'Mua cho', 'Mã', 'Tên hàng / dòng', 'ĐVT', 'SL', 'Đơn giá', 'Thành tiền', 'Người lập / ghi'])
    for c in w2[1]:
        c.font = Font(bold=True)
    seen = set()
    for r in rows:
        ref = isinstance(r, dict) and str(r.get('ref') or '')
        if not ref or ref in seen or ref not in det:
            continue
        seen.add(ref)
        for i in det[ref]['items']:
            w2.append([str(r.get('d') or '')[:10], ref, str(r.get('g') or '')[:80], i.get('c', ''), i['n'], i.get('u', ''),
                       i.get('q'), i.get('p'), i['t'], det[ref].get('by', '')])
    for row in w2.iter_rows(min_row=2):
        row[6].number_format, row[7].number_format, row[8].number_format = Q, M, M
    for col, w in zip('ABCDEFGHIJ', (12, 12, 20, 12, 44, 8, 10, 12, 14, 16), strict=True):
        w2.column_dimensions[col].width = w
    w2.auto_filter.ref = f'A1:J{max(2, w2.max_row)}'
    freeze(w2, 'A2')
    b = BytesIO()
    wb.save(b)
    nm = _slug(x.name) or x.id
    return b.getvalue(), f"doi-chieu-{nm}{('-' + _slug(d['tag'])) if d.get('tag') else ''}.xlsx"


def _bk_kh(c, refs):
    bal = balances([c.id]).get(c.id, (Z, 0))[0]
    left = {o['no']: _d(o['left']) for o in cust_owed(c, bal) if o['no']}
    gm, out, rets = groups(c), [], {}
    invs = list(Invoice.objects.filter(no__in=refs, customer=c).select_related('by').prefetch_related('lines').order_by('at'))
    for r in Return.objects.filter(inv__in=invs, how='Trừ nợ').select_related('inv').order_by('at'):
        rets.setdefault(r.inv.no, []).append(r)
    for i in invs:
        its = _inv(i, i.total)[0]  # món + giảm bill / phí … = tổng HĐ (không trừ phần trả lúc mua)
        for r in rets.get(i.no, []):  # trả hàng trừ nợ: món âm dưới HĐ gốc
            for it in _ret(r, -r.refund)[0]:
                if not it.get('x'):
                    it['n'], it['r'] = it['n'].removesuffix(' (trả)'), 1
                its.append(it)
        ret = sum((_d(it['t']) for it in its), Z) - i.total
        lf = left.get(i.no, Z)
        g = gof(gm, i.no) if gm else None
        out.append({'no': i.no, 'd': timezone.localdate(i.at).isoformat(), 'items': its, 'total': num(i.total), 'ret': num(ret),
                    'paid': num(i.total + ret - lf), 'left': num(lf), **({'g': g[0], 'gn': g[1]} if g else {})})
    return out


def _bk_ncc(sp, refs, user):
    left = {o['no']: _d(o['left']) for o in owed('ncc', sp.id, user)['rows'] if o['no']}
    out = []
    for p in Pn.objects.filter(no__in=refs, supplier=sp, st='nhap').order_by('at'):
        tot = _d((p.data or {}).get('payable'))
        its = _ncc(sp, [p.no], {p.no: tot})[p.no]['items']
        lf = left.get(p.no, Z)
        out.append({'no': p.no, 'd': timezone.localdate(p.at).isoformat(), 'inv': p.inv, 'items': its, 'total': num(tot), 'ret': 0, 'paid': num(tot - lf), 'left': num(lf)})
    return out


def _gop(hds):
    """DC-2 W4: gộp cùng mặt hàng = món + ĐVT; mỗi giá một dòng con (không lấy giá bình quân); dòng thêm (giảm bill, phí…) cộng riêng."""
    m, x, xh = {}, Z, []
    for h in hds:
        for i in h['items']:
            if i.get('x'):
                x += _d(i['t'])
                if h['no'] not in xh:
                    xh.append(h['no'])
                continue
            e = m.setdefault((i['n'], i.get('u', '')), {'n': i['n'], 'u': i.get('u', ''), 'ps': {}})
            pk = _d(i.get('p')).quantize(Decimal('0.01'))
            ps = e['ps'].setdefault(pk, {'p': pk, 'q': Z, 't': Z, 'hd': []})
            ps['q'] += _d(i.get('q'))
            ps['t'] += _d(i['t'])
            if h['no'] not in ps['hd']:
                ps['hd'].append(h['no'])
    rows = []
    for k in sorted(m, key=lambda k: (k[0].lower(), k[1])):
        ps = sorted((v for v in m[k]['ps'].values() if v['q'] or v['t']), key=lambda v: v['p'])
        if not ps:
            continue
        hd = list(dict.fromkeys(n for v in ps for n in v['hd']))
        rows.append({'n': k[0], 'u': k[1], 'q': num(sum((v['q'] for v in ps), Z)), 't': num(sum((v['t'] for v in ps), Z)),
                     'lo': num(ps[0]['p']), 'hi': num(ps[-1]['p']), 'hd': hd,
                     'ps': [{'p': num(v['p']), 'q': num(v['q']), 't': num(v['t']), 'hd': v['hd']} for v in ps] if len(ps) > 1 else []})
    return {'rows': rows, 'x': num(x), 'xhd': xh}


def bk(kind, pid, refs, user):
    """DC-2 GET books/recons/<kind>/<id>/items?refs= — bảng kê hàng các HĐ (phiếu nhập): {hd: [{no, d, items, total, ret, paid, left, g?}], gop, sum}.
    Mỗi HĐ: cộng món + dòng thêm = tổng + trả hàng trừ nợ (âm); − đã trả = còn nợ. Khách không có giá vốn."""
    _mgr(user)
    x = _party(kind, pid)
    refs = [r for r in dict.fromkeys(str(refs or '').split(',')) if r][:MAXREF]
    hds = _bk_kh(x, refs) if kind == 'kh' else _bk_ncc(x, refs, user)
    gs = sum((_d(i['t']) for h in hds for i in h['items'] if not i.get('x')), Z)
    xs = sum((_d(i['t']) for h in hds for i in h['items'] if i.get('x')), Z)
    return {'hd': hds, 'gop': _gop(hds), 'sum': {'goods': num(gs), 'x': num(xs), 'paid': num(sum((_d(h['paid']) for h in hds), Z)),
                                                 'left': num(sum((_d(h['left']) for h in hds), Z))}}


def bk_xlsx(d, user):
    """DC-2 POST books/recons/xlsx {bk: 1, kind, id, refs[], gop} → trang "Bảng kê" (từng dòng, cột Thành tiền SUM = còn phải thanh toán)
    + trang "Gộp" khi bật (số dòng con ở cột riêng "Theo giá" để SUM cột Thành tiền không cộng trùng)."""
    from openpyxl import Workbook
    from openpyxl.styles import Font
    kind, pid = d.get('kind'), d.get('id')
    x = _party(kind, pid)
    refs = [str(r) for r in d.get('refs') or [] if r][:MAXREF]
    b = bk(kind, pid, ','.join(refs), user)
    M, Q = '#,##0', '#,##0.###'
    wb = Workbook()
    ws = wb.active
    ws.title = 'Bảng kê'
    ws.append([f"BẢNG KÊ HÀNG HOÁ{' CẦN THANH TOÁN' if d.get('owed') else ''} · {x.name}"[:150]])
    ws['A1'].font = Font(bold=True, size=13)
    ws.append(['HĐ' if kind == 'kh' else 'Phiếu nhập', 'Ngày', 'Phần', 'Mã', 'Tên hàng / dòng', 'ĐVT', 'SL', 'Đơn giá', 'Thành tiền'])
    for c in ws[2]:
        c.font = Font(bold=True)
    for h in b['hd']:
        for i in h['items']:
            ws.append([h['no'], h['d'], h.get('gn', ''), i.get('c', ''), ('Trả lại · ' if i.get('r') else '') + i['n'], i.get('u', ''), i.get('q'), i.get('p'), i['t']])
        if _d(h['paid']):
            ws.append([h['no'], h['d'], h.get('gn', ''), '', 'Đã trả', '', None, None, -_d(h['paid'])])
    ws.append(['', '', '', '', 'CÒN PHẢI THANH TOÁN', '', None, None, _d(b['sum']['left'])])
    ws.cell(ws.max_row, 5).font = ws.cell(ws.max_row, 9).font = Font(bold=True)
    for row in ws.iter_rows(min_row=3):
        row[6].number_format, row[7].number_format, row[8].number_format = Q, M, M
    for col, w in zip('ABCDEFGHI', (12, 12, 24, 12, 44, 8, 10, 12, 14), strict=True):
        ws.column_dimensions[col].width = w
    ws.auto_filter.ref = f'A2:I{max(3, ws.max_row - 1)}'
    freeze(ws, 'A3')
    if d.get('gop'):
        w2 = wb.create_sheet('Gộp')
        w2.append(['Tên hàng', 'ĐVT', 'SL', 'Đơn giá', 'Thành tiền', 'Theo giá: SL', 'Theo giá: Thành tiền', 'Ở HĐ'])
        for c in w2[1]:
            c.font = Font(bold=True)
        g = b['gop']
        for r in g['rows']:
            w2.append([r['n'], r['u'], r['q'], r['lo'] if r['lo'] == r['hi'] else f"{_vn(r['lo'])}–{_vn(r['hi'])}", r['t'], None, None, ', '.join(r['hd'])])
            for p in r['ps']:
                w2.append([f"   giá {_vn(p['p'])}", '', None, p['p'], None, p['q'], p['t'], ', '.join(p['hd'])])
        if _d(g['x']):
            w2.append(['Giảm giá / phí các HĐ', '', None, None, g['x'], None, None, ', '.join(g['xhd'])])
        if _d(b['sum']['paid']):
            w2.append(['Đã trả', '', None, None, -_d(b['sum']['paid'])])
        w2.append(['CÒN PHẢI THANH TOÁN', '', None, None, _d(b['sum']['left'])])
        w2.cell(w2.max_row, 1).font = w2.cell(w2.max_row, 5).font = Font(bold=True)
        for row in w2.iter_rows(min_row=2):
            row[2].number_format, row[3].number_format, row[4].number_format, row[5].number_format, row[6].number_format = Q, M, M, Q, M
        for col, w in zip('ABCDEFGH', (44, 8, 10, 16, 14, 12, 16, 30), strict=True):
            w2.column_dimensions[col].width = w
        freeze(w2, 'A2')
    out = BytesIO()
    wb.save(out)
    return out.getvalue(), f"bang-ke-{_slug(x.name) or x.id}-{timezone.localdate().strftime('%d-%m-%Y')}.xlsx"


def ho(cid, p, user):
    """C6 GET books/recons/kh/<X>/ho?det=1 — HĐ khách X được mua hộ mà người mua hộ chịu nợ (nợ ở sổ người đó): tham khảo, KHÔNG cộng vào nợ X.
    {rows: [{no, d, who, total, paid, left, items?}]} — HĐ còn nợ + HĐ đã trả đủ trong 90 ngày."""
    _mgr(user)
    c = _party('kh', cid)
    from sales.hh import _left
    since = timezone.localdate() - timedelta(days=90)
    invs = list(Invoice.objects.filter(khach=c, debt__gt=0).exclude(customer=c).exclude(customer__isnull=True).select_related('customer', 'by')
                .prefetch_related('lines').order_by('at')[:500])
    lf = _left(invs)
    rows = []
    for i in invs:
        left = _d(lf.get(i.no, 0))
        if not left and timezone.localdate(i.at) < since:
            continue
        r = {'no': i.no, 'd': timezone.localdate(i.at).isoformat(), 'who': i.customer.name, 'total': num(i.total), 'paid': num(i.total - left), 'left': num(left)}
        if p.get('det'):
            r['items'] = _inv(i, i.debt)[0]
        rows.append(r)
    return {'rows': rows}


def roles(cid, p, user):
    """C7 GET books/roles/<A>?from=&to= — mọi HĐ người A tự mua / mua hộ / giới thiệu trong kỳ (in, Excel từ hồ sơ): khách, vai, nợ ở sổ ai, tổng, còn nợ, hưởng."""
    _mgr(user)
    c = _party('kh', cid)
    from sales.hh import _left, _sets
    out, seen = [], set()
    for k, qs in _sets(c, p).items():
        invs = list(qs.select_related('customer', 'khach').order_by('at')[:5000])
        lf = _left([i for i in invs if i.debt > 0])
        for i in invs:
            if i.no in seen:
                continue
            seen.add(i.no)
            kh = i.khach or i.customer
            out.append({'no': i.no, 'd': timezone.localdate(i.at).isoformat(), 'kh': kh.name if kh and kh.id != c.id else ('' if k == 'self' else 'Khách mua nhanh'),
                        'vai': {'self': 'Tự mua', 'buyer': 'Mua hộ', 'ref': 'Giới thiệu'}[k], 'so': i.customer.name if i.debt > 0 and i.customer else '',
                        'total': num(i.total), 'left': num(_d(lf.get(i.no, 0))), 'hh': num(i.hhb if k == 'buyer' else i.hh if k == 'ref' else Z)})
    out.sort(key=lambda r: (r['d'], r['no']))
    return {'rows': out}


def roles_xlsx(cid, p, user):
    """C7 POST books/roles/<A>/xlsx {from, to, kyl} → trang "HĐ" + trang "Chi tiết hàng" (món từng HĐ)."""
    from openpyxl import Workbook
    from openpyxl.styles import Font
    c = _party('kh', cid)
    rows = roles(cid, p, user)['rows']
    M = '#,##0'
    wb = Workbook()
    ws = wb.active
    ws.title = 'HĐ'
    ws.append([f'HĐ MUA HỘ / GIỚI THIỆU · {c.name}' + (f' · {p.get("kyl")}' if p.get('kyl') else '')])
    ws['A1'].font = Font(bold=True, size=13)
    ws.append(['Ngày', 'HĐ', 'Khách', 'Vai', 'Nợ ở sổ', 'Tổng', 'Còn nợ', 'Hưởng'])
    for x in ws[2]:
        x.font = Font(bold=True)
    for r in rows:
        ws.append([r['d'], r['no'], r['kh'], r['vai'], r['so'] or '—', _d(r['total']), _d(r['left']), _d(r['hh']) or None])
    ws.append(['', 'Cộng', '', '', '', sum((_d(r['total']) for r in rows), Z), sum((_d(r['left']) for r in rows), Z), sum((_d(r['hh']) for r in rows), Z)])
    ws.cell(ws.max_row, 2).font = Font(bold=True)
    for row in ws.iter_rows(min_row=3):
        for x in row[5:8]:
            x.number_format = M
    for col, w in zip('ABCDEFGH', (12, 12, 28, 12, 24, 14, 14, 12), strict=True):
        ws.column_dimensions[col].width = w
    ws.auto_filter.ref = f'A2:H{max(3, ws.max_row - 1)}'
    freeze(ws, 'A3')
    w2 = wb.create_sheet('Chi tiết hàng')
    w2.append(['Ngày', 'HĐ', 'Khách', 'Vai', 'Mã', 'Tên hàng / dòng', 'ĐVT', 'SL', 'Đơn giá', 'Thành tiền'])
    for x in w2[1]:
        x.font = Font(bold=True)
    invs = {i.no: i for i in Invoice.objects.filter(no__in=[r['no'] for r in rows]).select_related('by').prefetch_related('lines')}
    for r in rows:
        i = invs.get(r['no'])
        if not i:
            continue
        for it in _inv(i, i.total)[0]:  # HĐ đủ (không trừ phần trả lúc mua): món + giảm giá / phí … = tổng HĐ
            w2.append([r['d'], r['no'], r['kh'], r['vai'], it.get('c', ''), it['n'], it.get('u', ''), it.get('q'), it.get('p'), it['t']])
    for row in w2.iter_rows(min_row=2):
        row[7].number_format, row[8].number_format, row[9].number_format = '#,##0.###', M, M
    w2.auto_filter.ref = f'A1:J{max(2, w2.max_row)}'
    freeze(w2, 'A2')
    b = BytesIO()
    wb.save(b)
    return b.getvalue(), f'hd-mua-ho-gioi-thieu-{_slug(c.name) or c.id}.xlsx'
