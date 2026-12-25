"""DV-C1 sửa chữa / bảo hành ("đồng ý DV-C1", wireframe sua-chua.html).
Tiếp nhận (tra bảo hành theo SĐT / tên khách lẻ trên HĐ / số HĐ / tên hàng; loại tự gợi ý, đổi loại cần PIN) → các bước từng món →
trả khách: bắt đối chiếu từng món (quét tem / gõ tay + lý do); có tiền thì POS lập HĐ (sell gọi tra_hd), bảo hành miễn phí thì phiếu trả.
Nhân viên ngoài tiếp nhận + chuyển bước cơ bản (SVC-12).
DV-C2 ("đồng ý DV-C2C1…C6", wireframe sua-chua-c2.html): gửi NCC / hãng / thợ ngoài → nhận về (tiền thợ ngoài vào sổ công) · đổi mới (phiếu xuất
"Đổi bảo hành") · nhật ký liên hệ (chỉ ghi thêm) · khách bỏ (căn cứ + PIN Chủ) → nhập kho thu hồi / huỷ · kiểm kệ · quy định giữ hàng ở Mẫu in › Dịch vụ.
DV-5 ("đồng ý DV-5C1…C5", wireframe dich-vu-5.html): tiếp nhận một lần ra nhiều phiếu, món của khách khác · đếm lần BH theo dòng HĐ · giấy xác nhận khi
không mang phiếu · bổ sung tiền hãng.
DV-6 ("đồng ý DV-6C1…C4", wireframe dich-vu-6.html): trả từng phần (mỗi lần một lot, người nhận + giấy xác nhận riêng) · khách lấy về khi chưa sửa xong.
DV-7 ("đồng ý DV-7C1…C5", wireframe dich-vu-7.html): nhân viên ngoài chỉ đề nghị linh kiện (không giá, không công) → Chờ báo giá → Chủ / Người nhà
báo giá hoặc trả lại kèm lý do · Đã gọi khách (Việc cần làm ẩn nhắc "Xong · gọi khách")."""
import calendar
import re
from datetime import date, timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from catalog.models import Category, Product, StockDoc, StockMove
from catalog.services import dec, eff_war, eff_wn, eff_xe, free_svc, num, stock_map, svc_print, unit_f, unit_need
from core import phones as ph
from core.auth import use_appr
from core.errors import ApiError
from core.models import audit, next_no
from sales.models import Customer, Invoice
from sales.work import who_of

from .models import Sc, ScItem, ScLog

FEE_SVC = ('dv-phikt', 'dv-phibh')  # DV-4 dịch vụ có sẵn "Phí kiểm tra" / "Phí bảo hành" (catalog.free_svc tạo)
DONE = ('xong', 'tu', 'kh', 'lv')  # chờ trả lại khách
SHUT = ('tra', 'kho', 'huy')  # DV-C2: món đã đóng (trả khách · khách bỏ đã nhập kho / huỷ)
ST = {'nhan': 'Đã tiếp nhận', 'kiem': 'Kiểm tra', 'cho': 'Chờ báo giá',
      'bg': 'Chờ khách duyệt', 'xl': 'Đang sửa', 'lk': 'Chờ mua linh kiện', 'hang': 'Đang ở hãng / thợ ngoài', 'xong': 'Đã xong',
      'tu': 'Khách từ chối sửa', 'kh': 'Không sửa được', 'lv': 'Khách lấy về, chưa sửa', 'bo': 'Khách bỏ · chờ xử lý', 'tra': 'Đã trả khách',
      'kho': 'Đã nhập kho (khách bỏ)',
      'huy': 'Đã huỷ (khách bỏ)'}


def war_end(wty, d):
    """WAR-02: '12 tháng' → cùng ngày 12 tháng sau (thiếu ngày → cuối tháng) · '7 ngày' → +7 · 'Không' / lạ → None."""
    m = re.fullmatch(r'\s*(\d+)\s*(tháng|ngày)\s*', wty or '')
    if not m or not int(m[1]):
        return None
    n = int(m[1])
    if m[2] == 'ngày':
        return d + timedelta(days=n)
    y, mo = divmod(d.month - 1 + n, 12)
    return date(d.year + y, mo + 1, min(d.day, calendar.monthrange(d.year + y, mo + 1)[1]))


def _war(ln, inv, cats):
    """(chữ bảo hành, ngày hết hạn | None) của dòng HĐ: chốt lúc bán; HĐ trước DV-C1 → theo hàng hiện tại (mặc định a)."""
    w = ln.wty or eff_war(ln.product, cats)
    return w, war_end(w, timezone.localdate(inv.at))


def _bh_front(ln, cats):
    """BH-5: model / serial + phí xe gửi NCC của dòng HĐ (chốt lúc bán; HĐ cũ → theo hàng hiện tại, xo = True)."""
    b = ln.bh or {}
    o = {k: b[k] for k in ('m', 'sn') if b.get(k)}
    if 'xd' in b:  # chốt lúc bán (0 = không thu)
        xp = {k: b['x' + k] for k in ('d', 's') if b.get('x' + k)}
        if xp:
            o['xp'] = xp
    else:  # HĐ trước BH-5: theo hàng hiện tại
        xe = eff_xe(ln.product, cats)
        if xe:
            o.update(xp=dict(xe), xo=True)
    return o


def _who(inv):
    if inv.customer_id:
        return inv.customer.name, inv.customer.phone
    return (inv.walk or {}).get('name') or '', (inv.walk or {}).get('phone') or ''


def lookup(q):
    """WAR-06: tìm dòng HĐ theo SĐT (khách có hồ sơ + khách lẻ ghi trên HĐ), tên khách, số HĐ, tên hàng. Mới trước, tối đa 30 dòng."""
    q = str(q or '').strip()
    if len(q) < 3:
        return []
    dg, cond = ph.digits(q), Q(no__iexact=q) | Q(customer__name__icontains=q) | Q(walk__name__icontains=q) | Q(lines__product__name__icontains=q)
    if len(q) >= 4:  # BH-5: serial / model ghi lúc bán
        cond |= Q(lines__bh__icontains=q)
    ql = q.lower()
    snh = lambda ln: bool(ln.bh) and any(ql in str(x).lower() for x in [ln.bh.get('m') or '', *(ln.bh.get('sn') or [])])  # noqa: E731
    linked = set()  # DV-5: HĐ từng nhận BH theo SĐT này (HĐ khách mua nhanh không có SĐT vẫn tra lại được qua phiếu sửa cũ)
    if len(dg) >= 4:  # SĐT lưu có / không dấu cách: lọc thô 3 số cuối rồi so đủ dãy số trong Python
        cond |= Q(customer__phone__icontains=dg[-3:]) | Q(walk__phone__icontains=dg[-3:])  # ponytail: số phụ của khách (phones) chưa tra
        for x in ScItem.objects.filter(Q(sc__walk__phone__icontains=dg[-3:]) | Q(sc__walk__phones__icontains=dg[-3:])).exclude(hd='').select_related('sc')[:500]:
            if _tel_hit(dg, x.sc.walk):  # DV-15: cả số phụ của phiếu
                linked.add(x.hd)
        cond |= Q(no__in=linked)
    cats, out = {c.id: c for c in Category.objects.all()}, []
    for inv in Invoice.objects.filter(cond).distinct().select_related('customer').order_by('-at')[:500]:  # ponytail: 500 HĐ mới nhất khớp thô
        if len(out) >= 30:
            break
        name, phone = _who(inv)
        hit = dg in ph.digits(phone) or q.lower() in name.lower() or inv.no in linked
        ls = list(inv.lines.select_related('product', 'variant').order_by('id'))
        sh = {i for i, ln in enumerate(ls) if len(q) >= 4 and snh(ln)}
        if len(dg) >= 4 and not q.upper().startswith('HD') and not hit and not sh:
            continue  # khớp thô 4 số cuối nhưng không đủ số
        for i, ln in enumerate(ls):
            if ln.product.svc or (sh and not hit and i not in sh):  # khớp serial: chỉ dòng có serial đó
                continue
            w, end = _war(ln, inv, cats)
            out.append({'hd': inv.no, 'hdi': i, 'd': timezone.localdate(inv.at).isoformat(), 'who': name, 'ph': phone, 'cid': inv.customer_id or '',
                        'pid': ln.product_id, 'vid': ln.variant.key if ln.variant_id else None, 'name': ln.product.name, 'wty': w,
                        'end': end.isoformat() if end else None, 'ok': bool(end and end >= timezone.localdate()), 'qty': num(ln.qty),
                        'via': 'sc' if inv.no in linked else '', **_bh_front(ln, cats), **({'snHit': True} if i in sh else {})})
    out, h = out[:30], _hist((x['hd'], x['hdi']) for x in out[:30])
    for x in out:  # DV-5C3 số lần BH · đang ở tiệm · đã đổi (đổi mới: hàng mới, hạn vẫn theo HĐ)
        rows = h.get((x['hd'], x['hdi']), [])
        bh, dd = [y for y in rows if y.kind == 'bh'], [y for y in rows if y.doi.get('pid')]
        x.update(bhN=len(bh), last=_ref(bh[-1]) if bh else None, open=[y.sc.no for y in rows if y.st not in SHUT])
        if dd:
            x.update(doi=_ref(dd[-1]), pid=dd[-1].doi['pid'], vid=dd[-1].doi.get('vid'))
    return out


def _hist(keys):
    """DV-5C3 các món đã tiếp nhận theo dòng HĐ (đếm theo dòng: tiệm chưa quản serial) {(hd, hdi): [ScItem cũ → mới]}."""
    keys, out = set(keys), {}
    for x in ScItem.objects.filter(hd__in={k[0] for k in keys}).select_related('sc').order_by('id'):
        if (x.hd, x.hdi) in keys:
            out.setdefault((x.hd, x.hdi), []).append(x)
    return out


def _ref(x):
    return {'no': x.sc.no, 'd': timezone.localdate(x.sc.at).isoformat()}


def _tm(v, old):
    """DV-12C6 phút sửa (vốn công theo thời gian khi trả máy); trống = giữ cũ."""
    if v in (None, ''):
        return old
    try:
        t = int(v)
    except (TypeError, ValueError):
        t = -1
    if not 0 <= t <= 100000:
        raise ApiError('invalid', 'Thời gian sửa: 0–100.000 phút', {'field': 'tm'})
    return t


# NV-5 (Q4): nhân viên không thấy nơi gửi / chi phí ngoài (to → "ngoài"); kỹ thuật không thấy tiền
EXT_HIDE = ('ref', 'note', 'ngbg', 'mvd', 'mvd2', 'nx', 'nxp', 'pn', 'kq', 'cost', 'xe', 'ct')
EXT_KT = ('d', 'c6', 'c6d', 'back', 'ph', 'lo', 'nhen')
EXT_EV = {'gui': 'Chủ đã gửi ngoài', 've': 'đã nhận về từ ngoài', 'ngoai': 'Chủ đã gửi ngoài', 'ngbg': 'bên ngoài đã báo', 'c6': 'cập nhật gửi ngoài', 'ncc': 'cập nhật gửi ngoài',
          'cost': 'cập nhật gửi ngoài', 'nhen': 'cập nhật gửi ngoài', 'gk': 'cập nhật giá khách gửi ngoài'}
MONEY = re.compile(r'\d[\d.,]*\s*đ')


def _ext(e, mgr, kt):
    if mgr or not e:
        return e
    x = {k: v for k, v in e.items() if k in EXT_KT} if kt else {k: v for k, v in e.items() if k not in EXT_HIDE}
    return {**x, 'to': 'ngoài'} if e.get('to') else x


def money_left(it):
    """món còn tiền phải thu khi trả (công / linh kiện tính tiền / phí / tiền xe) → chỉ quầy trả (NV-5: "Chờ quầy thu tiền")."""
    return bool((it.kind == 'sc' and (it.cong or it.lk)) or any(x.get('m') == 'tinh' for x in it.lk) or fee_due(it) or xe_due(it) or gk_due(it))


def _item_front(it, mgr, kt=False):
    hide = (lambda x: x) if mgr else (lambda x: {k: v for k, v in x.items() if k != 'cost'})  # tiền hãng / chi phí BH: chỉ Chủ / Người nhà
    # DV-10C5 vốn LK mua ngoài · DV-13C5 nhân viên ngoài không thấy giá / miễn – tính tiền / vốn linh kiện BH
    lkh = (lambda ls: ls) if mgr else (lambda ls: [{k: v for k, v in x.items() if k not in ('von', 'gia', 'g0', 'm', 'cv')} for x in ls])
    o = {'ext': _ext(it.ext, mgr, kt), 'doi': hide(it.doi), 'dng': it.dng, 'pay': money_left(it) if it.st in DONE else None, 'bo': it.bo, 'own': it.own, 'lot': it.lot, 'rv': it.rv, **({'xp': it.xp} if it.xp else {}),
            'lan': len(it._bh), 'prev': [_ref(x) for x in it._bh[:-1]],
            'i': it.i, 'kind': it.kind, **({'tv': True} if it.tv else {}), 'pid': it.product_id, 'vid': it.vid or None, 'name': it.name, 'hd': it.hd, 'hdi': it.hdi, 'loi': it.loi, 'tt': it.tt,
            'ng': it.ng or None, 'pk': it.pkien, 'ke': it.ke, 'st': it.st, 'who': it.who, 'tm': it.tm, 'cong': num(it.cong) if it.cong is not None else None,
            'lk': lkh(it.lk), 'inv': it.inv,
            'de': it.de, 'kt': it.kt, 'goi': it.goi.isoformat() if it.goi else None, 'bgs': [{**b, 'lk': lkh(b.get('lk') or [])} for b in it.bgs],
            'calls': it.calls,
            'stAt': it.st_at.isoformat(), 'keep': it.keep, 'fee': num(it.fee) if it.fee else 0, 'wn': it._wn if hasattr(it, '_wn') else eff_wn(it.product)}
    if it.ext and not kt and (ct := ct_of(it)):  # DV-19 công + vật tư ngoài (nhân viên: tên + giá khách, không vốn)
        o['ext'] = {**o['ext'], 'ct': ct if mgr else [{k: v for k, v in x.items() if k != 'v'} for x in ct]}
    o['bgk'] = bgk(it)
    if kt:  # NV-5 Q1: kỹ thuật không thấy số tiền (công, phí, các lần báo giá chỉ còn kết quả)
        o.update(cong=None, fee=0, bgs=[{k: v for k, v in b.items() if k in ('n', 'kq', 'how', 'kby', 'kat', 'by', 'at', 'why', 'lk')} for b in it.bgs])
    return o


def front(s, who=False):
    """who: người xem (User) hoặc mgr (bool, lệnh cũ). NV-5: nhân viên không thấy nơi gửi ngoài; kỹ thuật không thấy tiền."""
    from .photo import cfg, due, front1
    mgr, kt = (who, False) if isinstance(who, bool) else (who.mgr, who.kt)
    lg = lambda x: EXT_EV[x.ev] if not mgr and x.ev in EXT_EV else MONEY.sub('…', x.txt) if kt else x.txt  # noqa: E731
    c, ph = cfg(), [front1(p) for p in s.photos.select_related('by').order_by('id')]
    return {'photos': ph, 'due': {str(it.i): (d.isoformat() if (d := due(it, s.rule, c)) else None) for it in s.items.all()},  # DV-3 ảnh, hạn xoá
            'no': s.no, 'cid': s.customer_id or '', 'name': s.walk.get('name', ''), 'phone': s.walk.get('phone', ''), 'phones': s.walk.get('phones') or [],
            'hen': s.hen.isoformat() if s.hen else '', 'rule': s.rule, 'cho': bool(s.walk.get('cho')),  # HEN-1 khách đang chờ lấy ngay
            'fee': s.fee, 'at': s.at.isoformat(), 'by': s.by.name, 'byId': s.by_id,
            'items': [_item_front(it, mgr, kt) for it in _wns(s.items.select_related('product').order_by('i'))],
            'logs': [{'i': x.i, 'ev': x.ev, 'txt': lg(x), 'by': x.by.name, 'at': x.at.isoformat()} for x in s.logs.select_related('by').order_by('id')]}


def _wns(its):
    """DV-4: điều kiện BH riêng từng món (theo hàng / nhóm hiện tại; món mua nơi khác: trống), đọc nhóm một lần."""
    its, cats = list(its), None
    for it in its:
        if it.product_id and cats is None:
            cats = {c.id: c for c in Category.objects.all()}
        it._wn = eff_wn(it.product, cats)
    h = _hist((it.hd, it.hdi) for it in its if it.hd)
    for it in its:  # DV-5C3 lần BH của món (tính cả lần này); món Sửa chữa không đếm
        it._bh = [x for x in h.get((it.hd, it.hdi), []) if x.kind == 'bh' and x.id <= it.id] if it.kind == 'bh' else []
    return its


def fee_due(it, c=None):
    """DV-4 phí phải thu khi trả món (wireframe dich-vu-4.html mục 5): không sửa được → theo "vẫn thu" · Sửa chữa đồng ý sửa / thay linh kiện →
    miễn (how mien) hoặc thu thêm · khách từ chối, Bảo hành → thu. ponytail: cách thu theo cấu hình lúc trả, không chốt lúc nhận."""
    if not it.fee:
        return 0
    c = c or svc_print()
    if it.st == 'kh':
        return it.fee if c['kh'] else 0
    if it.kind == 'sc' and it.st not in ('tu', 'lv') and c['how'] == 'mien':
        return 0
    return it.fee


def rows(q='', mgr=False):  # mgr: người xem (User) hoặc bool
    """Danh sách: phiếu còn món chưa trả + phiếu đã đóng 60 ngày gần nhất (ponytail: phân trang khi nhiều)."""
    from .photo import purge
    purge()  # DV-3: tự xoá ảnh hết hạn, mỗi ngày một lần
    qs = Sc.objects.filter(Q(items__st__in=[k for k in ST if k not in SHUT]) | Q(at__gte=timezone.now() - timedelta(days=60))).distinct()
    q = str(q or '').strip()
    if q:
        dg = ph.digits(q)
        qs = qs.filter(Q(no__icontains=q) | Q(walk__name__icontains=q) | Q(items__name__icontains=q) | Q(items__hd__iexact=q)
                       | (Q(walk__phone__icontains=dg[-3:]) | Q(walk__phones__icontains=dg[-3:]) if len(dg) >= 4 else Q(pk__in=[]))).distinct()
    out = [front(s, mgr) for s in qs.select_related('by').order_by('-at')[:200]]
    dg = ph.digits(q)
    if len(dg) >= 4:  # khớp thô 3 số cuối: giữ phiếu đủ dãy số hoặc khớp chữ (số phiếu / HĐ / tên)
        out = [x for x in out if _tel_hit(dg, x) or q.lower() in (x['no'] + x['name'] + ' '.join(i['name'] + i['hd'] for i in x['items'])).lower()]
    return out


def _log(s, user, ev, txt='', i=None):
    ScLog.objects.create(sc=s, i=i, ev=ev, txt=str(txt)[:300], by=user)


def _phs(v, main):
    """DV-15 số phụ của phiếu [{n, lb}]: tối đa 2, mỗi số 9–11 chữ số, không trùng số chính / nhau (9 số cuối), ghi chú ≤ 30 ký tự."""
    out, seen = [], {ph.digits(main)[-9:]}
    for i, x in enumerate(x for x in (v if isinstance(v, list) else []) if isinstance(x, dict) and str(x.get('n') or '').strip()):
        n, dg = str(x['n']).strip()[:20], ph.digits(x['n'])
        if not 9 <= len(dg) <= 11:
            raise ApiError('invalid', f'SĐT khác {i + 1} "{n}": cần 9–11 chữ số', {'field': 'phones', 'row': i})
        if dg[-9:] in seen:
            raise ApiError('invalid', f'SĐT khác {i + 1} "{n}" trùng số đã ghi', {'field': 'phones', 'row': i})
        seen.add(dg[-9:])
        out.append({'n': n, 'lb': str(x.get('lb') or '').strip()[:30]})
    if len(out) > 2:
        raise ApiError('invalid', 'Tối đa 3 SĐT (1 chính + 2 số khác)', {'field': 'phones'})
    return out


def tels(s):
    """DV-15 mọi SĐT của phiếu: số chính (khách hồ sơ phiếu cũ không ghi: số hồ sơ) + số phụ."""
    return [x for x in [s.walk.get('phone') or (s.customer.phone if s.customer_id else ''), *(p['n'] for p in s.walk.get('phones') or [])] if x]


def _tel_hit(dg, w):
    return any(dg in ph.digits(x) for x in [w.get('phone'), *(p.get('n') for p in w.get('phones') or [])])


def _prep(d, user=None):
    """Kiểm một phiếu {cid?, name, phone, hen, fee, items[{hd, hdi} | {pid, vid} | {name} + kind, loi, tt, pk, ke, via]}, chưa ghi gì."""
    name, phone = str(d.get('name') or '').strip()[:80], str(d.get('phone') or '').strip()[:20]
    if not name or not ph.digits(phone):
        raise ApiError('invalid', 'Nhập tên + SĐT khách (để báo xong, nhắc lấy)', {'field': 'name' if not name else 'phone'})
    c = Customer.objects.filter(pk=d.get('cid')).first() if d.get('cid') not in (None, '', 'walk') else None
    hen = _hen(d.get('hen'))
    cats, todo, swap, nos, qty = {k.id: k for k in Category.objects.all()}, [], [], [], {}
    for i, x in enumerate(d.get('items') or []):
        p, vid, nm, hd, hdi, sug, own, xp = None, '', str(x.get('name') or '').strip()[:200], '', None, 'sc', '', None
        if x.get('hd'):
            inv = Invoice.objects.filter(no=x['hd']).first()
            ls = list(inv.lines.select_related('product', 'variant').order_by('id')) if inv else []
            hdi = int(x.get('hdi') or 0)
            if not (0 <= hdi < len(ls)):
                raise ApiError('invalid', f'Món {i + 1}: không có dòng HĐ', {'row': i})
            ln = ls[hdi]
            p, vid, hd, nm = ln.product, ln.variant.key if ln.variant_id else '', inv.no, ln.product.name
            sug = 'bh' if (_war(ln, inv, cats)[1] or date.min) >= timezone.localdate() else 'sc'
            xp = _bh_front(ln, cats).get('xp')  # BH-5: phí xe gửi NCC (còn hạn BH) theo HĐ
            qty[(hd, hdi)] = ln.qty  # ponytail: so số món với SL trên dòng HĐ; bán thùng mang lại từng lon thì nhân viên cần PIN sớm hơn
            dd = ScItem.objects.filter(hd=hd, hdi=hdi).exclude(doi={}).order_by('-id').first()  # DV-5C3: đã đổi mới → món đang dùng là hàng thay
            np = dd and Product.objects.filter(pk=dd.doi.get('pid')).first()
            if np:
                p, vid, nm = np, dd.doi.get('vid') or '', np.name
            who, tel = _who(inv)
            if not inv.customer_id and not ph.digits(tel):  # DV-5C2: HĐ không có chủ để so → phiếu người đang mang đến
                nos.append((i, f'HĐ {hd} không có SĐT: {"tìm bằng tên hàng, " if x.get("via") == "ten" else ""}xem bill gốc'))
            elif not (c and c.id == inv.customer_id) and ph.digits(tel)[-9:] != ph.digits(phone)[-9:]:
                own = (who or 'Khách mua nhanh')[:100]
        elif x.get('pid'):
            p = Product.objects.filter(pk=x['pid']).first()
            if not p:
                raise ApiError('invalid', f'Món {i + 1}: không có hàng', {'row': i})
            vid, nm = str(x.get('vid') or '')[:40], p.name
        if not nm:
            raise ApiError('invalid', f'Món {i + 1}: mô tả hàng', {'row': i, 'field': 'name'})
        kind, tv = 'bh' if x.get('kind') == 'bh' else 'sc', x.get('kind') == 'tv'
        if kind == 'bh' and not hd:
            raise ApiError('invalid', f'Món {i + 1}: hàng không theo HĐ của cửa hàng → Sửa chữa (WAR-07)', {'row': i})
        if kind != sug and not tv:  # DV-16 D7 thay vật tư hao mòn: không phải bảo hành, không hỏi PIN đổi loại
            swap.append(i)
        tt = str(x.get('tt') or '').strip()[:200]
        if not tt:
            raise ApiError('invalid', f'Món {i + 1}: ghi tình trạng khi nhận (bằng chứng khi trả)', {'row': i, 'field': 'tt'})
        todo.append({**dict(i=i, kind=kind, product=p, vid=vid, name=nm, hd=hd, hdi=hdi, own=own, loi=str(x.get('loi') or '').strip()[:200], tt=tt,
                         pkien=str(x.get('pk') or '').strip()[:200], ke=str(x.get('ke') or '').strip()[:20], fee=dec(x.get('fee') or 0, 'fee', i) or None,
                         ng=_ng(x.get('ng'), p, vid, hd, user), xp=xp if xp and kind == 'bh' else None), **(_tv(x, i, user) if tv else {})})
    if not todo:
        raise ApiError('invalid', 'Phiếu chưa có món')
    cho = bool(d.get('cho'))  # HEN-1: khách chờ lấy ngay → hẹn hôm nay
    if cho:
        hen = timezone.localdate()
    return dict(c=c, name=name, phone=phone, phones=_phs(d.get('phones'), phone), hen=hen, cho=cho, fee=bool(d.get('fee')), todo=todo, swap=swap, nos=nos, qty=qty)


def _tv(x, i, user):
    """DV-16 D7 món Thay vật tư: vật tư (đơn giá báo khách lúc nhận) + tiền công chốt ngay, khách đồng ý tại quầy → Đang thay.
    Báo giá lần 1 ghi sẵn (so sánh khi chuyển sang Sửa chữa). Giá dưới giá sàn: chặn lúc lập HĐ trả như bán thường."""
    lk, cong = _parts(x.get('lk')), dec(x.get('cong') or 0, 'cong', i)
    if not lk and not cong:
        raise ApiError('invalid', f'Món {i + 1}: Thay vật tư cần ít nhất một vật tư hoặc tiền công', {'row': i, 'field': 'lk'})
    am = x.get('amts') or []
    amts = [num(dec(a or 0, 'amts', i)) for a in am] if len(am) == len(lk) else [num(Decimal(str(y.get('gia') or 0)) * Decimal(str(y['q']))) for y in lk]
    now = timezone.now().isoformat()
    bg = {'n': 1, 'cong': num(cong), 'lk': lk, 'amts': amts, 'tot': num(cong + sum(Decimal(str(a)) for a in amts)), 'why': '', 'by': getattr(user, 'name', ''), 'at': now,
          'tv': 1, 'kq': 'dong', 'how': BAO[0], 'kby': getattr(user, 'name', ''), 'kat': now}
    sh = _short(lk)  # DV-17: thiếu kho → Chờ mua linh kiện (ghi nhật ký lúc tạo)
    return dict(tv=True, lk=lk, cong=cong, bgs=[bg], st='lk' if sh else 'xl', fee=None, sh=sh, **({'who': who_of(x['who']), 'tm': _tm(x.get('tm'), 0)} if x.get('who') else {}))


def _short(lk):
    """DV-17: vật tư có pid mà tồn (sổ kho, quy về đơn vị gốc) không đủ → ['Tên (cần q, còn n)'].
    Cộng dồn các dòng cùng hàng / loại; không trừ phần món khác đang giữ (chưa trừ kho tới lúc trả)."""
    ps = {p.id: p for p in Product.objects.filter(pk__in=[x['pid'] for x in lk if x.get('pid')]).prefetch_related('vars')}
    sm, need = stock_map(list(ps)), {}
    for x in lk:
        p = ps.get(x.get('pid'))
        if p and not p.svc:
            k = (p.id, x.get('vid') or '')
            need[k] = need.get(k, 0) + Decimal(str(x['q'])) * (unit_f(p, k[1], x['unit']) or 1)
    return [f'{ps[k[0]].name}{" " + k[1] if k[1] else ""} (cần {num(q)}, còn {num(max(Decimal(0), Decimal(str(sm.get(k) or 0))))})'
            for k, q in need.items() if Decimal(str(sm.get(k) or 0)) < q]


def _ng(v, p, vid, hd, user):
    """NG-1 ô Nguồn: máy khách gửi {how lot | tay, q (mã lô gõ) | no, sup}; trống + có HĐ của cửa hàng → máy đoán theo nhập trước bán trước (how hd)."""
    from purchase import src
    if not p:
        return {}
    q = str((v or {}).get('q') or '').strip()[:30] if isinstance(v, dict) else ''
    if isinstance(v, dict) and v.get('how') == 'tay':
        return {'how': 'tay', 'sup': str(v.get('sup') or '')[:120]} if str(v.get('sup') or '').strip() else {}
    if not q and not hd:
        return {}
    try:
        h = src.find({'pid': p.id, 'vid': vid, 'q': q or hd}, user).get('hit')
    except ApiError:
        return {}
    if not h or not h.get('no') or h.get('kind'):
        return {}
    return {'how': h['how'], 'no': h['no'], 'lot': h.get('lot', ''), 'sup': h.get('sup', ''), 'sid': h.get('sid')}


def _hen(v, field='hen'):
    """DV-10C1: trống = hẹn sau khi kiểm tra; có thì không trước hôm nay."""
    if v in (None, ''):
        return None
    try:
        hen = date.fromisoformat(str(v))
    except ValueError:
        raise ApiError('invalid', 'Ngày hẹn không đúng', {'field': field}) from None
    if hen < timezone.localdate():
        raise ApiError('invalid', 'Ngày hẹn trước hôm nay', {'field': field})
    return hen


def _over(ps):
    """DV-5C3 dòng HĐ vượt số lượng: món đang ở tiệm + món lượt này (mọi phiếu) > SL đã mua. Trả {(số thứ tự phiếu, món)}."""
    seen, out = {}, set()
    for j, p in enumerate(ps):
        for t in p['todo']:
            k = (t['hd'], t['hdi'])
            if k not in p['qty']:
                continue
            if k not in seen:
                seen[k] = ScItem.objects.filter(hd=k[0], hdi=k[1]).exclude(st__in=SHUT).count()
            seen[k] += 1
            if seen[k] > p['qty'][k]:
                out.add((j, t['i']))
    return out


@transaction.atomic
def create(d, user, request):
    """POST một phiếu (_prep) hoặc {groups: [phiếu…], appr} (DV-5C2 Lưu một lần ra nhiều phiếu, một giao dịch; trả danh sách).
    Đổi loại so với gợi ý / dòng HĐ đã đủ số đang ở tiệm → một mã duyệt PIN cho cả lượt."""
    ps = [_prep(x, user) for x in (d.get('groups') or [d])]
    if user.kt:  # NV-5 Q3: kỹ thuật không gõ phí; phí kiểm tra / BH theo Mẫu in của cửa hàng
        c = svc_print()
        for p in ps:
            for t in p['todo']:
                t['fee'] = None if t.get('tv') else dec(c['bh'] if t['kind'] == 'bh' else c['ck'], 'fee') or None
                t['who'] = f'u:{user.id}'  # người tiếp nhận làm luôn (Món của tôi)
    kw = _kt_who(d.get('kt'))  # SCX-1 C1: thợ kiểm tra chọn lúc tiếp nhận (không bắt buộc)
    if kw:
        for p in ps:
            for t in p['todo']:
                t.setdefault('who', kw)
    over = _over(ps)
    why = ' · '.join(w for w, on in (('Đổi loại Bảo hành / Sửa chữa', any(p['swap'] for p in ps)), ('Dòng HĐ đã đủ số lượng đang ở tiệm', over)) if on)
    by = use_appr(d.get('appr'), user, why, perm='doi_loai' if not over else None) if why else None  # SVC-02 · QNV: chỉ miễn PIN đổi loại
    out = []
    for j, p in enumerate(ps):
        s = Sc.objects.create(no=next_no('SC', Sc), customer=p['c'], walk={'name': p['name'], 'phone': p['phone'], **({'phones': p['phones']} if p['phones'] else {}), **({'cho': True} if p['cho'] else {})}, hen=p['hen'], rule=svc_print()['rule'],
                              fee=p['fee'], by=user)
        sh = [(t['i'], t.pop('sh')) for t in p['todo'] if t.get('sh')]
        for t in p['todo']:
            t.pop('sh', None)
            ScItem.objects.create(sc=s, **t)
        _log(s, user, 'nhan', f'{len(p["todo"])} món')
        for i, x in sh:
            _log(s, user, 'lk', f'{ST["lk"]} · thiếu: {"; ".join(x)}', i)
        if kw and not user.kt:
            _log(s, user, 'giao', f'giao kiểm tra: {_uname(kw)}')
        for i in p['swap']:
            _log(s, user, 'loai', f'đổi loại khác gợi ý · duyệt {by.name}', i)
        for i, txt in p['nos']:
            _log(s, user, 'nosdt', txt, i)
        for k, i in sorted(over):
            if k == j:
                _log(s, user, 'vuot', f'dòng HĐ đã đủ số lượng đang ở tiệm · duyệt {by.name}', i)
        audit(request, 'sc', s.no, None, {'items': len(p['todo']), 'swap': p['swap']})
        out.append(front(s, user))
    return out if d.get('groups') else out[0]


def _kt_who(v):
    """SCX-1: thợ kiểm tra là nhân viên đang dùng ('u:<id>') hoặc trống."""
    if v and not str(v).startswith('u:'):
        raise ApiError('invalid', 'Thợ kiểm tra: chọn nhân viên của tiệm', {'field': 'kt'})
    return who_of(v)


def _uname(w):
    from core.models import User
    return getattr(User.objects.filter(pk=str(w).partition(':')[2]).first(), 'name', '') if w else ''


def _parts(lk, ad=False):
    """Linh kiện báo giá [{pid, vid, unit, q}] · DV-10C5 ad: cho phép linh kiện mua ngoài {name, unit, q, gia, von?} (không trừ tồn, pid trống)."""
    out = []
    for j, x in enumerate(lk or []):
        if ad and not x.get('pid'):
            nm, q, gia = str(x.get('name') or '').strip()[:120], dec(x.get('q') or 0, 'lk.q'), dec(x.get('gia') or 0, 'lk.gia')
            if not nm or q <= 0 or gia <= 0:
                raise ApiError('invalid', f'Linh kiện mua ngoài dòng {j + 1}: cần tên, SL và giá báo khách', {'field': 'lk', 'row': j})
            von = dec(x['von'], 'lk.von') if x.get('von') not in (None, '') else None
            out.append({'pid': '', 'vid': None, 'name': nm, 'unit': str(x.get('unit') or 'cái').strip()[:20], 'q': num(q), 'gia': num(gia),
                        **({'von': num(von)} if von is not None else {}), **({'sv': True} if x.get('sv') else {})})
            continue
        p = Product.objects.filter(pk=x.get('pid')).first()
        q = dec(x.get('q') or 0, 'lk.q')
        if not p or p.svc or q <= 0:
            raise ApiError('invalid', f'Linh kiện {j + 1} không hợp lệ', {'field': 'lk', 'row': j})
        if p.st != 'ban':  # FX-1: hàng ngừng bán / lưu trữ không lập bill được → chặn ngay lúc báo giá
            raise ApiError('invalid', f'Linh kiện {p.name} đang {p.get_st_display().lower()}: chọn hàng đang bán', {'field': 'lk', 'row': j})
        o = {'pid': p.id, 'vid': str(x.get('vid') or '') or None, 'unit': str(x.get('unit') or p.sale_unit)[:20], 'q': num(q)}
        if x.get('gia') not in (None, ''):  # DV-13C3 đơn giá sửa khi báo giá (HĐ dùng đúng giá này); g0 = giá bán lúc báo (để ghi "giá gốc")
            o['gia'] = num(dec(x['gia'], 'lk.gia'))
            if x.get('g0') not in (None, ''):
                o['g0'] = num(dec(x['g0'], 'lk.g0'))
        if x.get('m') in ('mien', 'tinh'):  # DV-13C2 linh kiện bảo hành: miễn (BH chịu) / tính tiền khách
            o['m'] = x['m']
        out.append(o)
    return out


def _gia_txt(lk):
    """DV-13C3 nhật ký: giá cũ → mới các dòng đã sửa đơn giá."""
    nm = dict(Product.objects.filter(pk__in=[x['pid'] for x in lk if x.get('pid')]).values_list('id', 'name'))
    return ''.join(f' · {nm.get(x["pid"], x["pid"])} {x["g0"]:,} → {x["gia"]:,}'.replace(',', '.') for x in lk
                   if x.get('pid') and x.get('g0') is not None and x.get('gia') is not None and x['g0'] != x['gia'])


def _lb_out(s, it, user):
    """DV-13C4: trả món BH → linh kiện miễn tiền trừ kho (phiếu LB), ghi vốn (cv) để Báo cáo › Dịch vụ tính chi phí bảo hành."""
    ls = [x for x in it.lk if x.get('pid') and x.get('m') == 'mien' and x.get('cv') is None]
    if it.kind != 'bh' or not ls:
        return
    doc = StockDoc.objects.create(no=f'{s.no}-{it.i + 1}-LB'[:20], kind='lb', why=f'Linh kiện bảo hành {s.no}-{it.i + 1} · {it.name}'[:200], by=user)
    for x in ls:
        p = Product.objects.prefetch_related('vars').get(pk=x['pid'])
        var = next((v for v in p.vars.all() if v.key == x.get('vid')), None) if x.get('vid') else None
        base = Decimal(str(x['q'])) * unit_need(p, x.get('vid') if var else None, x['unit'], 0)
        StockMove.objects.create(doc=doc, product=p, variant=var, qty=-base)
        x['cv'] = num(((var.cost if var else p.cost_fix) or Decimal(0)) * base)
    it.save(update_fields=['lk'])


@transaction.atomic
def step(no, d, user, request):
    """POST {i, a}: kiem · bg {cong, lk} (Sửa chữa, chỉ Chủ / Người nhà) · dong {who} khách đồng ý · tu khách từ chối ·
    sua {who} (Bảo hành: sửa tại tiệm) · xong ·
    kh không sửa được · lv khách lấy về (DV-6C3) · DV-C2: gui (Bảo hành lúc Kiểm tra / Sửa chữa đang sửa) · ve nhận về · tncc món cũ đổi BH đã trả NCC ·
    cost bổ sung tiền hãng · DV-7: de {loi, note, lk} đề nghị linh kiện (Sửa chữa, kiem | cho → cho) · tl {why} trả lại đề nghị (Chủ / Người nhà, cho → kiem) ·
    goi đã gọi khách (món chờ trả)."""
    s = Sc.objects.select_for_update().filter(no=no).first()
    it = s and s.items.filter(i=int(d.get('i') or 0)).first()
    a = d.get('a')
    if a in EXT_A + ('bdng',) and not user.mgr:  # NV-5 Q4: gửi / nhận ngoài, NCC, chi phí ngoài chỉ Chủ / Người nhà
        raise ApiError('forbidden', 'Gửi / nhận ngoài: Chủ / Người nhà làm (nhân viên bấm "Đề nghị gửi ngoài")', status_code=403)
    if user.kt and a not in KT_A:  # NV-5: kỹ thuật không báo giá, không ghi khách đồng ý / từ chối
        raise ApiError('forbidden', 'Nhân viên kỹ thuật không làm bước này (quầy báo giá / thu tiền)', status_code=403)
    ok = {'kiem': ('nhan',), 'bg': ('kiem', 'cho'), 'dong': ('bg',), 'tu': ('bg',), 'sua': ('kiem',), 'xong': ('xl',), 'kh': ('kiem', 'cho', 'xl', 'lk'),
          'lv': ('nhan', 'kiem', 'cho', 'xl', 'lk'), 'de': ('kiem', 'cho', 'xl'), 'tl': ('cho',), 'goi': DONE, 'ps': ('xl',), 'doi': ('tu',),  # DV-8
          'gui': ('kiem', 'xl'), 've': ('hang', 'kiem', 'bg', 'tu'), 'tncc': tuple(ST), 'cost': tuple(ST), 'ncc': tuple(ST), 'cost2': tuple(ST), 'gk': tuple(ST), 'nccd': tuple(ST), 'nhen': ('hang',),
          'ngoai': ('kiem',), 'ngbg': ('hang',), 'colk': ('lk',), 'hen': ('nhan', 'kiem', 'cho', 'bg', 'xl', 'lk', 'hang', 'xong', 'tu', 'kh', 'lv'),  # DV-10
          'bhd': ('kiem', 'cho'),  # DV-13 duyệt linh kiện bảo hành
          'nhan': ('nhan', 'kiem', 'cho', 'bg', 'xl', 'lk'), 'dng': ('kiem', 'xl'), 'bdng': tuple(ST),
          'giao': ('nhan', 'kiem'), 'tvsc': ('xl', 'lk')}  # SCX-1 giao / đổi thợ kiểm tra  # NV-5 Tôi làm · đề nghị gửi ngoài · bỏ đề nghị
    sc_only = ('bg', 'ps', 'doi', 'ngoai', 'ngbg', 'colk')  # DV-13: de / tl / dong / tu dùng cả cho Bảo hành
    if (not it or a not in ok or it.st not in ok[a] or (a in sc_only and it.kind != 'sc') or (a in ('sua', 'bhd') and it.kind != 'bh')
            or (a == 'gui' and (it.kind, it.st) not in (('bh', 'kiem'), ('sc', 'xl')))
            or (a == 've' and it.st != 'hang' and (not it.ext or it.ext.get('back')))  # DV-10: món còn ở ngoài (chờ báo giá / khách từ chối) mới nhận về
            or (a == 'ngbg' and it.ext.get('ph') != 'gia') or (a == 'tvsc' and not it.tv)):
        raise ApiError('invalid', 'Không chuyển được bước (đã có người đổi? tải lại)')
    if a in ('bg', 'tl', 'ps') and not user.can('bg_sc'):  # QNV: nhân viên được tick Báo giá sửa chữa
        raise ApiError('forbidden', 'Nhân viên đề nghị linh kiện; Chủ / Người nhà báo giá', status_code=403)
    if a == 'giao':  # SCX-1: Chủ / Người nhà hoặc người tiếp nhận phiếu
        if not (user.mgr or s.by_id == user.id):
            raise ApiError('forbidden', 'Giao thợ: Chủ / Người nhà hoặc người tiếp nhận phiếu', status_code=403)
        w = _kt_who(d.get('who'))
        if w != it.who:
            it.who = w
            it.save(update_fields=['who'])
            _log(s, user, 'giao', f'giao kiểm tra: {_uname(w)}' if w else 'bỏ giao thợ', it.i)
        return front(s, user)
    if a == 'nhan':  # NV-5 Q5: món chưa có người làm → "Tôi làm"
        if it.who:
            raise ApiError('invalid', 'Món đã có người làm (tải lại)')
        it.who = f'u:{user.id}'
        it.save(update_fields=['who'])
        _log(s, user, 'toi', f'{user.name} nhận làm', it.i)
        return front(s, user)
    if a == 'dng':
        why = str(d.get('why') or '').strip()[:200]
        if not why:
            raise ApiError('invalid', 'Ghi lý do cần gửi ngoài', {'field': 'why'})
        it.dng = {'uid': user.id, 'by': user.name, 'at': timezone.now().isoformat(), 'why': why}
        it.save(update_fields=['dng'])
        _log(s, user, 'dng', f'Đề nghị gửi ngoài · {why}', it.i)
        return front(s, user)
    if a == 'bdng':
        it.dng = {}
        it.save(update_fields=['dng'])
        _log(s, user, 'dng', 'Bỏ đề nghị gửi ngoài', it.i)
        return front(s, user)
    if a == 'goi':
        return _goi(s, it, d, user)
    if a == 'hen':  # DV-10C1: sửa ngày hẹn trả bất cứ lúc nào (trống = hẹn sau khi kiểm tra)
        h = _hen(d.get('hen'))
        _log(s, user, 'hen', 'hẹn trả ' + (f'{s.hen:%d/%m} → ' if s.hen else '') + (f'{h:%d/%m}' if h else 'chưa hẹn'), it.i)
        s.hen = h
        s.walk.pop('cho', None)  # HEN-1: đổi hẹn → khách không còn đứng chờ
        s.save(update_fields=['hen', 'walk'])
        return front(s, user)
    if a == 'ngoai':
        return _ngoai(s, it, d, user, request)
    if a == 'nhen':  # GN-10 C4: NCC hẹn trả / dời hẹn (trống = bỏ hẹn) → Việc cần làm nhắc theo ngày này
        old, h = it.ext.get('nhen', ''), _nhen(d.get('nhen'), it.ext.get('d'))
        if h == old:
            raise ApiError('invalid', 'Ngày hẹn chưa đổi', {'field': 'nhen'})
        it.ext = {**it.ext, 'nhen': h} if h else {k: v for k, v in it.ext.items() if k != 'nhen'}
        it.save(update_fields=['ext'])
        dm = lambda x: date.fromisoformat(x).strftime('%d/%m') if x else 'chưa hẹn'  # noqa: E731
        _log(s, user, 'nhen', f'NCC {"dời hẹn" if old else "hẹn trả"} {dm(old) + " → " if old else ""}{dm(h)}', it.i)
        return front(s, user)
    if a == 'ngbg':  # DV-10C2: bên ngoài báo tình trạng + giá → về bước lập báo giá khách (món vẫn ở ngoài)
        txt = str(d.get('txt') or '').strip()[:200]
        if not txt:
            raise ApiError('invalid', 'Ghi bên ngoài báo gì (tình trạng, giá)', {'field': 'txt'})
        it.ext = {**it.ext, 'ph': 'bao', 'ngbg': txt}
        it.st, it.st_at = 'kiem', timezone.now()
        it.save()
        _log(s, user, 'ngbg', f'{it.ext["to"]} báo: {txt}', it.i)
        return front(s, user)
    if a == 'colk':
        it.st, it.st_at = 'xl', timezone.now()
        it.save()
        _log(s, user, 'colk', 'đã có vật tư → đang thay' if it.tv else 'đã có linh kiện mua ngoài → đang sửa', it.i)
        return front(s, user)
    if a == 'de':
        lk, loi, note = _parts(d.get('lk')), str(d.get('loi') or '').strip()[:200], str(d.get('note') or '').strip()[:200]
        if it.st == 'xl' and not loi:  # DV-8 · DV-9C3: nhân viên đề nghị phát sinh khi đang sửa → lỗi phát sinh bắt buộc (không lấy lỗi lúc nhận)
            raise ApiError('invalid', 'Ghi lỗi phát sinh (khách đọc được trên phiếu báo giá)', {'field': 'loi'})
        if not lk:
            raise ApiError('invalid', 'Chọn ít nhất một linh kiện (không cần thay: chọn "Không sửa được" hoặc báo Chủ)', {'field': 'lk'})
        if it.st != 'xl' and loi:  # DV-9C7: đề nghị lần đầu: lỗi thấy được = lỗi kiểm tra được
            it.kt = loi
        it.de = {'uid': user.id, 'by': user.name, 'at': timezone.now().isoformat(), 'loi': loi or it.loi, 'note': note, 'lk': lk, 'ret': ''}
        it.st, it.st_at = 'cho', timezone.now()
        it.save(update_fields=['de', 'st', 'st_at', 'kt'])
        _log(s, user, 'de', f'Đề nghị linh kiện · {len(lk)} linh kiện' + (f' · {note}' if note else ''), it.i)
        return front(s, user)
    if a == 'tl':
        why = str(d.get('why') or '').strip()[:200]
        if not why:
            raise ApiError('invalid', 'Ghi lý do trả lại', {'field': 'why'})
        it.de = {**it.de, 'ret': why, 'rby': user.name}
        sua = it.bgs and (it.bgs[-1].get('kq') in ('dong', 'tu_cu') or it.bgs[-1].get('doi'))  # DV-8: trả lại đề nghị phát sinh → sửa tiếp
        it.st, it.st_at = 'xl' if sua else 'kiem', timezone.now()
        it.save(update_fields=['de', 'st', 'st_at'])
        _log(s, user, 'tl', f'Trả lại đề nghị · {why}', it.i)
        return front(s, user)
    if a == 'bhd':
        return _bhd(s, it, d, user)
    if a == 'tu' and it.kind == 'bh':  # DV-13C2: khách từ chối phần tính tiền → chỉ thay linh kiện miễn, sửa tiếp
        how = _how(d)
        it.lk, it.st, it.st_at = [x for x in it.lk if x.get('m') != 'tinh'], 'xl', timezone.now()
        it.save(update_fields=['lk', 'st', 'st_at'])
        _log(s, user, 'tu', f'khách từ chối phần tính tiền ({how}) → chỉ thay linh kiện bảo hành', it.i)
        return front(s, user)
    if a == 'gui':
        return _gui(s, it, d, user, request)
    if a == 've':
        return _ve(s, it, d, user, request)
    if a == 'ncc':
        return _ncc_link(s, it, d, user)
    if a == 'cost':
        return _cost_add(s, it, d, user, request)
    if a == 'cost2':
        return _cost_fix(s, it, d, user, request)
    if a == 'gk':
        return _gk(s, it, d, user)
    if a == 'nccd':
        return _ncc_doi(s, it, d, user, request)
    if a == 'tncc':
        if not user.mgr or it.doi.get('old') != 'ncc' or it.doi.get('ncc'):
            raise ApiError('invalid', 'Không có món cũ chờ trả NCC (Chủ / Người nhà)')
        it.doi = {**it.doi, 'ncc': timezone.localdate().isoformat()}
        it.save(update_fields=['doi'])
        _log(s, user, 'doi', 'món cũ đã gửi trả NCC · chờ NCC xử lý', it.i)
        return front(s, user)
    if a in ('ps', 'tu', 'doi'):
        return _dv8(s, it, a, d, user)
    txt = ''
    if a == 'tvsc':  # DV-16 D7: đang thay thấy hư thêm → Sửa chữa (kiểm tra, báo giá lần 2 so với phần thay đã báo); không chuyển ngược
        why = str(d.get('why') or '').strip()[:200]
        if not why:
            raise ApiError('invalid', 'Ghi lỗi thấy thêm (khách đọc trên báo giá sửa)', {'field': 'why'})
        it.tv, it.loi, it.st, it.st_at = False, why, 'kiem', timezone.now()
        it.save()
        _log(s, user, 'tvsc', f'Chuyển từ Thay vật tư sang Sửa chữa · lỗi thấy thêm: {why}', it.i)
        return front(s, user)
    if a == 'bg':
        _bg0(it)
        why = (it.de.get('loi') or it.de.get('note') or 'phát sinh') if it.bgs else ''  # DV-8: báo giá theo đề nghị phát sinh của nhân viên
        it.cong, it.lk = dec(d.get('cong') or 0, 'cong'), _parts(d.get('lk'), ad=True)
        if any(x.get('sv') for x in it.lk) and user.role == 'chu':
            _lk_save(it.lk, user)
        it.kt = str(d.get('kt') or '').strip()[:200] or it.kt  # DV-9C7 (màn hình bắt buộc ở lần đầu; API cũ không gửi → giữ)
        _bg_add(it, d, user, why)
        txt = f'{"báo giá lần " + str(len(it.bgs)) + " · " if len(it.bgs) > 1 else ""}công {num(it.cong)}đ · {len(it.lk)} linh kiện' + _gia_txt(it.lk)
    if a == 'dong':
        _bg0(it)
        _kq(it, user, 'dong', _how(d))
        txt = f'{ST["xl"]} · khách đồng ý ({it.bgs[-1]["how"]})' if it.bgs else ''
        if d.get('hen'):  # DV-10C1: hẹn trả hỏi khi khách đồng ý
            s.hen = _hen(d['hen'])
            s.save(update_fields=['hen'])
            txt += f' · hẹn trả {s.hen:%d/%m}'
    if (a in ('dong', 'sua') or (a == 'xong' and it.tv)) and 'who' in d:  # DV-16 D7: thay xong chọn người thay (vào Công thợ khi trả)  # NV-5: không gửi người làm → giữ người đang làm (món kỹ thuật tự nhận)
        it.who = who_of(d.get('who'))
        it.tm = _tm(d.get('tm'), it.tm)
    if a == 'lv' and (it.cong or it.lk):  # DV-6C3: báo giá bỏ, ghi lại để Chủ quyết định phần đã làm
        txt = f'{ST["lv"]} · bỏ báo giá công {num(it.cong or 0)}đ, {len(it.lk)} linh kiện'
    if a in ('kh', 'lv'):
        it.cong, it.lk = None, []
    it.st = {'kiem': 'kiem', 'bg': 'bg', 'dong': 'xl', 'sua': 'xl', 'xong': 'xong', 'kh': 'kh', 'lv': 'lv'}[a]
    if a == 'dong' and it.ext and not it.ext.get('back'):  # DV-10C2: món đang ở ngoài → ngoài sửa tiếp
        it.st, it.ext = 'hang', {**it.ext, 'ph': 'sua'}
    elif a == 'dong' and any(not x.get('pid') for x in it.lk):  # DV-10C5: còn linh kiện mua ngoài → chờ mua
        it.st = 'lk'
    it.st_at = timezone.now()
    it.save()
    _log(s, user, a, txt or ST[it.st], it.i)
    return front(s, user)



def _bhd(s, it, d, user):
    """DV-13 POST {a: bhd, lk [{pid, vid, unit, q, m mien|tinh, gia?, g0?}], who?, tm?, how?, appr}: Chủ quyết miễn / tính tiền từng linh kiện món bảo hành.
    Tất cả miễn → Đang sửa · có dòng tính tiền → Chờ khách duyệt (khách đồng ý → dong, từ chối → tu). Người nhà cần PIN Chủ; nhân viên bị chặn."""
    if not user.mgr:
        raise ApiError('forbidden', 'Nhân viên đề nghị linh kiện; Chủ quyết miễn / tính tiền', status_code=403)
    by = use_appr(d.get('appr'), user, f'Duyệt linh kiện bảo hành {s.no}-{it.i + 1}', chu=True)
    lk = _parts(d.get('lk'))
    if not lk:
        raise ApiError('invalid', 'Chọn ít nhất một linh kiện', {'field': 'lk'})
    for x in lk:
        x['m'] = x.get('m') or 'mien'
    t = sum(1 for x in lk if x['m'] == 'tinh')
    it.lk, it.st, it.st_at = lk, 'bg' if t else 'xl', timezone.now()
    if not t and d.get('who'):
        it.who, it.tm = who_of(d.get('who')), _tm(d.get('tm'), it.tm)
    it.save()
    _log(s, user, 'bhd', f'duyệt linh kiện BH ({by.name}{" · PIN" if by != user else ""}): miễn {len(lk) - t} · tính tiền {t}'
         + (' → chờ khách duyệt' if t else ' → đang sửa') + _gia_txt(lk), it.i)
    return front(s, user)


# ---------- DV-8 báo giá phát sinh, khách từ chối / đổi ý ----------
BAO = ('Tại quầy', 'Gọi điện', 'Nhắn tin')  # DV-8 khách báo đồng ý / từ chối bằng cách nào


def _how(d):
    h = str(d.get('how') or BAO[0])  # màn hình luôn hỏi; gọi API cũ không gửi → tại quầy
    if h not in BAO:
        raise ApiError('invalid', 'Chọn khách báo bằng cách nào: tại quầy / gọi điện / nhắn tin', {'field': 'how'})
    return h


def _bg0(it):
    """Món báo giá trước DV-8 (chưa có lịch sử): ghi lần 1 từ báo giá hiện có."""
    if not it.bgs and it.cong is not None:
        it.bgs = [{'n': 1, 'cong': num(it.cong), 'lk': it.lk, 'amts': [], 'tot': None, 'why': '', 'by': '', 'at': it.st_at.isoformat()}]


def _bg_add(it, d, user, why=''):
    if len(d.get('amts') or []) != len(it.lk):  # DV-9C1: trang cũ (chưa tải lại) không gửi tiền linh kiện → không ghi số 0
        raise ApiError('stale', 'Trang đã cũ: tải lại trang (F5) rồi báo giá lại', {'field': 'amts'})
    amts = [num(dec(x or 0, 'amts')) for x in d['amts']] if it.lk else []  # tiền linh kiện lúc báo: chỉ để so sánh, tiền thật tính lúc lập HĐ
    it.bgs = [*it.bgs, {'n': len(it.bgs) + 1, 'cong': num(it.cong), 'lk': it.lk, 'amts': amts, 'tot': num(it.cong + sum(Decimal(str(x)) for x in amts)),
                        'why': why, 'by': user.name, 'at': timezone.now().isoformat()}]


def _kq(it, user, kq, how, **more):
    if it.bgs:
        it.bgs = [*it.bgs[:-1], {**it.bgs[-1], 'kq': kq, 'how': how, 'kby': user.name, 'kat': timezone.now().isoformat(), **more}]


def _dv8(s, it, a, d, user):
    """ps {cong, lk, amts, why}: phát sinh khi đang sửa → chờ khách duyệt lần N · tu {how, pick cu | dung, extra}: từ chối (lần ≥ 2 phải chọn
    sửa theo báo giá cũ / dừng sửa + phần đã làm do Chủ / Người nhà nhập) · doi {how, who, cong?}: khách đổi ý → sửa theo báo giá cuối."""
    _bg0(it)
    if a == 'ps':
        why = str(d.get('why') or '').strip()[:200]
        if not why:
            raise ApiError('invalid', 'Ghi lý do phát sinh (khách đọc được trên phiếu báo giá)', {'field': 'why'})
        old = it.bgs[-1]['tot'] if it.bgs else None
        it.cong, it.lk = dec(d.get('cong') or 0, 'cong'), _parts(d.get('lk'))
        _bg_add(it, d, user, why)
        it.st, txt = 'bg', f'phát sinh · báo giá lần {len(it.bgs)}: {why} · ' + (f'{old} → ' if old is not None else '') + f'{it.bgs[-1]["tot"]}đ'
    elif a == 'tu':
        how, pick = _how(d), d.get('pick')
        if len(it.bgs) >= 2 and pick not in ('cu', 'dung'):
            raise ApiError('invalid', 'Khách từ chối phần phát sinh: chọn sửa theo báo giá cũ hoặc dừng sửa', {'field': 'pick'})
        if len(it.bgs) >= 2 and pick == 'cu':
            prev = it.bgs[-2]
            _kq(it, user, 'tu_cu', how)
            it.cong, it.lk, it.st = dec(prev['cong'] or 0, 'cong'), prev['lk'], 'xl'
            txt = f'khách từ chối phát sinh ({how}) → sửa theo báo giá lần {prev["n"]}'
        else:
            extra = dec(d.get('extra') or 0, 'extra') if len(it.bgs) >= 2 else Decimal(0)
            if extra and not user.mgr:
                raise ApiError('forbidden', 'Phần đã làm: Chủ / Người nhà nhập', status_code=403)
            _kq(it, user, 'dung' if len(it.bgs) >= 2 else 'tu', how, **({'extra': num(extra)} if extra else {}))
            it.cong, it.lk, it.st = (extra or None), [], 'tu'  # phần đã làm thu như tiền công khi trả máy (cùng phí kiểm tra)
            txt = f'khách từ chối ({how})' + (' → dừng sửa' if len(it.bgs) >= 2 else '') + (f' · phần đã làm {num(extra)}đ' if extra else '')
    else:
        if not it.bgs:
            raise ApiError('invalid', 'Chưa có báo giá để sửa theo')
        last, how = it.bgs[-1], _how(d)
        cong = dec(d['cong'], 'cong') if d.get('cong') is not None and user.can('bg_sc') else dec(last['cong'] or 0, 'cong')
        it.cong, it.lk, it.st = cong, last['lk'], 'xl'
        if d.get('who'):
            it.who = who_of(d.get('who'))
            it.tm = _tm(d.get('tm'), it.tm)
        dy = {'how': how, 'kby': user.name, 'kat': timezone.now().isoformat(), **({'cong2': num(cong)} if num(cong) != last['cong'] else {})}
        it.bgs = [*it.bgs[:-1], {**last, 'doi': dy}]  # giữ kết quả cũ (từ chối / dừng sửa), đổi ý ghi riêng
        txt = f'khách đổi ý ({how}) → sửa theo báo giá lần {last["n"]}' + (f' · công {last["cong"]} → {num(cong)}đ' if num(cong) != last['cong'] else '')
    it.st_at = timezone.now()
    it.save()
    _log(s, user, a, txt, it.i)
    return front(s, user)


def _check_tra(s, items, scans, user, money_ok):
    """Món phải ở bước chờ trả; mỗi món một dấu đối chiếu: 'q' (đã quét tem) hoặc lý do gõ tay. Món có tiền chỉ trả qua HĐ."""
    its = list(s.items.select_for_update().filter(i__in=[int(i) for i in items]))
    if not its or len(its) != len(set(items)):
        raise ApiError('invalid', 'Chọn món để trả')
    for it in its:
        if it.st not in DONE:
            raise ApiError('invalid', f'{s.no}-{it.i + 1} chưa xong')
        if not money_ok and money_left(it):
            raise ApiError('invalid', f'{s.no}-{it.i + 1} có tiền sửa / phí: lập HĐ ở POS')
        sc = str((scans or {}).get(str(it.i), '') or '').strip()
        if not sc:
            raise ApiError('invalid', f'{s.no}-{it.i + 1}: chưa đối chiếu (quét tem hoặc gõ tay + lý do)', {'row': it.i})
        it._scan = 'quét tem' if sc == 'q' else 'gõ tay: ' + sc[:120]
    return its


def _recv(s, d, user):
    """DV-3C3 bước Người nhận (bắt buộc mọi lần trả): co = quét mã vạch phiếu tiếp nhận · ho = có phiếu, người khác nhận (tên + SĐT) ·
    khong = không mang phiếu: gõ đủ SĐT lúc nhận (so 9 số cuối, không gợi ý), tên người nhận, ≥ 1 ảnh giấy xác nhận đã ký, nhân viên ngoài cần PIN.
    DV-5C1: ảnh = giấy xác nhận đã ký (kind xn), zalo = nhân viên đánh dấu đã gửi chủ phiếu. Trả câu ghi nhật ký."""
    r, who = d.get('recv') or {}, ''
    k, scan, name = r.get('k'), str(r.get('scan') or '').strip().upper(), str(r.get('name') or '').strip()[:80]
    if k in ('co', 'ho'):
        if scan != s.no:
            raise ApiError('invalid', f'Mã phiếu không khớp {s.no}', {'field': 'scan'})
        if k == 'co':
            return 'người nhận: có phiếu tiếp nhận'
        hp = ph.digits(r.get('phone'))
        if not name or len(hp) < 9:
            raise ApiError('invalid', 'Nhận hộ: ghi tên + SĐT người nhận hộ', {'field': 'name'})
        return f'nhận hộ (có phiếu): {name} · {r.get("phone")}'[:200]
    if k != 'khong':
        raise ApiError('invalid', 'Chọn người nhận: có phiếu / nhận hộ / không mang phiếu', {'field': 'recv'})
    mine = [ph.digits(x)[-9:] for x in tels(s) if len(ph.digits(x)) >= 9]  # DV-15: khớp bất kỳ số nào trên phiếu
    if ph.digits(r.get('phone'))[-9:] not in mine or len(ph.digits(r.get('phone'))) < 9:
        raise ApiError('invalid', 'SĐT không khớp SĐT lưu lúc nhận', {'field': 'phone'})
    if not name:
        raise ApiError('invalid', 'Ghi tên người nhận', {'field': 'name'})
    from .models import ScPhoto
    # lot=0: giấy của lần trả trước không dùng lại
    n = ScPhoto.objects.filter(sc=s, kind='xn', gone__isnull=True, lot=0, pk__in=[int(x) for x in r.get('photos') or []]).count()
    if not n:
        raise ApiError('invalid', 'Chụp giấy xác nhận đã ký trước khi trả', {'field': 'photos'})
    if not user.mgr:
        who = use_appr(r.get('appr'), user, f'Trả {s.no}: khách không mang phiếu', perm='tra_ko_phieu').name
    zl = 'đã gửi Zalo chủ phiếu' if r.get('zalo') else 'chưa gửi Zalo'
    return (f'không có phiếu tiếp nhận: {name} · đã đối chiếu SĐT · giấy xác nhận đã ký ({n} ảnh) · {zl}'
            + (' · đã gọi xác nhận chủ phiếu' if r.get('call') else '') + (f' · {who} duyệt PIN' if who else ''))[:250]


def _close(s, its, user, r, inv='', recv=''):
    """DV-6C2: mỗi lần trả một lot; giấy xác nhận vừa chụp gắn vào lot đó."""
    from .models import ScPhoto
    lot = max((x.lot for x in s.items.all()), default=0) + 1
    ScPhoto.objects.filter(sc=s, kind='xn', lot=0, pk__in=[int(x) for x in (r or {}).get('photos') or []]).update(lot=lot)
    for it in its:
        _lb_out(s, it, user)
        it.st, it.inv, it.st_at, it.lot, it.rv = 'tra', inv, timezone.now(), lot, recv[:300]
        it.save(update_fields=['st', 'inv', 'st_at', 'lot', 'rv'])
        _log(s, user, 'tra', f'{recv} · đối chiếu {it._scan}' + (f' · HĐ {inv}' if inv else ' · phiếu trả (không tính tiền)'), it.i)


@transaction.atomic
def tra(no, d, user, request):
    """Trả khách món không tính tiền (bảo hành miễn phí, khách từ chối, không sửa được): {items, scans, recv} (DV-3C3 _recv)."""
    s = Sc.objects.select_for_update().filter(no=no).first()
    if not s:
        raise ApiError('invalid', 'Không có phiếu')
    its = _check_tra(s, d.get('items') or [], d.get('scans'), user, False)
    rv = _recv(s, d, user)
    _close(s, its, user, d.get('recv'), recv=rv)
    audit(request, 'sc_tra', no, None, {'items': d.get('items'), 'recv': rv})
    return front(s, user)


def tra_hd(d, inv, user):
    """sales.sell: HĐ lập từ "Trả khách" (có tiền) — đóng các món cùng giao dịch với HĐ. d = {no, items, scans, recv}."""
    s = Sc.objects.select_for_update().filter(no=d.get('no')).first()
    if not s:
        raise ApiError('invalid', 'Không có phiếu sửa')
    its = _check_tra(s, d.get('items') or [], d.get('scans'), user, True)
    rv = _recv(s, d, user)
    # DV-4: dòng phí trên HĐ thấp hơn phí phải thu → nhân viên cần PIN Chủ / Người nhà (như bán dưới giá sàn)
    need = sum((fee_due(it) for it in its), 0)
    got = sum((ln.total for ln in inv.lines.filter(product_id__in=FEE_SVC)), 0)
    if got < need:
        by = user if user.mgr else use_appr(d.get('appr'), user, f'Bớt phí kiểm tra / BH {s.no}', perm='bot_phi')
        rv += f' · bớt phí {num(need - got)}đ ({by.name})'
    _close(s, its, user, d.get('recv'), inv.no, rv)


def tem(no, d, user):
    """Ghi nhật ký in tem (lệnh in đi hàng đợi in; máy chủ in đếm lần in theo số phiếu)."""
    s = Sc.objects.filter(no=no).first()
    if not s:
        raise ApiError('invalid', 'Không có phiếu')
    _log(s, user, 'tem', ('gửi ngoài' if d.get('mau') == 'ngoai' else 'nội bộ') + (' · máy in bill K80' if d.get('may') == 'k80' else ' · máy in tem'))
    return front(s, user)


# ---------- DV-C2 gửi NCC / hãng / thợ ngoài ----------
EXT_A = ('gui', 've', 'ngoai', 'ngbg', 'ncc', 'cost', 'tncc', 'cost2', 'nccd', 'nhen', 'gk')  # NV-5 Q4: chỉ Chủ / Người nhà
KT_A = ('kiem', 'de', 'sua', 'xong', 'kh', 'goi', 'hen', 'colk', 'nhan', 'dng', 'tvsc')  # NV-5: bước kỹ thuật được làm
HOW = {'tay': 'Tự mang', 'xe': 'Nhà xe', 'bd': 'Bưu điện'}


def ext_to():
    """GET svc/ext: nơi gửi = NCC đang dùng + đối tác ngoài thợ (sổ công), nhà xe (cách gửi)."""
    from purchase.models import Supplier
    from sales.models import Driver
    ds = list(Driver.objects.filter(arch=False).order_by('name'))
    return {'ncc': [{'id': f's:{x.id}', 'name': x.name} for x in Supplier.objects.filter(arch=False).order_by('name')],
            'dt': [{'id': f'x:{x.id}', 'name': x.name} for x in ds if x.kind == 'th'],
            'xe': [{'id': f'x:{x.id}', 'name': x.name, 'phone': x.phone} for x in ds if x.kind in ('xe', 'nx')]}


def _gui(s, it, d, user, request=None):
    """{to, ref, how, xe, note, d}: ref s:<NCC> | x:<đối tác thợ> | '' (tên gõ mới). Ngày gửi không sau hôm nay."""
    from purchase.models import Supplier
    from sales.models import Driver
    ref, to = str(d.get('ref') or ''), str(d.get('to') or '').strip()[:80]
    k, _, rid = ref.partition(':')
    x = (Supplier.objects.filter(pk=rid).first() if k == 's' else Driver.objects.filter(pk=rid, kind='th').first() if k == 'x' else None) if rid else None
    if ref and not x:
        raise ApiError('invalid', 'Nơi gửi không có (chọn lại)', {'field': 'to'})
    to = x.name if x else to
    if not to:
        raise ApiError('invalid', 'Chọn hoặc gõ tên nơi gửi', {'field': 'to'})
    how = d.get('how') if d.get('how') in HOW else 'tay'
    try:
        dd = date.fromisoformat(str(d.get('d'))) if d.get('d') else timezone.localdate()
    except ValueError:
        raise ApiError('invalid', 'Ngày gửi không đúng', {'field': 'd'}) from None
    if dd > timezone.localdate():
        raise ApiError('invalid', 'Ngày gửi sau hôm nay', {'field': 'd'})
    xe = str(d.get('xe') or '').strip()[:80] if how == 'xe' else ''
    it.ext = {'to': to, 'ref': ref if x else '', 'how': how, 'xe': xe, 'note': str(d.get('note') or '').strip()[:150], 'd': dd.isoformat()}
    if d.get('nhen'):  # GN-10 C4: NCC hẹn trả (không bắt buộc)
        it.ext['nhen'] = _nhen(d['nhen'], it.ext['d'])
    it.ext['v'] = 2  # SN-1: tiền xe kiểu mới (phiếu chi mọi chiều · phí xe thu khách fx một số); món gửi trước SN-1 giữ cách cũ
    fx = dec(d.get('fx') or 0, 'fx')  # SN-1 W1: phí xe thu khách (một số, sửa được tới lúc nhận về)
    if fx < 0:
        raise ApiError('invalid', 'Phí xe thu khách ≥ 0', {'field': 'fx'})
    it.ext['fx'] = num(fx)
    it.dng = {}  # NV-5: đã gửi → hết đề nghị
    sh, stx = d.get('ship'), ''
    if d.get('c6') == 'cg':  # DV-10C6: quyết định gửi, hàng còn ở tiệm → Chờ đóng gói (các bước sau: svc/c6)
        it.ext.update(c6='cg', c6d=timezone.localdate().isoformat(), ke2=str(d.get('ke') or '').strip()[:20])
    elif isinstance(sh, dict):  # SN-1 W1 + W2 "Gửi ngay": điền luôn phần gửi đi (ảnh bắt buộc, tiền xe, số kiện, phụ kiện)
        _photo_ok([(s, it)])
        how2, e, stx, share = _xe_go([(s, it)], 1, sh, user, request, [f'{s.no}-{it.i + 1}'], True)
        it.ext.update(e, how=how2, kien=max(1, int(sh.get('kien') or 1)), pk2=str(sh.get('pk') or '').strip()[:150], c6='ncc' if how2 == 'tay' else 'di', c6d=dd.isoformat())
        if share:
            it.ext['fx'] = num(fx + share[0])
    else:  # gửi ngay (như trước DV-10C6): tự mang → đã ở NCC, còn lại → đang chuyển đi
        it.ext.update(c6='ncc' if how == 'tay' else 'di', c6d=dd.isoformat())
    it.st, it.st_at = 'hang', timezone.now()
    it.save()
    _log(s, user, 'gui', (f'quyết định gửi {to} · chờ đóng gói' + (f' · kệ {it.ext["ke2"]}' if it.ext.get('ke2') else '')) if d.get('c6') == 'cg'
         else f'gửi {to} · ' + (stx if stx else f'{HOW[how]}{" " + xe if xe else ""}') + f' · ngày {dd:%d/%m}', it.i)
    return front(s, user)


def _work(s, it, cost):
    """Nơi gửi là đối tác thợ ngoài → một dòng sổ công (phải trả thợ, không HĐ)."""
    from sales.models import Work
    if it.ext.get('ref', '').startswith('x:'):
        c = f'{s.no}-{it.i + 1}'
        free_svc()  # dòng sổ công gắn dịch vụ "Công lắp / sửa (khác)"
        Work.objects.create(inv=None, ref=c, i=it.i, svc_id='dv-khac', name=f'Sửa ngoài {c} · {it.name}'[:200], q=1, src=it.kind, who=it.ext['ref'],
                            wty=cost if it.kind == 'bh' else 0, pay=cost)


def _cost_add(s, it, d, user, request):
    """DV-5C5 {cost}: Chủ / Người nhà ghi tiền hãng sau khi nhận về, một lần (đã vào sổ công có thể đã trả thợ, không sửa ở đây)."""
    if not user.mgr:
        raise ApiError('forbidden', 'Tiền hãng: Chủ / Người nhà', status_code=403)
    if not it.ext.get('back') or it.ext.get('cost'):
        raise ApiError('invalid', 'Món chưa nhận về hoặc đã ghi tiền hãng (tải lại)')
    ct, cost = _ct(d['ct']) if isinstance(d.get('ct'), list) else (None, dec(d.get('cost') or 0, 'cost'))  # DV-19 W2 tách công + vật tư
    if cost <= 0:
        raise ApiError('invalid', 'Gõ số tiền > 0', {'field': 'cost'})
    pt = _hang(s, it, cost, d.get('pay') or 'no', user, request, _bk(d))  # SN-1: kiểm nơi ghi trước khi vào sổ công
    _work(s, it, cost)
    it.ext = {**{k: v for k, v in it.ext.items() if k not in ('wait', 'ct')}, 'cost': num(cost), **({'ct': ct} if ct else {}), **({'pay': pt[0]} if pt else {}), **({'dc': pt[2]} if pt and pt[2] else {}),
              **({'bkn': _bk(d)[1]} if d.get('bkn') else {})}
    it.save(update_fields=['ext'])
    _log(s, user, 've', f'bổ sung tiền hãng / thợ {num(cost)}đ' + (pt[1] if pt else ''), it.i)
    audit(request, 'sc_cost', f'{s.no}-{it.i + 1}', None, {'cost': num(cost)})
    return front(s, user)


def _bk(d):
    """SN-1 ngày bảng kê NCC (mặc định hôm nay, không sau hôm nay) + số phiếu NCC."""
    try:
        bd = date.fromisoformat(str(d.get('bkd'))) if d.get('bkd') else timezone.localdate()
    except ValueError:
        raise ApiError('invalid', 'Ngày bảng kê không đúng', {'field': 'bkd'}) from None
    if bd > timezone.localdate():
        raise ApiError('invalid', 'Ngày bảng kê sau hôm nay', {'field': 'bkd'})
    return bd, str(d.get('bkn') or '').strip()[:40]


def _hang(s, it, cost, how, user, request, bk=None, why='Tiền hãng'):
    """LT-1C4 + SN-1: tiền hãng (cost ≠ 0, âm = giảm khi sửa) → no ghi nợ NCC (phiếu DC, ngày bảng kê) · tm / ck đã trả (phiếu chi Sổ quỹ).
    Thợ ngoài (x:) đi sổ công (_work). Nơi gửi chưa là NCC: chỉ tm / ck (ghi tên nơi gửi) — không còn tiền hãng ngoài sổ (lỗi L1).
    Trả (how, chữ nhật ký, số phiếu DC | None)."""
    ref = it.ext.get('ref', '')
    if not cost or ref.startswith('x:'):
        return None
    from purchase.models import Supplier
    sp = Supplier.objects.select_for_update().filter(pk=ref[2:]).first() if ref.startswith('s:') else None
    bd, bn = bk or (timezone.localdate(), '')
    c, how = f'{s.no}-{it.i + 1}', how if how in ('tm', 'ck', 'no') else ''
    if not how:
        raise ApiError('invalid', 'Chọn ghi tiền hãng vào: nợ NCC / đã trả tiền mặt / đã chuyển khoản', {'field': 'pay'})
    if how != 'no':
        from cash.services import post as cash
        cash(c, 'ncc', 'tm' if how == 'tm' else 'nh', -cost, why + ' sửa chữa', user, sp.name if sp else it.ext.get('to', ''), it.name + (f' · phiếu NCC {bn}' if bn else ''))
        return how, f' · {"đã trả" if cost > 0 else "nhận lại"} {"tiền mặt" if how == "tm" else "chuyển khoản"}', None
    if not sp:
        raise ApiError('invalid', f'"{it.ext.get("to", "")}" chưa là NCC: bấm Tạo NCC để ghi nợ, hoặc chọn Đã trả tiền mặt / chuyển khoản', {'field': 'pay'})
    from purchase.services import _adj
    a = _adj(sp, cost, bd.isoformat(), f'{why} {c} · {it.name}' + (f' · phiếu NCC {bn}' if bn else ''), None, user, request, ok=user)
    return how, f' · ghi nợ NCC {sp.name} ({a.no}{", ngày " + format(bd, "%d/%m") if bd != timezone.localdate() else ""})', a.no


def _cost_fix(s, it, d, user, request):
    """SN-1 W4 {cost (đúng là), why, pay (món chưa vào sổ)}: sửa tiền hãng đã ghi → phiếu chênh (DC / phiếu thu chi), không sửa phiếu cũ."""
    old = Decimal(str(it.ext.get('cost') or 0))
    if not it.ext.get('back') or old <= 0:
        raise ApiError('invalid', 'Món chưa ghi tiền hãng (dùng Ghi tiền hãng)')
    if it.ext.get('ref', '').startswith('x:'):
        raise ApiError('invalid', 'Thợ ngoài: sửa ở sổ công')
    why = str(d.get('why') or '').strip()[:150]
    if not why:
        raise ApiError('invalid', 'Ghi lý do sửa', {'field': 'why'})
    ct, new = _ct(d['ct']) if isinstance(d.get('ct'), list) else (None, dec(d.get('cost') or 0, 'cost'))  # DV-19 W2 tách lại công + vật tư
    if new < 0 or new == old:
        raise ApiError('invalid', 'Tổng vốn không đổi: tách lại công / vật tư ở nút Giá khách' if ct else 'Gõ số tiền đúng (khác số đang ghi, ≥ 0)', {'field': 'cost'})
    booked = 'pay' in it.ext  # món trước SN-1 nơi gửi chưa là NCC: tiền chưa vào sổ nào → ghi cả số mới
    amt = new - old if booked else new
    pt = _hang(s, it, amt, it.ext['pay'] if booked else d.get('pay'), user, request, _bk(d), 'Sửa tiền hãng' if booked else 'Tiền hãng') if amt else None
    cl = [*it.ext.get('cl', []), {'a': num(old), 'b': num(new), 'why': why, 'by': user.name, 'at': timezone.localdate().isoformat(), **({'dc': pt[2]} if pt and pt[2] else {})}]
    it.ext = {**{k: v for k, v in it.ext.items() if k != 'ct'}, 'cost': num(new), 'cl': cl, **({'ct': ct} if ct else {}), **({'pay': pt[0]} if pt else {}), **({'dc': pt[2]} if pt and pt[2] and not booked else {})}
    it.save(update_fields=['ext'])
    _log(s, user, 've', f'sửa tiền hãng {num(old)}đ → {num(new)}đ · {why}' + (pt[1] if pt else ''), it.i)
    audit(request, 'sc_cost2', f'{s.no}-{it.i + 1}', {'cost': num(old)}, {'cost': num(new), 'why': why})
    return front(s, user)


def _ncc_doi(s, it, d, user, request):
    """SN-1 W5 {kq moi | tru | khong, amt, sid, why}: NCC xử lý món cũ đổi BH (đã gửi trả). moi = NCC gửi hàng mới → phiếu XB nhập lại kho
    (vốn hiện tại, không tạo nợ, không đổi vốn) · tru = NCC trừ tiền → giảm nợ NCC · khong = NCC không nhận (giữ chi phí BH, lý do)."""
    from purchase.models import Supplier
    from stock.services import _cost, _var
    dd = it.doi or {}
    if dd.get('old') != 'ncc' or not dd.get('ncc') or dd.get('kq'):
        raise ApiError('invalid', 'Món cũ chưa gửi trả NCC hoặc đã ghi kết quả (tải lại)')
    k, c = d.get('kq'), f'{s.no}-{it.i + 1}'
    if k == 'moi':
        p = Product.objects.prefetch_related('vars').filter(pk=dd.get('pid')).first()
        if not p:
            raise ApiError('invalid', 'Không còn hàng đã đổi')
        vid = dd.get('vid') or ''
        need, cost = Decimal(str(dd.get('q') or 1)) * unit_need(p, vid, p.sale_unit), _cost(p, vid)
        doc = StockDoc.objects.create(no=next_no('XB', StockDoc), kind='xb', why=f'NCC gửi hàng mới (đổi BH {c})', by=user)
        StockMove(doc=doc, product=p, variant=_var(p, vid), qty=need, cost=cost).save()
        kq, txt = {'k': 'moi', 'doc': doc.no}, f'NCC gửi hàng mới · nhập kho {p.name}{" " + vid if vid else ""} × {dd.get("q") or 1} · phiếu {doc.no} (không tạo nợ)'
    elif k == 'tru':
        amt = dec(d.get('amt') or 0, 'amt')
        if amt <= 0:
            raise ApiError('invalid', 'Gõ số tiền NCC trừ', {'field': 'amt'})
        sp = Supplier.objects.select_for_update().filter(pk=d.get('sid') or (it.ng or {}).get('sid'), arch=False).first()
        if not sp:
            raise ApiError('invalid', 'Chọn NCC', {'field': 'sid'})
        from purchase.services import _adj
        a = _adj(sp, -amt, timezone.localdate().isoformat(), f'NCC trừ tiền món đổi BH {c} · {it.name}', None, user, request, ok=user)
        kq, txt = {'k': 'tru', 'amt': num(amt), 'dc': a.no, 'sid': sp.id}, f'NCC trừ tiền {num(amt)}đ · giảm nợ {sp.name} ({a.no})'
    elif k == 'khong':
        why = str(d.get('why') or '').strip()[:150]
        if not why:
            raise ApiError('invalid', 'Ghi lý do NCC không nhận', {'field': 'why'})
        kq, txt = {'k': 'khong', 'why': why}, f'NCC không nhận món cũ · {why} (giữ chi phí BH)'
    else:
        raise ApiError('invalid', 'Chọn NCC xử lý thế nào', {'field': 'kq'})
    it.doi = {**dd, 'kq': {**kq, 'at': timezone.localdate().isoformat(), 'by': user.name}}
    it.save(update_fields=['doi'])
    _log(s, user, 'doi', txt, it.i)
    audit(request, 'sc_nccd', c, None, it.doi['kq'])
    return front(s, user)


def doi_cho():
    """SN-1: món cũ đổi BH (vào Hàng chờ trả NCC) chưa ghi NCC xử lý."""
    its = ScItem.objects.filter(doi__old='ncc').select_related('sc')
    return [{'pid': it.doi.get('pid'), 'vid': it.doi.get('vid') or None, 'c': f'{it.sc.no}-{it.i + 1}'} for it in its if not it.doi.get('kq')]


def doi_cost(it):
    """SN-1: chi phí đổi BH sau khi NCC xử lý món cũ (gửi hàng mới → 0 · trừ tiền → trừ phần NCC trả)."""
    dd = it.doi or {}
    c, kq = Decimal(str(dd.get('cost') or 0)), dd.get('kq') or {}
    if kq.get('k') == 'moi':
        return Decimal(0)
    if kq.get('k') == 'tru':
        return max(Decimal(0), c - Decimal(str(kq.get('amt') or 0)))
    return c


def ext_cost(invs):
    """Tiền hãng / thợ ngoài (ext.cost) của món sửa đã trả bằng HĐ → vốn thêm của dòng công món đó ("Sửa SC…-n ·"; không có: dòng dịch vụ đầu, rồi dòng đầu).
    Lãi HĐ (Lịch sử HĐ) và R1 trừ phần này (người dùng 2026-12-06: trước đây cả tiền công tính là lãi).
    DV-19: vật tư NCC lên dòng riêng ("Vật tư SC…-n · tên") → vốn dòng đó · tiền xe cửa hàng đã trả → dòng "Tiền xe gửi sửa ngoài SC…-n". {(inv.id, i): tiền}"""
    by, out = {inv.no: inv for inv in invs}, {}
    for it in ScItem.objects.exclude(inv='').select_related('sc'):  # ponytail: quét mọi món đã trả (ít), lọc HĐ ở đây thay vì IN hàng nghìn số HĐ
        if it.inv not in by:
            continue
        inv, c = by[it.inv], f'{it.sc.no}-{it.i + 1}'
        ls = list(inv.lines.all())
        ns, used = [(ln.note or '') + ' ' for ln in ls], set()

        def at(tag, dflt):
            k = next((k for k, n in enumerate(ns) if k not in used and n.startswith(tag)), None)
            if k is None:
                return dflt
            used.add(k)
            return k
        base = next((k for k, n in enumerate(ns) if n.startswith(f'Sửa {c} ')), next((k for k, ln in enumerate(ls) if ln.product.svc), 0))
        sep = not bgk(it)
        for x in ct_of(it):
            v = Decimal(str(x['v']))
            if v > 0:
                k = at(f'Vật tư {c} · {x["n"]} ', base) if sep and x['t'] == 'v' else base
                out[(inv.id, k)] = out.get((inv.id, k), Decimal(0)) + v
        if (xv := xe_von(it)) > 0:
            k = at(f'Tiền xe gửi sửa ngoài {c} ', base)
            out[(inv.id, k)] = out.get((inv.id, k), Decimal(0)) + xv
    return out


def _ncc_link(s, it, d, user):
    """LT-1C4 "Tạo NCC": nơi gửi gõ tên mới → gắn NCC vừa tạo (lần sau / tiền hãng ghi vào công nợ NCC). Chủ / Người nhà."""
    from purchase.models import Supplier
    if not user.mgr:
        raise ApiError('forbidden', 'Tạo NCC: Chủ / Người nhà', status_code=403)
    sp = Supplier.objects.filter(pk=d.get('sid'), arch=False).first()
    if not sp or it.ext.get('ref') or not it.ext.get('to'):
        raise ApiError('invalid', 'Món đã gắn nơi gửi có hồ sơ hoặc NCC không có (tải lại)')
    it.ext = {**it.ext, 'ref': f's:{sp.id}', 'to': sp.name}
    it.save(update_fields=['ext'])
    _log(s, user, 'gui', f'gắn NCC {sp.name} cho nơi gửi', it.i)
    return front(s, user)


def _ve(s, it, d, user, request=None):
    """{kq sua | doi | kh, cost, scan}: bắt đối chiếu tem (q = đã quét / lý do gõ tay). Tiền hãng / thợ: Chủ / Người nhà ghi;
    nhân viên nhận về thì wait = chờ Chủ / Người nhà bổ sung (DV-5C5)."""
    kq, sc = d.get('kq'), str(d.get('scan') or '').strip()
    if kq not in ('sua', 'doi', 'kh'):
        raise ApiError('invalid', 'Chọn kết quả: đã sửa / hãng đổi mới / không sửa được', {'field': 'kq'})
    if not sc:
        raise ApiError('invalid', 'Quét tem trên hàng nhận về (hoặc gõ tay + lý do)', {'field': 'scan'})
    ck = d.get('ck')  # SN-1: khong = NCC sửa miễn · co = có tiền (bắt buộc nơi ghi) · cb = chưa biết (nhắc) · thiếu = máy khách cũ
    ct, cost = _ct(d['ct']) if user.mgr and ck not in ('khong', 'cb') and isinstance(d.get('ct'), list) else (None, dec(d.get('cost') or 0, 'cost') if user.mgr and ck not in ('khong', 'cb') else Decimal(0))
    if ck == 'co' and cost <= 0:
        raise ApiError('invalid', 'Gõ tiền hãng > 0 (NCC sửa miễn: chọn Không)', {'field': 'cost'})
    pt = _hang(s, it, cost, d.get('pay') or ('no' if ck is None else ''), user, request, _bk(d) if cost else None)
    if cost:
        _work(s, it, cost)
    kn = {'sua': 'đã sửa', 'doi': 'hãng đổi mới', 'kh': 'không sửa được'}[kq]
    xp, xk = it.xp or {}, None  # BH-5: phí xe đặt sẵn khách trả theo kết quả (đổi → d, sửa / không sửa được → s), sửa / xoá được
    if xp:
        xk = dec(d['xk'] or 0, 'xk') if d.get('xk') is not None else Decimal(str(xp.get('d' if kq == 'doi' else 's') or 0))
    v2, sh, stx, share = it.ext.get('v') == 2, d.get('ship'), '', {}
    if isinstance(sh, dict) and it.ext.get('c6') not in ('ve', None) and not it.ext.get('back'):  # SN-1 W3: nhận về gộp chiều về (cách nhận, nhà xe, tiền xe về)
        how2, e, stx, share = _xe_go([(s, it)], 2, sh, user, request, [f'{s.no}-{it.i + 1}'], v2)
        it.ext.update(e)
    if v2:  # SN-1: phí xe thu khách một số (máy khách điền sẵn fx + phí BH-5 theo kết quả, sửa được)
        fx = (dec(d['fx'] or 0, 'fx') if d.get('fx') is not None else Decimal(str(it.ext.get('fx') or 0))
              + (dec(d['xk'] or 0, 'xk') if d.get('xk') is not None else Decimal(str(xp.get('d' if kq == 'doi' else 's') or 0)) if xp else 0))  # máy khách cũ gửi xk
        if fx < 0:
            raise ApiError('invalid', 'Phí xe thu khách ≥ 0', {'field': 'fx'})
        fx += share.get(0, 0)
        xk = None
    it.ext = {**it.ext, 'back': timezone.localdate().isoformat(), 'kq': kq, **({'xk': num(xk)} if xp and not v2 else {}), **({'fx': num(fx)} if v2 else {}),
              **({'cost': num(cost), **({'ct': ct} if ct else {})} if cost else {'cost': 0} if ck == 'khong' else {'wait': True}),
              **({'pay': pt[0]} if pt else {}), **({'dc': pt[2]} if pt and pt[2] else {}), **({'bkn': _bk(d)[1]} if cost and d.get('bkn') else {})}
    if it.st == 'hang':
        it.st = 'kh' if kq == 'kh' else 'xong'
    elif it.st in ('kiem', 'bg'):  # DV-10: chờ báo giá mà nhận về (không sửa / khách không chờ) → không sửa được
        it.st = 'kh'
    it.st_at = timezone.now()
    it.save()
    _log(s, user, 've', f'nhận về từ {it.ext["to"]} · {kn}' + (f' · {stx}' if stx else '') + f' · đối chiếu {"quét tem" if sc == "q" else "gõ tay: " + sc[:80]}'
         + (f' · tiền hãng / thợ {num(cost)}đ' if cost else ' · NCC sửa miễn' if ck == 'khong' else '') + (f' · phí xe khách trả {num(xk)}đ' if xk else '')
         + (f' · phí xe thu khách {it.ext["fx"]:,}đ'.replace(',', '.') if v2 and it.ext.get('fx') else '') + (pt[1] if pt else ''), it.i)
    return front(s, user)


CALL = {'hen': 'Đã báo · khách hẹn lấy', 'ch': 'Đã báo · khách chưa hẹn ngày', 'kn': 'Không nghe máy / chưa liên lạc được', 'tn': 'Đã nhắn tin, chờ trả lời'}


def _goi(s, it, d, user):
    """DV-10C3 {kq, d (hẹn lấy, kq hen), nhac (ngày nhắc lại, kq khác), note}: mỗi lần báo khách một dòng, gọi nhiều lần vẫn giữ đủ.
    Đã báo (không phải "không nghe máy") lần đầu → goi (Việc cần làm thôi nhắc "chưa gọi")."""
    kq, note = d.get('kq') or 'ch', str(d.get('note') or '').strip()[:120]  # lệnh cũ (không kết quả) = đã báo, chưa hẹn
    if kq not in CALL:
        raise ApiError('invalid', 'Chọn kết quả báo khách', {'field': 'kq'})
    hd = _hen(d.get('d'), 'd') if kq == 'hen' else None
    if kq == 'hen' and not hd:
        raise ApiError('invalid', 'Chọn ngày khách hẹn lấy', {'field': 'd'})
    nh = _hen(d.get('nhac'), 'nhac') if kq != 'hen' else None
    if kq != 'hen' and not nh:
        nh = timezone.localdate() + timedelta(days={'ch': 3, 'kn': 1, 'tn': 2}[kq])
    it.calls = [*it.calls, {'kq': kq, **({'d': hd.isoformat()} if hd else {}), **({'nhac': nh.isoformat()} if nh else {}), 'note': note,
                            'by': user.name, 'at': timezone.now().isoformat()}]
    if kq != 'kn' and not it.goi:
        it.goi = timezone.now()
    it.save(update_fields=['calls', 'goi'])
    _log(s, user, 'goi', CALL[kq] + (f' {hd:%d/%m}' if hd else f' · nhắc {nh:%d/%m}') + (f' · {note}' if note else ''), it.i)
    return front(s, user)


def _nhen(v, sent):
    """GN-10 C4: ngày NCC hẹn trả (ISO, trống = không hẹn) · không trước ngày gửi."""
    if not v:
        return ''
    try:
        h = date.fromisoformat(str(v))
    except ValueError:
        raise ApiError('invalid', 'Ngày NCC hẹn trả không đúng', {'field': 'nhen'}) from None
    if sent and h < date.fromisoformat(sent):
        raise ApiError('invalid', 'NCC hẹn trả trước ngày gửi', {'field': 'nhen'})
    return h.isoformat()


def _ngoai(s, it, d, user, request=None):
    """DV-10C2 kiểm tra xong cần gửi ra ngoài {to, ref, how, xe, xeAmt, xeBy kh | ch, bao}: khách đồng ý gửi (đã báo tiền xe) → Đang ở ngoài · chờ báo giá.
    Tiền xe khách chịu: thu khi trả máy kể cả khi sau đó khách không sửa."""
    amt = dec(d.get('xeAmt') or 0, 'xeAmt')
    by = 'ch' if d.get('xeBy') == 'ch' else 'kh'
    bao = d.get('bao') if d.get('bao') in BAO else BAO[0]
    _gui(s, it, d, user, request)
    it.ext = {**it.ext, 'ph': 'gia', 'xeAmt': num(amt), 'xeBy': by, 'bao': bao, 'fx': it.ext.get('fx') if 'fx' in d else num(amt) if by == 'kh' else 0}  # SN-1: phí xe thu khách = tiền xe khách đồng ý (W1 gửi fx)
    it.save(update_fields=['ext'])
    _log(s, user, 'ngoai', f'khách đồng ý gửi ngoài ({bao}) · tiền xe {num(amt)}đ ' + ('khách chịu' if by == 'kh' else 'cửa hàng chịu'), it.i)
    return front(s, user)


def xe_due(it):
    """DV-10C2 tiền xe khách đã đồng ý chịu (thu khi trả máy) · DV-10C6 tiền xe đi / về chiều nào khách chịu."""
    e = it.ext or {}
    if e.get('v') == 2:  # SN-1: một con số
        return Decimal(str(e.get('fx') or 0))
    return Decimal(str(e.get('xk') or 0)) + (Decimal(str(e.get('xeAmt') or 0)) if e.get('xeBy') == 'kh' else Decimal(0)) + sum(
        (Decimal(str((e.get(k) or {}).get('a') or 0)) for k in ('xe1', 'xe2') if (e.get(k) or {}).get('by') == 'kh'), Decimal(0))


def bgk(it):
    """DV-19 Q3: món đã có báo giá khách có tiền → thu theo báo giá (bảng giá khách chỉ ghi vốn / lãi) · báo giá 0đ = chưa có giá: dùng bảng."""
    return bool((it.kind == 'sc' and (it.cong or it.lk)) or any(x.get('m') == 'tinh' for x in it.lk))


def ct_of(it):
    """DV-19 công + vật tư NCC [{t c | v, n, q, v vốn, k tính khách (thiếu = chưa gõ)}] · món chưa tách: một dòng công = tiền hãng. Bảo hành: tính khách mặc định 0."""
    e = it.ext or {}
    ls = e.get('ct') or ([{'t': 'c', 'n': 'Công NCC sửa', 'q': 1, 'v': e['cost']}] if (e.get('cost') or 0) > 0 else [])
    return [{**x, 'k': 0} if it.kind == 'bh' and x.get('k') is None else x for x in ls]


def gk_due(it):
    """DV-19: dòng công / vật tư ngoài phải lên HĐ khi trả (chưa gõ giá khách hoặc tính khách > 0) · món có báo giá khách: thu theo báo giá."""
    return [] if bgk(it) or not (it.ext or {}).get('back') else [x for x in ct_of(it) if x.get('k') is None or x['k'] > 0]


def xe_von(it):
    """DV-19 vốn tiền xe đi + về cửa hàng đã trả (NCC hoàn: không tính)."""
    e = it.ext or {}
    return sum((Decimal(str((e.get(k) or {}).get('a') or 0)) for k in ('xe1', 'xe2') if (e.get(k) or {}).get('by') in ('kh', 'ch')), Decimal(0))


def _ct(raw):
    """DV-19 bảng công + vật tư NCC → (dòng đã kiểm, tổng vốn = tiền hãng)."""
    if not 0 < len(raw) <= 30:
        raise ApiError('invalid', 'Bảng công + vật tư: 1–30 dòng', {'field': 'ct'})
    out = []
    for j, x in enumerate(raw):
        x = x if isinstance(x, dict) else {}
        t = 'c' if x.get('t') == 'c' else 'v'
        n = str(x.get('n') or '').strip()[:80] or ('Công NCC sửa' if t == 'c' else '')
        if not n:
            raise ApiError('invalid', f'Dòng {j + 1}: gõ tên vật tư', {'field': 'ct', 'row': j})
        q, v = dec(x.get('q') or 1, 'q', j), dec(x.get('v') or 0, 'v', j)
        k = None if x.get('k') in (None, '') else dec(x['k'], 'k', j)
        if q <= 0:
            raise ApiError('invalid', f'Dòng {j + 1}: số lượng > 0', {'field': 'ct', 'row': j})
        out.append({'t': t, 'n': n, 'q': num(q), 'v': num(v), **({'k': num(k)} if k is not None else {})})
    return out, sum((Decimal(str(x['v'])) for x in out), Decimal(0))


def _gk(s, it, d, user):
    """DV-19 W1 {ct, fx}: Chủ / Người nhà gõ giá tính khách (công + vật tư NCC, tiền xe) bất cứ lúc nào sau gửi tới khi trả.
    Tổng vốn công + vật tư phải bằng tiền hãng đã ghi (đổi vốn: Sửa tiền hãng, có phiếu chênh)."""
    e = it.ext or {}
    if not e.get('d') or it.st in SHUT:
        raise ApiError('invalid', 'Món chưa gửi ngoài hoặc đã trả (tải lại)')
    new = {}
    if isinstance(d.get('ct'), list):
        if bgk(it):
            raise ApiError('invalid', 'Món đã có báo giá khách: đổi giá thì sửa báo giá')
        cost = Decimal(str(e.get('cost') or 0))
        if not e.get('back') or cost <= 0:
            raise ApiError('invalid', 'Chưa ghi tiền hãng: bấm Ghi tiền hãng trước', {'field': 'ct'})
        ct, tot = _ct(d['ct'])
        if tot != cost:
            raise ApiError('invalid', f'Tổng vốn công + vật tư phải bằng tiền hãng {num(cost):,}đ (đổi tiền hãng: ⋯ Sửa tiền hãng)'.replace(',', '.'), {'field': 'ct'})
        new['ct'] = ct
    if d.get('fx') is not None and e.get('v') == 2:
        fx = dec(d['fx'] or 0, 'fx')
        new['fx'] = num(fx)
    if not new:
        raise ApiError('invalid', 'Không có gì để lưu')
    it.ext = {**e, **new}
    it.save(update_fields=['ext'])
    ls = ct_of(it)
    miss = sum(1 for x in ls if x.get('k') is None)
    _log(s, user, 'gk', 'giá khách: ' + ' · '.join(f'{x["n"]} {x["k"]:,}đ'.replace(',', '.') for x in ls if x.get('k') is not None)
         + (f' · tiền xe {it.ext["fx"]:,}đ'.replace(',', '.') if 'fx' in new else '') + (f' · còn {miss} dòng chưa gõ' if miss else ''), it.i)
    return front(s, user)


# ---------- DV-10C6 gửi NCC / hãng / thợ: chờ đóng gói → đã đóng gói → đang chuyển đi → ở NCC → đang chuyển về → nhận về (_ve) ----------
C6 = {'cg': 'Chờ đóng gói', 'dg': 'Đã đóng gói · chờ gửi', 'di': 'Đang chuyển đi', 'ncc': 'Ở NCC · chờ báo', 've': 'Đang chuyển về'}
C6_PRE = {'dg': ('cg',), 'di': ('dg', 'cg'), 'ncc': ('di', 'dg'), 've': ('ncc', 'di')}  # SN-1: gửi đi thẳng từ chờ đóng gói · đang chuyển về từ đang chuyển đi
XE_BY = {'kh': 'khách chịu', 'ch': 'cửa hàng chịu', 'ncc': 'NCC chịu'}


def _ship(d, k):
    """Một chiều gửi: {how, nx, nxp, mvd, xa, xby} → (how, dict ghi ext, chữ nhật ký). Nhà xe / bưu điện: cần mã vận đơn hoặc SĐT."""
    how = d.get('how') if d.get('how') in HOW else 'xe'
    nx, nxp, mvd = (str(d.get(f) or '').strip()[:n] for f, n in (('nx', 80), ('nxp', 20), ('mvd', 40)))
    if how != 'tay' and not mvd and not ph.digits(nxp):
        raise ApiError('invalid', 'Ghi mã vận đơn hoặc SĐT nhà xe', {'field': 'mvd'})
    a, by = dec(d.get('xa') or 0, 'xa') if how != 'tay' else Decimal(0), d.get('xby') if d.get('xby') in XE_BY else 'kh'
    sfx = '' if k == 1 else '2'
    e = {'how' + sfx: how, 'nx' + sfx: nx, 'nxp' + sfx: nxp, 'mvd' + sfx: mvd, f'xe{k}': {'a': num(a), 'by': by}}
    txt = f'{HOW[how]}{" " + nx if nx else ""}{" · mã " + mvd if mvd else ""}' + (f' · tiền xe {num(a)}đ {XE_BY[by]}' if a else '')
    return how, a, by, e, txt


def _photo_ok(pairs):
    from .models import ScPhoto
    for s, it in pairs:
        if not ScPhoto.objects.filter(sc=s, i=it.i, kind='tt', hid=False, gone__isnull=True).exists():
            raise ApiError('invalid', f'{s.no}-{it.i + 1}: chụp ít nhất 1 ảnh tình trạng trước khi gửi', {'field': 'photo'})


def _xe_go(pairs, k, d, user, request, codes, v2):
    """Một chiều gửi (k 1 đi · 2 về) cho một món / lô: {how, nx, nxp, mvd, xa, xby, xpay, nxs} → (how, ext chung, chữ nhật ký, phần phí xe khách chia theo món).
    SN-1: lưu nhà xe mới · món v2: cửa hàng trả trước → luôn phiếu chi, NCC hoàn → trừ nợ NCC, khách → fx · món cũ: chỉ phiếu chi khi cửa hàng chịu."""
    how, a, by, e, txt = _ship(d, k)
    sx, it0, today = '' if k == 1 else '2', pairs[0][1], timezone.localdate()
    txt = ('gửi đi ' if k == 1 else 'NCC gửi về ') + txt + ((' (tự mang tới NCC)' if k == 1 else ' (cửa hàng tự đi lấy)') if how == 'tay' else '')
    who, share = e.get('nx' + sx) or it0.ext.get('to', ''), {}
    if how != 'tay' and d.get('nxs') and e.get('nx' + sx):  # SN-1: lưu nhà xe mới (dùng chung Giao nhận)
        from sales.models import Driver
        if not Driver.objects.filter(name__iexact=e['nx' + sx], kind__in=('xe', 'nx'), arch=False).exists():
            Driver.objects.create(name=e['nx' + sx], phone=e.get('nxp' + sx) or '', kind='nx')
    from cash.services import post as cash
    if a and v2:
        cash(f'{codes[0]}-{ {"ch": "X", "kh": "K", "ncc": "N"}[by]}{k}', 'ncc', 'nh' if d.get('xpay') == 'ck' else 'tm', -a,
             'Tiền xe gửi sửa ngoài' + {'ch': '', 'kh': ' (khách trả lại)', 'ncc': ' (NCC hoàn)'}[by], user, who, ', '.join(codes))
        if by == 'ncc':
            from purchase.models import Supplier
            from purchase.services import _adj
            ref = it0.ext.get('ref', '')
            sp = Supplier.objects.select_for_update().filter(pk=ref[2:]).first() if ref.startswith('s:') else None
            if not sp:
                raise ApiError('invalid', 'NCC hoàn tiền xe: nơi gửi phải là NCC (Tạo NCC trước)', {'field': 'xby'})
            dc = _adj(sp, -a, today.isoformat(), f'NCC hoàn tiền xe {"đi" if k == 1 else "về"} {", ".join(codes)}' + (f' · mã {e["mvd" + sx]}' if e.get('mvd' + sx) else ''),
                      None, user, request, ok=user)
            txt += f' · trừ nợ {sp.name} ({dc.no})'
        if by == 'kh':
            n = len(pairs)
            q = (a / n).quantize(Decimal(1), rounding='ROUND_DOWN')
            share = {j: q + (a - q * n if j == 0 else 0) for j in range(n)}
    elif a and by == 'ch':
        cash(f'{codes[0]}-X{k}', 'ncc', 'tm', -a, 'Tiền xe gửi sửa ngoài', user, who, ', '.join(codes))
    return how, e, txt, share


@transaction.atomic
def c6(d, user, request):
    """POST {items: [{no, i}], to: dg | di | ncc | ve, …}: chuyển bước gửi NCC cho một món hoặc cả lô (chung mã vận đơn, cập nhật một lần).
    dg {kien, pk} cần ≥ 1 ảnh tình trạng · di / ve {how, nx, nxp, mvd, xa, xby} (tự mang / tự đi lấy: bỏ bước đang chuyển) · ncc {nnd, pn}.
    Tiền xe cả lô ghi ở món đầu; cửa hàng chịu → phiếu chi Sổ quỹ."""
    to, refs = d.get('to'), d.get('items') or []
    if not user.mgr and to != 'dg':  # NV-5 Q4 · GN-1: nhân viên chỉ được Đã đóng gói
        raise ApiError('forbidden', 'Gửi / nhận ngoài: Chủ / Người nhà làm', status_code=403)
    if to not in C6_PRE or not refs:
        raise ApiError('invalid', 'Thao tác không hợp lệ')
    pairs = []
    for r in refs:
        s = Sc.objects.select_for_update().filter(no=r.get('no')).first()
        it = s and s.items.filter(i=int(r.get('i') or 0)).first()
        if not it or it.st != 'hang' or it.ext.get('c6') not in C6_PRE[to]:
            raise ApiError('invalid', f'{r.get("no")}-{int(r.get("i") or 0) + 1}: không ở bước trước của "{C6.get(to, to)}" (tải lại)')
        pairs.append((s, it))
    tos = {it.ext.get('to') for _, it in pairs}
    if len(tos) > 1:
        raise ApiError('invalid', 'Gửi theo lô: các món phải cùng nơi gửi')
    codes = [f'{s.no}-{it.i + 1}' for s, it in pairs]
    lo = codes if len(codes) > 1 else []
    v2 = {it.ext.get('v') == 2 for _, it in pairs}
    if len(v2) > 1:
        raise ApiError('invalid', 'Lô có món gửi trước khi đổi cách tính tiền xe: gửi riêng món đó')
    v2, share = v2.pop(), {}
    today = timezone.localdate()
    if to == 'dg':
        kien = int(d.get('kien') or 1)
        _photo_ok(pairs)
        kien, pk = max(1, kien), str(d.get('pk') or '').strip()[:150]
        e, txt = {'kien': kien, 'pk2': pk}, f'đã đóng gói · {kien} kiện' + (f' · kèm {pk}' if pk else '')
        nxt = 'dg'
    elif to in ('di', 've'):
        k = 1 if to == 'di' else 2
        if to == 'di' and any(it.ext.get('c6') == 'cg' for _, it in pairs):  # SN-1 W2: gửi đi gộp đóng gói (ảnh bắt buộc)
            _photo_ok(pairs)
        how, e, txt, share = _xe_go(pairs, k, d, user, request, codes, v2)
        if to == 'di' and any(it.ext.get('c6') == 'cg' for _, it in pairs):
            e.update(kien=max(1, int(d.get('kien') or 1)), pk2=str(d.get('pk') or '').strip()[:150])
        nxt = to if how != 'tay' else ('ncc' if to == 'di' else 've')
    else:
        try:
            nnd = date.fromisoformat(str(d.get('nnd'))) if d.get('nnd') else today
        except ValueError:
            raise ApiError('invalid', 'Ngày NCC nhận không đúng', {'field': 'nnd'}) from None
        if nnd > today:
            raise ApiError('invalid', 'Ngày NCC nhận sau hôm nay', {'field': 'nnd'})
        pn = str(d.get('pn') or '').strip()[:40]
        e, txt, nxt = {'nnd': nnd.isoformat(), 'pn': pn}, f'NCC đã nhận {nnd:%d/%m}' + (f' · phiếu NCC {pn}' if pn else ''), 'ncc'
    for j, (s, it) in enumerate(pairs):
        ee = dict(e)
        if j and to in ('di', 've'):  # lô: tiền xe ghi ở món đầu
            ee[f'xe{1 if to == "di" else 2}'] = {'a': 0, 'by': ee[f'xe{1 if to == "di" else 2}']['by']}
        if share:  # SN-1: phần khách chịu chia theo món (dư đồng dồn món đầu)
            ee['fx'] = num(Decimal(str(it.ext.get('fx') or 0)) + share[j])
        it.ext = {**it.ext, **ee, 'c6': nxt, 'c6d': today.isoformat(), **({'lo': lo} if lo else {})}
        it.save(update_fields=['ext'])
        _log(s, user, 'c6', txt + (f' · cả lô {len(codes)} món' if lo else ''), it.i)
    audit(request, 'sc_c6', ','.join(codes), None, {'to': to, 'lo': len(codes)})
    out, seen = [], set()
    for s, _ in pairs:
        if s.no not in seen:
            seen.add(s.no)
            out.append(front(s, user))
    return {'scs': out}


def _lk_save(lk, user):
    """DV-10C5 Chủ tick "Lưu vào danh mục": linh kiện mua ngoài → hàng mới (nhóm Chưa phân loại, tồn 0);
    dòng báo giá lần này vẫn là mua ngoài (không trừ tồn)."""
    from catalog.services import KHAC, cat_tree
    cat_tree()
    for x in lk:
        if x.pop('sv', None) and not x.get('saved'):
            no = next_no('LK')
            von = Decimal(str(x['von'])) if x.get('von') is not None else None
            Product.objects.create(id=no.lower(), code=no, name=x['name'], cat_id=KHAC, units=[{'n': x['unit'], 'f': 1}], sale_unit=x['unit'],
                                   buy_unit=x['unit'], base=Decimal(str(x['gia'])), cost_mode='cd', cost_fix=von, by=user.name)
            x['saved'] = no


# ---------- DV-C2 đổi mới (món Bảo hành) ----------
@transaction.atomic
def doi(no, d, user, request):
    """POST {i, pid, vid, q, old ncc | huy, appr}: Chủ / Người nhà (nhân viên cần mã duyệt PIN). Xuất kho phiếu XB "Đổi bảo hành" (vốn lúc xuất =
    chi phí BH), món cũ khách gửi (không tính tồn) ghi Hàng chờ trả NCC hoặc huỷ, BH món mới tính tiếp hạn HĐ cũ."""
    from stock.services import _cost, _item, _var
    from catalog.models import StockDoc, StockMove
    from catalog.services import unit_need
    s = Sc.objects.select_for_update().filter(no=no).first()
    it = s and s.items.filter(i=int(d.get('i') or 0)).first()
    if not it or it.kind != 'bh' or it.st != 'kiem':
        raise ApiError('invalid', 'Đổi mới: món Bảo hành ở bước Kiểm tra (tải lại)')
    by = use_appr(d.get('appr'), user, f'Đổi mới bảo hành {s.no}-{it.i + 1}', perm='doi_bh')
    p = Product.objects.prefetch_related('vars').filter(pk=d.get('pid') or it.product_id).first()
    if not p or p.svc:
        raise ApiError('invalid', 'Chọn hàng thay', {'field': 'pid'})
    vid = str((d.get('vid') if 'pid' in d else it.vid) or '') if p.attrs is not None else ''
    _item(p, vid)
    q = dec(d.get('q') or 1, 'q')
    if q <= 0:
        raise ApiError('invalid', 'Số lượng phải > 0', {'field': 'q'})
    need, cost = q * unit_need(p, vid, p.sale_unit), _cost(p, vid)
    old = 'huy' if d.get('old') == 'huy' else 'ncc'
    end = None
    if it.hd:
        inv = Invoice.objects.filter(no=it.hd).first()
        ls = list(inv.lines.select_related('product').order_by('id')) if inv else []
        if it.hdi is not None and it.hdi < len(ls):
            end = _war(ls[it.hdi], inv, {c.id: c for c in Category.objects.all()})[1]
    c = f'{s.no}-{it.i + 1}'
    doc = StockDoc.objects.create(no=next_no('XB', StockDoc), kind='xb', why=f'Đổi bảo hành {c}' + (f' · HĐ {it.hd}' if it.hd else ''), by=user)
    StockMove(doc=doc, product=p, variant=_var(p, vid), qty=-need, cost=cost).save()
    it.doi = {'pid': p.id, 'vid': vid or None, 'q': num(q), 'doc': doc.no, 'cost': num((cost or 0) * need), 'old': old,
              'end': end.isoformat() if end else None}
    it.st, it.st_at = 'xong', timezone.now()
    it.save()
    _log(s, user, 'doi', f'đổi mới: {p.name}{" " + vid if vid else ""} × {num(q)} · phiếu {doc.no} · món cũ '
         + ('vào Hàng chờ trả NCC' if old == 'ncc' else 'huỷ') + (f' · BH tính tiếp đến {end:%d/%m/%Y}' if end else '')
         + ('' if by == user else f' · {by.name} duyệt PIN'), it.i)
    audit(request, 'sc_doi', c, None, {'doc': doc.no, 'pid': p.id, 'vid': vid, 'q': num(q), 'old': old, 'ap': by.name})
    return front(s, user)


# ---------- DV-C2 nhật ký liên hệ + khách bỏ ----------
LH = {'goi': 'Gọi', 'zalo': 'Zalo', 'sms': 'SMS'}
LR = {'kbm': 'Không bắt máy', 'hen': 'Hẹn lấy', 'bo': 'Khách xác nhận bỏ'}


def lh(no, d, user):
    """POST {how, phone, r, note}: mọi vai trò, chỉ ghi thêm (ScLog). r = bo → ev lhbo (căn cứ khách bỏ)."""
    s = Sc.objects.filter(no=no).first()
    if not s:
        raise ApiError('invalid', 'Không có phiếu')
    how, r, note = d.get('how'), d.get('r'), str(d.get('note') or '').strip()[:150]
    if how not in LH or r not in LR:
        raise ApiError('invalid', 'Chọn cách liên hệ + kết quả', {'field': 'r'})
    phone = str(d.get('phone') or '').strip()[:20] or s.walk.get('phone', '')
    _log(s, user, 'lhbo' if r == 'bo' else 'lh', f'{LH[how]} {phone} · {LR[r]}' + (f' · “{note}”' if note else ''))
    return front(s, user)


def sdt(no, d, user, request):
    """DV-15 POST {phone, phones}: mọi vai trò sửa SĐT phiếu đã lập; nhật ký "SĐT: … → …"."""
    with transaction.atomic():
        s = Sc.objects.select_for_update().filter(no=no).first()
        if not s:
            raise ApiError('invalid', 'Không có phiếu')
        phone = str(d.get('phone') or '').strip()[:20]
        if not ph.digits(phone):
            raise ApiError('invalid', 'Nhập SĐT chính', {'field': 'phone'})
        phs, old = _phs(d.get('phones'), phone), ' · '.join(tels(s))
        w = {**s.walk, 'phone': phone, 'phones': phs}
        if not phs:
            w.pop('phones')
        s.walk = w
        s.save(update_fields=['walk'])
        new = ' · '.join(tels(s))
        if new != old:
            _log(s, user, 'sdt', f'SĐT: {old or "—"} → {new}')
            audit(request, 'sc_sdt', s.no, {'tel': old}, {'tel': new})
    return front(s, user)


def hold_end(it, rule):
    """Ngày hết hạn giữ hàng: báo xong (st_at lúc chuyển chờ trả) + thông báo cuối + được xử lý sau (theo số khách ký)."""
    r = list(rule or svc_print()['rule'])
    return timezone.localdate(it.st_at) + timedelta(days=int(r[1]) + int(r[2]))


@transaction.atomic
def bo(no, d, user, request):
    """POST {i, appr}: món chờ trả → Khách bỏ · chờ xử lý. Căn cứ (máy chủ kiểm): quá hạn giữ hàng hoặc có liên hệ "Khách xác nhận bỏ"; luôn PIN Chủ."""
    s = Sc.objects.select_for_update().filter(no=no).first()
    it = s and s.items.filter(i=int(d.get('i') or 0)).first()
    if not it or it.st not in DONE:
        raise ApiError('invalid', 'Khách bỏ: món đã xong / chờ trả (tải lại)')
    cf = s.logs.filter(ev='lhbo').order_by('-id').first()
    late = timezone.localdate() > hold_end(it, s.rule)
    if not cf and not late:
        raise ApiError('invalid', 'Chưa có căn cứ: chưa quá hạn giữ hàng và chưa có lần liên hệ "Khách xác nhận bỏ"')
    by = use_appr(d.get('appr'), user, f'Khách bỏ {s.no}-{it.i + 1}', chu=True, force=True)
    why = (f'liên hệ {timezone.localtime(cf.at):%d/%m} {cf.txt}' if cf else f'quá hạn giữ hàng ({hold_end(it, s.rule):%d/%m/%Y})')[:200]
    it.bo, it.st, it.st_at = {'why': why, 'by': by.name, 'd': timezone.localdate().isoformat()}, 'bo', timezone.now()
    it.save()
    _log(s, user, 'bo', f'khách bỏ hàng · căn cứ: {why} · {by.name} duyệt PIN', it.i)
    audit(request, 'sc_bo', f'{s.no}-{it.i + 1}', None, {'why': why, 'ap': by.name})
    return front(s, user)


@transaction.atomic
def xu_ly(no, d, user, request):
    """POST {i, x kho | huy, name, cat, price}: Chủ. kho = tạo mã hàng mới (cái, vốn cố định 0, giá Chủ gõ; 0 = giữ làm linh kiện) + phiếu KB
    "Thu hồi hàng khách bỏ" +1 vốn 0 · huy = chỉ ghi nhật ký. Ngày xử lý = mốc hạn xoá ảnh (photo.start)."""
    from catalog.models import StockDoc, StockMove
    from catalog.services import save_product
    if user.role != 'chu':
        raise ApiError('forbidden', 'Xử lý hàng khách bỏ: Chủ', status_code=403)
    s = Sc.objects.select_for_update().filter(no=no).first()
    it = s and s.items.filter(i=int(d.get('i') or 0)).first()
    if not it or it.st != 'bo':
        raise ApiError('invalid', 'Món không ở bước Khách bỏ · chờ xử lý (tải lại)')
    c, x = f'{s.no}-{it.i + 1}', d.get('x')
    if x == 'kho':
        name = str(d.get('name') or '').strip()[:160]
        if not name:
            raise ApiError('invalid', 'Gõ tên mã hàng mới', {'field': 'name'})
        code = next_no('TH')
        p = save_product({'code': code, 'name': name, 'cat': d.get('cat'), 'units': [{'n': 'cái', 'f': 1}], 'saleUnit': 'cái', 'buyUnit': 'cái',
                          'base': d.get('price') or 0, 'costMode': 'cd', 'costFix': 0, 'warranty': 'Không', 'spec': f'thu hồi {c}'},
                         user, request, create=True, src='Thu hồi khách bỏ')
        doc = StockDoc.objects.create(no=next_no('KB', StockDoc), kind='kb', why=f'Thu hồi hàng khách bỏ {c}', by=user)
        StockMove(doc=doc, product=p, qty=1, cost=0).save()
        it.bo = {**it.bo, 'x': 'kho', 'pid': p.id, 'code': code, 'doc': doc.no}
        txt = f'nhập kho: mã {code} "{name}" · giá {num(p.base)}đ · phiếu {doc.no} (vốn 0)'
    elif x == 'huy':
        it.bo, txt = {**it.bo, 'x': 'huy'}, 'huỷ hàng khách bỏ (không vào kho)'
    else:
        raise ApiError('invalid', 'Chọn Nhập kho hoặc Huỷ', {'field': 'x'})
    it.st, it.st_at = x, timezone.now()
    it.save()
    _log(s, user, 'xl', txt, it.i)
    audit(request, 'sc_xl', c, None, it.bo)
    return front(s, user)


# ---------- DV-C2 kiểm kệ ----------
def _shelf():
    """Món khách gửi đang ở tiệm (chưa đóng, không ở hãng), xếp theo kệ."""
    its = [x for x in ScItem.objects.exclude(st__in=SHUT).select_related('sc') if x.st != 'hang' or x.ext.get('c6') in ('cg', 'dg')]  # GN-1: chờ đóng gói / chờ gửi còn ở tiệm
    for x in its:
        x.ke = (x.ext.get('ke2') or x.ke) if x.st == 'hang' else x.ke  # kệ chờ gửi (chỉ đọc, không lưu)
    return sorted(its, key=lambda x: (x.ke or '~', x.sc.no, x.i))


def kiem_get():
    from catalog.models import Setting
    r = Setting.objects.filter(key='scKiem').first()
    return {'items': [{'c': f'{x.sc.no}-{x.i + 1}', 'name': x.name, 'ke': x.ke, 'st': x.st} for x in _shelf()], 'last': r.value if r else None}


@transaction.atomic
def kiem_set(d, user, request):
    """POST {seen: [mã món]}: món không thấy → nhật ký phiếu + Việc cần làm của Chủ cho tới lần kiểm sau thấy lại."""
    from catalog.models import Setting
    seen = {str(x).strip().upper() for x in d.get('seen') or []}
    its = _shelf()
    miss = [x for x in its if f'{x.sc.no}-{x.i + 1}' not in seen]
    for x in miss:
        _log(x.sc, user, 'kk', 'kiểm kệ: không thấy' + (f' (kệ {x.ke})' if x.ke else ''), x.i)
    v = {'at': timezone.now().isoformat(), 'by': user.name, 'n': len(its), 'ok': len(its) - len(miss),
         'miss': [{'c': f'{x.sc.no}-{x.i + 1}', 'name': x.name, 'ke': x.ke} for x in miss]}
    Setting.objects.update_or_create(key='scKiem', defaults={'value': v})
    audit(request, 'sc_kiem', '', None, {'n': v['n'], 'miss': [m['c'] for m in v['miss']]})
    return kiem_get()
