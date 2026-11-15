#!/usr/bin/env bash
# Đưa dữ liệu về như mới, có SAO LƯU trước (chạy trên máy chủ, trong thư mục dự án) — RST ("đồng ý RSTC1…C6", 2026-11-10):
#   bash deploy/resetdata.sh                 mức 1: xoá giao dịch, giữ danh mục        (resetdata)
#   bash deploy/resetdata.sh all             mức 2: xoá cả danh mục, giữ file ảnh hàng (resetall)
#   thêm tuỳ chọn sau:  --xem-truoc   chỉ in số lượng, không sao lưu, không xoá
#                       --giu-so      số bill / phiếu chạy tiếp (mặc định về 1)
#                       --xoa-anh-hang  (chỉ mức 2) xoá luôn file ảnh hàng
# Sao lưu PostgreSQL ra backups/truoc-reset-<giờ>.sql (khôi phục: xem cuối file). Máy bán thật (SPOS_PROD=1 trong .env) vẫn xoá được:
# lệnh hỏi câu "XOA DU LIEU BAN THAT" thay "XOA TAT CA". Mọi lần chạy ghi thêm vào backups/reset.log (ngoài cơ sở dữ liệu).
set -euo pipefail
cd "$(dirname "$0")/.."
cmd=resetdata; [ "${1:-}" = all ] && { cmd=resetall; shift; }
mkdir -p backups
for a in "$@"; do
  if [ "$a" = --xem-truoc ]; then exec docker compose exec backend python manage.py "$cmd" "$@"; fi
done
f=backups/truoc-reset-$(date +%Y%m%d-%H%M%S).sql
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$f"
[ -s "$f" ] || { rm -f "$f"; echo 'Sao lưu thất bại (file rỗng): không xoá gì.' >&2; exit 1; }
echo "Đã sao lưu: $f ($(du -h "$f" | cut -f1))"
echo "== $(date '+%Y-%m-%d %H:%M:%S') $cmd $* · sao lưu $(basename "$f")" >> backups/reset.log
docker compose exec backend python manage.py "$cmd" --da-sao-luu "$(basename "$f")" "$@" 2>&1 | tee -a backups/reset.log
# Khôi phục nếu lỡ nhầm: bash deploy/khoi-phuc.sh backups/truoc-reset-XXXX.sql   (hoặc làm tay:)
#   docker compose stop backend
#   docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE $POSTGRES_DB" -c "CREATE DATABASE $POSTGRES_DB OWNER $POSTGRES_USER"'
#   docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backups/truoc-reset-XXXX.sql
#   docker compose start backend
