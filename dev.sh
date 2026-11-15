#!/usr/bin/env bash
# Chạy thử trên máy dev (không cần Docker): backend Django + SQLite (backend/dev.sqlite3) cổng 8000, giao diện vite cổng 5173.
# Lần đầu (chưa có người dùng): tạo tài khoản "Chủ" với PIN tạm in ra một lần; đăng nhập bằng PIN đó xong phải đặt PIN mới.
# Chỉ xem giao diện với dữ liệu giả (không cần máy chủ): cd frontend && npm run dev:mock
set -euo pipefail
cd "$(dirname "$0")"
export DJANGO_DEBUG=1 DJANGO_ALLOWED_HOSTS='*'
python3 -c "import django" 2>/dev/null || pip3 install --user -r backend/requirements.txt
( cd backend
  python3 manage.py migrate -v0
  python3 manage.py shell -c "
from core.auth import temp_pin
from core.models import User
if not User.objects.exists():
    print('Tạo tài khoản Chủ · PIN tạm (đăng nhập xong phải đặt PIN mới):', temp_pin(User(name='Chủ', role='chu')))" )
if curl -sf localhost:8000/api/v1/auth/users >/dev/null; then echo 'Máy chủ đã chạy ở cổng 8000'
else ( cd backend && setsid nohup python3 manage.py runserver 0.0.0.0:8000 --noreload </dev/null >/tmp/spos-api.log 2>&1 & ) ; echo 'Đã bật máy chủ (log: /tmp/spos-api.log)'; fi
if ss -ltn | grep -q ':5173 '; then echo 'Giao diện đang chạy: http://localhost:5173'; else cd frontend && exec npx vite; fi
