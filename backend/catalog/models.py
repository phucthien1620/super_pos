"""Danh mục + sổ kho (brd.md 4.30, claudecode.md): tiền DecimalField, tồn NUMERIC(18,4) theo đơn vị nhỏ nhất,
tồn = tổng sổ kho chỉ ghi thêm. Phần lồng nhau ít truy vấn (đơn vị quy đổi, bậc giá, giá nhóm) để JSON — sửa cả khối cùng hồ sơ hàng."""
from django.conf import settings
from django.db import models

from core.gio import gio

MONEY = dict(max_digits=14, decimal_places=2)
QTY = dict(max_digits=18, decimal_places=4)


class Setting(models.Model):
    """Cấu hình nhỏ sửa nguyên khối: shop (vốn / bảo hành gốc), groups (nhóm giá), attrDefs (thuộc tính dùng chung), pinned (bộ ghim)."""
    key = models.CharField(primary_key=True, max_length=40)
    value = models.JSONField()


class Category(models.Model):
    id = models.CharField(primary_key=True, max_length=40)
    name = models.CharField(max_length=80)
    parent = models.ForeignKey('self', null=True, blank=True, related_name='children', on_delete=models.PROTECT)
    cfg = models.JSONField(default=dict, blank=True)  # {cost: bq|cd, war, pre} kế thừa CAT-05
    ord = models.PositiveIntegerField(default=0)


class Product(models.Model):
    ST = [('ban', 'Đang bán'), ('cho', 'Chờ duyệt'), ('ngung', 'Ngừng bán'), ('luu', 'Lưu trữ'), ('tam', 'Mua ngoài (tạm)'), ('ncc', 'Chưa bán (NCC có)')]  # HHD-1 đợt 2: NCC có, cửa hàng chưa kinh doanh (không tồn, không bán, ghi khách hỏi)  # BH-4: mã hàng tạm, ẩn khỏi POS
    id = models.CharField(primary_key=True, max_length=40)
    code = models.CharField(max_length=40, unique=True)
    name = models.CharField(max_length=160)
    alias = models.CharField(max_length=160, blank=True)
    spec = models.CharField(max_length=160, blank=True)
    cat = models.ForeignKey(Category, on_delete=models.PROTECT, related_name='products')
    no = models.CharField(max_length=20, null=True, blank=True, unique=True)  # H7 Mã số HH00001: máy cấp, không sửa, không dùng lại
    vseq = models.PositiveIntegerField(default=0)  # H7 số loại đã cấp (loại bỏ đi không dùng lại số)
    brand = models.CharField(max_length=80, blank=True)
    line = models.CharField(max_length=80, blank=True)
    base = models.DecimalField(default=0, **MONEY)
    floor = models.DecimalField(default=0, **MONEY)
    units = models.JSONField(default=list)  # [{n, f, fixed?, gp?, disc?, gd?}] — f = hệ số về đơn vị nhỏ nhất
    sale_unit = models.CharField(max_length=20)
    buy_unit = models.CharField(max_length=20)
    warranty = models.CharField(max_length=60, blank=True)
    warranty_own = models.BooleanField(default=False)
    war_note = models.CharField(max_length=150, blank=True)  # DV-4: điều kiện BH riêng (in dưới tên món); war_note_own = ghi riêng, không theo nhóm (cfg.warN)
    war_note_own = models.BooleanField(default=False)
    tiers = models.JSONField(default=dict, blank=True)  # Hồ sơ v3: {nhóm: {đơn vị: [{min, v, t: đ | %}]}}
    attrs = models.JSONField(null=True, blank=True)  # thuộc tính loại; None = hàng một loại
    st = models.CharField(max_length=5, choices=ST, default='ban')
    by = models.CharField(max_length=80, blank=True)
    min = models.DecimalField(default=0, **QTY)
    shelf = models.CharField(max_length=40, blank=True)
    merged = models.JSONField(null=True, blank=True)  # Gộp hàng: {pid, k, no} hàng / loại đích (hàng này đã Lưu trữ); None = chưa gộp
    sz = models.JSONField(null=True, blank=True)  # Kích thước: dãy số (catalog/size.py), hiện trên ô, không in; None = chưa có
    cost_mode = models.CharField(max_length=2, blank=True)  # '' = theo nhóm | bq | cd
    cost_fix = models.DecimalField(null=True, blank=True, **MONEY)  # vốn hiện tại hàng một loại (PUR-15: một chỗ)
    gp = models.JSONField(default=dict, blank=True)  # giá nhóm ITM-17
    imgs = models.JSONField(default=list, blank=True)  # HH-7 [{k, v}] do catalog/pics.py ghi (lưu hồ sơ không ghi)
    ser = models.BooleanField(default=False)
    ts = models.JSONField(default=dict, blank=True)  # TS-1 thông số kỹ thuật {khoá thuộc tính dùng chung: số | chữ, '+Nhãn': chữ (dòng ngoài mẫu)}
    tso = models.JSONField(null=True, blank=True)  # TS-1 thứ tự dòng thông số của hàng [khoá] (jsonb không giữ thứ tự khoá); None = theo mẫu nhóm
    qc = models.JSONField(null=True, blank=True)  # QC-1 quy cách đóng gói NCC [{q, n}] bậc nhỏ → lớn (chỉ mua hàng); None = không có
    xe = models.JSONField(null=True, blank=True)  # BH-5: phí xe gửi NCC khi còn hạn BH {d: NCC đổi, s: NCC sửa} (khách chịu); None = theo nhóm
    cut = models.JSONField(null=True, blank=True)
    small = models.JSONField(null=True, blank=True)  # UOM-16 mốc dưới [{at, pct, g?}] riêng hàng; None = theo nhóm, [] = tắt
    pour = models.JSONField(null=True, blank=True)  # VAR-10 đong lẻ {key, size, on}; lít lon đang khui chưa lưu (bước 3b, sổ kho)
    svc = models.BooleanField(default=False)  # HH-5b hàng Dịch vụ: không tồn, vốn = trả đối tác ngoài mặc định (cost_fix); giá lẻ 0 = gõ giá ở POS
    sv = models.JSONField(null=True, blank=True)  # DV-12C1 {pm fix|go, t phút chuẩn, vm tg|cd|ng}; None = suy (catalog.services.sv_of)
    sug = models.CharField(max_length=40, blank=True)  # HH-5b dịch vụ gợi ý (POS: nút ＋ Công trên dòng hàng này)
    cb = models.JSONField(null=True, blank=True)  # HH-5a combo {pack, items[{pid, vid, unit, q}]} (catalog/combo.py); None = hàng thường
    ch = models.JSONField(default=dict, blank=True)  # Hồ sơ v3: trường BỎ tick chung {tên: False} (hàng nhiều loại); thiếu = dùng chung
    prio = models.JSONField(null=True, blank=True)  # UT-1 cờ ưu tiên bán (kín) {vs?: [khoá loại], why, until?: YYYY-MM-DD, by, at}; None = không cờ
    nopos = models.BooleanField(default=False)  # HH-6: không bán ở POS (vật tư đóng gói, hàng chỉ để gộp combo) — vẫn tồn, nhập, combo
    created = models.DateTimeField(auto_now_add=True, null=True)  # HH-6 Xếp Mới tạo
    updated = models.DateTimeField(auto_now=True)


class Variant(models.Model):
    """Loại đã khai (VAR-08): có dòng = có loại."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='vars')
    key = models.CharField(max_length=80)
    price = models.DecimalField(default=0, **MONEY)
    cost = models.DecimalField(null=True, blank=True, **MONEY)
    min = models.DecimalField(null=True, blank=True, **QTY)  # VAR-09: tối thiểu riêng loại; trống = mức chung của hàng
    # phần RIÊNG của loại (trống = theo hàng cha), xem catalog.services._ov: u, gp, gx, ugp, tiers, alias, spec, shelf, sz, cm, img
    ov = models.JSONField(default=dict, blank=True)
    gone = models.BooleanField(default=False)  # Hồ sơ v3: đã tách ra hàng riêng (sổ kho chỉ ghi thêm → giữ dòng, không hiện nữa)
    no = models.PositiveIntegerField(default=0)  # H7 số thứ tự loại theo thứ tự khai: Mã số loại = Mã số hàng + -01

    class Meta:
        constraints = [models.UniqueConstraint(fields=['product', 'key'], name='uniq_variant')]


class ProductLink(models.Model):
    """HH-7 hàng đi kèm: một cặp một dòng, hai chiều (dao ↔ lưỡi). av / bv = khoá loại ('' = cả hàng); la = nhãn thấy ở a (về b), lb = nhãn thấy ở b."""
    a = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='+')
    b = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='+')
    av = models.CharField(max_length=80, blank=True)
    bv = models.CharField(max_length=80, blank=True)
    la = models.CharField(max_length=40, blank=True)
    lb = models.CharField(max_length=40, blank=True)
    by = models.CharField(max_length=80, blank=True)
    at = models.DateTimeField(auto_now_add=True)


class Barcode(models.Model):
    """H8 mã vạch: mỗi hàng / loại nhiều mã, mỗi mã gắn một đơn vị (mã thùng → quét ra 1 thùng).
    src: hang = mã hãng · auto = tự sinh từ Mã số (mỗi hàng / loại một mã)."""
    code = models.CharField(max_length=40, unique=True)  # chuỗi: giữ số 0 đầu
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='bars')
    variant = models.ForeignKey(Variant, null=True, blank=True, on_delete=models.CASCADE, related_name='bars')
    unit = models.CharField(max_length=20)
    src = models.CharField(max_length=4, default='hang')


class StockDoc(models.Model):
    KIND = [('dau', 'Tồn đầu kỳ'), ('dc', 'Điều chỉnh'), ('bh', 'Bán hàng'), ('th', 'Trả hàng'), ('nh', 'Nhập hàng'), ('tn', 'Trả NCC'),
            ('ra', 'Rã hàng'), ('cl', 'Chuyển loại'),
            ('xh', 'Xuất huỷ'), ('nb', 'Dùng nội bộ'), ('gh', 'Gộp hàng'),  # K1: phiếu XH… (huỷ phiếu = phiếu ngược cùng loại)
            ('db', 'Đóng bộ'), ('rb', 'Rã bộ'),  # HH-5a
            ('xb', 'Đổi bảo hành'), ('kb', 'Thu hồi hàng khách bỏ'),  # DV-C2
            ('lb', 'Linh kiện bảo hành')]  # DV-13: linh kiện BH miễn tiền trừ kho khi trả món
    no = models.CharField(max_length=20, unique=True)
    kind = models.CharField(max_length=3, choices=KIND)
    why = models.CharField(max_length=200, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(default=gio, editable=False)
    batch = models.CharField(max_length=20, blank=True)  # lô nhập Excel (hoàn tác lô)


class StockMove(models.Model):
    """Sổ kho chỉ ghi thêm: qty = biến động theo đơn vị nhỏ nhất."""
    doc = models.ForeignKey(StockDoc, on_delete=models.PROTECT, related_name='moves')
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='moves')
    variant = models.ForeignKey(Variant, null=True, blank=True, on_delete=models.PROTECT)
    qty = models.DecimalField(**QTY)
    cost = models.DecimalField(null=True, blank=True, **MONEY)  # vốn đầu kỳ
    note = models.CharField(max_length=120, blank=True)  # HH-5a: "trong combo …" (thẻ kho thành phần)

    def save(self, *a, **k):
        if self.pk:
            raise ValueError('Sổ kho chỉ ghi thêm')
        super().save(*a, **k)

    def delete(self, *a, **k):
        raise ValueError('Sổ kho chỉ ghi thêm')


class CostLog(models.Model):
    """ITM-19 nhật ký vốn: ai, khi nào, cũ → mới, nguồn (sửa tay / phiếu nhập)."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    key = models.CharField(max_length=80, blank=True)
    o = models.DecimalField(null=True, **MONEY)
    v = models.DecimalField(null=True, **MONEY)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)
    src = models.CharField(max_length=40, default='Sửa tay')

    def save(self, *a, **k):  # lỗi 2026-12-06: "Phiếu nhập … (rã <tên bộ dài>)" quá 40 ký tự → lỗi 500 khi nhập hàng
        self.src = (self.src or '')[:40]
        super().save(*a, **k)


class PriceLog(models.Model):
    """HH-6 nhật ký giá bán: mỗi lần giá lẻ / giá nhóm / giá đơn vị / bậc giá của hàng hoặc loại đổi. o / v = giá lẻ cũ → mới (o None = lần đầu)."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='prices')
    key = models.CharField(max_length=80, blank=True)
    o = models.DecimalField(null=True, **MONEY)
    v = models.DecimalField(null=True, **MONEY)
    what = models.CharField(max_length=40, blank=True)  # '' = giá lẻ · 'giá nhóm / đơn vị' khi giá lẻ không đổi
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)
    src = models.CharField(max_length=40, default='Sửa tay')


class Split(models.Model):
    """Hồ sơ v3 · rã (all) / tách loại ra hàng thường: để hoàn tác khi hàng mới chưa có giao dịch.
    news = {mã loại: mã hàng mới}; st_old = trạng thái hàng gốc trước khi rã."""
    no = models.CharField(max_length=20, unique=True)  # số phiếu Rã hàng
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='splits')
    news = models.JSONField(default=dict)
    all = models.BooleanField(default=False)
    st_old = models.CharField(max_length=5, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)
    undone = models.CharField(max_length=20, blank=True)  # số phiếu hoàn tác


class Merge(models.Model):
    """Gộp hàng (G1): để hoàn tác khi hàng đích chưa có giao dịch mới. rows = [{pid, k, q, f, cost, bars, st}] (hàng nguồn → loại đích);
    made = loại mới tạo; attrs_old / vold = thuộc tính + giá / vốn loại cũ của hàng đích (kiểu A); cfg = ảnh chụp ghim / ghi chú / Cần mua / khách hỏi."""
    no = models.CharField(max_length=20, unique=True)
    kind = models.CharField(max_length=1)  # A vào hàng nhiều loại có sẵn · B hàng nhiều loại mới · C gộp trùng
    dst = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='merges')
    rows = models.JSONField(default=list)
    made = models.JSONField(default=list)
    created = models.BooleanField(default=False)
    attrs_old = models.JSONField(null=True, blank=True)
    vold = models.JSONField(default=dict, blank=True)
    cfg = models.JSONField(default=dict, blank=True)
    cost_old = models.CharField(max_length=24, null=True, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    ap = models.CharField(max_length=80, blank=True)  # người gõ PIN duyệt
    at = models.DateTimeField(auto_now_add=True)
    undone = models.CharField(max_length=20, blank=True)
    undone_at = models.DateTimeField(null=True, blank=True)
