"""Hàng đợi in (bước 8). Máy quầy: POST lệnh in, hỏi trạng thái. Print Agent (khoá riêng, L2): hỏi lệnh kế, báo xong / lỗi.
L3: máy in đích theo loại (k80 / a4 / tem) → tên máy in Windows do Chủ / Người nhà chọn (cấu hình printers)."""
import hashlib
import hmac
import re
import secrets
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from catalog.services import setting
from core.errors import ApiError
from core.models import audit

from .models import Agent, Job

MAX_HTML = 2_000_000
STALE = 60  # giây: lệnh còn chờ quá lâu → máy quầy báo "Máy in chính chưa nhận lệnh" (L7)


def _hash(k):
    return hashlib.sha256(k.encode()).hexdigest()


def new_key():
    """Tạo khoá Agent mới (khoá cũ hết hiệu lực); trả khoá rõ một lần."""
    k = secrets.token_urlsafe(32)
    Agent.objects.update_or_create(pk=1, defaults={'key': _hash(k)})
    return k


def agent_of(request):
    h = request.META.get('HTTP_AUTHORIZATION', '')
    a = Agent.objects.filter(pk=1).first()
    if not (a and h.startswith('Agent ') and hmac.compare_digest(a.key, _hash(h[6:].strip()))):
        raise ApiError('forbidden', 'Khoá Print Agent không đúng', status_code=403)
    return a


def _front(j):
    age = int((timezone.now() - j.at).total_seconds())
    return {'id': j.id, 'dev': j.dev, 'title': j.title, 'ref': j.ref, 'n': j.n, 'st': j.st, 'err': j.err, 'by': j.by.name,
            'at': timezone.localtime(j.at).strftime('%d/%m %H:%M:%S'), 'age': age, 'stale': j.st == 'cho' and age > STALE}


@transaction.atomic
def add(d, user, request):
    dev, html = d.get('dev'), str(d.get('html') or '')
    if dev not in dict(Job.DEV):
        raise ApiError('invalid', 'Máy in không hợp lệ', {'field': 'dev'})
    if not html or len(html) > MAX_HTML:
        raise ApiError('invalid', 'Nội dung in trống hoặc quá lớn')
    ref = str(d.get('ref') or '')[:40]
    if re.fullmatch(r'T\d{1,6}-\d{4,8}', ref):  # OFF-1 Đợt 3: lệnh "In khi có mạng" của bill số tạm → đếm theo số HĐ chính thức
        from sales.models import Invoice
        ref = Invoice.objects.filter(tam=ref).values_list('no', flat=True).first() or ref
    n = Job.objects.filter(ref=ref).count() + 1 if ref else 1
    j = Job.objects.create(dev=dev, title=str(d.get('title') or 'Phiếu')[:120], ref=ref, n=n, html=html.replace('⟦n⟧', str(n)),
                           copies=max(1, min(5, int(d.get('copies') or 1))), by=user)
    if n > 1:
        audit(request, 'reprint', ref, None, {'n': n, 'title': j.title})
    if d.get('temDone'):  # H2: đã in tem kệ → bỏ khỏi "Cần in lại tem kệ"
        from catalog.models import Setting
        done = set(map(str, d['temDone']))
        left = [k for k in setting('reprint') if k not in done and k.split('|')[0] + '|*' not in done]  # 'pid|*' = mọi loại của hàng
        Setting.objects.update_or_create(key='reprint', defaults={'value': left})
    if d.get('temKm'):  # TKM-1 K5: tem kệ / bảng giá vừa in có KM hay không → nhớ nội dung KM đã in
        from catalog.services import tem_km
        tem_km(d['temKm'])
    return _front(j)


def one(jid):
    j = Job.objects.filter(pk=jid).select_related('by').first()
    if not j:
        raise ApiError('not_found', 'Không có lệnh in', status_code=404)
    return _front(j)


def state():
    """Hệ thống › Mẫu in · Máy in: Agent (lần cuối thấy, máy in Windows), máy in đích theo loại, 20 lệnh gần nhất."""
    a = Agent.objects.filter(pk=1).first()
    seen = a.seen if a else None
    return {'agent': {'on': bool(seen and timezone.now() - seen < timedelta(seconds=30)),
                      'seen': timezone.localtime(seen).strftime('%d/%m %H:%M:%S') if seen else '',
                      'printers': a.printers if a else [], 'has': bool(a), 'host': a.host if a else ''},
            'wait': Job.objects.filter(st='cho').count(),
            'map': setting('printers'), 'jobs': [_front(j) for j in Job.objects.select_related('by').order_by('-id')[:20]]}


@transaction.atomic
def next_job(a, d):
    """Agent hỏi lệnh kế (khoảng mỗi giây): ghi lần cuối thấy + danh sách máy in; trả lệnh cũ nhất đang chờ (đánh dấu đang in) hoặc None."""
    a.seen = timezone.now()
    if isinstance(d.get('printers'), list):
        a.printers = [str(x)[:120] for x in d['printers']][:30]
        a.host = str(d.get('host') or '')[:60]
    a.save()
    j = Job.objects.select_for_update().filter(st='cho').order_by('id').first()
    if not j:
        return None
    j.st = 'in'
    j.save(update_fields=['st'])
    m = setting('printers') or {}
    return {'id': j.id, 'dev': j.dev, 'printer': m.get(j.dev) or '', 'title': j.title, 'html': j.html, 'copies': j.copies, 'map': m}  # OFF-1 Đợt 3: Agent nhớ máy in theo loại để in khi mất máy chủ


def again(jid, user):
    """Mẫu in › Máy in: In lại lệnh lỗi = lệnh mới cùng nội dung (giữ lần in n, không tính thêm bản in lại)."""
    j = Job.objects.filter(pk=jid).first()
    if not j:
        raise ApiError('not_found', 'Không có lệnh in', status_code=404)
    if j.st != 'loi':
        raise ApiError('invalid', 'Chỉ in lại lệnh bị lỗi')
    k = Job.objects.create(dev=j.dev, title=j.title, ref=j.ref, n=j.n, html=j.html, copies=j.copies, by=user)
    return _front(Job.objects.select_related('by').get(pk=k.pk))


def done(jid, d):
    j = Job.objects.filter(pk=jid).first()
    if not j:
        raise ApiError('not_found', 'Không có lệnh in', status_code=404)
    j.st, j.err, j.done = ('xong', '', timezone.now()) if d.get('ok') else ('loi', str(d.get('err') or 'Lỗi máy in')[:200], timezone.now())
    j.save(update_fields=['st', 'err', 'done'])
    return {'ok': True}
