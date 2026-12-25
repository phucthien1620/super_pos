"""Kho K1 ("đồng ý K1-1…K1-4", wireframe kho.html): đợt kiểm KK… và lượt đếm. Tồn vẫn chỉ ở sổ kho (catalog.StockMove);
duyệt đợt = một phiếu điều chỉnh ĐC qua catalog.services.adjust. Xuất huỷ dùng thẳng StockDoc kind xh / nb."""
from django.conf import settings
from django.db import models

from catalog.models import QTY, Product


class Audit(models.Model):
    """Đợt kiểm. sc = phạm vi {cats, shelves, ncc (mã NCC), m (tháng), picks [[pid, vid]]} — các cách cộng lại;
    keys = danh sách món chốt lúc tạo [[pid, vid]] (Chủ đã bỏ tick món không cần); ext = món ngoài phạm vi quét trúng lúc đếm.
    who = mã người được giao đếm. st: dem | cho (chờ duyệt) | duyet | huy. z = món chưa đếm coi là 0; why = {pid|vid: lý do}."""
    ST = [('dem', 'Đang đếm'), ('cho', 'Chờ duyệt'), ('duyet', 'Đã duyệt'), ('huy', 'Huỷ')]
    no = models.CharField(max_length=20, unique=True)
    sc = models.JSONField(default=dict)
    keys = models.JSONField(default=list)
    ext = models.JSONField(default=list)
    who = models.JSONField(default=list)
    blind = models.BooleanField(default=True)
    note = models.CharField(max_length=300, blank=True)  # ghi chú riêng: chỉ Chủ / Người nhà
    st = models.CharField(max_length=5, choices=ST, default='dem')
    z = models.JSONField(default=list)
    why = models.JSONField(default=dict)
    adj = models.CharField(max_length=20, blank=True)
    done = models.JSONField(default=dict)  # KK-3 duyệt từng phần: {"pid|vid": số phiếu điều chỉnh | "" (không lệch)}
    ap = models.CharField(max_length=60, blank=True)  # người duyệt
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
    at = models.DateTimeField(auto_now_add=True)


class Turn(models.Model):
    """Lượt đếm: một người, một kệ, một món — gõ số thì thay, quét thì cộng. Nhiều lượt cùng món cộng dồn.
    sys = tồn máy lúc lượt này ghi lần đầu (tồn máy lúc đếm của món = lượt sớm nhất)."""
    audit = models.ForeignKey(Audit, on_delete=models.CASCADE, related_name='turns')
    product = models.ForeignKey(Product, on_delete=models.PROTECT)
    vid = models.CharField(max_length=80, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
    shelf = models.CharField(max_length=60, blank=True)
    q = models.DecimalField(**QTY)
    sys = models.DecimalField(**QTY)
    ol = models.DecimalField(null=True, blank=True, **QTY)  # VAR-10: sơn đong lẻ — lít còn trong lon đang khui (ngoài sổ kho); None = không đếm
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['audit', 'product', 'vid', 'by', 'shelf'], name='uniq_turn')]
