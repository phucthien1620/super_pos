"""IMP-P1: nhớ tạm trong MỘT lần nhập Excel (nghìn hàng gọi save_product): cài đặt, nhóm lá, Mã số tự tăng.
Ngoài `with on():` mọi hàm chạy như cũ. Ghi Setting / Category (save) → bỏ phần nhớ tương ứng, nên không đọc phải giá trị cũ."""
from contextlib import contextmanager
from contextvars import ContextVar

from django.db.models.signals import post_delete, post_save

_M: ContextVar[dict | None] = ContextVar('catalog_memo', default=None)


def get():
    return _M.get()


@contextmanager
def on():
    tok = _M.set({})
    try:
        yield
    finally:
        _M.reset(tok)


def flush():
    """Ghi Mã số cuối cùng đã cấp (bars._next_no giữ trong bộ nhớ khi đang nhập) — gọi trong giao dịch trước khi kết thúc."""
    m = _M.get()
    if m and 'codes' in m:
        s, v = m.pop('codes')
        s.value = dict(v)
        s.save(update_fields=['value'])


def _drop(sender, instance, **kw):
    m = _M.get()
    if m is None:
        return
    if sender.__name__ == 'Setting':
        m.pop(('s', instance.key), None)
    else:
        for k in [k for k in m if isinstance(k, tuple) and k[0] == 'leaf']:
            del m[k]


def connect(Setting, Category):
    for sig in (post_save, post_delete):
        sig.connect(_drop, sender=Setting, dispatch_uid=f'memo-s-{sig}')
        sig.connect(_drop, sender=Category, dispatch_uid=f'memo-c-{sig}')
