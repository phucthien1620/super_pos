"""Bán hàng lưu máy chủ (bước 7a): khách, hoá đơn, sổ công nợ + điểm (chỉ ghi thêm), phiếu trả, phiếu thu nợ.
Nợ / điểm của khách = tổng sổ CustMove (không lưu số dư rời để khỏi lệch). Tồn trừ qua sổ kho catalog (StockDoc kind bh / th)."""
from django.conf import settings
from django.db import models

from catalog.models import MONEY, QTY, Product, Variant


class AppendOnly(models.Model):
    class Meta:
        abstract = True

    def save(self, *a, **k):
        if self.pk:
            raise ValueError(f'{type(self).__name__} chỉ ghi thêm')
        super().save(*a, **k)

    def delete(self, *a, **k):
        raise ValueError(f'{type(self).__name__} chỉ ghi thêm')


class Customer(models.Model):
    """Dạng frontend: lib/types.ts Customer. Khách mua nhanh (walk) không lưu. Khách thành viên = thân thiết + member (tích điểm).
    2026-10-17: bỏ loại "mua nhanh (hồ sơ nhẹ)", hồ sơ cũ chuyển sang thân thiết (hạn mức 0 = ghi nợ phải có PIN duyệt)."""
    TYPE = [('than', 'Thân thiết'), ('nv', 'Nhân viên')]
    id = models.CharField(primary_key=True, max_length=40)
    name = models.CharField(max_length=120)
    type = models.CharField(max_length=5, choices=TYPE)
    member = models.BooleanField(default=False)
    group = models.CharField(max_length=40, default='Lẻ')
    phone = models.CharField(max_length=20, blank=True, db_index=True)
    phone_label = models.CharField(max_length=40, blank=True)  # số chính = phones[0]
    phones = models.JSONField(default=list, blank=True)  # Lát D: tối đa 3 [{n, lb (nhãn), nm (tên người giữ số)}]
    limit = models.DecimalField(default=0, **MONEY)
    notes = models.JSONField(default=list, blank=True)  # ghi chú khách × hàng (Note[])
    bill_opts = models.JSONField(default=dict, blank=True)
    addrs = models.JSONField(default=list, blank=True)  # DLV-09 địa chỉ giao đã nhớ
    last_pay = models.CharField(max_length=8, blank=True)
    memo = models.CharField(max_length=300, blank=True)  # I1 ghi chú chung (không in cho khách)
    arch = models.BooleanField(default=False)  # lưu trữ (hoàn tác lô nhập Excel · DT-1 Đối tác: chỉ khi hết nợ)
    merged = models.CharField(max_length=40, blank=True)  # DT-2C1: đã gộp vào hồ sơ (id); hồ sơ này lưu trữ
    pick = models.JSONField(default=dict, blank=True)  # NL-1C1 người được lấy hàng {only, ls} (sales/pick.py)
    # DT-1: khách đồng thời là NCC (liên kết, không gộp: hai sổ nợ ngược chiều) → nợ ròng + phiếu cấn trừ
    sup = models.OneToOneField('purchase.Supplier', null=True, blank=True, on_delete=models.SET_NULL, related_name='cust')
    by = models.CharField(max_length=60, blank=True)
    at = models.DateTimeField(auto_now_add=True)


class Invoice(AppendOnly):
    """Hoá đơn bán: chỉ ghi thêm (sửa = trả hàng / đổi hàng). uid = khoá chống gửi trùng từ POS."""
    no = models.CharField(max_length=20, unique=True)
    uid = models.CharField(max_length=40, unique=True)
    customer = models.ForeignKey(Customer, null=True, blank=True, on_delete=models.PROTECT, related_name='invoices')
    walk = models.JSONField(default=dict, blank=True)  # khách mua nhanh: {name, phone}
    grp = models.CharField(max_length=40)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True, db_index=True)
    note = models.CharField(max_length=300, blank=True)
    total = models.DecimalField(**MONEY)  # cần thu (sau giảm, điểm, phí giao, cọc, hàng trả, làm tròn)
    debt = models.DecimalField(default=0, **MONEY)  # phần ghi nợ
    info = models.JSONField(default=dict)  # sub, disc, pts, fee, dep, ret, pay{cash,ck,card,salary,debt}, given, delivery, src, appr
    # KH-1: customer = bên chịu nợ. khach = khách hàng (người dùng hàng) khi bên chịu nợ là người mua hộ · buyer người mua hộ · ref người giới thiệu
    khach = models.ForeignKey(Customer, null=True, blank=True, on_delete=models.PROTECT, related_name='hd_ho')
    buyer = models.ForeignKey(Customer, null=True, blank=True, on_delete=models.PROTECT, related_name='mua_ho')
    ref = models.ForeignKey(Customer, null=True, blank=True, on_delete=models.PROTECT, related_name='gioi_thieu')
    hh_pct = models.DecimalField(default=0, max_digits=5, decimal_places=2)  # KH-1C5 % hoa hồng chốt lúc bán
    hh = models.DecimalField(default=0, **MONEY)  # hoa hồng lúc bán (trả hàng trừ theo phần trả: tính khi xem)


class InvoiceLine(AppendOnly):
    inv = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name='lines')
    product = models.ForeignKey(Product, on_delete=models.PROTECT)
    variant = models.ForeignKey(Variant, null=True, blank=True, on_delete=models.PROTECT)
    unit = models.CharField(max_length=20)
    qty = models.DecimalField(**QTY)
    base = models.DecimalField(**QTY)  # lượng theo đơn vị nhỏ nhất (đong lẻ: lít)
    total = models.DecimalField(**MONEY)
    cost = models.DecimalField(null=True, blank=True, **MONEY)  # vốn / đơn vị nhỏ nhất lúc bán (báo cáo lãi)
    note = models.CharField(max_length=200, blank=True)
    npr = models.CharField(max_length=3, blank=True, default='p')  # GC-1: ghi chú dòng in lên b bill · p phiếu soạn · s phiếu giao ('' = không in)
    as_txt = models.CharField(max_length=40, blank=True)  # UOM-09 lượng như quầy gõ
    kids = models.JSONField(null=True, blank=True)  # HH-5a combo: bản chụp thành phần lúc bán [{pid, vid, unit, q, base, le, name}] (combo.snap)
    wty = models.CharField(max_length=20, blank=True)  # DV-C1: bảo hành chốt lúc bán ('12 tháng' | '7 ngày' | 'Không'); trống = HĐ cũ
    kh = models.JSONField(null=True, blank=True)  # Hỗ trợ giá v2: khung giá lúc bán {t: nhom | bac | tay | bg, g, min, lp, no}; None = chưa rõ


class CustMove(AppendOnly):
    """Sổ khách chỉ ghi thêm: amt + = tăng nợ (bán ghi nợ), − = giảm nợ (thu nợ, trả hàng trừ nợ); pts = điểm cộng / trừ."""
    KIND = [('bh', 'Bán hàng'), ('tn', 'Thu nợ'), ('tr', 'Trả hàng'), ('dau', 'Nợ đầu kỳ'), ('coc', 'Cọc chuyển trả trước'), ('ck', 'CK không về'),
            ('dc', 'Điều chỉnh')]
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='moves')
    kind = models.CharField(max_length=3, choices=KIND)
    ref = models.CharField(max_length=20)
    amt = models.DecimalField(default=0, **MONEY)
    pts = models.IntegerField(default=0)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class Return(AppendOnly):
    """P22 phiếu trả theo HĐ: rows [{i (dòng HĐ), qty, refund}], back kho (về kho bán) | loi (hàng lỗi chờ xử lý)."""
    no = models.CharField(max_length=20, unique=True)
    inv = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name='returns')
    rows = models.JSONField()
    back = models.CharField(max_length=4)
    reason = models.CharField(max_length=200)
    refund = models.DecimalField(**MONEY)
    how = models.CharField(max_length=120)  # hoàn tiền mặt / CK / trừ nợ / đổi hàng (HĐ mới)
    ex = models.CharField(max_length=20, blank=True)  # HĐ đổi hàng gắn phiếu
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class Receipt(AppendOnly):
    """Phiếu thu nợ khách (hộp Thu nợ, pos.html): amt = tiền khách đưa; alloc [{no, amt}] gạch nợ từng HĐ (cũ trước hoặc chọn tay);
    info = {pay{cash,ck,card,salary}, disc (giảm / xoá nợ, cần duyệt), rest (tiền thừa), over credit|refund, pts, appr}."""
    no = models.CharField(max_length=20, unique=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT)
    amt = models.DecimalField(**MONEY)
    how = models.CharField(max_length=120)
    alloc = models.JSONField(default=list)
    info = models.JSONField(default=dict)
    note = models.CharField(max_length=200, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class DebtAdj(AppendOnly):
    """Lát D · phiếu điều chỉnh nợ khách (DCK…): amt + tăng / − giảm; d = ngày phiếu (trống = nợ đầu kỳ); alloc [{no, amt}] phần giảm gạch HĐ cũ trước
    (no '' = nợ không gắn HĐ), như thu nợ nhưng không thu tiền; appr {by} khi Người nhà có PIN Chủ."""
    no = models.CharField(max_length=20, unique=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='adjs')
    amt = models.DecimalField(**MONEY)
    d = models.DateField(null=True, blank=True)
    why = models.CharField(max_length=200)
    alloc = models.JSONField(default=list)
    appr = models.JSONField(default=dict)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class Driver(models.Model):
    """Giao nhận (DUYỆT WIREFRAME Giao nhận, "đồng ý GN-1…GN-4"): xe ngoài (DLV-03). Nhân viên giao = User, không lưu ở đây.
    MH-6 ("đồng ý MH-C6"): kind xe (xe ngoài) | nx (nhà xe / chành: bến, tuyến) — dùng chung Giao nhận và Mua hàng › Trả NCC."""
    name = models.CharField(max_length=80)
    phone = models.CharField(max_length=20, blank=True)
    plate = models.CharField(max_length=20, blank=True)
    kind = models.CharField(max_length=2, default='xe')
    ben = models.CharField(max_length=120, blank=True)
    tuyen = models.CharField(max_length=120, blank=True)
    arch = models.BooleanField(default=False)
    # HH-5b thợ ngoài (kind th) gắn khách nhóm Thợ: trả công bằng trừ nợ
    cust = models.ForeignKey(Customer, null=True, blank=True, on_delete=models.SET_NULL)
    note = models.CharField(max_length=200, blank=True)  # DT-3 ghi chú (không in cho khách)


class Work(models.Model):
    """HH-5b sổ công (sales/work.py): mỗi dòng dịch vụ (lẻ hoặc thành phần dịch vụ của combo) của HĐ.
    who: 'u:<user>' nhân viên | 'x:<driver>' đối tác ngoài | '' chưa giao thợ. thu = tiền công thu khách, pay = phải trả đối tác, paid = đã trả.
    src: hd HĐ bán (sau: sc phiếu sửa chữa, bh bảo hành); wty = công không thu khách (bảo hành, sau).
    back = khách trả (chưa làm): pay về 0, đã trả thì âm (trừ lần sau)."""
    inv = models.ForeignKey(Invoice, null=True, blank=True, on_delete=models.PROTECT, related_name='works')  # DV-C2: trống = thợ ngoài sửa món phiếu sửa
    ref = models.CharField(max_length=20, blank=True)  # DV-C2: mã món SC…-n (khi inv trống)
    i = models.PositiveSmallIntegerField()
    k = models.CharField(max_length=40, blank=True)
    svc = models.ForeignKey('catalog.Product', on_delete=models.PROTECT)
    name = models.CharField(max_length=200)
    q = models.DecimalField(**QTY)
    src = models.CharField(max_length=3, default='hd')
    who = models.CharField(max_length=20, blank=True, db_index=True)
    thu = models.DecimalField(default=0, **MONEY)
    wty = models.DecimalField(default=0, **MONEY)
    pay = models.DecimalField(default=0, **MONEY)
    paid = models.DecimalField(default=0, **MONEY)
    back = models.BooleanField(default=False)
    tm = models.PositiveIntegerField(default=0)  # DV-12 phút làm (cả việc)
    von = models.DecimalField(null=True, blank=True, **MONEY)  # DV-12 vốn công cả việc (nhân viên / để sau); None = theo pay (đối tác) hoặc chưa có
    at = models.DateTimeField(auto_now_add=True, db_index=True)


class Ship(models.Model):
    """Phiếu giao PG000001 (DLV-01..10): máy tự lập khi bill có giao tận nơi / gửi xe (POS hoặc đợt giao đơn đặt).
    Sửa được (trạng thái), mọi bước ghi log + nhật ký.
    st: cho → dang → nop (đã giao, tiền COD / phí xe còn ở người giao) → xong. drv: 'u:<user id>' nhân viên | 'x:<driver id>' xe ngoài."""
    ST = [('cho', 'Chờ giao'), ('dang', 'Đang giao'), ('nop', 'Đã giao · chờ nộp tiền'), ('xong', 'Xong'),
          ('tl', 'Xong · khách tự lấy'), ('huy', 'Đã huỷ')]  # GY-C4
    no = models.CharField(max_length=20, unique=True)
    inv = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name='ships')  # BH-1: thêm phiếu giao bù cho cùng HĐ
    src = models.CharField(max_length=60)  # HD000123 · DH000045 đợt 2
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=40, blank=True)
    addr = models.CharField(max_length=200, blank=True)
    zone = models.CharField(max_length=40, blank=True)
    note = models.CharField(max_length=200, blank=True)
    when = models.CharField(max_length=40, blank=True)
    how = models.CharField(max_length=4, default='giao')  # giao | xe (gửi xe / chành)
    fee = models.DecimalField(default=0, **MONEY)
    fee_by = models.CharField(max_length=10, default='Khách')
    cod = models.DecimalField(default=0, **MONEY)  # cần thu khi giao
    got = models.DecimalField(null=True, blank=True, **MONEY)  # đã thu
    why = models.CharField(max_length=200, blank=True)  # thu khác số / giao thất bại
    fail = models.BooleanField(default=False)
    st = models.CharField(max_length=4, choices=ST, default='cho', db_index=True)
    drv = models.CharField(max_length=20, blank=True, db_index=True)
    xfee = models.DecimalField(default=0, **MONEY)  # phí trả xe ngoài (thương lượng)
    nop = models.CharField(max_length=20, blank=True)  # chứng từ Sổ quỹ khi nộp tiền
    # Giao nhận v2 (DUYỆT WIREFRAME 2026-10-31): GN2-1 CK lúc giao · GN2-2 khách nợ khi giao · GN2-4 khách trả lại / HĐ sửa đơn
    ckw = models.DecimalField(default=0, **MONEY)  # CK chờ cửa hàng xác nhận
    ck = models.DecimalField(default=0, **MONEY)  # CK cửa hàng đã nhận (không tính vào tiền nộp)
    debt = models.DecimalField(default=0, **MONEY)  # thu thiếu ghi nợ khách
    ret = models.JSONField(default=dict, blank=True)  # khách trả lại khi giao {"HD…:dòng": SL} → phiếu trả lúc Nộp tiền
    more = models.JSONField(default=list, blank=True)  # HĐ sửa đơn gắn thêm vào phiếu (đổi / thêm hàng khi còn Chờ giao)
    bu = models.JSONField(default=dict, blank=True)  # BH-1 giao bù {"dòng HĐ": SL}: phiếu chỉ mang các dòng này, không thu tiền
    log = models.JSONField(default=list)  # [{st, at, by}]
    at = models.DateTimeField(auto_now_add=True, db_index=True)


class Short(models.Model):
    """BH-1 (DUYỆT WIREFRAME 2026-11-01, "đồng ý BH-C1"): HĐ đã xong, khách báo giao thiếu. rows [{i (dòng HĐ), qty}].
    st kiem (đang kiểm) → bu (giao bù: ref = PG…) | tra (hoàn tiền / trừ nợ: ref = TH…) | khong (không thiếu, end = lý do)."""
    inv = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name='shorts')
    rows = models.JSONField()
    note = models.CharField(max_length=200, blank=True)
    st = models.CharField(max_length=5, default='kiem', db_index=True)
    end = models.CharField(max_length=200, blank=True)
    ref = models.CharField(max_length=20, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
    at = models.DateTimeField(auto_now_add=True)
    done_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name='+')
    done_at = models.DateTimeField(null=True, blank=True)


class HhPay(AppendOnly):
    """KH-1C5 trả hoa hồng giới thiệu (chỉ Chủ): how no = trừ vào nợ (phiếu DCK) · tm / ck = phiếu chi Sổ quỹ."""
    no = models.CharField(max_length=20, unique=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='hh_pays')
    amt = models.DecimalField(**MONEY)
    how = models.CharField(max_length=2)
    doc = models.CharField(max_length=20, blank=True)  # DCK… khi trừ nợ
    note = models.CharField(max_length=200, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class CostSup(AppendOnly):
    """HM-1C4 bổ sung vốn cho dòng HĐ đã bán thiếu vốn (chỉ Chủ): HĐ không sửa, mỗi dòng một lần; báo cáo đọc vốn từ đây.
    cost = vốn / đơn vị nhỏ nhất (như InvoiceLine.cost)."""
    line = models.OneToOneField(InvoiceLine, on_delete=models.PROTECT, related_name='sup')
    cost = models.DecimalField(**MONEY)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)
