"""Kiểm thử: bí mật giả, SQLite trong bộ nhớ, hash nhanh."""
import os

os.environ.setdefault('DJANGO_SECRET_KEY', 'test-secret-' + 'x' * 40)
os.environ.setdefault('PIN_PEPPER', 'test-pepper')

from .settings import *  # noqa: E402,F403

if not os.environ.get('POSTGRES_HOST'):
    DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:', 'ATOMIC_REQUESTS': True}}
SEED_SVC = False  # HH-5b: không tự tạo dịch vụ gõ giá (danh mục kiểm thử giữ đúng như bài tạo); test_hh5b bật lại
