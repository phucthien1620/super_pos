#!/usr/bin/env bash
# Khôi phục dữ liệu từ một bản sao lưu (B4). GHI ĐÈ toàn bộ dữ liệu hiện tại. Chạy trên máy chủ, trong thư mục dự án:
#   bash deploy/khoi-phuc.sh backups/dem-20261012-020001.sql.gz      (hoặc .sql)
# Trước khi ghi đè, tự sao lưu bản hiện tại ra backups/truoc-khoiphuc-<giờ>.sql.gz. Phải gõ đúng KHOI PHUC.
set -euo pipefail
cd "$(dirname "$0")/.."
f=${1:?Dùng: bash deploy/khoi-phuc.sh backups/<file>.sql.gz}
[ -s "$f" ] || { echo "Không thấy file $f" >&2; exit 1; }
case "$f" in *.gz) gzip -t "$f" || { echo 'File nén hỏng' >&2; exit 1; };; esac
echo "Sắp GHI ĐÈ dữ liệu hiện tại bằng: $f"
read -r -p 'Gõ đúng KHOI PHUC để tiếp tục: ' ans
[ "$ans" = 'KHOI PHUC' ] || { echo 'Không đúng: không làm gì.'; exit 1; }
mkdir -p backups
cur=backups/truoc-khoiphuc-$(date +%Y%m%d-%H%M%S).sql.gz
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | gzip > "$cur"
[ "$(wc -c < "$cur")" -gt 200 ] || { rm -f "$cur"; echo 'Không sao lưu được bản hiện tại: dừng, chưa đổi gì.' >&2; exit 1; }
echo "Đã sao lưu bản hiện tại: $cur"
docker compose stop backend
docker compose exec -T db sh -c 'psql -q -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$POSTGRES_DB\" WITH (FORCE)" -c "CREATE DATABASE \"$POSTGRES_DB\" OWNER \"$POSTGRES_USER\""'
if [[ "$f" == *.gz ]]; then gunzip -c "$f"; else cat "$f"; fi | docker compose exec -T db sh -c 'psql -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' >/dev/null
docker compose start backend
echo 'Đã khôi phục. Các máy quầy tải lại trang (Ctrl+Shift+R).'
