"""OFF-1 Đợt 2: giờ chứng từ và chế độ lập bill gửi bù. Chỉ sống trong một lần lập hoá đơn (ContextVar), bán thường không đụng tới.
gio(): giờ ghi vào HĐ, sổ quỹ, sổ nợ, thẻ kho, sổ công — bill gửi bù = giờ bán trên máy, còn lại = bây giờ.
LATE: bill đã bán xong lúc mất kết nối thì không hỏi PIN được nữa → ghi cờ cho Chủ / Người nhà xem (sales/offline.Late)."""
from contextvars import ContextVar

from django.utils import timezone

GIO = ContextVar('gio', default=None)
LATE = ContextVar('late', default=None)


def gio():
    return GIO.get() or timezone.now()
