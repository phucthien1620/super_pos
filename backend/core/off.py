"""OFF-1 bán khi mất kết nối · Đợt 1 (docs/OFF-1.md, "đồng ý đợt 1" 2026-12-20): Chủ bật từng máy, mã mất kết nối, bản sao dữ liệu bán hàng cho máy đã bật.
Bản sao LUÔN soạn theo mức nhân viên (kể cả Chủ đăng nhập): nằm trên đĩa của máy nên không có vốn, giá nhập, lãi, NCC.
OFF-2 (2026-12-20): máy Chủ chỉ định nhận thêm một gói giá vốn ĐÃ MÃ HOÁ ngay tại máy chủ (ai đăng nhập cũng chỉ lấy được gói khoá); mở bằng mật khẩu xem vốn riêng."""
import hashlib
import hmac
import json
import secrets
import unicodedata
import uuid
from base64 import b64encode

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from django.db import transaction
from django.db.models import Max
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.response import Response
from rest_framework.views import APIView

from .errors import ApiError
from .models import OffCfg, OffMay, User, audit
from .perm import Chu
from .pin import weak
from .ver import vers

VIT = 600_000  # OFF-2: mật khẩu xem vốn, lấy được máy là dò thoải mái → nhiều vòng hơn + bắt buộc dài
IT = 300_000  # vòng PBKDF2 (trình duyệt tính lại cùng số vòng). 6 số dò được nếu lấy được máy: mã chỉ mở màn bán, không phải PIN
# chặn thêm một lớp: trường vốn / NCC nào lỡ lọt vào bản sao (thêm sau này) cũng bị bỏ. Giá trị rỗng / 0 của dữ liệu mẫu giữ lại (màn hình cần có ô)
DENY = {'cost', 'costFix', 'costR', 'costAt', 'costCode', 'lastR', 'lastAt', 'lastNcc', 'quoteR', 'quoteNcc', 'cA', 'tA', 'pAt', 'cc', 'gopct', 'vm', 'sup', 'adjs', 'wage', 'salary', 'ud'}


class _Nv:
    """Người xem giả mức nhân viên cho các hàm soạn dữ liệu."""
    mgr, role, perms = False, 'nv', ()


def clean(o, path=()):
    """Bỏ mọi khoá trong DENY. Khoá do người dùng đặt (mã loại, nhóm giá, đơn vị) nằm dưới các ô FREE: không soi."""
    if isinstance(o, dict):
        return {k: clean(v, (*path, k)) for k, v in o.items() if k not in DENY or not v or (path and path[-1] in FREE)}
    return [clean(x, path) for x in o] if isinstance(o, list) else o


FREE = {'price', 'stock', 'no', 'min', 'gp', 'open', 'ov', 'pm', 'g', 'rem', 'codes', 'ts'}


def cfg():
    return OffCfg.objects.get_or_create(pk=1, defaults={'gen': uuid.uuid4().hex})[0]


def _kdf(code, salt, it=IT):
    return hashlib.pbkdf2_hmac('sha256', code.encode(), bytes.fromhex(salt), it).hex()


def _von(c, old):
    """Gói giá vốn cho máy được chỉ định: {h, salt, it, iv, ct}; máy đã có đúng gói đó (h) thì không gửi lại. Không NCC, giá nhập."""
    from catalog.models import Product, Variant
    from catalog.services import num, setting
    ps = {}
    for i, v in Product.objects.filter(cost_fix__isnull=False).order_by('id').values_list('id', 'cost_fix'):
        ps[i] = [num(v)]
    for i, k, v in Variant.objects.filter(cost__isnull=False).order_by('product_id', 'key').values_list('product_id', 'key', 'cost'):
        ps.setdefault(i, [None, {}])
        if len(ps[i]) == 1:
            ps[i].append({})
        ps[i][1][k] = num(v)
    raw, key = json.dumps({'ps': ps, 'gopct': setting('shop').get('gopct')}, separators=(',', ':')).encode(), bytes.fromhex(c.vk)
    h = hmac.new(key, raw, 'sha256').hexdigest()
    if h == old:
        return {'h': h}
    iv = secrets.token_bytes(12)
    return {'h': h, 'salt': c.vsalt, 'it': VIT, 'iv': iv.hex(), 'ct': b64encode(AESGCM(key).encrypt(iv, raw, None)).decode()}


def is_code(pin):
    """PIN trùng mã mất kết nối (mã cả tiệm biết) → không cho đặt."""
    c = OffCfg.objects.filter(pk=1).first()
    return bool(c and c.code and hmac.compare_digest(c.code, _kdf(pin, c.salt)))


def new_gen():
    """Dữ liệu bị xoá làm lại: mọi máy phải chép lại từ đầu."""
    OffCfg.objects.filter(pk=1).update(gen=uuid.uuid4().hex)


_h = lambda k: hashlib.sha256(k.encode()).hexdigest()  # noqa: E731


def _may(m):
    return {'id': m.id, 'no': m.no, 'name': m.name, 'may': m.may, 'seen': m.seen.isoformat() if m.seen else None, 'pend': m.pend, 'von': m.von}


def _front():
    c = cfg()
    return {'on': c.on, 'ban': c.ban, 'code': bool(c.code), 'codeAt': c.code_at.isoformat() if c.code_at else None, 'vk': bool(c.vk), 'vkAt': c.vk_at.isoformat() if c.vk_at else None,
            'mays': [_may(m) for m in OffMay.objects.filter(gone=None).order_by('no')]}


class Cfg(APIView):
    """GET cài đặt + danh sách máy · PUT {on?, ban? cho thanh toán, code?, vpw? mật khẩu xem vốn} (chỉ Chủ)."""
    permission_classes = [Chu]

    def get(self, request):
        return Response(_front())

    def put(self, request):
        c = cfg()
        if 'code' in request.data:
            code = str(request.data['code'] or '')
            if why := weak(code):
                raise ApiError('weak_code', why.replace('PIN', 'Mã'), {'field': 'code'})
            if any(u.check_pin(code) for u in User.objects.filter(is_active=True) if u.has_usable_password()):
                raise ApiError('code_is_pin', 'Số này đang là PIN đăng nhập của một người: chọn mã khác', {'field': 'code'})
            c.salt = secrets.token_hex(16)
            c.code, c.code_at = _kdf(code, c.salt), timezone.now()
            audit(request, 'off_code', 'Mã mất kết nối')
        if 'vpw' in request.data:
            pw = unicodedata.normalize('NFKC', str(request.data['vpw'] or ''))
            if not 10 <= len(pw) <= 100 or pw != pw.strip() or not any(x.isalpha() for x in pw) or not any(x.isdigit() for x in pw) or len(set(pw)) < 5:
                raise ApiError('weak_code', 'Mật khẩu xem vốn cần ít nhất 10 ký tự, có cả chữ và số', {'field': 'vpw'})
            c.vsalt = secrets.token_hex(16)
            c.vk, c.vk_at = _kdf(pw, c.vsalt, VIT), timezone.now()
            audit(request, 'off_vpw', 'Mật khẩu xem vốn khi mất kết nối')
        if 'on' in request.data:
            on = request.data['on'] is True
            if on and not c.code:
                raise ApiError('need_code', 'Đặt mã mất kết nối trước khi bật', {'field': 'code'})
            if on != c.on:
                audit(request, 'off_on', 'Bán khi mất kết nối', {'on': c.on}, {'on': on})
            c.on = on
        if 'ban' in request.data:
            ban = request.data['ban'] is True
            if ban != c.ban:
                audit(request, 'off_ban', 'Thanh toán khi mất kết nối', {'ban': c.ban}, {'ban': ban})
            c.ban = ban
        c.save()
        return Response(_front())


class Mays(APIView):
    """POST {may, name}: bật chính máy đang dùng → khoá máy (trả rõ một lần). Máy đã bật thì cấp khoá mới, giữ số máy."""
    permission_classes = [Chu]

    def post(self, request):
        may, name = str(request.data.get('may') or '')[:20], ' '.join(str(request.data.get('name') or '').split())[:40]
        if not may or not name:
            raise ApiError('invalid', 'Cần tên máy', {'field': 'name'})
        cfg()
        with transaction.atomic():
            OffCfg.objects.select_for_update().get(pk=1)  # hai máy bật cùng lúc không trùng số
            key = secrets.token_urlsafe(32)
            m = OffMay.objects.filter(may=may, gone=None).first() or OffMay(may=may, no=(OffMay.objects.aggregate(x=Max('no'))['x'] or 0) + 1)
            m.name, m.key = name, _h(key)
            m.save()
        audit(request, 'off_may_on', f'T{m.no} · {name}')
        return Response({**_may(m), 'key': key}, status=201)


class MayOne(APIView):
    """PATCH {name?, von?} đổi tên, cho / thôi xem vốn khi mất kết nối · DELETE gỡ máy: khoá hết hiệu lực ngay, máy tự xoá bản sao ở lần nối kế."""
    permission_classes = [Chu]

    def _get(self, mid):
        m = OffMay.objects.filter(pk=mid, gone=None).first()
        if not m:
            raise ApiError('not_found', 'Không có máy này', status_code=404)
        return m

    def patch(self, request, mid):
        m = self._get(mid)
        if 'von' in request.data:
            von = request.data['von'] is True
            if von and not cfg().vk:
                raise ApiError('need_vpw', 'Đặt mật khẩu xem vốn trước', {'field': 'vpw'})
            if von != m.von:
                audit(request, 'off_may_von', f'T{m.no} · {m.name}', {'von': m.von}, {'von': von})
                m.von = von
                m.save(update_fields=['von'])
        if 'name' in request.data or 'von' not in request.data:
            name = ' '.join(str(request.data.get('name') or '').split())[:40]
            if not name:
                raise ApiError('invalid', 'Cần tên máy', {'field': 'name'})
            audit(request, 'off_may_name', f'T{m.no}', {'name': m.name}, {'name': name})
            m.name = name
            m.save(update_fields=['name'])
        return Response(_front())

    def delete(self, request, mid):
        m = self._get(mid)
        m.gone = timezone.now()
        m.save(update_fields=['gone'])
        audit(request, 'off_may_off', f'T{m.no} · {m.name}')
        return Response(_front())


def may_of(request):
    """Máy đã bật theo khoá ở X-Off-Key; gỡ / sai khoá / công tắc chung tắt → máy xoá bản sao của mình."""
    k = request.META.get('HTTP_X_OFF_KEY', '')
    m = OffMay.objects.filter(key=_h(k), gone=None).first() if k else None
    if not m:
        raise ApiError('off_gone', 'Máy này đã bị gỡ khỏi Bán khi mất kết nối', status_code=403)
    if not cfg().on:
        raise ApiError('off_off', 'Bán khi mất kết nối đang tắt', status_code=403)
    return m


def _people():
    """Tên để chọn lúc mất kết nối: người đăng nhập được và được bán (không gồm chỉ soạn đơn, kỹ thuật)."""
    return [{'id': u.id, 'name': u.name} for u in User.objects.filter(is_active=True, soan=False, kt=False).order_by('id') if u.has_usable_password()]


class Snap(APIView):
    """GET bản sao cho máy đã bật (cần cả đăng nhập lẫn khoá máy). ?since=&gen=&n=&ver= lần trước: chỉ hàng đổi; khác thế hệ / số hàng lệch / đổi quá nhiều → gửi đủ.
    {full, at, gen, n, ver, may, code, people, base (danh mục trừ hàng), cs, ps, von (OFF-2)}"""

    def get(self, request):
        from catalog.models import Product
        from catalog.services import catalog, products_since_ids, products_by_ids
        from sales.models import OffSale
        from sales.services import customers
        m, c, q, nv, now = may_of(request), cfg(), request.GET, _Nv(), timezone.now()
        m.seen, m.pend = now, int(q['pend']) if q.get('pend', '').isdigit() and len(q['pend']) < 7 else 0
        m.save(update_fields=['seen', 'pend'])
        v, n, t = vers(), Product.objects.count(), parse_datetime(q.get('since', '').replace(' ', '+'))
        ids = products_since_ids(t) if t and q.get('gen') == c.gen and q.get('n') == str(n) else None
        full = ids is None or len(ids) > 500
        out = {'full': full, 'at': now.isoformat(), 'gen': c.gen, 'n': n, 'ver': {k: x[0] for k, x in v.items()}, 'may': {'id': m.id, 'no': m.no, 'name': m.name},
               'ban': c.ban, 'seq': max([int(x.rsplit('-', 1)[1]) for x in OffSale.objects.filter(tam__startswith=f'T{m.no}-').values_list('tam', flat=True)] or [0]),  # số tạm đã dùng (máy bị xoá dữ liệu không cấp lại số cũ)
               'code': {'h': c.code, 'salt': c.salt, 'it': IT}, 'people': _people()}
        cat = catalog(nv, None if full else [])
        out['ps'] = clean(cat.pop('products') if full else products_by_ids(list(ids), nv))
        if not full:
            cat.pop('products')
        out['base'], out['cs'] = clean(cat), clean(customers(nv))
        out['von'] = _von(c, q.get('vh')) if m.von and c.vk else None  # None → máy xoá gói vốn đang giữ
        return Response(out)
