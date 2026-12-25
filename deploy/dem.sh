#!/bin/sh
# CM-1 · Đếm dữ liệu để so máy cũ / máy mới khi chuyển máy (chỉ ĐỌC, không đổi gì): số dòng từng bảng + số file ảnh.
#   sh deploy/dem.sh > ~/dem-may-cu.txt        (máy cũ, ngay lúc sao lưu chuyển máy)
#   sh deploy/dem.sh > ~/dem-may-moi.txt       (máy mới, ngay sau khôi phục + chép ảnh, TRƯỚC khi đăng nhập)
#   diff ~/dem-may-cu.txt ~/dem-may-moi.txt && echo KHOP
set -e
cd "$(dirname "$0")/.."
docker compose exec -T db sh -c 'psql -X -q -At -F " " -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
CREATE FUNCTION pg_temp.n(t text) RETURNS bigint LANGUAGE plpgsql AS $$ DECLARE c bigint; BEGIN EXECUTE format('SELECT count(*) FROM public.%I', t) INTO c; RETURN c; END $$;
SELECT table_name, pg_temp.n(table_name) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1;
SQL
echo "anh $(docker compose exec -T backend sh -c 'find /app/media -type f 2>/dev/null | wc -l' | tr -d ' \r')"
