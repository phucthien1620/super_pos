"""Lỗi API thống nhất {code, message, details} (claudecode.md)."""
from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler


class ApiError(APIException):
    def __init__(self, code, message, details=None, status_code=status.HTTP_400_BAD_REQUEST):
        self.status_code, self.code_, self.message, self.details = status_code, code, message, details or {}
        super().__init__(message)


def handler(exc, ctx):
    r = exception_handler(exc, ctx)
    if r is None:
        return r
    if isinstance(exc, ApiError):
        r.data = {'code': exc.code_, 'message': exc.message, 'details': exc.details}
    else:
        d = r.data
        msg = d.get('detail', 'Dữ liệu không hợp lệ') if isinstance(d, dict) else 'Dữ liệu không hợp lệ'
        r.data = {'code': getattr(exc, 'default_code', 'error'), 'message': str(msg), 'details': {} if isinstance(d, dict) and 'detail' in d else d}
    return r
