"""Super POS backend. Mọi bí mật đọc từ biến môi trường (rules/security.md), không có giá trị mặc định cho production."""
import os
from datetime import timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
env = os.environ.get

DEBUG = env('DJANGO_DEBUG', '0') == '1'
SECRET_KEY = env('DJANGO_SECRET_KEY') or ('dev-only-not-secret-key-for-local-runs-0123456789' if DEBUG else None)
PIN_PEPPER = env('PIN_PEPPER') or ('dev-pepper' if DEBUG else None)
if not SECRET_KEY or not PIN_PEPPER:
    raise RuntimeError('Thiếu DJANGO_SECRET_KEY / PIN_PEPPER (đặt trong .env, xem .env.example)')
PIN_PEPPER_VERSION = int(env('PIN_PEPPER_VERSION', '1'))
ALLOWED_HOSTS = env('DJANGO_ALLOWED_HOSTS', 'localhost,127.0.0.1').split(',')
CSRF_TRUSTED_ORIGINS = [o for o in env('DJANGO_CSRF_ORIGINS', '').split(',') if o]

INSTALLED_APPS = [
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'rest_framework',
    'core',
    'catalog',
    'imports',
    'sales',
    'purchase',
    'quotes',
    'cash',
    'printing',
    'books',
    'stock',
    'svc',
    'reports',
]
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.middleware.common.CommonMiddleware',
    'core.ver.Bump',  # CN-1: lệnh ghi thành công → tăng số phiên bản mảng (máy khác tự tải lại)
    'books.recon.Pass',  # Lát E · E-4: xác nhận / mã duyệt PIN Chủ cho chứng từ trong kỳ đã chốt (header)
]
ROOT_URLCONF = 'config.urls'
WSGI_APPLICATION = 'config.wsgi.application'
AUTH_USER_MODEL = 'core.User'

# PostgreSQL khi có POSTGRES_HOST (docker compose); không có thì SQLite cho chạy thử / kiểm thử cục bộ
if env('POSTGRES_HOST'):
    DATABASES = {'default': {
        'ENGINE': 'django.db.backends.postgresql', 'HOST': env('POSTGRES_HOST'), 'PORT': env('POSTGRES_PORT', '5432'),
        'NAME': env('POSTGRES_DB', 'superpos'), 'USER': env('POSTGRES_USER', 'superpos'), 'PASSWORD': env('POSTGRES_PASSWORD'),
        'ATOMIC_REQUESTS': True,
    }}
else:
    # IMMEDIATE: giao dịch giữ quyền ghi ngay từ đầu — nhiều máy cùng ghi (nháp + hoá đơn) không lỗi "database is locked" (đọc rồi mới xin ghi)
    DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': env('SQLITE_PATH', str(BASE_DIR / 'dev.sqlite3')), 'ATOMIC_REQUESTS': True,
                             'OPTIONS': {'transaction_mode': 'IMMEDIATE', 'timeout': 20}}}
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# rules/security.md: Argon2id đứng đầu, 64 MiB · time_cost 3 · parallelism 2
PASSWORD_HASHERS = ['core.pin.Argon2Strong', 'django.contrib.auth.hashers.Argon2PasswordHasher']

LANGUAGE_CODE = 'vi'
TIME_ZONE = 'Asia/Ho_Chi_Minh'
USE_TZ = True  # lưu UTC

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': ['rest_framework_simplejwt.authentication.JWTAuthentication'],
    'DEFAULT_PERMISSION_CLASSES': ['core.perm.Ready'],  # mặc định từ chối; PIN tạm thì chỉ được đổi PIN
    'DEFAULT_RENDERER_CLASSES': ['rest_framework.renderers.JSONRenderer'],
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.LimitOffsetPagination',
    'PAGE_SIZE': 100,
    'EXCEPTION_HANDLER': 'core.errors.handler',
    'DEFAULT_THROTTLE_RATES': {'pin': env('PIN_RATE', '20/min')},
}
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=15),
    'REFRESH_TOKEN_LIFETIME': timedelta(hours=int(env('REFRESH_HOURS', '12'))),
    'ROTATE_REFRESH_TOKENS': True,
    'UPDATE_LAST_LOGIN': False,
}
REFRESH_COOKIE = 'spos_rt'
SECURE_COOKIES = not DEBUG
BACKUP_CMD = env('BACKUP_CMD', '')  # IMP-08: lệnh sao lưu trước lô nhập lớn (deploy/backup.sh), trống = chưa cấu hình
BACKUP_DIR = env('BACKUP_DIR', '')  # màn Dữ liệu & sao lưu: thư mục các bản sao lưu (chỉ đọc); trống = chưa cấu hình
MEDIA_ROOT = env('MEDIA_ROOT', str(BASE_DIR / 'media'))  # DV-3 ảnh sửa / BH (Docker: volume media, container backup chép ra backups/media)
BACKUP_STATUS = env('BACKUP_STATUS', '')  # B5: file trạng thái do container backup ghi; trống = chưa cấu hình (không cảnh báo)
DATA_UPLOAD_MAX_MEMORY_SIZE = 12 * 1024 * 1024
CACHES = {'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}}

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,  # giữ logger django.request: lỗi 500 phải có traceback trong log máy chủ
    'handlers': {'console': {'class': 'logging.StreamHandler'}},
    'root': {'handlers': ['console'], 'level': env('LOG_LEVEL', 'INFO')},
}
