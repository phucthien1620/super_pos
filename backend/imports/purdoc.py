"""Xuất phiếu nhập / đơn mua NCC ra Excel (Excel từng danh mục · T-3, 2026-10-24): chỉ xuất (E-1), bảng phẳng cột – hàng.
Phiếu nhập: trang tính Chi tiết (mỗi dòng hàng một dòng, thông tin phiếu lặp lại) + Tổng phiếu (mỗi phiếu một dòng).
Số tiền lấy cùng hàm màn Mua hàng dùng (purchase.services._pn_front) nên khớp màn hình; phiếu chờ nhập giá để trống cột giá (E-4)."""
from datetime import date, timedelta

from django.utils import timezone

from catalog.models import Product
from catalog.services import setting
from purchase.models import Pn, Po
from purchase.services import _paid, _pn_front, _rets, _sup_name

COLS = {
    'pn': [('no', 'Số phiếu'), ('d', 'Ngày nhập'), ('sup', 'NCC'), ('inv', 'Số HĐ NCC'), ('st', 'Trạng thái'), ('po', 'Theo đơn mua'),
           ('code', 'Mã SP'), ('name', 'Tên hàng'), ('vn', 'Loại'), ('unit', 'ĐVT'), ('qty', 'SL'), ('price', 'Đơn giá'), ('ck', 'CK'),
           ('net', 'Giá sau CK'), ('real', 'Giá nhập thực'), ('tot', 'Thành tiền'), ('ret', 'Đã trả NCC')],
    'pn2': [('no', 'Số phiếu'), ('d', 'Ngày nhập'), ('sup', 'NCC'), ('inv', 'Số HĐ NCC'), ('st', 'Trạng thái'), ('n', 'Số dòng'),
            ('goods', 'Tiền hàng'), ('od', 'CK tổng đơn'), ('fee', 'Phí vận chuyển'), ('payable', 'Phải trả'), ('paid', 'Đã trả'), ('owe', 'Còn nợ'),
            ('due', 'Hạn trả'), ('by', 'Người nhập'), ('note', 'Ghi chú')],
    'po': [('no', 'Số đơn'), ('d', 'Ngày đặt'), ('sup', 'NCC'), ('exp', 'Ngày dự kiến'), ('st', 'Trạng thái'), ('for', 'Cho phiếu'),
           ('code', 'Mã SP'), ('name', 'Tên hàng'), ('vn', 'Loại'), ('unit', 'ĐVT'), ('qty', 'Đặt'), ('rec', 'Đã nhận'), ('left', 'Còn lại'),
           ('price', 'Giá dự kiến'), ('ltot', 'Thành tiền còn lại')],
}
SHEET2 = {'pn': 'Tổng phiếu'}


def _d(dt):
    return timezone.localtime(dt).date() if hasattr(dt, 'hour') else dt


def _fmt(d):
    return d.strftime('%d/%m/%Y') if d else ''


def _period(sc):
    """Theo ngày: d0 hôm nay · d7 7 ngày · m0 tháng này · m1 tháng trước · tu từ / đến (YYYY-MM-DD)."""
    t = timezone.localdate()
    p = sc.get('per') or 'm0'
    if p == 'd0':
        return t, t
    if p == 'd7':
        return t - timedelta(days=6), t
    if p == 'm1':
        e = t.replace(day=1) - timedelta(days=1)
        return e.replace(day=1), e
    if p == 'tu':
        f = lambda s: date.fromisoformat(s) if s else None  # noqa: E731
        return f(sc.get('from')), f(sc.get('to'))
    return t.replace(day=1), t


def _pick(qs, sc):
    if sc.get('sc') in ('sel', 'filt'):
        return [x for x in qs if x.no in set(sc.get('ids') or [])]
    if sc.get('sc') == 'day':
        a, b = _period(sc)
        return [x for x in qs if (not a or _d(x.at) >= a) and (not b or _d(x.at) <= b) and (not sc.get('sup') or x.supplier_id == sc['sup'])]
    return list(qs)


def names_of(dd, a):
    return (dd.get(a.get('key')) or {}).get('names') or {}


def _names(pids, fn=False):
    """→ nm(pid, vid) = (mã, tên, loại); fn: tên gồm cả loại ("Mũi khoan sắt Ø4"), cột Loại vẫn giữ để lọc."""
    ps = {p.id: p for p in Product.objects.filter(pk__in=pids)}
    dd = {d['key']: d for d in setting('attrDefs')}

    def nm(pid, vid):
        p = ps.get(pid)
        if not p:
            return '', '', ''
        vs = str(vid).split('-') if vid else []
        a = p.attrs or []
        vn = '/'.join((names_of(dd, a[i]).get(v) or (a[i].get('pre') or '') + v) if i < len(a) else v for i, v in enumerate(vs))  # TT-1: tên hiển thị
        return p.code, f'{p.name} {vn}' if fn and vn else p.name, vn
    return nm


def rows(kind, sc):
    """→ [(tên trang tính, cột, dòng)], trang tính đầu là trang chính."""
    if kind == 'po':
        os = _pick(Po.objects.select_related('supplier').order_by('-at'), sc)
        nm, out = _names({x['pid'] for o in os for x in o.lines}, sc.get('fn')), []
        for o in os:
            for x in o.lines:
                code, name, vn = nm(x['pid'], x.get('vid'))
                left = max(0, x['qty'] - (x.get('rec') or 0) - (x.get('x') or 0))  # MH-11: trừ phần đã xử lý
                out.append({'no': o.no, 'd': _fmt(_d(o.at)), 'sup': o.supplier.name, 'exp': _fmt(o.exp), 'st': o.st, 'for': o.for_doc,
                            'code': code, 'name': name, 'vn': vn, 'unit': x['unit'], 'qty': x['qty'], 'rec': x.get('rec') or 0, 'left': left,
                            'price': x.get('price'), 'ltot': left * (x.get('price') or 0)})
        return [('Đơn mua', COLS['po'], out)]
    pns = _pick(Pn.objects.select_related('supplier', 'by').order_by('-at'), sc)
    paid, rets = _paid()[0], _rets()
    nm, det, tot = _names({x['pid'] for p in pns for x in p.lines}, sc.get('fn')), [], []
    for pn in pns:
        f = _pn_front(pn, paid, rets, True)
        pr = pn.st == 'nhap'
        head = {'no': pn.no, 'd': _fmt(_d(pn.at)), 'sup': _sup_name(pn), 'inv': pn.inv, 'st': f['st'], 'po': pn.po}
        for x in f['lines']:
            code, name, vn = nm(x['pid'], x.get('vid'))
            ck = (f'{x["dV"]}%'.replace('.', ',') if x.get('dT') == '%' else x['dV']) if x.get('dV') else ''
            det.append(head | {'code': code, 'name': name, 'vn': vn, 'unit': x['unit'], 'qty': x['qty'], 'ret': x.get('ret') or '',
                               **({'price': x.get('price'), 'ck': ck, 'net': x.get('net'), 'real': x.get('real') or x.get('net'),
                                   'tot': (x.get('net') or 0) * x['qty']} if pr else {})})
        due = (pn.data or {}).get('due')
        money = {'goods': f['goods'], 'od': f['od'], 'fee': f['fee'], 'payable': f['payable'], 'paid': f['paid'],
                 'owe': (f['payable'] or 0) - (f['paid'] or 0)} if pr else {}
        tot.append({k: head[k] for k in ('no', 'd', 'sup', 'inv', 'st')}
                   | {'n': len(pn.lines), 'by': pn.by.name, 'note': pn.note, 'due': _fmt(date.fromisoformat(due)) if due else '', **money})
    return [('Chi tiết', COLS['pn'], det), (SHEET2['pn'], COLS['pn2'], tot)]


def count_txt(kind, sheets):
    main = sheets[0][2]
    n = len(sheets[1][2]) if len(sheets) > 1 else len({r['no'] for r in main})
    return f'{n} {"đơn" if kind == "po" else "phiếu"} · {len(main)} dòng hàng'
