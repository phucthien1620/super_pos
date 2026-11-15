"""Lát E · biên bản chốt đối chiếu công nợ (NCC + khách), chỉ ghi thêm."""
from django.conf import settings
from django.db import models

from sales.models import AppendOnly

MONEY = dict(max_digits=14, decimal_places=2)


class Recon(AppendOnly):
    """E-1: chốt đến ngày `to` với số nợ `amt` hai bên thống nhất (máy chủ tự tính từ sổ, phải khớp số bên kia xác nhận).
    frm = ngày đầu kỳ (trống = từ đầu; có lần chốt trước thì = ngày sau ngày chốt đó). refs = {số chứng từ: tăng − giảm} mọi chứng từ ngày ≤ to
    lúc chốt (E-3 so lệch sau chốt); doc = {head, rows, end} ảnh sổ kỳ này (E-5 in lại đúng số lúc chốt). appr {by} khi Người nhà có PIN Chủ."""
    KIND = [('ncc', 'Nhà cung cấp'), ('kh', 'Khách hàng')]
    no = models.CharField(max_length=20, unique=True)
    kind = models.CharField(max_length=3, choices=KIND)
    party = models.CharField(max_length=40)
    frm = models.DateField(null=True, blank=True)
    to = models.DateField()
    amt = models.DecimalField(**MONEY)
    who = models.CharField(max_length=120)
    note = models.CharField(max_length=200, blank=True)
    prev = models.CharField(max_length=40, blank=True)  # 'BB000001 ngày dd/mm/yyyy'
    refs = models.JSONField(default=dict)
    doc = models.JSONField(default=dict)
    appr = models.JSONField(default=dict)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=['kind', 'party', '-to'])]
