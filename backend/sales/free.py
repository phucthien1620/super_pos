"""LV-2 mẫu chung "Món ngoài danh mục" ("DUYỆT WIREFRAME LV-2" bản 3 + "đồng ý" 2026-11-19, wireframes/lv-2.html).
Một danh sách cho Hàng gõ tay (go) · Linh kiện mua ngoài (lk) · Hàng tự do (td). Đợt 1 chỉ POS (go) ghi vào; lk / td là đợt 2.
Nhân viên: xem tên + giá (không vốn); Chủ / Người nhà: vốn + thêm / sửa / xoá (ghi nhật ký). Sửa / xoá không đổi bill cũ."""
import unicodedata
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from catalog.services import GO, dec, num
from core.errors import ApiError
from core.models import audit

from .models import FreeItem, InvoiceLine

W = ('go', 'lk', 'td')
TOP = 50
CAP = 300  # ponytail: tìm trả tối đa 300 tên khớp (gõ thêm chữ để thu hẹp); phân trang khi danh sách thật vượt nhiều nghìn tên trùng chữ


def fkey(s):
    """Khoá so trùng: bỏ dấu, đ → d, chữ thường, gộp khoảng trắng (Q5). Giống frontend lib/free.ts fkey."""
    s = unicodedata.normalize('NFD', str(s or '')).replace('đ', 'd').replace('Đ', 'd')
    return ' '.join(''.join(c for c in s if not unicodedata.combining(c)).lower().split())[:200]


def _out(r, mgr):
    o = {'id': r.id, 'name': r.name, 'unit': r.unit, 'price': num(r.price), 'n': r.n, 'at': r.at.isoformat() if r.at else None, 'w': r.w, 'tmp': r.tmp}
    if mgr:
        o['cost'] = num(r.cost) if r.cost is not None else None
    return o


def listing(user, q='', w=''):
    """GET sales/free?q=&w=go: không gõ = 50 tên dùng nhiều nhất · gõ = mọi tên khớp (tối đa CAP). w = lọc nơi dùng (trống = tất cả).
    total = số tên cả danh sách, wn = số tên khớp khi không lọc nơi dùng (nút "Xem trong Tất cả (n)")."""
    k, qs = fkey(q), FreeItem.objects.order_by('-n', '-at', 'id')
    if k:
        qs = qs.filter(key__contains=k)
    rs = list(qs[:CAP] if k else qs)
    hit = [r for r in rs if not w or w in r.w]
    return {'rows': [_out(r, user.mgr) for r in hit[:CAP if k else TOP]], 'total': FreeItem.objects.count(), 'wn': len(rs)}


def use(name, unit, price, cost, w, at=None):
    """Bán / dùng một tên: chưa có → thêm; có → +1 lần, giá / đơn vị / ngày gần nhất; vốn chỉ đổi khi gõ (None = giữ)."""
    k = fkey(name)
    if not k:
        return
    r, _ = FreeItem.objects.select_for_update().get_or_create(key=k, defaults={'name': ' '.join(str(name).split())[:200]})
    r.n += 1
    r.unit, r.price, r.at = (unit or 'cái')[:20], price, at or timezone.now()
    if cost is not None:
        r.cost = cost
    if w not in r.w:
        r.w = [*r.w, w]
    r.save()


def _data(d, i=None):
    name = ' '.join(str(d.get('name') or '').split())[:200]
    if not fkey(name):
        raise ApiError('invalid', 'Gõ tên món', {'field': 'name'})
    price = dec(d.get('price') or 0, 'price')
    cost = dec(d['cost'], 'cost') if d.get('cost') not in (None, '') else None
    if price < 0 or (cost is not None and cost < 0):
        raise ApiError('invalid', 'Giá / vốn không âm', {'field': 'price' if price < 0 else 'cost'})
    dup = FreeItem.objects.filter(key=fkey(name)).exclude(pk=i).first()
    if dup:
        raise ApiError('dup', f'"{dup.name}" đã có trong danh sách', {'field': 'name', 'id': dup.id}, status_code=409)
    return {'name': name, 'key': fkey(name), 'unit': str(d.get('unit') or '').strip()[:20] or 'cái', 'price': price, 'cost': cost}


@transaction.atomic
def add(d, user, request):
    """POST (Chủ / Người nhà): thêm tên chưa dùng · Hoàn tác xoá gửi lại n, w, at, tmp của dòng vừa xoá."""
    x = _data(d)
    w = [v for v in d.get('w') or [] if v in W] or ['go']
    try:
        r = FreeItem.objects.create(**x, w=w, n=max(0, int(d.get('n') or 0)), tmp=str(d.get('tmp') or '')[:40],
                                    at=parse_datetime(str(d.get('at') or '')))
    except (IntegrityError, ValueError, TypeError) as e:
        raise ApiError('invalid', 'Dữ liệu không hợp lệ', {'field': 'name'}) from e
    audit(request, 'free_add', r.id, None, {'name': r.name, 'price': num(r.price)})
    return _out(r, True)


@transaction.atomic
def edit(i, d, user, request):
    r = FreeItem.objects.select_for_update().filter(pk=i).first()
    if not r:
        raise ApiError('not_found', 'Tên này đã bị xoá', status_code=404)
    before = _out(r, True)
    for k, v in _data(d, i).items():
        setattr(r, k, v)
    r.save()
    audit(request, 'free_edit', r.id, before, _out(r, True))
    return _out(r, True)


@transaction.atomic
def drop(i, user, request):
    r = FreeItem.objects.filter(pk=i).first()
    if not r:
        raise ApiError('not_found', 'Tên này đã bị xoá', status_code=404)
    o = _out(r, True)
    r.delete()
    audit(request, 'free_del', i, o, None)
    return o


def hist(cid, name, user):
    """GET sales/free/hist?cid=&name=: khách này mua cùng tên (3 lần gần nhất) + giá chung gần nhất của tên đó."""
    k = fkey(name)
    if not k:
        return {'rows': [], 'last': None}
    rows = []
    if cid:
        for ln in InvoiceLine.objects.filter(product_id=GO, inv__customer_id=cid).exclude(note='').select_related('inv').order_by('-id')[:2000]:
            if fkey(ln.note) == k:
                rows.append({'no': ln.inv.no, 'at': ln.inv.at.isoformat(), 'q': num(ln.qty), 'unit': ln.unit,
                             'price': num(ln.total / ln.qty) if ln.qty else 0})
                if len(rows) == 3:
                    break
    r = FreeItem.objects.filter(key=k).first()
    return {'rows': rows, 'last': {'price': num(r.price), 'unit': r.unit, 'at': r.at.isoformat() if r.at else None} if r else None}


def go_cost(x, user, i):
    """Vốn gõ tay một đơn vị (Chủ / Người nhà); nhân viên gửi → bỏ qua (None = tính % giá bán)."""
    if not user.mgr or x.get('cost') in (None, ''):
        return None
    c = dec(x['cost'], 'cost', i)
    if c < 0:
        raise ApiError('invalid', f'Dòng {i + 1}: vốn không âm', {'row': i, 'field': 'cost'})
    return Decimal(c)
