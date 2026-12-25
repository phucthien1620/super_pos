"""CM-1 ("đồng ý" 2026-11-22, wireframe cm-1.html): thêm hàng cần mua ngay tại POS (mọi người đứng quầy).
POST purchase/need/add {pid, vid, qty (đơn vị nhỏ nhất), why, note, add, cnt?} → máy chủ gộp từng món (hai quầy cùng thêm không đè nhau):
đã có → giữ số lớn hơn (add = cộng dồn); cnt (tồn đếm, tuỳ ý) → ghi kiểm như Báo kho (lệch chờ duyệt) · {undo: {pid, vid, prev}} hoàn tác lần thêm vừa rồi.
GET purchase/need/hint?pid=&vid= → bán 30 ngày (đơn vị nhỏ nhất, trừ trả hàng) + dòng Cần mua đang có. Không có vốn / giá nhập."""
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from catalog.models import Product, StockMove
from catalog.services import dec, num
from core.errors import ApiError
from core.models import audit

from .models import Board

MAX = 100  # CM-2: tối đa món mỗi lượt
WHY = {'sap': 'Sắp hết', 'hoi': 'Khách hỏi', 'du': 'Dự trữ / mùa', 'ct': 'Cho công trình', 'khac': 'Khác'}


def _item(pid, vid):
    p = Product.objects.filter(pk=pid).first()
    if not p:
        raise ApiError('invalid', 'Không có hàng')
    vid = vid or ''
    if (p.attrs is not None) != bool(vid) or (vid and not p.vars.filter(key=vid).exists()):
        raise ApiError('invalid', f'{p.name}: chọn loại')
    return p, vid


def _key(x):
    return (x.get('pid'), x.get('vid') or '')


def _hint(p, vid, need):
    since = timezone.now() - timedelta(days=30)
    mv = StockMove.objects.filter(product=p, doc__kind__in=('bh', 'th'), doc__at__gte=since)
    if vid:
        mv = mv.filter(variant__key=vid)
    sold = -(mv.aggregate(s=Sum('qty'))['s'] or Decimal(0))
    have = next((x for x in need if _key(x) == (p.id, vid)), None)
    return {'sold30': num(max(sold, Decimal(0))), 'have': {k: have[k] for k in ('qty', 'by', 'src', 'note') if k in have} if have else None}


def hint(q):
    """một món (?pid=&vid=) hoặc nhiều món (CM-2: ?ids=pid|vid,pid|vid … ≤ 100) → {items: {"pid|vid": hint}}"""
    b = Board.objects.filter(pk='need').first()
    need = b.value if b else []
    if q.get('ids') is not None:
        out = {}
        for k in [x for x in str(q.get('ids')).split(',') if x][:MAX]:
            pid, _, vid = k.partition('|')
            try:
                p, vid = _item(pid, vid)
            except ApiError:
                continue  # hàng đã xoá / đổi loại: bỏ qua, máy khách để trống gợi ý
            out[k] = _hint(p, vid, need)
        return {'items': out}
    p, vid = _item(q.get('pid'), q.get('vid'))
    return _hint(p, vid, need)


def _undo(need, u, user):
    p, vid = _item(u.get('pid'), u.get('vid'))
    cur = next((x for x in need if _key(x) == (p.id, vid)), None)
    if cur and not user.mgr and cur.get('by') != user.name and not u.get('prev'):
        raise ApiError('forbidden', f'{p.name}: dòng này của người khác', status_code=403)
    need = [x for x in need if _key(x) != (p.id, vid)]
    if isinstance(u.get('prev'), dict):
        need.append(u['prev'])
    return need, p.id


def _merge(need, it, p, vid, qty, user):
    why = it.get('why') if it.get('why') in WHY else 'khac'
    note = str(it.get('note') or '').strip()[:200]
    i = next((k for k, x in enumerate(need) if _key(x) == (p.id, vid)), None)
    prev = dict(need[i]) if i is not None else None
    if prev:
        x = dict(prev)
        x['qty'] = num(dec(prev.get('qty') or 0, 'qty') + qty) if it.get('add') else num(max(dec(prev.get('qty') or 0, 'qty'), qty))
        x['asks'] = int(prev.get('asks') or 0) + (why == 'hoi')
        if note:
            x['note'] = (str(prev.get('note') or '') + ' · ' + note).strip(' ·')[:200]
        x.pop('buy', None)  # SL dự kiến (đơn vị mua) tính lại theo SL mới
        need[i] = x
    else:
        x = {'pid': p.id, 'vid': vid or None, 'qty': num(qty), 'src': f'POS · {user.name} · {WHY[why]}', 'asks': int(why == 'hoi'), 'by': user.name, **({'note': note} if note else {})}
        need.append(x)
    return x, prev, why


@transaction.atomic
def add(d, user, request):
    """một món {pid, vid, qty, …} như CM-1, hoặc cả lượt (CM-2) {items: [...] ≤ 100} — một giao dịch: một món lỗi thì không món nào ghi.
    undo: {pid, vid, prev} hoặc danh sách (hoàn tác cả lượt)."""
    from .services import send_count, state
    b = Board.objects.select_for_update().filter(pk='need').first()
    need = list(b.value) if b else []
    if d.get('undo'):
        us = d['undo'] if isinstance(d['undo'], list) else [d['undo']]
        if not all(isinstance(u, dict) for u in us) or len(us) > MAX:
            raise ApiError('invalid', 'Hoàn tác không hợp lệ')
        ids = []
        for u in us:
            need, pid = _undo(need, u, user)
            ids.append(pid)
        Board.objects.update_or_create(pk='need', defaults={'value': need})
        audit(request, 'need_add_undo', ids[0] if len(ids) == 1 else f'{len(ids)} món', None, {'ids': ids[:MAX]})
        return {'pur': state(user)}
    many = isinstance(d.get('items'), list)
    items = d['items'] if many else [d]
    if not items:
        raise ApiError('invalid', 'Danh sách chưa có món')
    if len(items) > MAX:
        raise ApiError('invalid', f'Tối đa {MAX} món mỗi lượt')
    rows, seen, cnts = [], set(), []
    for i, it in enumerate(items):
        if not isinstance(it, dict):
            raise ApiError('invalid', 'Dòng không hợp lệ', {'row': i})
        try:
            p, vid = _item(it.get('pid'), it.get('vid'))
            qty = dec(it.get('qty'), 'qty', i)
            if it.get('cnt') not in (None, ''):
                dec(it['cnt'], 'Tồn đếm', i)
        except ApiError as e:
            if not many:
                raise
            raise ApiError('invalid', f'Dòng {i + 1}: {e.message}', {'row': i}) from None
        if qty <= 0:
            raise ApiError('invalid', f'Dòng {i + 1} ({p.name}): gõ SL dự tính' if many else 'Gõ SL dự tính', {'field': 'qty', 'row': i})
        if (p.id, vid) in seen:
            raise ApiError('invalid', f'Dòng {i + 1} ({p.name}): trùng món', {'row': i})
        seen.add((p.id, vid))
        rows.append((it, p, vid, qty))
        if it.get('cnt') not in (None, ''):  # có tồn đếm → ghi kiểm như Báo kho (khớp tự ghi, lệch chờ duyệt); SL cần mua gộp ở dưới
            why = it.get('why')
            cnts.append({'pid': p.id, 'vid': vid, 'cnt': it['cnt'], 'need': 0, 'src': 'hoi' if why == 'hoi' else 'sap', 'note': str(it.get('note') or '')[:200]})
    if cnts:  # một phiếu báo kho cho cả lượt
        send_count({'shelf': 'POS', 'items': cnts}, user, request)
        b = Board.objects.select_for_update().filter(pk='need').first()
        need = list(b.value) if b else []
    res = []
    for it, p, vid, qty in rows:
        x, prev, why = _merge(need, it, p, vid, qty, user)
        res.append({'row': x, 'prev': prev})
        audit(request, 'need_add', p.id, None, {'vid': vid, 'qty': str(qty), 'add': bool(it.get('add')), 'why': why})
    Board.objects.update_or_create(pk='need', defaults={'value': need})
    return {'pur': state(user), 'res': res} if many else {'pur': state(user), **res[0]}
