"""DV-C1 sửa chữa / bảo hành ("đồng ý DV-C1", wireframe sua-chua.html): phiếu tiếp nhận SC000001 nhiều món, mỗi món một trạng thái.
Hàng khách gửi không vào sổ kho (không tính tồn). Nhật ký (ScLog) chỉ ghi thêm."""
from django.conf import settings
from django.db import models

from catalog.models import MONEY, Product
from sales.models import AppendOnly, Customer


class Sc(models.Model):
    no = models.CharField(max_length=20, unique=True)
    customer = models.ForeignKey(Customer, null=True, blank=True, on_delete=models.PROTECT)
    walk = models.JSONField(default=dict, blank=True)  # khách lẻ {name, phone}
    hen = models.DateField(null=True, blank=True)  # DV-10C1: trống = hẹn sau khi kiểm tra (hỏi khi khách đồng ý báo giá)
    rule = models.JSONField(default=list)  # quy định giữ hàng lúc lập [nhắc, thông báo cuối, xử lý sau] (ngày), số khách đã ký
    fee = models.BooleanField(default=False)  # thu phí kiểm tra (phiếu trước DV-4: chỉ ghi "có thu", không số tiền)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True, db_index=True)


class ScItem(models.Model):
    """st: nhan → kiem → bg (Sửa chữa: chờ khách duyệt) → xl (đang sửa) → xong → tra. tu = khách từ chối (chờ trả lại), kh = không sửa được (chờ trả lại).
    DV-C2: hang = đang ở NCC / hãng / thợ ngoài · bo = khách bỏ, chờ Chủ xử lý → kho (nhập kho thu hồi) | huy (đã huỷ).
    DV-6: lv = khách lấy về, chưa sửa (chờ trả lại). DV-7: cho = nhân viên ngoài đã đề nghị linh kiện, chờ Chủ / Người nhà báo giá.
    kind bh | sc. hd / hdi = dòng HĐ gốc (tra bảo hành). who = người làm (sales.work who_of). cong = tiền công thu khách;
    lk = linh kiện [{pid, vid, unit, q}] (trừ kho khi lập HĐ trả)."""
    sc = models.ForeignKey(Sc, on_delete=models.CASCADE, related_name='items')
    i = models.PositiveSmallIntegerField()
    kind = models.CharField(max_length=2)
    product = models.ForeignKey(Product, null=True, blank=True, on_delete=models.PROTECT)
    vid = models.CharField(max_length=40, blank=True)
    name = models.CharField(max_length=200)
    hd = models.CharField(max_length=20, blank=True)
    hdi = models.PositiveSmallIntegerField(null=True, blank=True)
    loi = models.CharField(max_length=200, blank=True)
    kt = models.CharField(max_length=200, blank=True)  # DV-9C7: lỗi kiểm tra được (khách đọc), ghi ở báo giá / đề nghị lần đầu; trống = món trước DV-9
    tt = models.CharField(max_length=200)
    pkien = models.CharField(max_length=200, blank=True)  # phụ kiện kèm
    ke = models.CharField(max_length=20, blank=True)
    st = models.CharField(max_length=4, default='nhan', db_index=True)
    who = models.CharField(max_length=20, blank=True)
    tm = models.PositiveIntegerField(default=0)  # DV-12C6 phút sửa (vốn công theo thời gian)
    cong = models.DecimalField(null=True, blank=True, **MONEY)
    lk = models.JSONField(default=list, blank=True)
    inv = models.CharField(max_length=20, blank=True)  # HĐ trả khách (có tiền)
    fee = models.DecimalField(null=True, blank=True, **MONEY)  # DV-4: phí kiểm tra (Sửa chữa) / phí BH (Bảo hành) ghi lúc tiếp nhận; trống = không thu
    keep = models.BooleanField(default=False)  # DV-3: Giữ ảnh (đang khiếu nại) — không tự xoá
    tv = models.BooleanField(default=False)  # DV-16 D7 Thay vật tư (kind sc): vật tư + công chốt lúc nhận, khách đã đồng ý giá → Đang thay → Xong → Trả
    # DV-C2: ext = gửi NCC / hãng / thợ ngoài {to, ref s:<NCC> | x:<đối tác> | '', how tay | xe | bd, xe, note, d, back, kq, cost} ·
    # doi = đổi mới (Bảo hành) {pid, vid, q, doc, cost, old ncc | huy, end, ncc ngày đã trả NCC} · bo = khách bỏ {why, by, d, x kho | huy, pid, doc}
    own = models.CharField(max_length=100, blank=True)  # DV-5: món của khách khác trên phiếu người mang đến ("HĐ của …"); trống = của khách phiếu
    ext = models.JSONField(default=dict, blank=True)
    doi = models.JSONField(default=dict, blank=True)
    bo = models.JSONField(default=dict, blank=True)
    lot = models.PositiveSmallIntegerField(default=0)  # DV-6: lần trả thứ mấy của phiếu (0 = chưa trả / trả trước DV-6)
    rv = models.CharField(max_length=300, blank=True)  # DV-6: người nhận của lần trả
    # DV-7: de = đề nghị linh kiện của nhân viên ngoài {uid, by, at, loi, note, lk [{pid, vid, unit, q}] (không giá), ret lý do trả lại, rby}
    de = models.JSONField(default=dict, blank=True)
    dng = models.JSONField(default=dict, blank=True)  # NV-5 đề nghị gửi ngoài của nhân viên {uid, by, at, why} → Việc cần làm Chủ / Người nhà; gửi ngoài / bỏ đề nghị thì xoá
    # DV-8: lịch sử báo giá (món Sửa chữa), không xoá khi từ chối: [{n, cong, lk, amts (tiền từng linh kiện lúc báo), tot, why (phát sinh), by, at,
    # kq dong | tu | tu_cu (từ chối phát sinh → sửa theo lần trước) | dung (dừng sửa), doi {how, kby, kat, cong2} khách đổi ý → sửa,
    # how (tại quầy / gọi điện / nhắn tin), kby, kat, extra}]
    bgs = models.JSONField(default=list, blank=True)
    goi = models.DateTimeField(null=True, blank=True)  # DV-7: đã gọi khách báo xong (Việc cần làm ẩn nhắc)
    calls = models.JSONField(default=list, blank=True)  # DV-10C3 mỗi lần báo khách {kq hen | ch | kn | tn, d hẹn lấy, nhac, note, by, at}
    st_at = models.DateTimeField(auto_now_add=True)
    xp = models.JSONField(null=True, blank=True)  # BH-5 phí xe gửi NCC (còn hạn BH) lúc nhận {d NCC đổi, s NCC sửa} theo HĐ; khách trả theo kết quả → ext.xk
    ng = models.JSONField(default=dict, blank=True)  # NG-1 nguồn hàng {how lot | hd | tay, no phiếu nhập, lot, sup tên NCC, sid} (hàng cửa hàng; trống = chưa rõ)

    class Meta:
        unique_together = [('sc', 'i')]


class ScLog(AppendOnly):
    """Nhật ký phiếu: bước, đổi loại (ai duyệt), in tem, đối chiếu khi trả (quét / gõ tay + lý do)."""
    sc = models.ForeignKey(Sc, on_delete=models.PROTECT, related_name='logs')
    i = models.PositiveSmallIntegerField(null=True, blank=True)
    ev = models.CharField(max_length=20)
    txt = models.CharField(max_length=300, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)


class ScPhoto(models.Model):
    """DV-3 ảnh: kind tt = tình trạng món (i = món, st = bước lúc chụp) · nn = người nhận / giấy tờ lúc trả khách (i trống) ·
    xn = giấy xác nhận đã ký (DV-5, i trống).
    f = đường dẫn trong MEDIA_ROOT (JPEG đã nén lại, bỏ EXIF / GPS). Không xoá dòng: hid = Chủ / Người nhà ẩn; gone = ngày tự xoá file (hết hạn)."""
    sc = models.ForeignKey(Sc, on_delete=models.CASCADE, related_name='photos')
    i = models.PositiveSmallIntegerField(null=True, blank=True)
    kind = models.CharField(max_length=2, default='tt')
    st = models.CharField(max_length=4, blank=True)
    f = models.CharField(max_length=120)
    size = models.PositiveIntegerField(default=0)
    lot = models.PositiveSmallIntegerField(default=0)  # DV-6: giấy xác nhận thuộc lần trả nào (0 = chưa gắn / trước DV-6)
    hid = models.BooleanField(default=False)
    gone = models.DateField(null=True, blank=True, db_index=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)
