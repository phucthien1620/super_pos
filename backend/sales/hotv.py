"""LCH-1 (DUYỆT WIREFRAME lch-1.html, "đồng ý" 2026-11-24): loại hay bán của từng hàng nhiều loại — số lần bán (số dòng hoá đơn) 90 ngày,
nhiều trước, tối đa 8 loại / hàng. POS tải lúc mở + mỗi 30 phút để vẽ chip trên ô hàng. Nhớ 5 phút (20.000 mã: một truy vấn gộp)."""
import time
from datetime import timedelta

from django.db.models import Count
from django.utils import timezone

from .models import InvoiceLine

DAYS, TOP, TTL = 90, 8, 300
_C = {'at': -1e9, 'v': {}}


def hotv():
    if time.monotonic() - _C['at'] > TTL:
        rows = (InvoiceLine.objects.filter(inv__at__gte=timezone.now() - timedelta(days=DAYS), variant__isnull=False)
                .values_list('product_id', 'variant__key').annotate(n=Count('id')).order_by('product_id', '-n', 'variant__key'))
        out = {}
        for pid, k, _ in rows:
            ks = out.setdefault(pid, [])
            if len(ks) < TOP:
                ks.append(k)
        _C['v'], _C['at'] = out, time.monotonic()
    return _C['v']
