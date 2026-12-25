"""Sổ quỹ (bước 7d): mọi khoản tiền vào / ra két và ngân hàng, chỉ ghi thêm. Số dư = tổng sổ (không lưu số dư rời)."""
from django.conf import settings
from django.db import models

from catalog.models import MONEY
from core.gio import gio
from sales.models import AppendOnly


class Cash(AppendOnly):
    """acc: tm tiền mặt (két) | nh ngân hàng (CK, thẻ) | cho CK chờ đối soát (P12, chưa vào số dư ngân hàng). amt + thu, − chi.
    no = chứng từ gốc (HD, PT, PC, TC, TH, TN…).
    src: hd bán | th trả khách | pt thu nợ | coc cọc đơn đặt | ncc trả NCC / NCC hoàn | tay phiếu ngoài bill | ck đối soát CK.
    uid: chống gửi trùng phiếu ngoài bill từ POS."""
    ACC = [('tm', 'Tiền mặt'), ('nh', 'Ngân hàng'), ('cho', 'CK chờ đối soát')]
    no = models.CharField(max_length=20, db_index=True)
    uid = models.CharField(max_length=40, null=True, blank=True, unique=True)
    src = models.CharField(max_length=4)
    acc = models.CharField(max_length=3, choices=ACC)
    amt = models.DecimalField(**MONEY)
    cat = models.CharField(max_length=60)
    who = models.CharField(max_length=120, blank=True)
    note = models.CharField(max_length=200, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(default=gio, editable=False, db_index=True)
