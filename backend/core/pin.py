"""PIN 6 số (rules/security.md): HMAC-SHA256 với PIN_PEPPER rồi Argon2id; không bao giờ lưu / ghi log PIN rõ."""
import hashlib
import hmac

from django.conf import settings
from django.contrib.auth.hashers import Argon2PasswordHasher


class Argon2Strong(Argon2PasswordHasher):
    algorithm = 'argon2'  # cùng định danh, chỉ tăng tham số: 64 MiB · time_cost 3 · parallelism 2
    memory_cost = 65536
    time_cost = 3
    parallelism = 2


def peppered(pin: str) -> str:
    # ponytail: một pepper đang dùng + số phiên bản lưu theo người dùng; xoay pepper thì thêm PIN_PEPPER_OLD khi cần
    return hmac.new(settings.PIN_PEPPER.encode(), pin.encode(), hashlib.sha256).hexdigest()


def weak(pin: str) -> str:
    """Lý do PIN yếu, '' nếu dùng được."""
    if len(pin) != 6 or not pin.isdigit():
        return 'PIN phải đúng 6 chữ số'
    if len(set(pin)) <= 2:
        return 'PIN quá đơn giản (lặp lại chữ số)'
    d = [int(c) for c in pin]
    if all(b - a == 1 for a, b in zip(d, d[1:], strict=False)) or all(a - b == 1 for a, b in zip(d, d[1:], strict=False)):
        return 'PIN là dãy số liên tiếp'
    return ''
