"""Lô nhập Excel (IMP-08): file gốc lưu cùng lô, kết quả kiểm tra, thứ đã tạo / ảnh chụp trước khi sửa để hoàn tác lô."""
from django.conf import settings
from django.db import models


class Batch(models.Model):
    ST = [('draft', 'Đang kiểm tra'), ('done', 'Đã nhập'), ('undone', 'Đã hoàn tác')]
    no = models.CharField(max_length=20, blank=True)  # NX-0001, cấp khi nhập xong
    kind = models.CharField(max_length=8)  # dm | ton | kh | ncc | tt | nhom
    mode = models.CharField(max_length=6, default='upsert')  # add | upsert
    st = models.CharField(max_length=6, choices=ST, default='draft')
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
    at = models.DateTimeField(auto_now_add=True)
    done_at = models.DateTimeField(null=True)
    fname = models.CharField(max_length=200)
    file = models.BinaryField()
    res = models.JSONField(default=dict)  # {counts, rows, ferr} lần kiểm tra gần nhất / kết quả ghi
    created = models.JSONField(default=list)  # mã hàng tạo mới
    before = models.JSONField(default=dict)  # {pid: hàng trước khi sửa (dạng frontend)}
    doc = models.CharField(max_length=20, blank=True)  # phiếu tồn đầu TĐ-…
    map = models.JSONField(default=dict, blank=True)  # NX-2 cách ghép cột (file khác mẫu): {sheet, hr, cols, heads}; {} = file theo mẫu
    cats = models.JSONField(default=list)  # IMP-14: mã nhóm tạo trong lô (hoàn tác lô xoá nếu không còn hàng ngoài lô)
    backup = models.CharField(max_length=200, blank=True)
    undone_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT, related_name='+')
    undone_at = models.DateTimeField(null=True)
