"""Báo giá · đơn đặt lưu máy chủ (bước 7c, V1–V7). Phiếu lưu theo dạng frontend (lib/docs.ts Doc) trong data;
ngày lưu tuyệt đối (số ngày), trả ra thành độ lệch so với hôm nay. Cọc = sổ chỉ ghi thêm Dep (cọc còn = tổng sổ)."""
from django.conf import settings
from django.db import models

from catalog.models import MONEY
from sales.models import AppendOnly, Customer


class Doc(models.Model):
    no = models.CharField(max_length=20, unique=True)
    uid = models.CharField(max_length=40, unique=True, null=True, blank=True)
    kind = models.CharField(max_length=5)  # quote | order
    customer = models.ForeignKey(Customer, null=True, blank=True, on_delete=models.PROTECT, related_name='docs')  # BGL-1: báo giá ĐT không khách
    data = models.JSONField(default=dict)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True, db_index=True)


class Dep(AppendOnly):
    """Sổ cọc đơn đặt: thu (+, phiếu thu cọc TC…), tru (− trừ vào bill), hoan (− hoàn khách), tt (− chuyển thành tiền trả trước của khách),
    mat (− khách mất cọc: tiệm giữ, thu khác)."""
    KIND = [('thu', 'Thu cọc'), ('tru', 'Trừ vào bill'), ('hoan', 'Hoàn cọc'), ('tt', 'Chuyển trả trước'), ('mat', 'Khách mất cọc')]
    no = models.CharField(max_length=20, unique=True, null=True, blank=True)
    doc = models.ForeignKey(Doc, on_delete=models.PROTECT, related_name='deps')
    kind = models.CharField(max_length=4, choices=KIND)
    amt = models.DecimalField(**MONEY)
    m = models.CharField(max_length=20, blank=True)
    ref = models.CharField(max_length=20, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)
