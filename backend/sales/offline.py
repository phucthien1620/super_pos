"""OFF-1 Đợt 2 (docs/OFF-1.md mục 8, "đồng ý đợt 2" 2026-12-20): nhận bill bán lúc mất kết nối.
Cất nguyên bản (OffSale) → lập HĐ bằng chính sell() ở giờ bán. Chuyện đã xảy ra nên không từ chối: vướng nhẹ thì lập kèm cờ, không lập được thì giữ ở Cần xem.
Máy chỉ xoá bill khỏi hàng chờ khi lệnh này trả 2xx."""
import copy
import logging
import re
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from catalog.models import Product, StockDoc, StockMove
from catalog.services import GO, dec, num, stock_map
from core import phones as ph
from core.errors import ApiError
from core.gio import GIO, LATE
from core.models import OffMay, User, audit

from .models import Customer, Invoice, OffSale
from .services import TAM, balances, collect, cust_front, sale_result, save_customer, sell, vnd

log = logging.getLogger(__name__)
Z = Decimal(0)
# việc cần máy chủ lúc bán: máy đã khoá; lỡ có trong bill thì giữ lại cho Chủ xem, không đoán
KHONG = {'ret': 'đổi / trả hàng', 'src': 'bill từ báo giá / đơn đặt', 'pg': 'sửa đơn giao', 'sc': 'trả hàng sửa', 'pmh': 'phiếu mua hàng',
         'usePoints': 'dùng điểm', 'hhNow': 'trừ ngay tiền hưởng'}


class Late:
    """Chế độ gửi bù của một lần lập HĐ (core.gio.LATE)."""
    def __init__(self, at, fix):
        self.at, self.tien, self.nk, self.flags, self.kho, self._dem = at, bool(fix.get('tien')), set(fix.get('nk') or []), [], {}, {}

    def flag(self, k, t):
        if not any(f['k'] == k and f['t'] == t for f in self.flags):
            self.flags.append({'k': k, 't': t[:200]})

    def khoi(self, i, p, var, q=None):
        """Dòng i không trừ kho hàng p? q = lượng (đơn vị nhỏ nhất) để ghi lại phần chưa trừ; None = chỉ hỏi (cách cắt)."""
        key = (p.id, var.key if var else '')
        if i in self.nk:
            return True
        if key not in self._dem:
            self._dem[key] = counted(*key, self.at)
        if self._dem[key] and q:
            o = self.kho.setdefault(key, {'pid': key[0], 'vid': key[1], 'q': Z, 'n': p.name + (f' {key[1]}' if key[1] else '')})
            o['q'] += q
        return self._dem[key]


def counted(pid, vid, at):
    """Món đã được đếm / đặt lại tồn sau lúc bán: số đếm đã thiếu món này, trừ nữa là trừ hai lần."""
    from purchase.models import Count
    from stock.models import Audit, Turn
    if Turn.objects.filter(product_id=pid, vid=vid, at__gt=at).exclude(audit__st='huy').exists():
        return True
    if Count.objects.filter(product_id=pid, vid=vid, at__gt=at, st='duyet').exists():
        return True
    nos = list(StockMove.objects.filter(product_id=pid, doc__kind='dc', doc__at__gt=at, **({'variant__key': vid} if vid else {'variant': None})).values_list('doc__no', flat=True))
    if not nos:
        return False
    # phiếu điều chỉnh của đợt kiểm / phiếu đếm đã xét theo giờ đếm ở trên (duyệt sau lúc bán nhưng đếm trước thì vẫn phải trừ)
    kk = set(Count.objects.filter(adj__in=nos).values_list('adj', flat=True))
    for a in Audit.objects.filter(turns__product_id=pid).distinct():
        kk |= {a.adj, *a.done.values()}
    return bool(set(nos) - kk)


def _may(request):
    m = None
    if k := request.META.get('HTTP_X_OFF_KEY', ''):
        from core.off import _h
        m = OffMay.objects.filter(key=_h(k)).first()
    if (not m or m.gone) and not request.user.mgr:  # máy đã gỡ: bill đã thu tiền vẫn phải vào sổ, nhưng Chủ / Người nhà gửi
        raise ApiError('off_gone', 'Máy này đã bị gỡ: Chủ / Người nhà đăng nhập để gửi bill còn lại', status_code=403)
    return m


def put(d, request):
    """POST off/sales {uid, tam, by, ma, at, gen, body}: cất + lập HĐ. Gọi lại cùng uid trả kết quả cũ."""
    m, b, kind = _may(request), d.get('body'), d.get('kind') or 'ban'
    uid, tam = str(d.get('uid') or '')[:40], str(d.get('tam') or '')[:20]
    by, at = User.objects.filter(pk=d.get('by') if isinstance(d.get('by'), int) else None).first(), parse_datetime(str(d.get('at') or ''))
    if not uid or not re.fullmatch(r'T\d{1,6}-\d{4,8}', tam) or not isinstance(b, dict) or b.get('uid') != uid or not by or not at or timezone.is_naive(at) or kind not in dict(OffSale.KIND):
        raise ApiError('invalid', 'Bill gửi bù thiếu thông tin')
    now, fl = timezone.now(), []
    if at > now:  # đồng hồ máy chạy nhanh
        if at > now + timedelta(minutes=5):
            fl = [{'k': 'gio', 't': f'Đồng hồ máy chạy sai (giờ bán ghi {timezone.localtime(at):%d/%m/%Y %H:%M}): ghi theo giờ gửi'}]
        at = now
    elif at < now - timedelta(days=31):
        fl = [{'k': 'gio', 't': f'Bán ngày {timezone.localtime(at):%d/%m/%Y}, hơn 31 ngày mới gửi: kiểm lại giờ máy'}]
    with transaction.atomic():
        tot = dec(b.get('need'), 'need', min0=False) if kind == 'ban' else sum((dec((b.get('pay') or {}).get(k) or 0, 'pay') for k in ('cash', 'ck')), Z) if kind == 'thu' else Z
        o, new = OffSale.objects.get_or_create(uid=uid, defaults=dict(kind=kind, tam=tam, may=m, by=by, sent=request.user, ma=d.get('ma') is not False or by.id != request.user.id,
                                               at=at, total=tot, body=b, flags=fl, err={'code': 'moi', 'message': 'Vừa nhận'}))
    o = OffSale.objects.select_for_update(of=('self',)).select_related('inv').get(pk=o.pk)
    if new:
        from core.off import cfg
        if str(d.get('gen') or '') != cfg().gen and not Invoice.objects.filter(uid=uid).exists():
            o.err = {'code': 'gen', 'message': 'Dữ liệu trên máy chủ đã xoá làm lại sau khi bán bill này'}
            o.save(update_fields=['err'])
        elif o.kind != 'ban':
            lam(o, request)
        else:
            lap(o, request)
            if o.inv and isinstance(d.get('prints'), list):  # OFF-1 Đợt 3: lần in lúc mất máy chủ → lần in sau ghi đúng "BẢN IN LẠI lần n"
                from printing.models import Job
                if not Job.objects.filter(ref=o.inv.no).exists():
                    for i, p in enumerate(d['prints'][:10]):
                        if isinstance(p, dict) and p.get('dev') in dict(Job.DEV):
                            Job.objects.create(dev=p['dev'], title=str(p.get('title') or 'Bill')[:120] + ' · in khi mất máy chủ', ref=o.inv.no, n=i + 1, html='', st='xong', by=o.by, done=o.at)
    return out(o)


def out(o):
    r = {'st': o.st, 'tam': o.tam, 'flags': o.flags}
    if o.kind != 'ban':  # Đợt 4: no = mã khách / số phiếu thu / số báo giá; cust = hồ sơ mới (khách) hoặc nợ sau khi thu
        c = Customer.objects.filter(pk=o.ref if o.kind == 'khach' else o.body.get('cid') if o.kind == 'thu' and o.ref else None).first()
        return {**r, 'kind': o.kind, 'no': o.ref, **({'cust': cust_front(c, balances([c.id]))} if c else {}), **({'err': o.err} if o.st == 'xem' else {})}
    return {**sale_result(o.inv), **r} if o.inv else {**r, 'err': o.err}


def _who(o):
    """vào bằng mã chung: không chắc ai bấm → quyền nhân viên, không quyền thêm"""
    if not o.ma:
        return o.by
    u = copy.copy(o.by)
    u.role, u.perms, u.kt = 'nv', [], False
    return u


def lam(o, request):
    """OFF-1 Đợt 4: khách mới · thu nợ · báo giá · cần mua làm lúc mất kết nối → gọi đúng hàm đang dùng khi có máy chủ, ở giờ làm trên máy.
    Lỗi nào cũng giữ lại (st xem) cho Chủ / Người nhà xem, không làm hỏng lượt gửi."""
    from purchase import needadd
    from quotes import services as qs
    b, u, fl = copy.deepcopy(o.body), _who(o), []
    t1 = GIO.set(o.at)
    try:
        with transaction.atomic():
            if o.kind == 'khach':  # trùng SĐT hồ sơ có sẵn → dùng hồ sơ đó (bill / thu nợ / báo giá mang số tạm sẽ vào hồ sơ này)
                ns = {x for x in [ph.digits(str(b.get('phone') or ''))[-9:], *(ph.digits(str(p.get('n') or ''))[-9:] for p in b.get('phones') or [] if isinstance(p, dict))] if len(x) >= 9}
                hit = next((c for c in Customer.objects.filter(arch=False).exclude(type='walk').only('id', 'name', 'phone', 'phones', 'phone_label')
                            if ns & {ph.digits(p['n'])[-9:] for p in ph.of(c)}), None) if ns else None  # ponytail: quét mọi khách như _dup_phone
                if hit:
                    o.ref = hit.id
                    fl = [{'k': 'khach', 't': f'Khách mới "{b.get("name") or ""}" trùng SĐT hồ sơ "{hit.name}": đã gắn vào hồ sơ có sẵn, không tạo hồ sơ mới'}]
                else:
                    o.ref = save_customer({**b, 'id': '', 'dupOk': True, 'd0': 0}, u, request, create=True)['id']
            elif o.kind == 'thu':
                r = collect({**b, 'disc': 0, 'over': 'credit'}, u, request, off=True)
                o.ref = r['no']
                if (du := Decimal(str(r['rest']))) > 0:
                    fl = [{'k': 'thu', 't': f'Thu {vnd(o.total)}đ nhưng lúc gửi khách chỉ còn nợ {vnd(o.total - du)}đ (máy khác đã thu?): {vnd(du)}đ ghi trả trước'}]
            elif o.kind == 'bg':
                o.ref = qs.create(b, u, request)['doc']['no']
            else:
                needadd.add({'items': b.get('items') or []}, u, request)
                o.ref = '-'
        o.st, o.err, o.flags = 'co' if fl else 'xong', {}, o.flags + fl
    except ApiError as e:
        o.st, o.err = 'xem', {'code': e.code_, 'message': e.message, 'details': {}}
    except Exception as e:  # noqa: BLE001 — việc đã làm với khách: lỗi lạ cũng phải giữ lại
        log.exception('gửi bù %s', o.tam)
        o.st, o.err = 'xem', {'code': 'loi', 'message': f'Máy chủ chưa làm được ({type(e).__name__})', 'details': {}}
    finally:
        GIO.reset(t1)
    o.save()
    audit(request, 'off_' + o.kind, o.tam, None, {'ref': o.ref, 'st': o.st, 'by': o.by.name, 'err': o.err.get('code', '')})


def _body(o):
    """Nội dung để lập = nguyên bản + cách Chủ / Người nhà đã chọn (fix: go [dòng] thành hàng gõ tay · map {dòng: {pid, vid}} · cut {dòng: cách cắt})."""
    b = copy.deepcopy(o.body)
    for k in KHONG:
        if b.get(k) and (k != 'src' or b[k].get('no')):
            raise ApiError('khong', f'Bill có {KHONG[k]}: việc này cần máy chủ lúc bán')
    ls, f = b.get('lines') or [], o.fix
    for i, x in enumerate(ls):
        if i in (f.get('go') or []):
            ls[i] = {'pid': GO, 'vid': None, 'unit': x.get('unit'), 'qty': x.get('qty'), 'total': x.get('total'), 'note': str(x.get('nm') or x.get('note') or 'Hàng')[:200]}
        if t := (f.get('map') or {}).get(str(i)):
            x.update(pid=t['pid'], vid=t.get('vid') or None)
        if (c := (f.get('cut') or {}).get(str(i))) is not None:
            x['cut'] = c
    b['udPh'] = False  # không phát phiếu mua hàng: khách đã về
    if (c := Customer.objects.filter(pk=b.get('cid')).first()) and c.merged:
        b['cid'] = c.merged
    return b, c


def lap(o, request):
    """Lập HĐ ở giờ bán. Lỗi nào cũng giữ lại bill (st xem), không làm hỏng lượt gửi."""
    z = Late(o.at, o.fix)
    u = _who(o)
    had = Invoice.objects.filter(uid=o.uid).first()  # máy chủ đã ghi ở lần gửi đầu, chỉ câu trả lời bị mất
    t1, t2 = GIO.set(o.at), LATE.set(z)
    try:
        if not had:
            with transaction.atomic():
                b, c = _body(o)
                if c and c.merged:
                    z.flag('khach', f'Khách {c.name} đã gộp hồ sơ: ghi vào hồ sơ mới')
                r = sell(b, u, request)
                had = Invoice.objects.get(uid=o.uid)
                Invoice.objects.filter(pk=had.pk).update(sync_at=timezone.now())
                sold = {}
                for mv in StockMove.objects.filter(doc__no=had.no).select_related('variant'):
                    k = (mv.product_id, mv.variant.key if mv.variant else '')
                    sold[k] = sold.get(k, Z) + mv.qty
                am = {(x['pid'], x['vid'] or ''): x['v'] for x in r['stock'] if x['v'] < 0 <= Decimal(str(x['v'])) - sold.get((x['pid'], x['vid'] or ''), Z)}
                nm = dict(Product.objects.filter(pk__in=[k[0] for k in am]).values_list('id', 'name'))
                for (pid, vid), v in am.items():
                    z.flag('ton', f'{nm[pid]}{" " + vid if vid else ""} còn {v} sau bill này')
                for x in z.kho.values():
                    z.flag('kho', f'{x["n"]}: đã kiểm kho sau lúc bán, chưa trừ {num(x["q"])}')
    except ApiError as e:
        o.st, o.err = 'xem', {'code': e.code_, 'message': e.message, 'details': _goi(o, e)}
    except Exception as e:  # noqa: BLE001 — bill đã thu tiền: lỗi lạ cũng phải giữ lại
        log.exception('gửi bù %s', o.tam)
        o.st, o.err = 'xem', {'code': 'loi', 'message': f'Máy chủ chưa lập được ({type(e).__name__})', 'details': {}}
    finally:
        GIO.reset(t1)
        LATE.reset(t2)
    had = had or Invoice.objects.filter(uid=o.uid).first()  # lệnh HOÀN TẤT đầu tiên vừa ghi xong trong lúc đang lập
    if had:
        Invoice.objects.filter(pk=had.pk).update(tam=o.tam)
        had.refresh_from_db()
        o.inv, o.err, o.flags = had, {}, o.flags + z.flags
        o.kho = [{**x, 'q': num(x['q'])} for x in z.kho.values()]
        o.st = 'co' if o.flags else 'xong'
    o.save()
    audit(request, 'off_sale', o.tam, None, {'hd': o.inv.no if o.inv else '', 'st': o.st, 'by': o.by.name, 'flags': [f['k'] for f in o.flags], 'err': o.err.get('code', '')})


def _goi(o, e):
    """details gửi màn Cần xem: dòng vướng + hàng đích nếu hàng đã gộp."""
    d = dict(e.details) if isinstance(e.details, dict) else {}
    ls = o.body.get('lines') or []
    if 'row' not in d and d.get('pid'):
        d['row'] = next((i for i, x in enumerate(ls) if x.get('pid') == d['pid']), None)
    for i, x in enumerate(ls):
        p = Product.objects.filter(pk=x.get('pid')).first()
        if p and p.merged and str(i) not in (o.fix.get('map') or {}) and i not in (o.fix.get('go') or []):
            from catalog.merge import follower
            pid, vid = follower()(p.id, x.get('vid') or '')
            t = Product.objects.filter(pk=pid).first()
            d.update(row=i, goi={'pid': pid, 'vid': vid or None, 'name': t.name + (f' {vid}' if vid else '') if t else pid})
            break
    return d


def front(o):
    cid = o.body.get('cid')
    if isinstance(cid, str) and TAM.fullmatch(cid):  # Đợt 4: khách mới lúc mất kết nối
        cid = OffSale.objects.filter(kind='khach', tam=cid).exclude(ref='').values_list('ref', flat=True).first() or cid
    c = Customer.objects.filter(pk=cid).first()
    pay = {k: v for k, v in (o.body.get('pay') or {}).items() if v}
    w = o.body.get('walk') or ({'name': ' · '.join(x for x in (o.body.get('name'), o.body.get('phone')) if x)} if o.kind == 'khach' else {})
    ls = o.body.get('lines') or o.body.get('items') or []
    nm = dict(Product.objects.filter(pk__in=[x.get('pid') for x in ls if isinstance(x, dict)]).values_list('id', 'name')) if o.kind in ('bg', 'mua') else {}
    return {'id': o.id, 'kind': o.kind, 'ref': o.ref, 'tam': o.tam, 'uid': o.uid, 'st': o.st, 'err': o.err, 'flags': o.flags, 'kho': o.kho, 'hd': o.inv.no if o.inv else '', 'by': o.by.name, 'sent': o.sent.name,
            'may': f'T{o.may.no} · {o.may.name}' if o.may else '', 'at': timezone.localtime(o.at).strftime('%d/%m %H:%M'), 'sentAt': timezone.localtime(o.sent_at).strftime('%d/%m %H:%M'),
            'cid': cid, 'who': c.name if c else w.get('name') or 'Khách mua nhanh', 'total': num(o.total), 'pay': pay, 'change': o.body.get('change') or 0,
            'lines': [{'pid': x.get('pid'), 'vid': x.get('vid'), 'nm': x.get('nm') or x.get('note') or nm.get(x.get('pid')) or x.get('pid'), 'unit': x.get('unit'), 'qty': x.get('qty'),
                       'total': x.get('total') if 'total' in x else (x.get('price') or 0) * (x.get('qty') or 0) if o.kind == 'bg' else None, **({'cut': x['cut'].get('q')} if isinstance(x.get('cut'), dict) else {})} for x in ls if isinstance(x, dict)],
            'fix': o.fix, 'log': o.log}


def xem(request):
    """GET off/sales (Chủ / Người nhà): bill cần xem, cũ trước · ?since=ISO: bill gửi bù sau thời điểm đó (đầu trang Sổ quỹ / Báo cáo)."""
    if not request.user.mgr:
        raise ApiError('forbidden', 'Chỉ Chủ / Người nhà', status_code=403)
    q = OffSale.objects.select_related('by', 'sent', 'may', 'inv')
    held = list(q.filter(st='xem').order_by('at'))
    r = {'rows': [front(o) for o in q.filter(st__in=('xem', 'co')).order_by('at')[:300]], 'held': {'n': len(held), 'sum': num(sum((o.total for o in held), Z))}}
    from core.models import OffCfg
    ngay = timezone.now()
    r['now'], r['lag'] = ngay.isoformat(), []
    if (c := OffCfg.objects.filter(pk=1).first()) and c.on and c.ban:  # máy có thể còn bill chưa gửi: lần nối cuối còn bill, hoặc quá 15 phút chưa nối
        r['lag'] = [{'no': m.no, 'name': m.name, 'pend': m.pend, 'seen': m.seen.isoformat() if m.seen else None} for m in OffMay.objects.filter(gone=None, seen__isnull=False).order_by('no')
                    if m.pend or m.seen < ngay - timedelta(minutes=15)]
    if t := parse_datetime(request.GET.get('since', '').replace(' ', '+')):
        ls = list(OffSale.objects.filter(sent_at__gt=t, inv__isnull=False).values_list('total', flat=True))
        r['moi'] = {'n': len(ls), 'sum': num(sum(ls, Z))}
    return r


@transaction.atomic
def act(oid, d, request):
    """POST off/sales/<id> (Chủ / Người nhà) {a}: ok đã xem · tru / khongtru kho món đã kiểm · lai {go, nk, map, cut, tien} lập lại · bo {why} (chỉ Chủ)."""
    u, a = request.user, d.get('a')
    if not u.mgr:
        raise ApiError('forbidden', 'Chỉ Chủ / Người nhà xử lý', status_code=403)
    o = OffSale.objects.select_for_update(of=('self',)).select_related('inv', 'by', 'sent', 'may').filter(pk=oid).first()
    if not o:
        raise ApiError('not_found', 'Không có bill này', status_code=404)
    if o.st not in ('xem', 'co'):
        raise ApiError('done', f'{o.tam} đã xử lý rồi ({o.done_by or "máy"})', status_code=409)
    txt = ''
    if o.st == 'co' and a == 'ok':
        o.flags = [f for f in o.flags if f['k'] == 'kho' and o.kho]  # phần kho phải chọn trừ / không trừ
        txt = 'Đã xem'
    elif o.st == 'co' and a in ('tru', 'khongtru') and o.kho:
        if a == 'tru':
            doc = StockDoc.objects.create(no=f'{o.inv.no}-K', kind='bh', why=f'Trừ kho bill gửi bù {o.tam}', by=u)
            ps = Product.objects.prefetch_related('vars').in_bulk([x['pid'] for x in o.kho])
            for x in o.kho:
                p = ps[x['pid']]
                StockMove.objects.create(doc=doc, product=p, variant=next((v for v in p.vars.all() if v.key == x['vid']), None) if x['vid'] else None, qty=-Decimal(str(x['q'])))
        o.kho, o.flags = [], [f for f in o.flags if f['k'] != 'kho']
        txt = 'Vẫn trừ kho' if a == 'tru' else 'Không trừ kho'
    elif o.st == 'xem' and a == 'lai' and o.kind != 'ban':
        lam(o, request)
        if o.st == 'xem':
            o.log = [*o.log, _lg(u, 'Làm lại chưa được: ' + o.err.get('message', ''))]
            o.save(update_fields=['log'])
            return front(o)
        txt = f'Làm lại được · {o.ref}'
    elif o.st == 'xem' and a == 'lai':
        n = len(o.body.get('lines') or [])
        row = lambda v: isinstance(v, int) and 0 <= v < n  # noqa: E731
        f = dict(o.fix)
        for k in ('go', 'nk'):
            f[k] = sorted({*(f.get(k) or []), *[i for i in d.get(k) or [] if row(i)]})
        for k in ('map', 'cut'):
            f[k] = {**(f.get(k) or {}), **{str(i): v for i, v in (d.get(k) or {}).items() if str(i).isdigit() and int(i) < n and isinstance(v, dict)}}
        f['tien'] = bool(f.get('tien') or d.get('tien'))
        o.fix = f
        lap(o, request)
        if o.st == 'xem':
            o.log = [*o.log, _lg(u, 'Lập lại chưa được: ' + o.err.get('message', ''))]
            o.save(update_fields=['log'])
            return front(o)
        txt = f'Lập {o.inv.no}' + ''.join(t for k, t in (('go', ' · ghi thành hàng gõ tay'), ('nk', ' · không trừ kho'), ('map', ' · đổi hàng'), ('cut', ' · đổi cách cắt'), ('tien', f' · theo tiền đã thu {vnd(o.total)}đ')) if f.get(k))
    elif o.st == 'xem' and a == 'bo':
        why = str(d.get('why') or '').strip()[:200]
        if u.role != 'chu':
            raise ApiError('forbidden', 'Bỏ bill: chỉ Chủ', status_code=403)
        if len(why) < 3:
            raise ApiError('invalid', 'Ghi lý do bỏ bill', {'field': 'why'})
        o.st, txt = 'bo', 'Bỏ bill: ' + why
        audit(request, 'off_bo', o.tam, {'total': num(o.total)}, {'why': why})
    else:
        raise ApiError('invalid', 'Không làm được việc này')
    if o.st == 'co' and not o.flags:
        o.st = 'xong'
    o.log = [*o.log, _lg(u, txt)]
    if o.st in ('xong', 'bo'):
        o.done_by, o.done_at = u.name, timezone.now()
    o.save()
    ks = [(x['pid'], x.get('vid') or '') for x in o.body.get('lines') or [] if x.get('pid')]
    return {**front(o), 'stock': _ton(ks)}


def _ton(ks):
    ps = {p.id: p for p in Product.objects.filter(pk__in=[k[0] for k in ks])}
    m = stock_map(list(ps))
    return [{'pid': p, 'vid': v or None, 'v': num(m.get((p, v or ''), Z))} for p, v in ks if p in ps]


def _lg(u, t):
    return {'at': timezone.localtime().strftime('%d/%m %H:%M'), 'by': u.name, 't': t}
