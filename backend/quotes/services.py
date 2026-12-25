"""Nghiệp vụ báo giá · đơn đặt (bước 7c, người dùng "đồng ý V1–V7"). Vào / ra theo dạng frontend lib/docs.ts (Doc).
V1: máy chủ giữ phần tiền và hàng — cọc (sổ Dep), đợt giao, SL đã giao, SL chốt chỉ đổi qua thao tác có kiểm; tổng tiền tính lại ở đây.
V2: dòng dưới giá sàn cần mã duyệt (nhân viên ngoài); dòng đã duyệt ghi ok → lập bill từ phiếu còn hạn đúng giá đó không hỏi lại.
V3: huỷ / chốt thiếu còn cọc: hoàn cọc hoặc chuyển thành tiền trả trước của khách; nhân viên ngoài cần mã duyệt.
V4: giữ hàng không trừ tồn: "giữ chỗ" = phần chưa giao của đơn đang mở có giữ hàng; thiếu tồn → tự vào Cần mua.
ponytail: phiếu lưu nguyên khối JSON (vài nghìn phiếu); tách bảng dòng khi cần báo cáo theo dòng phiếu."""
import copy
from collections import Counter
from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Q, Sum
from django.utils import timezone

from catalog import combo
from catalog.models import Product
from catalog.services import GO, KHAC, cat_tree, dec, num, setting, stock_map, to_front, unit_need, unit_of
from core.auth import floor_ok, lv_key, use_appr
from core.errors import ApiError
from cash.services import acc_of
from cash.services import post as cash
from core.models import audit, next_no
from purchase.services import board, put_board
from sales.models import Customer, CustMove, Invoice
from sales.services import Z, _floor, r0, tam_cid

from .models import Dep, Doc

VALID_DAYS = 7  # = data/docs.ts quoteRules.validDays
OPEN = ('Nháp', 'Chưa gửi', 'Đã gửi', 'Đang giữ', 'Giao một phần')
DEPT = {'hoan': 'hoàn cọc', 'tt': 'cọc chuyển thành tiền trả trước', 'mat': 'khách mất cọc, tiệm giữ'}  # V3
OFFK = {'madeOff', 'expOff', 'closedOff', 'callOff', 'off', 'last'}
RECV = {'pickup': 'Khách tới lấy', 'ship': 'Giao tận nơi', 'proxy': 'Người khác lấy hộ', 'bus': 'Gửi xe / chành'}
SHIP = ('name', 'phone', 'addr', 'fee', 'feeBy', 'zone')
RECV_KEYS = {'pickup': (), 'proxy': ('name', 'phone', 'note'), 'ship': (*SHIP, 'wt'), 'bus': SHIP}  # wt: GH-1 giờ hẹn giao
RECV_NEED = {'ship': ('phone', 'addr'), 'proxy': ('name', 'phone'), 'bus': ('name',)}


def _today():
    return timezone.localdate().toordinal()


def _shift(x, t):
    """Đổi các trường ngày (độ lệch ↔ số ngày tuyệt đối) ở mọi tầng của phiếu."""
    if isinstance(x, list):
        return [_shift(y, t) for y in x]
    if isinstance(x, dict):
        return {k: (v + t if k in OFFK and isinstance(v, int) and not isinstance(v, bool) else _shift(v, t)) for k, v in x.items()}
    return x


def dep_left(doc):
    return doc.deps.aggregate(a=Sum('amt'))['a'] or Z


def front(doc):
    d = _shift(doc.data, -_today())
    deps = list(doc.deps.all())
    d.update(no=doc.no, kind=doc.kind, cid=doc.customer_id or '', staff=d.get('staff') or doc.by.name,
             mk=timezone.localtime(doc.at).isoformat(timespec='minutes'))  # BDH-1 C3: giờ lập (việc "Chưa gửi" sau 2 giờ)
    if d.get('tel'):  # BGL-3 (người dùng 2026-12-20): phiếu hiện đủ tên + SĐT khách mua nhanh (trước chỉ 3 số cuối)
        t = d['tel']
        d['tel'] = {'ph': t.get('ph') or '', 'name': t.get('name') or '', 'p3': (t.get('ph') or '')[-3:], 'note': t.get('note') or '', 'at': t.get('at') or ''}
    d.pop('tph', None)
    if doc.kind == 'order':
        d['dep'] = num(sum((x.amt for x in deps if x.kind == 'thu'), Z))
        d['depUsed'] = num(-sum((x.amt for x in deps if x.kind != 'thu'), Z))
        ms = [x.m for x in deps if x.kind == 'thu']
        if ms:
            d['depM'] = ms[-1]
    return d


AUTO_WHY = 'Hết hạn, khách không báo lại'


def expire():
    """BDH-1 C3: báo giá hết hạn quá số ngày nhãn mờ (Cài đặt › Báo giá, mặc định 3) tự đóng "Không chốt"; BG ĐT không khách hết hạn là đóng.
    Chạy khi tải danh sách phiếu (ponytail: không cần lịch chạy nền; máy quầy tải lại mỗi vài giây)."""
    t, off = _today(), int((setting('shop').get('bg') or {}).get('off', 3))
    late = lambda x: x.data.get('expOff') is not None and t - x.data['expOff'] > (0 if not x.customer_id else off)  # noqa: E731
    for pk in [x.pk for x in Doc.objects.filter(kind='quote', data__status__in=list(OPEN)).only('pk', 'customer', 'data') if late(x)]:
        doc = Doc.objects.select_for_update().get(pk=pk)  # khoá từng phiếu cần đóng (máy quầy tải danh sách vài giây một lần)
        if doc.data.get('status') not in OPEN or not late(doc):
            continue
        d, e = doc.data, doc.data['expOff']
        d.update(status='Không chốt', closedOff=t, why=AUTO_WHY)
        d.setdefault('follow', []).append({'off': t, 't': f'Máy tự đóng: hết hạn quá {t - e} ngày', 'by': 'Máy'})
        doc.save(update_fields=['data'])


@transaction.atomic
def docs(days=400):
    expire()
    since = timezone.now() - timedelta(days=days)
    qs = list(Doc.objects.select_related('by').prefetch_related('deps').order_by('at'))
    n, nb = Counter(), Counter()  # BGL-2 W4: số lần số gọi đến xin báo giá / có mua (hộp hỏi khi khách đến)
    for x in qs:
        if x.kind == 'quote' and (ph := _tph(x.data)):
            n[ph] += 1
            nb[ph] += x.data.get('status') in BOUGHT
    out = []
    for x in qs:
        if x.at >= since or x.data.get('status') in OPEN:
            f, ph = front(x), _tph(x.data)
            if f.get('tel') and ph and n[ph] > 1:
                f['tel'].update(n=n[ph], nb=nb[ph])
            out.append(f)
    return out


BOUGHT = ('Chốt toàn phần', 'Chốt một phần')


def _tph(d):
    return (d.get('tel') or {}).get('ph') or d.get('tph') or ''


@transaction.atomic
def tel_hist(ph):
    """BGL-2: lịch sử báo giá ĐT của đúng số nhân viên gõ (≥ 8 chữ số): đếm mua / không mua / đang chờ + 20 lần gần nhất.
    BGL-4 ("duyệt BGL-4 code thẳng" 2026-12-20): thêm hoá đơn khách mua nhanh ghi đúng số này (hd) + tên ghi lần gần nhất (name).
    So 9 số cuối (0… = +84…), số lưu có dấu cách / chấm vẫn khớp. Không giá vốn."""
    dg = ''.join(ch for ch in str(ph or '') if ch.isdigit())[:15]
    if len(dg) < 8:
        raise ApiError('invalid', 'Số điện thoại cần ít nhất 8 chữ số', {'field': 'ph'})
    expire()
    t = _today()
    k = dg[-9:]
    ds = list(Doc.objects.filter((Q(data__tel__ph__endswith=k) | Q(data__tph__endswith=k)) if len(k) == 9 else (Q(data__tel__ph=dg) | Q(data__tph=dg)), kind='quote').select_related('by').order_by('-at'))
    st = [x.data.get('status') for x in ds]
    rows, top = [], ds[:20]
    pn = dict(Product.objects.filter(pk__in={ln['pid'] for x in top for ln in x.data.get('lines', [])}).values_list('pk', 'name'))
    for x in top:
        d = x.data
        nm = [pn.get(ln['pid'], '?') + (' ' + ln['vid'] if ln.get('vid') else '') for ln in d.get('lines', [])] + [str(y.get('name') or '') for y in d.get('free', [])]
        rows.append({'no': x.no, 'off': d.get('madeOff', t) - t, 'items': ', '.join(nm[:2]) + (f' +{len(nm) - 2} món' if len(nm) > 2 else ''),
                     'total': num(total(d)), 'staff': d.get('staff') or x.by.name, 'st': d.get('status'), 'bill': d.get('bill') or ''})
    # ponytail: quét walk của mọi HĐ khách mua nhanh (chưa chỉ mục); chậm thì thêm cột 9 số cuối có index
    iv = Invoice.objects.filter(customer=None, walk__phone__regex='[^0-9]*'.join(k) + '[^0-9]*$').order_by('-at') if len(k) == 9 else Invoice.objects.none()
    hd = []
    for v in iv.select_related('by').prefetch_related('lines__product', 'returns')[:20]:
        nm = [ln.product.name for ln in v.lines.all()]
        hd.append({'no': v.no, 'off': timezone.localtime(v.at).toordinal() - t, 'items': ', '.join(nm[:2]) + (f' +{len(nm) - 2} món' if len(nm) > 2 else ''),
                   'total': num(v.total), 'staff': v.by.name, 'ret': bool(v.returns.all())})
    ten = [(x.at, (x.data.get('tel') or {}).get('name')) for x in top] + [(v.at, (v.walk or {}).get('name')) for v in iv[:20]]
    name = next((str(n).strip() for _, n in sorted(ten, key=lambda z: z[0], reverse=True) if n and str(n).strip()), '')
    return {'name': name, 'hd': {'n': iv.count(), 'rows': hd}, 'n': len(ds), 'b': sum(s in BOUGHT for s in st), 'w': sum(s in OPEN for s in st),
            'x': sum(s not in BOUGHT and s not in OPEN for s in st), 'rows': rows}


# ---------- tính ----------
def is_open(d):
    return d.get('status') in OPEN


def total(d):
    return sum((r0(_d(x['price']) * _d(x['qty'])) for x in [*d.get('lines', []), *d.get('free', [])]), Z)


def _d(v):
    return Decimal(str(v or 0))


def remain(ln):
    return max(Z, _d(ln['qty']) - _d(ln.get('dq')))


def order_status(d):
    if d['status'] in ('Đã huỷ', 'Đã chốt thiếu'):
        return d['status']
    if all(remain(x) == 0 for x in d['lines']):
        return 'Hoàn tất'
    return 'Giao một phần' if any(_d(x.get('dq')) > 0 for x in d['lines']) else 'Đang giữ'


def result_status(qty, cq):
    if all(c <= 0 for c in cq):
        return 'Không chốt'
    return 'Chốt toàn phần' if all(c >= q for q, c in zip(qty, cq, strict=True)) else 'Chốt một phần'


def _nm(ln):
    p = Product.objects.get(pk=ln['pid'])
    return p.name + (' ' + ln['vid'] if ln.get('vid') else '')


def _f(p, unit, key=None):
    if p.id == GO:  # hàng gõ tay: đơn vị gõ tự do, không quy đổi
        return Decimal(1)
    return unit_need(p, key or None, unit)  # Lát V: hệ số theo loại


def reserved(pid, vid, skip=None):
    """V4: giữ chỗ (đơn vị gốc) = phần chưa giao của các đơn đang mở có giữ hàng."""
    out = Z
    for doc in Doc.objects.filter(kind='order'):
        d = doc.data
        if doc.no == skip or not d.get('hold') or not is_open(d):
            continue
        for ln in d['lines']:
            if ln['pid'] == pid and (ln.get('vid') or None) == (vid or None):
                out += remain(ln) * _f(Product.objects.get(pk=pid), ln['unit'], ln.get('vid'))
            elif _virt(ln['pid']):  # HH-5a combo bán kèm: giữ từng thành phần
                p = Product.objects.get(pk=ln['pid'])
                out += sum((remain(ln) * _f(p, ln['unit']) * b for c, v, b, _ in combo.kids(p) if c.id == pid and (v.key if v else None) == (vid or None)), Z)
    return out


def _virt(pid):
    p = Product.objects.filter(pk=pid).only('cb').first()
    return p and p.cb and not p.cb.get('pack')


def _avail(ln, skip):
    sm, big = stock_map(), Decimal(10 ** 9)  # HH-5b dịch vụ: không giới hạn
    if ln['pid'] == GO or Product.objects.filter(pk=ln['pid'], svc=True).exists():  # hàng gõ tay: không kho
        return big
    if _virt(ln['pid']):  # HH-5a: số bộ ghép được từ thành phần còn trống (đơn vị nhỏ nhất của combo)
        ks = combo.kids(Product.objects.get(pk=ln['pid']))
        return min(((sm.get((c.id, v.key if v else ''), Z) - reserved(c.id, v.key if v else None, skip)) / b for c, v, b, _ in ks), default=big)
    return sm.get((ln['pid'], ln.get('vid') or ''), Z) - reserved(ln['pid'], ln.get('vid'), skip)


def _need(d, no, user):
    """V4: đơn thiếu tồn tự vào Cần mua (dùng chung với Mua hàng); có sẵn dòng thì giữ SL lớn hơn."""
    need, add = board('need'), False
    flat = []
    for ln in d['lines']:  # HH-5a: combo bán kèm → thành phần (combo không tự vào Cần mua)
        p = Product.objects.get(pk=ln['pid'])
        if p.cb and not p.cb.get('pack'):
            f = _f(p, ln['unit'])
            flat += [{'pid': c.id, 'vid': v.key if v else None, 'unit': c.units[0]['n'], 'qty': num(remain(ln) * f * b)}
                     for c, v, b, _ in combo.kids(p)]
        elif not p.cb and not p.svc:  # HH-5b dịch vụ không vào Cần mua
            flat.append(ln)
    for ln in flat:
        p = Product.objects.get(pk=ln['pid'])
        if p.st == 'tam' or p.id == GO:  # BH-4 · hàng gõ tay không kho, không vào Cần mua: mã hàng tạm đi Chạy hàng (mua ngoài), không vào Cần mua NCC
            continue
        short = remain(ln) * _f(p, ln['unit'], ln.get('vid')) - max(Z, _avail(ln, no))
        if short <= 0:
            continue
        x = next((y for y in need if y['pid'] == ln['pid'] and (y.get('vid') or None) == (ln.get('vid') or None)), None)
        if x:
            x['qty'] = max(x['qty'], num(short))
        else:
            need.append({'pid': ln['pid'], 'vid': ln.get('vid'), 'qty': num(short), 'src': f'Từ đơn đặt thiếu hàng · {no}', 'asks': 0, 'by': user.name})
        add = True
    if add:
        put_board('need', need, user, None)


# ---------- kiểm dữ liệu vào ----------
def _line(i, x, keep_ok=None):
    """Dòng hàng của phiếu: hàng / loại / đơn vị có thật, SL > 0, giá > 0. Trả (dòng, dưới sàn?)."""
    p = Product.objects.filter(pk=x.get('pid')).prefetch_related('vars').first()
    if not p or (p.st == 'luu' and p.id != GO):  # hàng gõ tay: món hệ thống ẩn (lưu trữ) nhưng bán / báo giá được
        raise ApiError('invalid', 'Hàng không có hoặc đã lưu trữ', {'row': i, 'field': 'pid'})
    vid = x.get('vid') or None
    var = None
    if p.attrs is not None:
        var = next((v for v in p.vars.all() if v.key == vid), None)
        if not var:
            raise ApiError('invalid', f'{p.name}: không có loại "{vid}"', {'row': i, 'field': 'vid'})
    if p.id == GO:
        if not str(x.get('unit') or '').strip():
            raise ApiError('invalid', 'Hàng gõ tay: thiếu đơn vị', {'row': i, 'field': 'unit'})
        x = {**x, 'unit': str(x['unit']).strip()[:20]}
    else:
        unit_need(p, vid, x.get('unit'), i)  # Lát V: loại không dùng đơn vị này → chặn
    qty, price = dec(x.get('qty'), 'qty', i), dec(x.get('price'), 'price', i)
    if qty <= 0 or price <= 0:
        raise ApiError('invalid', f'{p.name}: số lượng và giá phải lớn hơn 0', {'row': i, 'field': 'price'})
    ln = {'pid': p.id, 'vid': vid, 'unit': x['unit'], 'qty': num(qty), 'price': num(price)}
    if str(x.get('as') or '').strip():  # POS-3: chữ lượng nhỏ "2 xị" (chỉ để hiện / in), tiền vẫn = giá × SL
        ln['as'] = str(x['as']).strip()[:40]
        if x.get('mp'):
            ln['mp'] = True
    if p.id == GO and str(x.get('note') or '').strip():  # hàng gõ tay: tên gõ (người dùng 2026-11-20: sang báo giá / đơn đặt mất tên)
        ln['note'] = str(x['note']).strip()[:200]
    if x.get('pk'):  # POS-5: dòng đã bấm áp giá gói (chuyển báo giá → đơn → bill giữ)
        ln['pk'] = True
    low = price / _f(p, x['unit'], vid) < _floor(p, var) - Decimal('0.5')
    if low and keep_ok and keep_ok.get('ok') and _d(keep_ok['price']) == price and keep_ok['unit'] == x['unit']:
        low = False  # dòng cũ đã duyệt, giữ nguyên giá
    return ln, low


def _lines(xs, user, appr, why, old=None, okset=()):
    """V2: có dòng dưới giá sàn → nhân viên ngoài cần mã duyệt (một mã cho cả phiếu); dòng dưới sàn đã duyệt mang ok."""
    out, seen = [], {}
    for i, x in enumerate(xs or []):
        prev = old[x['oi']] if old is not None and x.get('oi') is not None and 0 <= x['oi'] < len(old) else None
        ln, lw = _line(i, x, prev)
        if lw and (ln['pid'], ln['vid'], ln['unit'], ln['price']) in okset:  # đúng giá dòng đã duyệt của báo giá gốc (V2)
            lw, ln['ok'] = False, True
        if not (prev and prev.get('pk') == ln.get('pk') and prev['unit'] == ln['unit']):  # POS-5b: dòng cũ giữ nguyên thì không hỏi lại
            from sales.services import pk_check
            p = Product.objects.get(pk=ln['pid'])
            u = unit_of(p, ln['vid'], ln['unit']) or {}
            ap = []
            pk_check(len(out), x, p, ln['unit'], bool(u.get('w')) and u.get('f') != 1, user, ap)
            if ap:
                ln['pkby'] = ap[0]['by']
        elif prev and prev.get('pkby'):
            ln['pkby'] = prev['pkby']
        if lw:  # mã duyệt của dòng (đã duyệt PIN ở giỏ POS) hoặc mã chung lúc lưu phiếu; một mã dùng cho nhiều dòng cùng lượt
            q = _d(ln['qty'])
            floor_ok(x.get('appr') or appr, user, f'Dòng dưới giá sàn trong {why}', lv_key(ln['pid'], ln['vid'], ln['unit']), _d(ln['price']) * q, q, seen)
            ln['ok'] = True
        elif prev and prev.get('ok') and prev['price'] == ln['price']:
            ln['ok'] = True
        out.append(ln)
    return out


def _free(xs):
    out = []
    for i, x in enumerate(xs or []):
        name = str(x.get('name') or '').strip()
        qty, price = dec(x.get('qty'), 'qty', i), dec(x.get('price') or 0, 'price', i)
        if not name or qty <= 0 or price <= 0:
            raise ApiError('invalid', 'Hàng tự do: cần tên, số lượng và giá', {'row': i, 'field': 'free'})
        buy = dec(x.get('buy') or 0, 'buy', i)
        out.append({'name': name[:120], 'unit': str(x.get('unit') or 'cái').strip()[:20] or 'cái', 'qty': num(qty), 'price': num(price),
                    **({'buy': num(buy)} if buy > 0 else {}), **({'at': str(x['at']).strip()[:80]} if str(x.get('at') or '').strip() else {}),
                    **({'tmp': str(x['tmp'])[:40]} if x.get('tmp') else {})})  # HH-6: chọn hàng tạm cũ → dùng lại mã TMP
    return out


def _nobuy(x):
    """Báo giá không lưu giá mua dự kiến (phiếu gửi cả nhân viên ngoài); chỉ đơn đặt đưa vào vốn mã tạm."""
    return {k: v for k, v in x.items() if k != 'buy'}


def _tmp(free, user):
    """BH-4 (DUYỆT WIREFRAME 2026-11-01, "đồng ý BH-C4"): hàng tự do → mã hàng tạm "mua ngoài" (st tam: ẩn khỏi lưới / tìm ở POS) rồi thành dòng hàng thường,
    nên đợt giao · giữ hàng · bill · kho · in chạy như cũ. Giá mua dự kiến = vốn cố định (nhân viên không gửi được); nhập mua lẻ thì giá thực ghi đè."""
    if free:
        cat_tree()  # bảo đảm có nhóm Chưa phân loại
    out = []
    for x in free:
        old = Product.objects.filter(pk=x.get('tmp') or '', st='tam').first()
        if old:  # HH-6: dùng lại hàng tạm cũ (không đẻ mã mới), giá bán lần này thành giá nhớ cho lần sau
            old.base = _d(x['price'])
            if x.get('buy') and user.mgr:
                old.cost_fix = _d(x['buy'])
            old.save(update_fields=['base', 'cost_fix', 'updated'])
            out.append({'pid': old.pk, 'vid': None, 'unit': old.sale_unit, 'qty': x['qty'],  # đơn vị của hàng tạm cũ
                         'price': x['price'], 'tmp': old.code,
                        **({'at': x['at']} if x.get('at') else {}), **({'cq': x['cq']} if 'cq' in x else {})})
            continue
        no = next_no('TMP')
        Product.objects.create(id=no.lower(), code=no, name=x['name'], cat_id=KHAC, units=[{'n': x['unit'], 'f': 1}], sale_unit=x['unit'], buy_unit=x['unit'],
                               base=_d(x['price']), st='tam', cost_mode='cd', cost_fix=_d(x['buy']) if x.get('buy') and user.mgr else None, by=user.name)
        out.append({'pid': no.lower(), 'vid': None, 'unit': x['unit'], 'qty': x['qty'], 'price': x['price'], 'tmp': no,
                    **({'at': x['at']} if x.get('at') else {}),
                    **({'cq': x['cq']} if 'cq' in x else {})})
    return out


@transaction.atomic
def to_lines(no, user, request):
    """BH-4: lập bill ngay từ báo giá có hàng tự do → đổi hàng tự do thành mã hàng tạm (một lần), POS nạp như dòng thường."""
    doc = _get(no, 'quote')
    d = doc.data
    if d.get('free'):
        ls = _tmp(d['free'], user)
        d['lines'], d['free'] = [*d['lines'], *ls], []
        d.setdefault('follow', []).append({'off': _today(), 't': 'Hàng tự do → mã hàng tạm: ' + ', '.join(x['tmp'] for x in ls), 'by': user.name})
        doc.save(update_fields=['data'])
        audit(request, 'doc_tmp', no, None, {'tmp': [x['tmp'] for x in ls]})
    return {'doc': front(doc), 'prods': _tprods(d['lines'], user)}


def _tprods(lines, user):
    """Mã hàng tạm của phiếu (dạng danh mục) để POS / trang Báo giá thêm vào danh mục đang mở."""
    ids = [x['pid'] for x in lines if x.get('tmp')]
    sm = stock_map()
    return [to_front(p, user.mgr, sm) for p in Product.objects.filter(pk__in=ids).prefetch_related('vars', 'bars')]


def _disc(x):
    x = x or {}
    v = dec(x.get('val') or 0, 'disc')
    if not v:
        return None
    t = 'pct' if x.get('type') == 'pct' else 'vnd'
    return {'type': t, 'val': num(min(v, Decimal(100)) if t == 'pct' else v)}


def recv(r):
    r = r or {}
    mode = r.get('mode') if r.get('mode') in RECV else 'pickup'
    out = {'mode': mode}
    for k in ('when', *RECV_KEYS[mode]):
        v = r.get(k)
        if v not in (None, ''):
            out[k] = num(dec(v, k)) if k == 'fee' else str(v)[:200]
    miss = [k for k in RECV_NEED.get(mode, ()) if not str(out.get(k) or '').strip()]
    if miss:
        raise ApiError('invalid', f'Nhận hàng ({RECV[mode]}): điền đủ các ô có dấu *', {'field': 'recv.' + miss[0]})
    return out


def _log(d, t, user):
    d.setdefault('log', []).append({'off': _today(), 't': t, 'by': user.name})


def _vnd(v):
    return f'{int(r0(_d(v))):,}'.replace(',', '.')


def _dep(doc, kind, amt, m, user, ref=''):
    if kind == 'thu':
        for _ in range(5):
            try:
                with transaction.atomic():
                    dp = Dep.objects.create(no=f'TC{Dep.objects.filter(kind="thu").count() + 1:06d}', doc=doc, kind='thu', amt=amt, m=m, ref=ref, by=user)
                    cash(dp.no, 'coc', acc_of(m), amt, 'Thu cọc · ' + doc.no, user, doc.customer.name)
                    return dp
            except IntegrityError:
                continue
        raise ApiError('busy', 'Máy chủ bận, thử lại')
    if kind == 'hoan':
        cash(doc.no, 'coc', acc_of(m), amt, 'Hoàn cọc', user, doc.customer.name)
    return Dep.objects.create(doc=doc, kind=kind, amt=amt, m=m, ref=ref, by=user)


def _new(pre, kind, **kw):
    """Số phiếu BG000001 / DH000001 đếm riêng từng loại; trùng (2 máy cùng lúc) thì lấy số kế."""
    for _ in range(5):
        try:
            with transaction.atomic():
                return Doc.objects.create(no=f'{pre}{Doc.objects.filter(kind=kind).count() + 1:06d}', kind=kind, **kw)
        except IntegrityError as e:
            if 'uid' in str(e):
                raise
    raise ApiError('busy', 'Máy chủ bận, thử lại')


def _pay_m(m):
    return m if m in ('Tiền mặt', 'Chuyển khoản') else 'Tiền mặt'


def _get(no, kind=None, lock=True):
    q = Doc.objects.select_for_update() if lock else Doc.objects
    doc = q.filter(no=no).first()
    if not doc or (kind and doc.kind != kind):
        raise ApiError('not_found', 'Không có phiếu', status_code=404)
    return doc


def _save(doc, d, request, act, info=None):
    doc.data = d
    doc.save(update_fields=['data'])
    if request:
        audit(request, act, doc.no, None, info or {})
    return {'doc': front(doc)}


# ---------- lập / sửa ----------
@transaction.atomic
def create(b, user, request):
    """C1 · C2: lưu thành Báo giá / Đơn đặt (từ giỏ POS, hoặc đơn từ báo giá).
    b = {uid, kind, cid, lines, free, disc, recv, note, days | dep, depM, hold, remind, b1, from, appr}."""
    uid = str(b.get('uid') or '')[:40] or None
    old = Doc.objects.filter(uid=uid).first() if uid else None
    if old:
        return {'doc': front(old)}
    kind = 'order' if b.get('kind') == 'order' else 'quote'
    tel = b.get('tel') if kind == 'quote' and isinstance(b.get('tel'), dict) else None  # BGL-1 báo giá qua điện thoại
    c = Customer.objects.filter(pk=tam_cid(b.get('cid')), arch=False).first() if b.get('cid') else None
    if not c and tel is None:
        raise ApiError('invalid', 'Chọn khách (khách mua nhanh: tạo khách mới bằng tên + SĐT)', {'field': 'cid'})
    t = _today()
    q = _get(b['from'], 'quote') if kind == 'order' and b.get('from') else None
    okset = {(x['pid'], x.get('vid'), x['unit'], x['price']) for x in q.data['lines'] if x.get('ok')} if q and q.data.get('expOff', 0) >= t else set()
    lines = _lines(b.get('lines'), user, b.get('appr'), 'đơn đặt' if kind == 'order' else 'báo giá', okset=okset)
    d = {'staff': user.name, 'madeOff': t, 'ver': 1, 'note': str(b.get('note') or '')[:300], 'recv': recv(b.get('recv'))}
    if _disc(b.get('disc')):
        d['disc'] = _disc(b.get('disc'))
    if kind == 'quote':
        free = _free(b.get('free'))
        if not lines and not free:
            raise ApiError('invalid', 'Báo giá chưa có hàng')
        days = min(90, max(0 if tel is not None and not c else 1, int(b['days'] if b.get('days') is not None else VALID_DAYS)))
        d.update(lines=[{**x, 'cq': None} for x in lines], free=[{**_nobuy(x), 'cq': None} for x in free], expOff=t + days, status='Chưa gửi', follow=[])
        d['versions'] = [{'v': 1, 'off': t, 'total': num(total(d)), 'note': 'Bản đầu'}]
        if tel is not None:  # báo bằng lời = đã gửi khách; không khách thì ghi số gọi đến (chỉ số) + ghi chú nhận ra khách
            d['status'] = 'Đã gửi'
            d['follow'].append({'off': t, 't': 'Báo giá qua điện thoại', 'by': user.name})
            ph = ''.join(ch for ch in str(tel.get('ph') or '') if ch.isdigit())[:15]
            if not c:
                d['tel'] = {'ph': ph, 'name': str(tel.get('name') or '').strip()[:80], 'note': str(tel.get('note') or '').strip()[:120], 'at': timezone.localtime().strftime('%H:%M')}
            elif ph:
                d['tph'] = ph  # BGL-2: BG ĐT gắn khách vẫn đếm theo số gọi đến (chỉ máy chủ)
        doc = _new('BG', kind, uid=uid, customer=c, data=d, by=user)
        audit(request, 'quote', doc.no, None, {'total': num(total(d))})
        return {'doc': front(doc)}
    tmp = _tmp(_free(b.get('free')), user)  # BH-4: hàng tự do đi theo đơn bằng mã hàng tạm
    lines += tmp
    if not lines:
        raise ApiError('invalid', 'Đơn đặt chưa có hàng')
    d.update(lines=[{**x, 'dq': 0} for x in lines], status='Đang giữ', hold=b.get('hold', True) is not False, remind=max(0, int(b.get('remind') or 0)),
             batches=[], log=[])
    if q:
        d['from'] = q.no
    doc = _new('DH', kind, uid=uid, customer=c, data=d, by=user)
    dep = dec(b.get('dep') or 0, 'dep')
    m = _pay_m(b.get('depM'))
    _log(d, 'Lập đơn' + (f' từ {q.no}' if q else ' từ giỏ POS' if b.get('pos') else '') + (f' · cọc {_vnd(dep)}đ ({m})' if dep else ' · chưa cọc'), user)
    if tmp:
        _log(d, 'Hàng tự do (mua ngoài): ' + ', '.join(f'{p["tmp"]}' for p in tmp), user)
    if dep:
        _dep(doc, 'thu', dep, m, user, 'Lập đơn')
    b1 = b.get('b1')
    if b1 == 'split':  # DH-1 ("đồng ý" 2026-11-28): hộp thanh toán POS — lấy ngay (đợt 1, lập bill liền) + giao sau (đợt 2, hẹn ngày)
        take = {x.get('i'): _d(x.get('qty')) for x in b.get('take') or [] if isinstance(x, dict)}
        when = d['recv'].get('when')
        if not when:
            raise ApiError('invalid', 'Giao sau: chọn ngày hẹn giao', {'field': 'recv.when'})
        ls, rest = [], []
        for i, ln in enumerate(d['lines']):
            qq = min(max(Z, take.get(i, Z)), _d(ln['qty']))
            if qq > 0:
                ls.append({'i': i, 'qty': num(qq)})
            if _d(ln['qty']) - qq > 0:
                rest.append({'i': i, 'qty': num(_d(ln['qty']) - qq)})
        if not rest:
            raise ApiError('invalid', 'Không có phần giao sau: thanh toán bình thường')
        if ls:
            d['batches'].append({'n': 1, 'off': t, 'st': 'Chờ giao', 'lines': ls, 'recv': {'mode': 'pickup'}})
            _log(d, 'Lần 1: khách lấy ngay ở quầy', user)
        d['batches'].append({'n': len(d['batches']) + 1, 'off': t, 'st': 'Chờ giao', 'lines': rest, 'due': when})
        _log(d, f'Lần {len(d["batches"])}: giao sau, hẹn {when[8:10]}/{when[5:7]}', user)
    elif b1 in ('now', 'later'):  # đợt giao đầu: lấy ngay phần có sẵn, hoặc hẹn ngày
        when = d['recv'].get('when')
        if b1 == 'later' and not when:
            raise ApiError('invalid', 'Hẹn giao lần 1: chọn ngày hẹn', {'field': 'recv.when'})
        ls, rest = [], []
        for i, ln in enumerate(d['lines']):
            p = Product.objects.get(pk=ln['pid'])
            fl = _f(p, ln['unit'], ln.get('vid'))
            qq = min(_d(ln['qty']), (max(Z, _avail(ln, doc.no)) / fl).to_integral_value('ROUND_FLOOR')) if b1 == 'now' else _d(ln['qty'])
            if qq > 0:
                ls.append({'i': i, 'qty': num(qq)})
            if _d(ln['qty']) - qq > 0:
                rest.append({'i': i, 'qty': num(_d(ln['qty']) - qq)})
        if ls:
            d['batches'].append({'n': 1, 'off': t, 'st': 'Chờ giao', 'lines': ls, **({'due': when} if b1 == 'later' else {})})
            _log(d, 'Lần 1: ' + ('giao / lấy ngay phần có sẵn' if b1 == 'now' else f'hẹn {when[8:10]}/{when[5:7]}'), user)
        if b1 == 'now' and b.get('rest') and when and rest:  # BDH-1 C2: lấy ngay phần có sẵn + hẹn ngày phần còn lại
            d['batches'].append({'n': len(d['batches']) + 1, 'off': t, 'st': 'Chờ giao', 'lines': rest, 'due': when})
            _log(d, f'Lần {len(d["batches"])}: phần còn lại hẹn {when[8:10]}/{when[5:7]}', user)
    if q:  # báo giá đang mở → tự ghi chốt; đã có kết quả → chỉ gắn đơn
        qd = q.data
        if is_open(qd):
            for x in qd['lines']:
                x['cq'] = x['qty']
            for x in qd.get('free', []):
                x['cq'] = x['qty']  # BH-4: hàng tự do đi theo sang đơn
            qd.update(status='Chốt toàn phần', closedOff=t)
        qd['toOrder'] = doc.no
        qd.setdefault('follow', []).append({'off': t, 't': f'Khách chốt → đơn {doc.no}', 'by': user.name})
        q.save(update_fields=['data'])
    for ln in d['lines']:  # BDH-1 C3: dòng chờ hàng lúc lập → Việc cần làm "Hàng về · báo khách" khi tồn đủ
        p = Product.objects.get(pk=ln['pid'])
        if not (p.st == 'tam' or p.id == GO or p.cb or p.svc) and remain(ln) * _f(p, ln['unit'], ln.get('vid')) > max(Z, _avail(ln, doc.no)):
            ln['wt'] = 1
    doc.data = d
    doc.save(update_fields=['data'])
    _need(d, doc.no, user)
    audit(request, 'order', doc.no, None, {'total': num(total(d)), 'dep': num(dep), 'from': q and q.no})
    return {'doc': front(doc), **({'quote': front(q)} if q else {}), 'prods': _tprods(d['lines'], user)}


@transaction.atomic
def version(no, b, user, request):
    """QUO-02 · E1: sửa báo giá trong giỏ POS → phiên bản mới (Chưa gửi)."""
    doc = _get(no, 'quote')
    d = copy.deepcopy(doc.data)
    if not is_open(d):
        raise ApiError('invalid', 'Báo giá đã có kết quả, không sửa được')
    lines = _lines(b.get('lines'), user, b.get('appr'), 'báo giá')
    free = _free(b.get('free'))
    if not lines and not free:
        raise ApiError('invalid', 'Báo giá chưa có hàng')
    t, ver = _today(), d['ver'] + 1
    d.update(lines=[{**x, 'cq': None} for x in lines], free=[{**_nobuy(x), 'cq': None} for x in free], ver=ver, status='Chưa gửi',
             note=str(b.get('note') or '')[:300],
             recv=recv(b.get('recv')), expOff=t + min(90, max(1, int(b.get('days') or VALID_DAYS))))
    d.pop('disc', None)
    if _disc(b.get('disc')):
        d['disc'] = _disc(b.get('disc'))
    d.setdefault('versions', [{'v': 1, 'off': d['madeOff'], 'total': num(total(doc.data)), 'note': 'Bản đầu'}]).append(
        {'v': ver, 'off': t, 'total': num(total(d)), 'note': str(b.get('why') or 'Sửa báo giá')[:200]})
    return _save(doc, d, request, 'quote_ver', {'ver': ver})


@transaction.atomic
def order_edit(no, b, user, request):
    """ORD-12 · E1 · D4: khách sửa đơn trong giỏ POS. lines mang oi = vị trí dòng cũ; đợt đang chờ, SL đã giao, đơn vị đã giao được kiểm."""
    doc = _get(no, 'order')
    d = copy.deepcopy(doc.data)
    why = str(b.get('why') or '').strip()
    if not is_open(d):
        raise ApiError('invalid', 'Đơn đã đóng')
    if not why:
        raise ApiError('invalid', 'Nhập lý do khách sửa đơn', {'field': 'why'})
    xs = b.get('lines') or []
    lines = _lines(xs, user, b.get('appr'), 'đơn đặt', d['lines'])
    oi = [x.get('oi') for x in xs]
    for j, o in enumerate(oi):
        lines[j]['dq'] = d['lines'][o].get('dq', 0) if o is not None and 0 <= o < len(d['lines']) else 0
    bad = []
    for i, old in enumerate(d['lines']):
        if _d(old.get('dq')) <= 0:
            continue
        j = oi.index(i) if i in oi else None
        name = _nm(old)
        if j is None:
            bad.append(f'{name} đã giao {old["dq"]} {old["unit"]}: không xoá được')
        elif lines[j]['unit'] != old['unit']:
            bad.append(f'{name}: đã giao theo {old["unit"]}, không đổi đơn vị')
        elif _d(lines[j]['qty']) < _d(old['dq']):
            bad.append(f'{name}: không giảm dưới SL đã giao ({old["dq"]})')
    for bt in d.get('batches', []):
        if bt['st'] == 'Đã giao':
            continue
        for x in bt['lines']:
            j = oi.index(x['i']) if x['i'] in oi else None
            left = remain(lines[j]) if j is not None else Z
            if j is not None and lines[j]['unit'] != d['lines'][x['i']]['unit']:
                bad.append(f'Lần {bt["n"]}: {_nm(d["lines"][x["i"]])} đã hẹn theo {d["lines"][x["i"]]["unit"]}, không đổi đơn vị')
            elif left < _d(x['qty']):
                bad.append(f'Lần {bt["n"]}: {_nm(d["lines"][x["i"]])} cần {x["qty"]}, còn {num(left)}')
    if bad:
        raise ApiError('invalid', 'Chưa lưu được: ' + ' · '.join(bad), {'bad': bad})
    old_tot = total(d)
    mp = {o: j for j, o in enumerate(oi) if o is not None}
    for bt in d.get('batches', []):
        for x in bt['lines']:
            x['i'] = mp.get(x['i'], x['i'])
    d['lines'] = lines
    d['note'] = str(b.get('note') if b.get('note') is not None else d.get('note') or '')[:300]
    d.pop('disc', None)
    if _disc(b.get('disc')):
        d['disc'] = _disc(b.get('disc'))
    t, ver = _today(), d.get('ver', 1) + 1
    d['ver'] = ver
    vs = d.setdefault('versions', [{'v': 1, 'off': d['madeOff'], 'total': num(old_tot), 'note': 'Bản đầu'}])
    vs.append({'v': ver, 'off': t, 'total': num(total(d)), 'note': why[:200]})
    _log(d, f'Khách sửa đơn (v{ver}): {why} · {_vnd(old_tot)} → {_vnd(total(d))}đ', user)
    d['status'] = order_status(d)
    out = _save(doc, d, request, 'order_edit', {'ver': ver})
    _need(d, doc.no, user)
    return out


# ---------- thao tác nhỏ ----------
@transaction.atomic
def act(no, b, user, request):
    """Thao tác trên phiếu: follow, extend, sent, result, recv, hold, snooze, batch, batchDel, dep, close."""
    doc = _get(no)
    d, a, t, q = copy.deepcopy(doc.data), b.get('a'), _today(), doc.kind == 'quote'
    op = is_open(d)
    # A7: đơn giao đủ (Hoàn tất) mà cọc còn dư → vẫn cho 'close' để xử lý phần cọc dư (không đổi trạng thái)
    left_done = a == 'close' and doc.kind == 'order' and d.get('status') in ('Hoàn tất', 'Đã chốt thiếu') and dep_left(doc) > 0  # DD-1: chốt thiếu sau bill còn cọc dư
    if a not in ('sent', 'link') and not op and a != 'follow' and not left_done:
        raise ApiError('invalid', 'Phiếu đã đóng')
    extra = {}
    if a == 'follow':
        txt, call = str(b.get('t') or '').strip()[:200], int(b.get('call') or 0)
        if txt:
            d.setdefault('follow', []).append({'off': t, 't': txt, 'by': user.name})
        if b.get('hv'):  # BDH-1 C3: đã báo khách hàng về → hết nhắc
            for ln in d['lines']:
                ln.pop('wt', None)
        if q and op:
            d['callOff'] = t + call if call else None
            if call:
                d.setdefault('follow', []).append({'off': t, 't': f'Hẹn gọi lại sau {call} ngày', 'by': user.name})
    elif a == 'extend':
        if not q:
            raise ApiError('invalid', 'Chỉ gia hạn báo giá')
        d['expOff'] = max(d['expOff'], t) + VALID_DAYS
        d.setdefault('follow', []).append({'off': t, 't': 'Gia hạn thêm %d ngày' % VALID_DAYS, 'by': user.name})
    elif a == 'sent':  # C4 · C5: Chép Zalo / In = đã gửi khách; cùng kênh cùng phiên bản chỉ đếm thêm
        ch = 'in' if b.get('ch') == 'in' else 'zalo'
        k, f = ch + str(d.get('ver', 1)), d.setdefault('follow' if q else 'log', [])
        x = next((e for e in f if e.get('k') == k), None)
        if x:
            x['n'], x['last'] = x.get('n', 1) + 1, t
        else:
            how = 'In ' + str(b.get('ps') or 'A5') if ch == 'in' else 'Chép Zalo'
            f.append({'off': t, 'k': k, 'ch': ch, 'by': user.name, 't': ('Đã gửi khách · ' if q else 'Đã gửi khách phiếu đặt · ') + how
                      + (f' (v{d["ver"]})' if d.get('ver', 1) > 1 else '')})
        d['sent'] = {'ch': ch, 'off': t}
        if q and d['status'] in ('Chưa gửi', 'Nháp'):
            d['status'] = 'Đã gửi'
        if q and op:
            call = int(b.get('call') or 0)
            d['callOff'] = t + call if call else None
    elif a == 'result':  # QUO-05 · 08 · 10: SL chốt từng dòng (dòng hàng rồi hàng tự do)
        if not q:
            raise ApiError('invalid', 'Chỉ ghi kết quả báo giá')
        ls = [*d['lines'], *d.get('free', [])]
        cq = [min(_d(x['qty']), max(Z, dec(c or 0, 'cq'))) for x, c in zip(ls, (b.get('cq') or []) + [0] * len(ls), strict=False)]
        st = result_status([_d(x['qty']) for x in ls], cq)
        why = str(b.get('why') or '')
        if st == 'Không chốt' and not why:
            raise ApiError('invalid', 'Chọn lý do không chốt', {'field': 'why'})
        for x, c in zip(ls, cq, strict=True):
            x['cq'] = num(c)
        d.update(status=st, closedOff=t, why='' if st == 'Chốt toàn phần' else why[:100], wish=str(b.get('wish') or '')[:200])
        if why == 'Không có hàng':  # QUO-10: dòng không chốt vào Cần mua
            need = board('need')
            for x in d['lines']:
                if _d(x['cq']) < _d(x['qty']) and x['pid'] != GO:
                    p = Product.objects.get(pk=x['pid'])
                    short = num((_d(x['qty']) - _d(x['cq'])) * _f(p, x['unit'], x.get('vid')))
                    need.append({'pid': x['pid'], 'vid': x.get('vid'), 'qty': short, 'src': f'Khách hỏi không có · {doc.no}', 'asks': 1, 'by': user.name})
            put_board('need', need, user, None)
    elif a == 'recv':  # ORD-13: cả đơn (đợt đã giao giữ cách nhận lúc giao) hoặc riêng một đợt chưa giao
        r, n = recv(b.get('r')), b.get('n')
        if n:
            bt = next((x for x in d.get('batches', []) if x['n'] == n and x['st'] != 'Đã giao'), None)
            if not bt:
                raise ApiError('invalid', 'Không có lần chờ giao này')
            was = bt.get('recv') or d.get('recv') or {'mode': 'pickup'}
            bt['recv'] = r
        else:
            was = d.get('recv') or {'mode': 'pickup'}
            for bt in d.get('batches', []):
                if bt['st'] == 'Đã giao' and not bt.get('recv'):
                    bt['recv'] = was
            d['recv'] = r
        if not q:
            _log(d, f'Đổi cách nhận{" lần " + str(n) if n else ""}: {RECV[was["mode"]]} → {RECV[r["mode"]]}', user)
    elif a in ('void', 'price'):  # BGL-1 R12: báo giá ĐT báo nhầm → huỷ / sửa giá (phiên bản mới)
        if not (q and d.get('tel')):
            raise ApiError('invalid', 'Chỉ báo giá qua điện thoại')
        if a == 'void':
            d.update(status='Đã huỷ', closedOff=t, why=str(b.get('why') or 'Báo nhầm').strip()[:100])
            d.setdefault('follow', []).append({'off': t, 't': 'Huỷ báo giá ĐT: ' + d['why'], 'by': user.name})
        else:
            ps = b.get('p') or []
            xs = [{**x, 'price': ps[i] if i < len(ps) and ps[i] else x['price'], 'oi': i} for i, x in enumerate(d['lines'])]
            new = _lines(xs, user, b.get('appr'), 'báo giá', old=d['lines'])
            ch = [f'{_nm(o)} {_vnd(_d(o["price"]))} → {_vnd(_d(n["price"]))}' for o, n in zip(d['lines'], new, strict=True) if o['price'] != n['price']]
            if not ch:
                raise ApiError('invalid', 'Chưa đổi giá dòng nào')
            d['lines'] = [{**n, 'cq': None} for n in new]
            d['ver'] = d.get('ver', 1) + 1
            d.setdefault('versions', []).append({'v': d['ver'], 'off': t, 'total': num(total(d)), 'note': 'Sửa giá'})
            d.setdefault('follow', []).append({'off': t, 't': f'Sửa giá (v{d["ver"]}): ' + '; '.join(ch), 'by': user.name})
    elif a == 'hold':
        d['hold'] = not d.get('hold')
        _log(d, 'Giữ hàng' if d['hold'] else 'Bỏ giữ hàng', user)
    elif a == 'snooze':
        d['snooze'] = (t - d['madeOff']) + (d.get('remind') or 7)
    elif a == 'batch':  # Q5 · B3 · D2: đợt giao mới (+ thu thêm cọc); now = lập bill ngay ở POS
        if q:
            raise ApiError('invalid', 'Chỉ đơn đặt có lần giao')
        qs = b.get('q') or []
        ls = []
        for i, ln in enumerate(d['lines']):
            v = dec(qs[i] if i < len(qs) else 0, 'q', i)
            if v > remain(ln):
                raise ApiError('invalid', f'Dòng {i + 1}: còn {num(remain(ln))} {ln["unit"]}', {'row': i})
            if v > 0:
                ls.append({'i': i, 'qty': num(v)})
        if not ls:
            raise ApiError('invalid', 'Chưa nhập số lượng giao')
        n = len(d.get('batches', [])) + 1
        bt = {'n': n, 'off': t, 'st': 'Chờ giao', 'lines': ls}
        if b.get('r'):
            r = recv(b['r'])
            if {k: v for k, v in r.items() if k != 'when'} != {k: v for k, v in (d.get('recv') or {'mode': 'pickup'}).items() if k != 'when'}:
                bt['recv'] = r
                _log(d, f'Lần {n}: khách chọn cách nhận riêng · {RECV[r["mode"]]} · {"lập bill ngay" if b.get("now") else "hẹn giao"}', user)
            if r.get('when'):
                bt['due'] = r['when']
        dep = dec(b.get('dep') or 0, 'dep')
        if dep:
            m = _pay_m(b.get('depM'))
            _dep(doc, 'thu', dep, m, user, f'Lần {n}')
            _log(d, f'Thu thêm cọc {_vnd(dep)}đ ({m}) {"khi lập bill" if b.get("now") else "khi hẹn giao"} lần {n} · cọc còn {_vnd(dep_left(doc))}đ', user)
            if b.get('now'):
                bt['keep'] = num(dep)  # lập bill ngay: cọc mới để dành cho đợt sau
        if b.get('drop'):  # DD-1 W5: soạn thiếu → bỏ phần thiếu, đơn tự chốt thiếu khi lập bill đợt này
            bt['drop'] = True
            _log(d, f'Lần {n}: soạn thiếu · bỏ phần thiếu, chốt đơn sau bill lần này', user)
        d.setdefault('batches', []).append(bt)
        extra['n'] = n
    elif a == 'batchDel':
        n = b.get('n')
        if not any(x['n'] == n and x['st'] != 'Đã giao' for x in d.get('batches', [])):
            raise ApiError('invalid', 'Không có lần chờ giao này')
        d['batches'] = [x for x in d['batches'] if x['n'] != n]
        _log(d, f'Huỷ lần {n}', user)
    elif a == 'dep':  # ORD-03 thu thêm cọc
        v = dec(b.get('v'), 'v')
        if v <= 0:
            raise ApiError('invalid', 'Nhập số tiền cọc', {'field': 'v'})
        m = _pay_m(b.get('m'))
        dp = _dep(doc, 'thu', v, m, user, 'Thu thêm cọc')
        _log(d, f'Thu thêm cọc {_vnd(v)}đ ({m}) · {dp.no} · cọc còn {_vnd(dep_left(doc))}đ', user)
        extra['tc'] = dp.no
    elif a == 'close':  # ORD-03 · 10 · V3: huỷ (chưa giao) / chốt thiếu (đã giao một phần)
        if q:
            raise ApiError('invalid', 'Báo giá: dùng Ghi nhận kết quả')
        short = any(_d(x.get('dq')) > 0 for x in d['lines'])
        left, how = dep_left(doc), b.get('dep')
        if left_done:
            short = None  # chỉ xử lý cọc dư
        why = str(b.get('why') or '').strip() or 'Không ghi lý do'
        if left > 0:
            if how not in DEPT:
                raise ApiError('invalid', 'Chọn hoàn cọc, giữ làm tiền trả trước hay khách mất cọc', {'field': 'dep'})
            if not user.mgr:
                use_appr(b.get('appr'), user, f'{"Cọc dư" if left_done else "Chốt thiếu" if short else "Huỷ"} {doc.no} còn cọc {_vnd(left)}đ: {DEPT[how]}',
                         perm='coc')
            if how == 'hoan':
                _dep(doc, 'hoan', -left, _pay_m(b.get('m')), user, 'Hoàn cọc')
            elif how == 'mat':  # ponytail: chỉ ghi sổ cọc; 7d sổ quỹ đọc dòng này thành thu khác
                _dep(doc, 'mat', -left, '', user, 'Khách mất cọc')
            else:
                _dep(doc, 'tt', -left, '', user, 'Trả trước')
                CustMove.objects.create(customer=doc.customer, kind='coc', ref=doc.no, amt=-left, by=user)
                extra['cust'] = True
            why += f' · {DEPT[how]} {_vnd(left)}đ'
        if left_done:
            _log(d, f'Xử lý cọc dư sau khi giao đủ: {DEPT[how]} {_vnd(left)}đ', user)
        else:
            d.update(status='Đã chốt thiếu' if short else 'Đã huỷ', hold=False, closedOff=t, why=why[:200])
            _log(d, d['status'] + ': ' + why, user)
    elif a == 'link':  # BG-2 ("đồng ý" 2026-11-28): báo giá đã bán ở HĐ lập riêng (gõ lại hàng, không bấm Lập bill) → gắn HĐ, hết "chờ lập bill"
        if not q:
            raise ApiError('invalid', 'Chỉ gắn HĐ cho báo giá')
        if d.get('bill'):
            raise ApiError('invalid', f'{doc.no} đã gắn {d["bill"]}')
        if d.get('status') in ('Không chốt', 'Đã huỷ'):
            raise ApiError('invalid', f'{doc.no}: {d["status"]}, không gắn HĐ')
        from sales.models import Invoice
        inv = Invoice.objects.filter(no__iexact=str(b.get('inv') or '').strip()).first()
        if not inv:
            raise ApiError('invalid', 'Không có hoá đơn này', {'field': 'inv'})
        if str(d.get('status', '')).startswith('Chốt'):  # đã ghi kết quả: giữ SL chốt, chỉ gắn HĐ
            d['bill'] = inv.no
        else:  # còn mở: SL chốt = SL đã bán ở HĐ (cùng hàng / loại) như lập bill từ báo giá
            mine = []
            for il in inv.lines.select_related('variant').order_by('id'):
                vk = il.variant.key if il.variant_id else ''
                di = next((i for i, x in enumerate(d['lines']) if x['pid'] == il.product_id and (x.get('vid') or '') == vk), None)
                if di is not None:
                    mine.append({'di': di, 'pid': il.product_id, 'vid': vk or None, 'unit': il.unit, 'qty': num(il.qty)})
            if not mine:
                raise ApiError('invalid', f'{inv.no} không có món nào của {doc.no}', {'field': 'inv'})
            on_bill(doc, mine, inv.no, Z, None, user)
            d = copy.deepcopy(doc.data)
        d.setdefault('follow', []).append({'off': t, 't': f'Đã bán ở {inv.no} (gắn tay)', 'by': user.name})
        extra['inv'] = inv.no
    else:
        raise ApiError('invalid', 'Thao tác không hợp lệ')
    out = _save(doc, d, request, 'doc_' + a, {k: b.get(k) for k in ('dep', 'v', 'ch', 'n') if b.get(k) is not None})
    if extra.pop('cust', None):
        from sales.services import balances, cust_front
        out['cust'] = cust_front(doc.customer, balances([doc.customer_id]))
    return {**out, **extra}


# ---------- lập bill từ phiếu (gọi trong sales.sell, cùng giao dịch) ----------
def bill_check(src, lines, dep):
    """Trước khi lưu HĐ: phiếu có thật, cọc trừ không quá cọc còn; trả {dòng HĐ: giá đã duyệt / đơn vị bán} để bỏ hỏi PIN lần hai (V2)."""
    doc = _get(src.get('no'), lock=True)
    d = doc.data
    if not is_open(d) and doc.kind == 'order':
        raise ApiError('invalid', f'{doc.no} đã đóng')
    left = dep_left(doc) if doc.kind == 'order' else Z
    if dep > left + Decimal('0.5'):
        raise ApiError('mismatch', f'{doc.no}: cọc còn {_vnd(left)}đ, bill trừ {_vnd(dep)}đ. Tải lại trang rồi thử lại', {'dep': num(left)})
    expired = doc.kind == 'quote' and d.get('expOff', 0) < _today()
    ok = {}
    for i, x in enumerate(lines):
        di = x.get('di')
        if di is None or expired or not (0 <= di < len(d['lines'])):
            continue
        dl = d['lines'][di]
        if dl.get('ok') and dl['pid'] == x.get('pid') and dl['unit'] == x.get('unit'):
            ok[i] = _d(dl['price'])
    return doc, ok


def on_bill(doc, lines, inv_no, dep, batch, user):
    """POS-06 · QUO-06/13 · ORD-08/09: báo giá → SL chốt = SL thực bán; đơn → cộng đã giao, đóng đợt, trừ cọc."""
    d, t = copy.deepcopy(doc.data), _today()
    sold = {}
    for x in lines:
        di = x.get('di')
        if di is None or not (0 <= di < len(d['lines'])):
            continue
        p = Product.objects.get(pk=x['pid'])
        q = _d(x['qty']) * _f(p, x['unit'], x.get('vid')) / _f(p, d['lines'][di]['unit'], d['lines'][di].get('vid'))
        sold[di] = sold.get(di, Z) + q
    if doc.kind == 'quote':
        for i, ln in enumerate(d['lines']):
            ln['cq'] = num(sold.get(i, Z))
        d.update(status=result_status([_d(x['qty']) for x in d['lines']], [_d(x['cq']) for x in d['lines']]), bill=inv_no)
        d.setdefault('closedOff', t)
    else:
        for i, ln in enumerate(d['lines']):
            ln['dq'] = num(round(_d(ln.get('dq')) + sold.get(i, Z), 3))
        got = [{'i': i, 'qty': num(q)} for i, q in sorted(sold.items()) if q > 0]
        bt = next((x for x in d.get('batches', []) if x['n'] == batch), None) if batch is not None else None
        if bt:
            bt.update(st='Đã giao', bill=inv_no, lines=got)
        else:
            d.setdefault('batches', []).append({'n': len(d.get('batches', [])) + 1, 'off': t, 'st': 'Đã giao', 'bill': inv_no, 'lines': got})
        if dep > 0:
            _dep(doc, 'tru', -dep, '', user, inv_no)
        d['status'] = order_status(d)
        if d['status'] == 'Hoàn tất':
            d['closedOff'] = t
        elif bt and bt.get('drop'):  # DD-1: bỏ phần thiếu sau soạn → chốt thiếu như nút Chốt thiếu (cọc dư: nút Xử lý cọc dư)
            why = f'Bỏ phần thiếu sau soạn (lần {bt["n"]} · {inv_no})'
            d.update(status='Đã chốt thiếu', hold=False, closedOff=t, why=why)
            _log(d, 'Đã chốt thiếu: ' + why, user)
    doc.data = d
    doc.save(update_fields=['data'])
    return front(doc)


# ---------- BGL-1: dòng bill lấy giá từ báo giá (không nạp cả phiếu) ----------
def bq_check(lines, skip=None):
    """Dòng có bq (số BG) + bqi (dòng của BG): BG có thật, đang mở; còn hạn + dòng đã duyệt dưới sàn (ok) cùng hàng / đơn vị
    → {dòng HĐ: giá đã duyệt} như bill_check. Trả ({số: phiếu}, ok)."""
    ds, ok, t = {}, {}, _today()
    for i, x in enumerate(lines):
        no = x.get('bq')
        if not no or no == skip:
            continue
        if no not in ds:
            ds[no] = _get(no, 'quote')
            if not is_open(ds[no].data):
                raise ApiError('invalid', f'{no} đã đóng (máy khác vừa bán / huỷ). Bỏ giá báo giá ở dòng {i + 1} rồi thử lại', {'row': i})
        d, j = ds[no].data, x.get('bqi')
        if not isinstance(j, int) or not 0 <= j < len(d['lines']) or d.get('expOff', 0) < t:
            continue
        dl = d['lines'][j]
        if dl.get('ok') and dl['pid'] == x.get('pid') and dl['unit'] == x.get('unit'):
            ok[i] = _d(dl['price'])
    return ds, ok


def bq_done(ds, lines, inv_no, user):
    """Thanh toán xong: BG ghi SL chốt theo dòng đã bán (món không lấy = 0 → chốt một phần) + ghi chú dòng (khách nói giá khác, giá nay thấp hơn)."""
    out = []
    for no, doc in ds.items():
        mine = [{**x, 'di': x['bqi']} for x in lines if x.get('bq') == no and isinstance(x.get('bqi'), int)]
        f = on_bill(doc, mine, inv_no, Z, None, user)
        notes = [str(x['bqn']).strip()[:120] for x in mine if str(x.get('bqn') or '').strip()]
        d = copy.deepcopy(doc.data)
        d.setdefault('follow', []).append({'off': _today(), 't': f'Bán {inv_no}' + (' · ' + '; '.join(notes) if notes else ''), 'by': user.name})
        doc.data = d
        doc.save(update_fields=['data'])
        out.append(front(doc) if notes else f)
    return out

