"""Đăng nhập tại quầy: chọn tên + PIN 6 số. Access JWT 15 phút trong body; refresh trong cookie HttpOnly / SameSite=Strict."""
import secrets
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.core import signing
from django.db import IntegrityError, transaction
from django.utils.decorators import method_decorator
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .errors import ApiError
from .gio import LATE
from .perm import PERMS, Chu
from .models import UsedApproval, User, audit
from .pin import weak

MAX_FAILS, HARD = 5, 10  # 5 lần sai: khoá 15 phút, mỗi lần sai tiếp gấp đôi; 10 lần: chờ Chủ mở khoá (rules/security.md)
me = lambda u: {'id': u.id, 'name': u.name, 'role': u.role, 'must_change': u.must_change, 'soan': u.soan, 'kt': u.kt, 'pv': u.pv, 'perms': list(u.perms or []), **({'nl': True} if not u.has_usable_password() else {})}  # noqa: E731 — NV-6 nl = người làm không đăng nhập (không PIN) — không bao giờ trả PIN / hash
hard = lambda u: u.fails >= HARD  # noqa: E731


def lock(u):
    """Trạng thái khoá cho thẻ người dùng (AUTH-01): {} | {lock: 'hard'} | {lock: 'until', until}."""
    if hard(u):
        return {'lock': 'hard'}
    if u.locked_until and u.locked_until > timezone.now():
        return {'lock': 'until', 'until': u.locked_until.isoformat()}
    return {}


def verify(request, u, pin):
    """Kiểm PIN có đếm sai + khoá luỹ tiến (AUTH-02). Dùng cho đăng nhập và Chủ xác nhận mở khoá."""
    now = timezone.now()
    if hard(u):
        raise ApiError('locked_hard', 'Sai PIN quá nhiều lần: nhờ Chủ mở khoá', status_code=status.HTTP_423_LOCKED)
    if u.locked_until and u.locked_until > now:
        raise ApiError('locked', 'Sai PIN nhiều lần, tạm khoá', {'until': u.locked_until.isoformat()}, status.HTTP_423_LOCKED)
    if not u.check_pin(pin):
        u.fails += 1
        if MAX_FAILS <= u.fails < HARD:
            u.locked_until = now + timedelta(minutes=15 * 2 ** (u.fails - MAX_FAILS))
        u.save(update_fields=['fails', 'locked_until'])
        audit(request, 'login_fail', u, user=u)
        if hard(u):
            raise ApiError('locked_hard', 'Sai PIN quá nhiều lần: nhờ Chủ mở khoá', status_code=status.HTTP_423_LOCKED)
        if u.locked_until and u.locked_until > now:
            raise ApiError('locked', f'Sai PIN {u.fails} lần, tạm khoá', {'until': u.locked_until.isoformat()}, status.HTTP_423_LOCKED)
        raise ApiError('bad_pin', 'PIN không đúng', {'left': MAX_FAILS - u.fails}, status.HTTP_401_UNAUTHORIZED)
    if u.fails or u.locked_until:
        u.fails, u.locked_until = 0, None
        u.save(update_fields=['fails', 'locked_until'])


def temp_pin(u):
    """AUTH-03: PIN tạm 6 số ngẫu nhiên (không yếu), mở khoá, bắt đổi ở lần đăng nhập kế. Trả PIN rõ một lần duy nhất."""
    from .off import is_code
    while weak(t := f'{secrets.randbelow(10 ** 6):06d}') or is_code(t):
        pass
    u.set_pin(t)
    u.must_change, u.fails, u.locked_until = True, 0, None
    u.save()
    return t


def _cookie(resp, refresh):
    resp.set_cookie(settings.REFRESH_COOKIE, str(refresh), max_age=int(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds()),
                    httponly=True, samesite='Strict', secure=settings.SECURE_COOKIES, path='/api/v1/auth/')
    return resp


class Users(APIView):
    """Danh sách tên cho màn chọn người dùng ở quầy (chỉ tên + vai trò)."""
    permission_classes = [AllowAny]

    def get(self, request):
        return Response([{**me(u), **lock(u)} for u in User.objects.filter(is_active=True).order_by('id')])


@method_decorator(transaction.non_atomic_requests, name='dispatch')  # đếm sai PIN phải lưu dù trả lỗi (ATOMIC_REQUESTS sẽ hoàn tác)
class Pin(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'pin'

    def post(self, request):
        u = User.objects.filter(pk=request.data.get('user'), is_active=True).first()
        pin = str(request.data.get('pin', ''))
        if not u or not u.has_usable_password():  # NV-6: người làm không đăng nhập
            raise ApiError('bad_user', 'Không có người dùng này' if not u else f'{u.name} không đăng nhập máy (người làm không PIN)', status_code=status.HTTP_401_UNAUTHORIZED)
        verify(request, u, pin)
        audit(request, 'login', u, user=u)
        r = RefreshToken.for_user(u)
        return _cookie(Response({'access': str(r.access_token), 'user': me(u)}), r)


class Refresh(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        try:
            old = RefreshToken(request.COOKIES.get(settings.REFRESH_COOKIE, ''))
            u = User.objects.get(pk=old['user_id'], is_active=True)
            if not u.has_usable_password():  # NV-6b: đã chuyển sang người làm không đăng nhập → hết phiên
                raise User.DoesNotExist
        except (TokenError, User.DoesNotExist, KeyError):
            raise ApiError('no_session', 'Hết phiên, đăng nhập lại', status_code=status.HTTP_401_UNAUTHORIZED) from None
        # ponytail: không có danh sách thu hồi token; refresh cũ hết hạn theo thời gian. Thêm token_blacklist khi cần "đăng xuất mọi máy"
        r = RefreshToken.for_user(u)
        return _cookie(Response({'access': str(r.access_token), 'user': me(u)}), r)


class Logout(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        resp = Response(status=status.HTTP_204_NO_CONTENT)
        resp.delete_cookie(settings.REFRESH_COOKIE, path='/api/v1/auth/')
        return resp


class Me(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(me(request.user))


class ChangePin(APIView):
    permission_classes = [IsAuthenticated]  # PIN tạm vẫn đổi được

    def post(self, request):
        u, old, new = request.user, str(request.data.get('old', '')), str(request.data.get('new', ''))
        if not u.check_pin(old):
            raise ApiError('bad_pin', 'PIN cũ không đúng', status_code=status.HTTP_401_UNAUTHORIZED)
        from .off import is_code
        if why := weak(new) or ('PIN trùng mã mất kết nối (cả tiệm biết): chọn PIN khác' if is_code(new) else ''):
            raise ApiError('weak_pin', why, {'field': 'new'})
        u.set_pin(new)
        u.must_change = False
        u.save(update_fields=['password', 'pepper_version', 'must_change'])
        audit(request, 'pin_change', u)
        return Response(status=status.HTTP_204_NO_CONTENT)


@method_decorator(transaction.non_atomic_requests, name='dispatch')
class Unlock(APIView):
    """AUTH-03: Chủ gõ PIN của mình để mở khoá / đặt lại PIN cho người khác → PIN tạm hiện một lần.
    Gọi được từ màn đăng nhập (chưa đăng nhập) nên luôn bắt PIN Chủ; PIN Chủ sai cũng bị đếm và khoá như đăng nhập."""
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'pin'

    def post(self, request):
        owner = User.objects.filter(pk=request.data.get('owner'), role='chu', is_active=True).first()
        u = User.objects.filter(pk=request.data.get('user'), is_active=True).first()
        if not owner or not u or u.pk == owner.pk:
            raise ApiError('invalid', 'Chọn Chủ và người cần mở khoá', status_code=status.HTTP_400_BAD_REQUEST)
        verify(request, owner, str(request.data.get('pin', '')))
        t = temp_pin(u)
        audit(request, 'pin_reset', u, user=owner)
        return Response({'pin': t})


class Staff(APIView):
    """AUTH-06 ☰ › Người dùng (chỉ Chủ): danh sách (cả người ngừng dùng), thêm người → PIN tạm."""
    permission_classes = [Chu]

    def get(self, request):
        # SĐT, lương / giờ chỉ ở màn Chủ
        return Response([{**me(u), **lock(u), 'active': u.is_active, 'phone': u.phone, 'wage': _n(u.wage)} for u in User.objects.order_by('-is_active', 'id')])

    def post(self, request):
        name, role = str(request.data.get('name', '')).strip(), request.data.get('role')
        if not name or role not in ('chu', 'nha', 'nv'):
            raise ApiError('invalid', 'Cần tên và vai trò', {'field': 'name' if not name else 'role'})
        if User.objects.filter(name__iexact=name).exists():
            raise ApiError('duplicate', f'Đã có người tên {name}', {'field': 'name'})
        u = User(name=name, role=role, phone=str(request.data.get('phone') or '').strip()[:20])
        if request.data.get('nl'):  # NV-6 ("đồng ý" 2026-11-28): người làm không dùng máy — chỉ để chọn (giao, soạn, sửa, công); không PIN, không đăng nhập
            if role != 'nv':
                raise ApiError('invalid', 'Người làm không đăng nhập: vai trò Nhân viên', {'field': 'role'})
            u.set_unusable_password()
            u.save()
            audit(request, 'user_add', u, after={'name': name, 'role': role, 'nl': True})
            return Response({'user': me(u), 'pin': None}, status=201)
        _flags(u, request.data)
        t = temp_pin(u)
        audit(request, 'user_add', u, after={'name': name, 'role': role, 'soan': u.soan, 'kt': u.kt, 'pv': u.pv, 'perms': u.perms})
        return Response({'user': me(u), 'pin': t}, status=201)


def _n(v):
    return None if v is None else int(v)


def _wage(v):
    """DV-12C2 lương / giờ: trống = mức chung · 0 < v ≤ 10.000.000."""
    if v in (None, ''):
        return None
    try:
        x = int(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else int(str(v).replace('.', ''))
    except ValueError:
        x = -1
    if not 0 < x <= 10_000_000:
        raise ApiError('invalid', 'Lương / giờ: số từ 1 tới 10.000.000 (trống = mức chung)', {'field': 'wage'})
    return x


class Wage(APIView):
    """DV-12C2 mức lương / giờ chung (người chưa khai riêng) — chỉ Chủ; chỉ để tính vốn công, không phải bảng lương."""
    permission_classes = [Chu]

    def get(self, request):
        from sales.work import wage_all
        return Response({'all': int(wage_all())})

    def put(self, request):
        from catalog.models import Setting
        from sales.work import wage_all
        v, o = _wage(request.data.get('all')), int(wage_all())
        if v is None:
            raise ApiError('invalid', 'Gõ mức chung', {'field': 'all'})
        Setting.objects.update_or_create(key='wage', defaults={'value': v})
        audit(request, 'wage', 'Mức chung', {'wage': o}, {'wage': v})
        return Response({'all': v})


def _flags(u, d):
    """P20: "Chỉ soạn đơn, không thu tiền" chỉ cho nhân viên; "Được xem giá bán" chỉ có nghĩa khi đang chỉ soạn đơn."""
    if 'soan' in d:
        u.soan = bool(d['soan'])
        if u.soan:
            u.kt = False
    if 'kt' in d:  # NV-5 kiểu Kỹ thuật (loại trừ Chỉ soạn đơn)
        u.kt = bool(d['kt'])
        if u.kt:
            u.soan = False
    if 'pv' in d:
        u.pv = bool(d['pv'])
    if u.role != 'nv':
        u.soan = u.kt = False
    if not (u.soan or u.kt):
        u.pv = False
    if 'perms' in d:  # QNV: chỉ nhận mã đã khai
        ps = d['perms']
        if not isinstance(ps, list) or any(p not in PERMS for p in ps):
            raise ApiError('invalid', 'Mã quyền không đúng', {'field': 'perms'})
        u.perms = [p for p in PERMS if p in ps]
    if u.role != 'nv':
        u.perms = []


class StaffOne(APIView):
    """Đổi vai trò / ngừng dùng (không xoá: giữ nhật ký). Không tự hạ quyền / ngừng chính mình (tránh mất Chủ cuối cùng)."""
    permission_classes = [Chu]

    def patch(self, request, uid):
        u = User.objects.filter(pk=uid).first()
        if not u:
            raise ApiError('not_found', 'Không có người dùng này', status_code=404)
        if 'name' in request.data:  # ND-1: Chủ đổi tên mọi người (cả chính mình); trống / trùng (không phân biệt hoa thường) → lỗi
            nm = ' '.join(str(request.data.get('name') or '').split())
            if not nm or len(nm) > 60:
                raise ApiError('invalid', 'Cần tên' if not nm else 'Tên tối đa 60 ký tự', {'field': 'name'})
            if User.objects.filter(name__iexact=nm).exclude(pk=u.pk).exists():
                raise ApiError('duplicate', f'Đã có người tên {nm}', {'field': 'name'})
            if nm != u.name:
                audit(request, 'user_rename', u, {'name': u.name}, {'name': nm})
                u.name = nm
                u.save(update_fields=['name'])
        if 'phone' in request.data:  # GN2-3: SĐT sửa được cả cho chính mình
            ph = str(request.data.get('phone') or '').strip()[:20]
            if ph != u.phone:
                audit(request, 'user_update', u, {'phone': u.phone}, {'phone': ph})
                u.phone = ph
                u.save(update_fields=['phone'])
        if 'wage' in request.data:  # DV-12C2 (đổi chỉ áp HĐ từ lúc đổi: vốn chốt lúc bán)
            w = _wage(request.data.get('wage'))
            if w != _n(u.wage):
                audit(request, 'wage', u, {'wage': _n(u.wage)}, {'wage': w})
                u.wage = w
                u.save(update_fields=['wage'])
        if set(request.data) <= {'phone', 'name', 'wage'}:
            return Response({**me(u), **lock(u), 'active': u.is_active, 'phone': u.phone, 'wage': _n(u.wage)})
        if u.pk == request.user.pk:
            raise ApiError('invalid', 'Không đổi vai trò / ngừng dùng chính mình')
        if request.data.get('nl') is True and u.has_usable_password():  # NV-6b (người dùng 2026-11-28): người đang dùng máy → người làm không đăng nhập
            before = {'role': u.role, 'nl': False}
            u.role, u.soan, u.kt, u.pv, u.perms, u.must_change, u.fails, u.locked_until = 'nv', False, False, False, [], False, 0, None
            u.set_unusable_password()
            u.save()
            audit(request, 'user_update', u, before, {'role': 'nv', 'nl': True})
            return Response({**me(u), **lock(u), 'active': u.is_active, 'phone': u.phone, 'wage': _n(u.wage)})
        before = {'role': u.role, 'active': u.is_active, 'soan': u.soan, 'kt': u.kt, 'pv': u.pv, 'perms': list(u.perms or [])}
        if request.data.get('role') in ('chu', 'nha', 'nv'):
            u.role = request.data['role']
        if 'active' in request.data:
            u.is_active = bool(request.data['active'])
        _flags(u, request.data)
        u.save(update_fields=['role', 'is_active', 'soan', 'kt', 'pv', 'perms'])
        audit(request, 'user_update', u, before, {'role': u.role, 'active': u.is_active, 'soan': u.soan, 'kt': u.kt, 'pv': u.pv, 'perms': u.perms})
        return Response({**me(u), **lock(u), 'active': u.is_active, 'phone': u.phone, 'wage': _n(u.wage)})


@method_decorator(transaction.non_atomic_requests, name='dispatch')
class Approve(APIView):
    """Người nhà / Chủ gõ PIN duyệt thao tác ở quầy (dưới giá sàn, vượt hạn mức nợ… NEG-02, POS-10). Thay PIN demo 1234.
    Body {user: người duyệt, pin, why}. Sai PIN bị đếm và khoá như đăng nhập; ghi nhật ký ai duyệt cho ai, việc gì."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'pin'

    def post(self, request):
        u = User.objects.filter(pk=request.data.get('user'), role__in=('chu', 'nha'), is_active=True).first()
        if not u:
            raise ApiError('invalid', 'Chọn người duyệt (Chủ / Người nhà)', {'field': 'user'})
        lv = levels(request.data.get('lv'))
        verify(request, u, str(request.data.get('pin', '')))
        audit(request, 'approve', u, after={'why': str(request.data.get('why', ''))[:200], 'for': request.user.name, **({'lv': lv} if lv else {})}, user=u)
        return Response({'by': u.name, 'tok': appr_token(u, request.user, lv)})


APPR_SALT, APPR_AGE = 'spos.appr', 600


def appr_token(by, for_user, lv=None):
    """S1: mã duyệt ký bằng SECRET_KEY, cho đúng người đang đứng quầy, hết hạn 10 phút, dùng một lần (nonce).
    T5 · POS-10: lv = {hàng|loại|đơn vị: mức đơn giá đã duyệt} cho dòng dưới giá sàn."""
    return signing.dumps({'by': by.id, 'for': for_user.id, 'n': secrets.token_hex(8), **({'lv': lv} if lv else {})}, salt=APPR_SALT)


def lv_key(pid, vid, unit):
    return f'{pid}|{vid or ""}|{unit}'


def levels(x):
    """mức duyệt máy quầy gửi lên: {khoá dòng: số > 0}, tối đa 200 dòng; sai dạng = bỏ"""
    if not isinstance(x, dict):
        return {}
    out = {}
    for k, v in list(x.items())[:200]:
        try:
            v = int(Decimal(str(v)).to_integral_value())
        except (InvalidOperation, ValueError):
            continue
        if v > 0:
            out[str(k)[:160]] = v
    return out


def floor_ok(tok, user, why, key, total, qty, seen):
    """T5 · POS-10: dòng dưới giá sàn chỉ qua khi mã duyệt ghi mức cho đúng dòng (hàng|loại|đơn vị) và giá dòng ≥ mức (lệch ≤ 1đ cả dòng).
    Mã duyệt không có mức (kiểu cũ / cấp cho việc khác) = từ chối. seen: một mã dùng cho nhiều dòng cùng lượt (Hỗ trợ giá)."""
    if user.can('gia_san'):  # QNV
        return user
    if (z := LATE.get()) is not None:  # bill gửi bù: tiền đã thu, chỉ ghi cờ
        z.flag('gia', why)
        return user
    if tok not in seen:
        seen[tok] = use_appr(tok, user, why, full=True)
    by, d = seen[tok]
    lv = d.get('lv') or {}
    if key not in lv:
        raise ApiError('need_approval', f'{why}: mã duyệt không ghi mức giá cho dòng này, duyệt lại', status_code=403)
    if total < Decimal(lv[key]) * qty - 1:
        raise ApiError('need_approval', f'{why}: giá thấp hơn mức đã duyệt {lv[key]:,}đ, duyệt lại'.replace(',', '.'), status_code=403)
    return by


def use_appr(tok, user, why, chu=False, full=False, force=False, perm=None):
    """Kiểm + tiêu mã duyệt; trả người duyệt. Chủ / Người nhà tự làm thì không cần mã (trả chính họ).
    chu=True (Lát C · C-2): chỉ Chủ tự làm mới bỏ qua, mã duyệt phải do Chủ ký.
    force=True (K1 duyệt kiểm kho, huỷ phiếu xuất): luôn phải gõ PIN, kể cả Chủ / Người nhà đang đăng nhập.
    perm (QNV): nhân viên được Chủ tick mã này → làm thẳng, người duyệt = chính họ (nhật ký ghi tên họ)."""
    if perm and not force and not chu and user.can(perm):
        return (user, {}) if full else user
    if not force and ((user.role == 'chu') if chu else user.mgr):
        return (user, {}) if full else user
    if not force and (z := LATE.get()) is not None:
        z.flag('no' if perm == 'no_vuot' else 'duyet', why)
        return (user, {}) if full else user
    try:
        d = signing.loads(tok or '', salt=APPR_SALT, max_age=APPR_AGE)
    except signing.BadSignature:
        raise ApiError('need_approval', f'{why}: cần Người nhà / Chủ duyệt (PIN)', status_code=403) from None
    by = User.objects.filter(pk=d.get('by'), role__in=('chu',) if chu else ('chu', 'nha'), is_active=True).first()
    if not by or d.get('for') != user.id:
        raise ApiError('need_approval', f'{why}: mã duyệt không hợp lệ', status_code=403)
    try:
        with transaction.atomic():
            UsedApproval.objects.create(nonce=d['n'])
    except IntegrityError:
        raise ApiError('need_approval', f'{why}: mã duyệt đã dùng, duyệt lại', status_code=403) from None
    return (by, d) if full else by


def doc_date(v, user, appr, why):
    """Lát C · C-2: ngày chứng từ (ISO yyyy-mm-dd, trống = hôm nay). Không sau hôm nay; lùi quá 7 ngày cần Chủ (hoặc mã duyệt PIN Chủ)."""
    t = timezone.localdate()
    if not v:
        return t
    try:
        d = date.fromisoformat(str(v)[:10])
    except ValueError:
        raise ApiError('invalid', f'{why}: ngày không đúng dạng', {'field': 'd'}) from None
    if d > t:
        raise ApiError('invalid', f'{why}: không chọn ngày sau hôm nay', {'field': 'd'})
    if (t - d).days > 7:
        use_appr(appr, user, f'{why} {d.strftime("%d/%m/%Y")} lùi quá 7 ngày', chu=True)
    return d
