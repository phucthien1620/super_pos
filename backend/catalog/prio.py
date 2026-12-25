"""UT-1 (DUYỆT WIREFRAME ut-1.html): cờ ưu tiên bán (kín). Chỉ Chủ / Người nhà cắm / gỡ; nhân viên chỉ thấy (to_front gửi cho mọi vai).
POST {ids, on, vs?, why?, until?} — vs (chọn loại) chỉ khi một hàng; nhiều hàng = cả hàng. Ghi thẳng cột prio (không qua lưu hồ sơ: sửa hồ sơ không mất cờ)."""
from datetime import date, timedelta

from django.db import transaction
from django.utils import timezone

from core.errors import ApiError
from core.models import audit

from .models import Product


@transaction.atomic
def set_prio(d, user, request=None):
    if not user.mgr:
        raise ApiError('forbidden', 'Chỉ Chủ / Người nhà cắm cờ ưu tiên bán', status_code=403)
    ids = [str(x) for x in dict.fromkeys(d.get('ids') or []) if x][:2000]
    ps = list(Product.objects.select_for_update().filter(pk__in=ids))
    if not ps:
        raise ApiError('invalid', 'Chưa chọn hàng', {'field': 'ids'})
    now = timezone.now()
    if not d.get('on'):
        Product.objects.filter(pk__in=[p.id for p in ps]).update(prio=None, updated=now)
        if request:
            audit(request, 'prio:off', ','.join(p.id for p in ps)[:200], {p.id: p.prio for p in ps}, None)
        return {'ids': [p.id for p in ps], 'prio': None}
    why = str(d.get('why') or '').strip()
    if len(why) > 120:
        raise ApiError('invalid', 'Lời gợi ý tối đa 120 chữ', {'field': 'why'})
    until = str(d.get('until') or '').strip()
    if until:
        try:
            u = date.fromisoformat(until)
        except ValueError:
            raise ApiError('invalid', 'Ngày tự gỡ không hợp lệ', {'field': 'until'}) from None
        today = timezone.localdate()
        if u < today or u > today + timedelta(days=366):
            raise ApiError('invalid', 'Ngày tự gỡ: từ hôm nay tới một năm', {'field': 'until'})
    vs = [str(x) for x in dict.fromkeys(d.get('vs') or []) if x]
    if vs:
        if len(ps) != 1:
            raise ApiError('invalid', 'Chọn loại chỉ khi cắm cờ một hàng', {'field': 'vs'})
        have = set(ps[0].vars.filter(gone=False).values_list('key', flat=True))
        if not set(vs) <= have:
            raise ApiError('invalid', 'Loại không có trong hàng', {'field': 'vs'})
    pr = {**({'vs': vs} if vs else {}), **({'why': why} if why else {}), **({'until': until} if until else {}),
          'by': user.name, 'at': timezone.localdate().isoformat()}
    Product.objects.filter(pk__in=[p.id for p in ps]).update(prio=pr, updated=now)
    if request:
        audit(request, 'prio:on', ','.join(p.id for p in ps)[:200], {p.id: p.prio for p in ps}, pr)
    return {'ids': [p.id for p in ps], 'prio': pr}
