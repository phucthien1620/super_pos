from django.conf import settings
from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.db import models, transaction

from .pin import peppered

ROLES = [('chu', 'Chủ'), ('nha', 'Người nhà'), ('nv', 'Nhân viên')]


class User(AbstractBaseUser):
    """Người dùng tại quầy: chọn tên + PIN 6 số. Trường `password` giữ hash Argon2id của PIN đã pepper (không lưu PIN rõ)."""
    name = models.CharField(max_length=60, unique=True)
    role = models.CharField(max_length=3, choices=ROLES)
    is_active = models.BooleanField(default=True)
    pepper_version = models.PositiveSmallIntegerField(default=1)
    fails = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)  # None + fails >= 10 = chờ Chủ mở khoá
    must_change = models.BooleanField(default=False)  # PIN do Chủ đặt lại: bắt buộc đổi ở lần đăng nhập kế
    soan = models.BooleanField(default=False)  # P20 chỉ soạn đơn, không thu tiền (chỉ nhân viên): máy chủ chỉ cho gọi lệnh soan_ok
    pv = models.BooleanField(default=False)
    kt = models.BooleanField(default=False)  # NV-5 nhân viên kỹ thuật: soạn đơn + sửa chữa / BH, không báo giá, không thu tiền, không thấy tiền (máy chủ chỉ cho lệnh kt_ok / soan_ok)
    perms = models.JSONField(default=list, blank=True)  # QNV: mã quyền Chủ tick cho nhân viên (core/perm.PERMS) — làm thẳng không PIN
    wage = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)  # DV-12C2 lương / giờ tính vốn công (chỉ Chủ); None = mức chung
    phone = models.CharField(max_length=20, blank=True)  # GN2-3: SĐT (người giao hàng hiện trên phiếu giao)  # người soạn đơn được xem giá bán niêm yết

    USERNAME_FIELD = 'name'
    objects = BaseUserManager()

    def set_pin(self, pin: str):
        self.set_password(peppered(pin))
        self.pepper_version = settings.PIN_PEPPER_VERSION

    def check_pin(self, pin: str) -> bool:
        return self.pepper_version == settings.PIN_PEPPER_VERSION and self.check_password(peppered(pin))

    @property
    def mgr(self):  # Chủ / Người nhà: thấy vốn, lãi, giá nhập (backend lọc trường, không tin frontend)
        return self.role in ('chu', 'nha')

    def can(self, k):  # QNV: Chủ / Người nhà luôn được; nhân viên khi Chủ đã tick mã k (NV-5 kỹ thuật: không mã nào)
        return self.mgr or (self.role == 'nv' and not self.kt and k in (self.perms or []))

    def __str__(self):
        return self.name


class AuditLog(models.Model):
    """Nhật ký thao tác chỉ ghi thêm: ai, khi nào (UTC), máy / IP, hành động, cũ → mới."""
    at = models.DateTimeField(auto_now_add=True, db_index=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT)
    ip = models.GenericIPAddressField(null=True)
    action = models.CharField(max_length=40)
    obj = models.CharField(max_length=120, blank=True)
    before = models.JSONField(null=True)
    after = models.JSONField(null=True)

    def save(self, *a, **k):
        if self.pk:
            raise ValueError('AuditLog chỉ ghi thêm')
        super().save(*a, **k)

    def delete(self, *a, **k):
        raise ValueError('AuditLog chỉ ghi thêm')


def audit(request, action, obj='', before=None, after=None, user=None):
    u = user or (request.user if getattr(request, 'user', None) and request.user.is_authenticated else None)
    AuditLog.objects.create(user=u, ip=request.META.get('REMOTE_ADDR'), action=action, obj=str(obj)[:120], before=before, after=after)


class UsedApproval(models.Model):
    """S1 (bước 7a): mã duyệt PIN ở quầy chỉ dùng một lần — nonce đã dùng ghi ở đây (khoá chính trùng = dùng lại)."""
    nonce = models.CharField(primary_key=True, max_length=32)
    at = models.DateTimeField(auto_now_add=True)


class Seq(models.Model):
    """G1 (7d): bộ đếm số phiếu theo tiền tố, dùng chung mọi bảng cùng tiền tố (PT: thu nợ + thu ngoài bill; PC: trả NCC + chi ngoài bill)."""
    pre = models.CharField(primary_key=True, max_length=4)
    n = models.PositiveIntegerField(default=0)


def next_no(pre, *models_):
    """Số kế tiếp PRE000001; lần đầu khởi từ số lớn nhất đã có ở các bảng truyền vào (dữ liệu trước 7d). Khoá dòng đếm tới hết giao dịch."""
    with transaction.atomic():
        s = Seq.objects.select_for_update().filter(pk=pre).first()
        if not s:
            have = [x[len(pre):] for m in models_ for x in m.objects.filter(no__startswith=pre).values_list('no', flat=True)]
            s = Seq.objects.create(pre=pre, n=max([int(x) for x in have if x.isdigit()] + [0]))
        s.n += 1
        s.save(update_fields=['n'])
        return f'{pre}{s.n:06d}'


class Draft(models.Model):
    """DRF kho nháp dùng chung (bước 7d · G7): nháp phiếu nhập, bill đang mở của từng máy (id pos-bills-<mã máy>). Sửa nguyên khối, hết hạn thì xoá."""
    id = models.CharField(primary_key=True, max_length=80)
    kind = models.CharField(max_length=20)
    title = models.CharField(max_length=200)
    data = models.JSONField()
    by = models.CharField(max_length=60)
    mgr = models.BooleanField(default=False)  # người lập là Chủ / Người nhà: nháp có thể có giá nhập → nhân viên ngoài không nhận
    quay = models.CharField(max_length=60, blank=True)
    at = models.DateTimeField()


# ---------- Bước 9 · nhiều máy (P18 bill dùng chung · P19 xin duyệt từ xa; "đồng ý NM-1…NM-3, NM-5", 2026-10-25) ----------
class Seat(models.Model):
    """Máy đang dùng: mỗi máy hỏi máy chủ ~3 giây / lần (mm/sync); quá ONLINE giây không thấy = đã thoát.
    paying = bill đang thu tiền (không cho máy khác nhận)."""
    may = models.CharField(primary_key=True, max_length=20)
    quay = models.CharField(max_length=60)
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    paying = models.IntegerField(null=True, blank=True)
    at = models.DateTimeField()


class MmOrder(models.Model):
    """Bill gửi sang quầy khác (P18 Gửi bill): chờ máy nhận mở; nhận xong thì xoá. data = bill như kho nháp (giá máy nhận tự tính lại).
    P20 đơn soạn (kind 'soan'): data = {cust, lines} không giá; st cho → dang (quầy nhận) → xong (HĐ hd) | tra (trả lại sửa, back) → cho (gửi lại)."""
    kind = models.CharField(max_length=4, default='bill')
    src = models.CharField(max_length=20)  # mã máy gửi
    src_quay = models.CharField(max_length=60)
    by = models.ForeignKey(User, on_delete=models.CASCADE, related_name='+')
    to = models.CharField(max_length=20, blank=True)  # mã máy nhận; '' = quầy nào rảnh (đơn soạn)
    msg = models.CharField(max_length=200, blank=True)
    data = models.JSONField()
    at = models.DateTimeField(auto_now_add=True)
    st = models.CharField(max_length=4, default='cho')
    taker = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name='+')
    tk_quay = models.CharField(max_length=60, blank=True)
    back = models.CharField(max_length=200, blank=True)
    hd = models.CharField(max_length=20, blank=True)
    upd = models.DateTimeField(auto_now=True)


class Moved(models.Model):
    """Bill máy khác đã nhận về (P18 Nhận bill): máy cũ xoá bill khỏi giỏ khi thấy dòng này, rồi báo đã xoá (ack)."""
    may = models.CharField(max_length=20, db_index=True)
    bid = models.IntegerField()
    to = models.CharField(max_length=140)
    at = models.DateTimeField(auto_now_add=True)


class ApprReq(models.Model):
    """P19 xin duyệt từ xa: quầy gửi tới Chủ / Người nhà đang đăng nhập; người duyệt nhập PIN của mình → máy chủ ký mã duyệt dùng một lần cho người gửi.
    st: cho · ok · muc (duyệt mức khác, val2) · no (từ chối, why) · huy. Hết hạn sau 5 phút (exp). ctx do máy chủ dựng (vốn / lãi chỉ người duyệt thấy)."""
    kind = models.CharField(max_length=40)
    text = models.CharField(max_length=300)
    note = models.CharField(max_length=200, blank=True)
    ctx = models.JSONField(default=list)
    val = models.IntegerField(null=True, blank=True)
    unit = models.CharField(max_length=20, blank=True)
    src = models.CharField(max_length=20)
    src_quay = models.CharField(max_length=60)
    frm = models.ForeignKey(User, on_delete=models.CASCADE, related_name='+')
    to = models.ForeignKey(User, on_delete=models.CASCADE, related_name='+')
    at = models.DateTimeField(auto_now_add=True)
    exp = models.DateTimeField()
    st = models.CharField(max_length=4, default='cho')
    by_quay = models.CharField(max_length=60, blank=True)
    val2 = models.IntegerField(null=True, blank=True)
    why = models.CharField(max_length=200, blank=True)
    tok = models.TextField(blank=True)
    key = models.CharField(max_length=160, blank=True)  # T5: dòng giá (hàng|loại|đơn vị) → mã duyệt ghi mức val / val2 cho dòng này


class Ver(models.Model):
    """CN-1: số phiên bản từng mảng dữ liệu (sc · gn · hd · hang · quy · mua · bg). Lệnh ghi thành công tăng số (core/ver.Bump);
    các máy hỏi kèm mm/sync ~3 giây → mảng nào đổi thì tải lại đúng mảng đó, không cần F5."""
    k = models.CharField(max_length=10, primary_key=True)
    n = models.BigIntegerField(default=0)
    by = models.CharField(max_length=60, blank=True)
    at = models.DateTimeField(auto_now=True)


class Tpl(models.Model):
    """GM-1 ("đồng ý GM-1" 2026-11-18): giỏ mẫu dùng chung các máy (trước: localStorage từng máy → Xoá tất cả không xoá được).
    Chỉ lưu hàng / loại / đơn vị / SL, không lưu giá. scope chung (Chủ / Người nhà sửa) · khach (cust) · rieng (người lập)."""
    id = models.CharField(primary_key=True, max_length=40)
    name = models.CharField(max_length=200)
    note = models.CharField(max_length=200, blank=True)
    scope = models.CharField(max_length=6)
    cust = models.CharField(max_length=40, blank=True)
    by = models.CharField(max_length=60)
    used = models.IntegerField(default=0)
    lines = models.JSONField(default=list)
    at = models.DateTimeField(auto_now=True)


# ---------- OFF-1 · bán khi mất kết nối (docs/OFF-1.md) ----------
class OffCfg(models.Model):
    """Một dòng (pk=1): công tắc chung (mặc định tắt), mã mất kết nối (PBKDF2, gửi bản băm cho máy đã bật để kiểm lúc không có máy chủ),
    gen = mã thế hệ dữ liệu (xoá làm lại → đổi → máy chép lại từ đầu)."""
    on = models.BooleanField(default=False)
    code = models.CharField(max_length=64, blank=True)
    salt = models.CharField(max_length=32, blank=True)
    code_at = models.DateTimeField(null=True, blank=True)
    gen = models.CharField(max_length=32)
    ban = models.BooleanField(default=False)  # Đợt 2: cho thanh toán khi mất kết nối (công tắc riêng, mặc định tắt)
    # OFF-2 mật khẩu xem vốn: khoá AES rút từ mật khẩu (không giữ mật khẩu). Không bao giờ gửi vk ra API
    vk = models.CharField(max_length=64, blank=True)
    vsalt = models.CharField(max_length=32, blank=True)
    vk_at = models.DateTimeField(null=True, blank=True)


class OffMay(models.Model):
    """Máy được bán khi mất kết nối: Chủ bật từng máy. Giữ băm SHA-256 của khoá ngẫu nhiên 256 bit (như Print Agent). no không dùng lại (số bill tạm T<no>-…)."""
    no = models.PositiveIntegerField(unique=True)
    name = models.CharField(max_length=40)
    may = models.CharField(max_length=20, db_index=True)
    key = models.CharField(max_length=64, unique=True)
    at = models.DateTimeField(auto_now_add=True)
    seen = models.DateTimeField(null=True, blank=True)
    pend = models.PositiveIntegerField(default=0)  # số bill chờ gửi máy báo lần cuối
    gone = models.DateTimeField(null=True, blank=True)
    von = models.BooleanField(default=False)  # OFF-2: Chủ cho máy này giữ giá vốn (đã mã hoá)
