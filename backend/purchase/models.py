"""Mua hàng lưu máy chủ (bước 7b): NCC, phiếu nhập, đơn mua NCC, phiếu chi trả NCC, phiếu trả NCC, sổ nợ NCC (chỉ ghi thêm).
Nợ NCC = tổng sổ SupMove (không lưu số dư rời). Tồn cộng / trừ qua sổ kho catalog (StockDoc kind nh / tn).
Dạng frontend: lib/pur.ts (Sup, Rc, Po, Voucher, Tn)."""
from django.conf import settings
from django.db import models

from catalog.models import MONEY, QTY, Product
from sales.models import AppendOnly


class Supplier(models.Model):
    id = models.CharField(primary_key=True, max_length=40)
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20, blank=True, db_index=True)  # số chính = phones[0].n
    phones = models.JSONField(default=list, blank=True)  # Lát D: tối đa 3 [{n, lb (nhãn), nm (tên người giữ số)}]
    bank = models.CharField(max_length=160, blank=True)
    bank2 = models.CharField(max_length=160, blank=True)  # Lát C: hồ sơ NCC 3 tài khoản
    bank3 = models.CharField(max_length=160, blank=True)
    note = models.CharField(max_length=300, blank=True)  # Lát C: ghi chú hồ sơ NCC
    term = models.PositiveIntegerField(default=30)  # hạn trả (ngày)
    lim = models.DecimalField(null=True, blank=True, **MONEY)  # PUR-19 hạn mức nợ NCC
    mst = models.CharField(max_length=20, blank=True)
    addr = models.CharField(max_length=200, blank=True)
    contact = models.CharField(max_length=60, blank=True)  # I1 người liên hệ
    ck = models.DecimalField(null=True, blank=True, max_digits=5, decimal_places=2)  # I1 · PUR-23 chiết khấu mặc định %
    arch = models.BooleanField(default=False)  # lưu trữ (hoàn tác lô nhập Excel)
    # MH-9 ("đồng ý MH-9" 2026-11-14): mã số hồ sơ giấy (máy cấp NCC001…, sửa được, không trùng) · tên gợi nhớ · tài khoản 3 ô [{n số, t tên TK, b ngân hàng}]
    # (bank / bank2 / bank3 giữ chữ hiển thị cũ, ghép từ banks) · nodue: cho nợ nhưng không tính hạn
    # mem: nhớ VAT + CK phiếu lần nhập trước {vat {m, r} | None, dT, dV}
    code = models.CharField(max_length=20, blank=True, db_index=True)
    alias = models.CharField(max_length=120, blank=True)
    banks = models.JSONField(default=list, blank=True)
    nodue = models.BooleanField(default=False)
    mem = models.JSONField(default=dict, blank=True)
    by = models.CharField(max_length=60, blank=True)
    at = models.DateTimeField(auto_now_add=True)


class SupMove(AppendOnly):
    """Sổ nợ NCC chỉ ghi thêm: amt + = tiệm nợ thêm (phiếu nhập, nợ đầu kỳ), − = giảm (trả tiền, trả hàng trừ nợ)."""
    KIND = [('pn', 'Phiếu nhập'), ('tt', 'Trả nợ'), ('tn', 'Trả hàng'), ('dau', 'Nợ đầu kỳ'), ('dc', 'Điều chỉnh'),
            ('dn', 'Điều chỉnh phiếu nhập'), ('thu', 'NCC trả tiền'), ('gh', 'NCC giảm giá HĐ')]
    # dc: phiếu Adj (ref = số DC…) · dn MH-9C6: ref = số ĐCN…, amt = chênh phải trả
    # NCT-1: thu = phiếu thu PT… (NCC trả tiền khi NCC nợ cửa hàng, amt +) · gh = phiếu Adj số GH… (NCC giảm giá HĐ, amt −)
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name='moves')
    kind = models.CharField(max_length=3, choices=KIND)
    ref = models.CharField(max_length=20)
    amt = models.DecimalField(**MONEY)
    # Lát C · B7: ngày chứng từ (phiếu nhập = ngày HĐ của NCC, trả nợ / trả hàng = ngày trên phiếu); sổ nợ, nợ cũ, đối chiếu xếp theo ngày này.
    # Trống = nợ đầu kỳ (trước mọi chứng từ)
    d = models.DateField(null=True, blank=True, db_index=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class Pn(models.Model):
    """Phiếu nhập. st cho = nhân viên ngoài gửi SL, chưa cộng kho; nhap = đã xác nhận (từ đó không sửa, sai thì trả hàng NCC).
    data = {dT, dV, fee, feeTo, feeBy, goods, od, payable, due (ISO), vat {m hd|dong, r, amt}?, org (dòng gốc trước ĐCN)?, adj [ĐCN]?};
    lines = [{pid, vid, unit, qty, price, dT, dV, upd, cd?, ord?, net, real, vr?}] (MH-9: sau phiếu điều chỉnh ĐCN là số đang hiệu lực)."""
    no = models.CharField(max_length=20, unique=True)
    uid = models.CharField(max_length=40, unique=True, null=True, blank=True)
    supplier = models.ForeignKey(Supplier, null=True, blank=True, on_delete=models.PROTECT, related_name='pns')
    place = models.CharField(max_length=120, blank=True)  # PUR-14 mua lẻ: nơi mua
    inv = models.CharField(max_length=40, blank=True)
    inv_date = models.CharField(max_length=10, blank=True)
    st = models.CharField(max_length=4, default='nhap')
    po = models.CharField(max_length=20, blank=True)
    note = models.CharField(max_length=300, blank=True)
    ph = models.PositiveSmallIntegerField(default=0)  # số ảnh HĐ (ảnh chưa lưu: cần chỗ lưu file, bước Hệ thống)
    data = models.JSONField(default=dict)
    lines = models.JSONField(default=list)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True, db_index=True)


class Po(models.Model):
    """Đơn mua NCC: lines [{pid, vid, unit, qty, rec, price}], recs = phiếu nhập đã nhận."""
    no = models.CharField(max_length=20, unique=True)
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT)
    exp = models.DateField()
    st = models.CharField(max_length=30, default='Đã gửi')
    for_doc = models.CharField(max_length=20, blank=True)
    lines = models.JSONField(default=list)
    recs = models.JSONField(default=list)
    # MH-7 NCC gửi nhà xe {xe, xeName, xePhone, ben, d, k, bn, cuoc, cuocBy ch | ncc, prev (trạng thái trước), lay (đã lấy, chờ nhập giá)}
    xe = models.JSONField(default=dict, blank=True)
    log = models.JSONField(default=list, blank=True)  # VC-2: gọi NCC (ghi chú + hẹn) từ Việc cần làm [{at, by, t}]
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class Pay(AppendOnly):
    """Phiếu chi PC…: trả NCC (alloc [{no ('' = nợ đầu kỳ), amt}]) hoặc phí vận chuyển nhập (supplier trống). Sổ quỹ chung: bước 7d."""
    no = models.CharField(max_length=20, unique=True)
    supplier = models.ForeignKey(Supplier, null=True, blank=True, on_delete=models.PROTECT)
    amt = models.DecimalField(**MONEY)
    m = models.CharField(max_length=20)
    why = models.CharField(max_length=160)
    alloc = models.JSONField(default=list)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)



class Adj(AppendOnly):
    """Lát D · phiếu điều chỉnh nợ NCC (ghi thêm, không sửa chứng từ cũ): amt + tăng / − giảm; d = ngày phiếu (trống = nợ đầu kỳ, trước mọi chứng từ);
    alloc [{no, amt}] phần giảm gạch nợ chung (no '') rồi phiếu nhập cũ trước (như trả nợ, không phiếu chi, không đụng quỹ);
    appr {by} khi Người nhà có PIN Chủ."""
    no = models.CharField(max_length=20, unique=True)
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name='adjs')
    amt = models.DecimalField(**MONEY)
    d = models.DateField(null=True, blank=True)
    why = models.CharField(max_length=200)
    alloc = models.JSONField(default=list)
    appr = models.JSONField(default=dict)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class Tn(models.Model):
    """PUR-09 trả hàng NCC theo giá nhập thực của phiếu gốc: lines [{pn (id phiếu nhập; thiếu = pn của phiếu), i (dòng phiếu nhập),
    pid, vid, unit, qty, price, acc?}];
    how debt (trừ nợ) | cash (NCC hoàn tiền) | none (đổi hàng / không tính tiền) | '' (chưa hoàn tất).
    MH-2 (DUYỆT WIREFRAME 2026-11-01, "đồng ý MH-C2"): st gom → goi (giữ hàng) → giao (trừ kho, chờ NCC xác nhận) → xong · huy (khi gom / goi).
    items [{pid, vid, unit, qty}] = hàng đang gom; lines chốt lúc giao (chia nhiều phiếu nhập).
    Kho / nợ / quỹ vẫn chỉ ghi thêm (StockMove, SupMove, Cash); mỗi bước ghi log."""
    no = models.CharField(max_length=20, unique=True)
    pn = models.ForeignKey(Pn, null=True, blank=True, on_delete=models.PROTECT, related_name='rets')  # phiếu nhập đầu tiên (cũ: phiếu gốc duy nhất)
    st = models.CharField(max_length=4, default='xong', db_index=True)
    items = models.JSONField(default=list, blank=True)
    src = models.CharField(max_length=200, blank=True)  # các số phiếu nhập
    g_by = models.CharField(max_length=80, blank=True)  # ai giao NCC
    rej = models.CharField(max_length=4, blank=True)  # phần NCC không nhận: kho | huy
    log = models.JSONField(default=list, blank=True)
    st_at = models.DateTimeField(null=True, blank=True)
    ship = models.JSONField(default=dict, blank=True)  # MH-6 cách giao {how lay | mang | xe, xe (id nhà xe), bn, cuoc, cuocBy ch | ncc, lay}
    supplier = models.ForeignKey(Supplier, null=True, blank=True, on_delete=models.PROTECT)
    how = models.CharField(max_length=4)
    why = models.CharField(max_length=120)
    lines = models.JSONField()  # MH-15 đợt 2: back = SL đã nhận về (NCC đổi / sửa)
    kind = models.CharField(max_length=3, default='tra')  # MH-15 đợt 2 (DUYỆT WIREFRAME mh-15b.html): tra | doi (NCC đổi) | sua (NCC sửa)
    fee = models.DecimalField(default=0, **MONEY)  # phí sửa (NCC sửa) · fee_how debt (ghi nợ NCC) | cash (phiếu chi)
    fee_how = models.CharField(max_length=4, blank=True)
    val = models.DecimalField(**MONEY)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class Board(models.Model):
    """Danh sách dùng chung sửa nguyên khối: need (Cần mua), quotes (báo giá NCC, ngày tuyệt đối)."""
    key = models.CharField(primary_key=True, max_length=20)
    value = models.JSONField(default=list)


class Count(models.Model):
    """SRC-11 phiếu báo kho · INV-15 chờ duyệt tồn (bước 7d · G6): mỗi dòng một món đếm, cả phiếu chung số BK000001.
    sys = tồn máy lúc đếm.
    st: khop (tự ghi kiểm) | cho (lệch chờ duyệt) | duyet (đã điều chỉnh, adj = số phiếu) | bo (giữ tồn máy) | lai (đếm lại) | thay (lần báo mới hơn thay)."""
    no = models.CharField(max_length=20, db_index=True)
    shelf = models.CharField(max_length=60, blank=True)
    product = models.ForeignKey(Product, on_delete=models.PROTECT)
    vid = models.CharField(max_length=60, blank=True)
    sys = models.DecimalField(**QTY)
    cnt = models.DecimalField(**QTY)
    need = models.DecimalField(default=0, **QTY)
    src = models.CharField(max_length=4)
    note = models.CharField(max_length=300, blank=True)
    st = models.CharField(max_length=5)
    why = models.CharField(max_length=200, blank=True)
    adj = models.CharField(max_length=20, blank=True)
    done_by = models.CharField(max_length=60, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class Ask(models.Model):
    """KH khách hỏi · chưa có ("đồng ý KH-1…KH-6"): kind v = loại chưa khai (product + vk khoá loại), t = hàng chưa có (name, nk = tên không dấu).
    st mo (chờ Chủ quyết) · them (đã thêm: product / vk là hàng / loại thật, đã vào Cần mua) · bo (bỏ qua, why)."""
    kind = models.CharField(max_length=1)
    product = models.ForeignKey(Product, null=True, blank=True, on_delete=models.SET_NULL)
    vk = models.CharField(max_length=80, blank=True)
    name = models.CharField(max_length=160)
    nk = models.CharField(max_length=160, db_index=True)
    st = models.CharField(max_length=4, default='mo')
    why = models.CharField(max_length=120, blank=True)
    done_at = models.DateTimeField(null=True, blank=True)
    at = models.DateTimeField(auto_now_add=True)


class AskEv(models.Model):
    """một lần khách hỏi: không bắt buộc thông tin khách (khách lẻ); told = đã báo khách khi có hàng."""
    ask = models.ForeignKey(Ask, on_delete=models.CASCADE, related_name='evs')
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    who = models.CharField(max_length=80, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    qty = models.DecimalField(null=True, blank=True, **QTY)
    note = models.CharField(max_length=200, blank=True)
    told = models.BooleanField(default=False)
    at = models.DateTimeField(auto_now_add=True, db_index=True)


class CkProg(models.Model):
    """MH-5 (DUYỆT WIREFRAME 2026-11-01, "đồng ý MH-C5"): chương trình chiết khấu NCC theo kỳ.
    per m | q · kind fix (luôn x%) | tien (mốc tổng tiền) | sl (mốc số lượng từng hàng) · tiers [{at, v, u % | đ}] ·
    items [{pid, unit, tiers}] (sl, mọi loại của hàng) · redo: NCC đổi mức mỗi kỳ → by_k {k: {tiers, items}} · off: ngừng (lịch sử chốt giữ)."""
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name='cks')
    name = models.CharField(max_length=120)
    per = models.CharField(max_length=1, default='q')
    kind = models.CharField(max_length=4, default='tien')
    redo = models.BooleanField(default=False)
    tiers = models.JSONField(default=list, blank=True)
    items = models.JSONField(default=list, blank=True)
    by_k = models.JSONField(default=dict, blank=True)
    off = models.BooleanField(default=False)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class CkClose(AppendOnly):
    """MH-5 chốt kỳ (ghi thêm, không sửa): base doanh số / tổng SL, calc máy tính, amt NCC duyệt (khác calc thì có why),
    how no (phiếu điều chỉnh giảm nợ) | tien (phiếu thu) | hang (ghi nhận, nhận hàng giá 0 ở phiếu nhập) · ref số phiếu · appr {by} khi Người nhà có PIN Chủ."""
    prog = models.ForeignKey(CkProg, on_delete=models.PROTECT, related_name='closes')
    k = models.CharField(max_length=8)
    base = models.DecimalField(**MONEY)
    calc = models.DecimalField(**MONEY)
    amt = models.DecimalField(**MONEY)
    how = models.CharField(max_length=4)
    why = models.CharField(max_length=200, blank=True)
    ref = models.CharField(max_length=20, blank=True)
    appr = models.JSONField(default=dict, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['prog', 'k'], name='ck_close_once')]
