"""KH khách hỏi · chưa có ("đồng ý KH-1…KH-6", wireframe khach-hoi.html): ghi một lần bấm (không bắt buộc khách), cùng món = cộng lần hỏi.
Loại chưa khai: khoá = hàng + vk; hàng chưa có: khoá = tên không dấu. Chủ / Người nhà: bỏ qua (lý do) · thêm thành loại (khai ở hồ sơ hàng — có loại thật
thì máy tự chuyển "đã thêm") · thêm thành hàng mới (hàng tạo kèm mã món hỏi → nối ngay). Đã thêm → một dòng Cần mua "Khách hỏi · n lần".
Báo khách khi có hàng: món đã thêm, tồn > 0, lần hỏi có SĐT, chưa báo."""
import re
import unicodedata
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from catalog.models import Product, StockMove, Variant
from catalog.services import dec, num
from core.errors import ApiError

from .models import Ask, AskEv, Board

UNDO = timedelta(minutes=10)  # người ghi tự hoàn tác / sửa chi tiết lần vừa ghi


def nk(s):
    """tên không dấu, chữ thường, gộp khoảng trắng (Ø → o như cách gõ)"""
    s = unicodedata.normalize('NFD', str(s or '')).replace('đ', 'd').replace('Đ', 'd')
    return re.sub(r'\s+', ' ', ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower().replace('ø', 'o')).strip()


def _row(a, days, mgr):
    evs = list(a.evs.all())
    cut = timezone.now() - timedelta(days=days) if days else None
    return {'id': a.id, 'kind': a.kind, 'pid': a.product_id, 'vk': a.vk or None, 'name': a.name, 'st': a.st, 'why': a.why,
            'n': sum(1 for e in evs if not cut or e.at >= cut), 'all': len(evs),
            'last': timezone.localtime(max(e.at for e in evs)).strftime('%d/%m') if evs else '',
            'phones': sum(1 for e in evs if e.phone), **({'done': timezone.localtime(a.done_at).strftime('%d/%m')} if a.done_at else {})}


def _need(a, user):
    """món đã thêm → Cần mua (gộp nếu đã có: cộng số lần hỏi)"""
    n = a.evs.count()
    q = max([e.qty for e in a.evs.all() if e.qty] or [Decimal(0)])
    b, _ = Board.objects.select_for_update().get_or_create(pk='need', defaults={'value': []})
    need, vid = list(b.value), a.vk or None
    x = next((y for y in need if y['pid'] == a.product_id and (y.get('vid') or None) == vid), None)
    if x:
        x['asks'] = x.get('asks', 0) + n
        x['qty'] = max(x.get('qty') or 0, num(q))
    else:
        need.append({'pid': a.product_id, 'vid': vid, 'qty': num(q), 'src': f'Khách hỏi · {n} lần', 'asks': n, 'by': user.name})
    b.value = need
    b.save(update_fields=['value'])


def _done(a, user, pid=None):
    a.st, a.done_at = 'them', timezone.now()
    if pid:
        a.product_id = pid
    a.save(update_fields=['st', 'done_at', 'product'])
    _need(a, user)


@transaction.atomic
def sync(user):
    """loại khách hỏi đã được khai (Hàng hoá, Nhập hàng, Khung…) → tự chuyển "đã thêm" + vào Cần mua"""
    for a in Ask.objects.select_for_update().filter(st='mo', kind='v'):
        if Variant.objects.filter(product_id=a.product_id, key=a.vk, gone=False).exists():
            _done(a, user)
    for a in Ask.objects.select_for_update(of=('self',)).filter(st='mo', kind='n', product__st='ban').select_related('product'):  # HHD-1: hàng NCC có → Bắt đầu bán
        if not a.vk or not (Variant.objects.filter(product_id=a.product_id, key=a.vk, gone=False).values_list('ov', flat=True).first() or {}).get('st'):
            _done(a, user)  # HHG-1: loại Chưa bán → chỉ "đã thêm" khi loại đó thành Đang bán


def rows(prm, user):
    sync(user)
    days = {'7': 7, '30': 30}.get(str(prm.get('days') or '30'), 0)
    since = timezone.now() - timedelta(days=30)
    qs = Ask.objects.filter(st='mo') | Ask.objects.filter(done_at__gte=since)
    out = [_row(a, days, user.mgr) for a in qs.prefetch_related('evs').order_by('-at')]
    return sorted(out, key=lambda r: (r['st'] != 'mo', -r['n'], -r['all']))


def history(aid):
    a = Ask.objects.filter(pk=aid).first()
    if not a:
        raise ApiError('not_found', 'Không có món này', status_code=404)
    return {'id': a.id, 'name': a.name, 'ev': [{'id': e.id, 'at': timezone.localtime(e.at).strftime('%d/%m %H:%M'), 'by': e.by.name,
                                                'who': e.who, 'phone': e.phone,
                                                'qty': num(e.qty), 'note': e.note} for e in a.evs.select_related('by').order_by('-at')]}


def _ev(e, d):
    e.who, e.note = str(d.get('who') or '').strip()[:80], str(d.get('note') or '').strip()[:200]
    e.phone = re.sub(r'[^\d+ ]', '', str(d.get('phone') or ''))[:20].strip()
    e.qty = dec(d.get('qty'), 'qty', allow_none=True)


@transaction.atomic
def add(d, user):
    """ghi +1 lần hỏi: kind v {pid, vk, name} · kind t {name} · kind n {pid} (hàng Chưa bán, NCC có); khách / SĐT / SL / ghi chú tuỳ chọn"""
    kind = d.get('kind')
    if kind == 'v':
        p = Product.objects.filter(pk=d.get('pid')).first()
        vk = str(d.get('vk') or '').strip()[:80]
        if not p or p.attrs is None or not vk or len(vk.split('-')) != len(p.attrs):
            raise ApiError('invalid', 'Chọn đủ giá trị từng thuộc tính', {'field': 'vk'})
        if Variant.objects.filter(product=p, key=vk, gone=False).exists():
            raise ApiError('invalid', 'Loại này đã có: chọn trong bảng', {'field': 'vk'})
        name = str(d.get('name') or f'{p.name} {vk}').strip()[:160]
        a = (Ask.objects.select_for_update().filter(st='mo', kind='v', product=p, vk=vk).first()
             or Ask.objects.create(kind='v', product=p, vk=vk, name=name, nk=nk(name)))
    elif kind == 'n':  # HHD-1 đợt 2: hàng "Chưa bán (NCC có)" — khoá = hàng · HHG-1 W3: loại Chưa bán — khoá = hàng + loại (vk)
        p, vk = Product.objects.filter(pk=d.get('pid')).first(), str(d.get('vk') or '')
        v = Variant.objects.filter(product=p, key=vk, gone=False).first() if p and vk else None
        if not p or (p.st != 'ncc' if not vk else not v or (v.ov or {}).get('st') != 'ncc'):
            raise ApiError('invalid', 'Hàng / loại này không ở trạng thái Chưa bán (NCC có)', {'field': 'pid'})
        name = f'{p.name} {d.get("name") or vk}'.strip()[:160] if vk else p.name[:160]
        a = (Ask.objects.select_for_update().filter(st='mo', kind='n', product=p, vk=vk).first()
             or Ask.objects.create(kind='n', product=p, vk=vk, name=name, nk=nk(name)))
    elif kind == 't':
        name = re.sub(r'\s+', ' ', str(d.get('name') or '')).strip()[:160]
        if not name:
            raise ApiError('invalid', 'Gõ tên hàng khách hỏi', {'field': 'name'})
        a = Ask.objects.select_for_update().filter(st='mo', kind='t', nk=nk(name)).first() or Ask.objects.create(kind='t', name=name, nk=nk(name))
    else:
        raise ApiError('invalid', 'Thiếu loại món khách hỏi', {'field': 'kind'})
    e = AskEv(ask=a, by=user)
    _ev(e, d)
    e.save()
    return {'ev': e.id, 'row': _row(a, 30, user.mgr)}


def _own(eid, user):
    e = AskEv.objects.select_related('ask').filter(pk=eid).first()
    if not e:
        raise ApiError('not_found', 'Không có lần hỏi này', status_code=404)
    if not user.mgr and (e.by_id != user.id or timezone.now() - e.at > UNDO):
        raise ApiError('forbidden', 'Chỉ người ghi sửa / hoàn tác trong 10 phút', status_code=403)
    return e


@transaction.atomic
def ev_edit(eid, d, user):
    e = _own(eid, user)
    _ev(e, d)
    e.save()
    return {'ev': e.id, 'row': _row(e.ask, 30, user.mgr)}


@transaction.atomic
def ev_undo(eid, user):
    e = _own(eid, user)
    a = e.ask
    e.delete()
    if a.st == 'mo' and not a.evs.exists():
        a.delete()
        return {'row': None}
    return {'row': _row(a, 30, user.mgr)}


@transaction.atomic
def act(aid, d, user):
    """Chủ / Người nhà: bo {why} · link {pid} (hàng mới tạo từ món hỏi)"""
    a = Ask.objects.select_for_update().filter(pk=aid, st='mo').first()
    if not a:
        raise ApiError('invalid', 'Món này đã xử lý')
    if d.get('a') == 'bo':
        a.st, a.why, a.done_at = 'bo', str(d.get('why') or '').strip()[:120] or 'không ghi', timezone.now()
        a.save(update_fields=['st', 'why', 'done_at'])
    elif d.get('a') == 'link':
        link(a.id, d.get('pid'), user)
        a.refresh_from_db()
    else:
        raise ApiError('invalid', 'Không rõ thao tác')
    return _row(a, 30, user.mgr)


def link(aid, pid, user):
    """hàng mới tạo từ "Thêm thành hàng mới" (catalog.save_product nhận ask) → đã thêm + Cần mua"""
    a = Ask.objects.select_for_update().filter(pk=aid, st='mo').first()
    if a and Product.objects.filter(pk=pid).exists():
        a.vk = ''
        a.save(update_fields=['vk'])
        _done(a, user, pid)


def remind(user):
    """Việc cần làm · Báo khách có hàng: món đã thêm, tồn > 0, lần hỏi có SĐT chưa báo"""
    out = []
    for e in AskEv.objects.filter(ask__st='them', told=False).exclude(phone='').select_related('ask'):
        a = e.ask
        if not a.product_id:
            continue
        qs = StockMove.objects.filter(product_id=a.product_id, **({'variant__key': a.vk} if a.vk else {'variant__isnull': True}))
        if (qs.aggregate(q=Sum('qty'))['q'] or 0) > 0:
            out.append({'id': e.id, 'name': a.name, 'pid': a.product_id, 'vid': a.vk or None, 'who': e.who, 'phone': e.phone,
                        'd': timezone.localtime(e.at).strftime('%d/%m')})
    return out


def told(eid, user):
    n = AskEv.objects.filter(pk=eid).update(told=True)
    if not n:
        raise ApiError('not_found', 'Không có lần hỏi này', status_code=404)
    return remind(user)
