#!/usr/bin/env bash
# Diễn tập khôi phục KHÔNG phá dữ liệu (B4): nạp một bản sao lưu vào database tạm, so số dòng từng bảng với database đang chạy, rồi xoá database tạm.
#   bash deploy/kiem-khoi-phuc.sh                 (bản "dem-" mới nhất)    bash deploy/kiem-khoi-phuc.sh backups/<file>.sql.gz
# Số dòng khác nhau là bình thường nếu từ lúc sao lưu đã có giao dịch mới; script chỉ báo bảng nào thiếu / ít hơn.
set -euo pipefail
cd "$(dirname "$0")/.."
f=${1:-$(ls -1t backups/dem-*.sql.gz 2>/dev/null | head -1)}
[ -n "$f" ] && [ -s "$f" ] || { echo 'Chưa có bản sao lưu nào trong backups/' >&2; exit 1; }
gzip -t "$f" 2>/dev/null || [[ "$f" != *.gz ]] || { echo 'File nén hỏng' >&2; exit 1; }
echo "Diễn tập khôi phục từ: $f"
db() { docker compose exec -T db sh -c "$1"; }
db 'psql -q -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS spos_diendap WITH (FORCE)" -c "CREATE DATABASE spos_diendap OWNER \"$POSTGRES_USER\""'
trap 'db '"'"'psql -q -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS spos_diendap WITH (FORCE)"'"'"' >/dev/null' EXIT
if [[ "$f" == *.gz ]]; then gunzip -c "$f"; else cat "$f"; fi | db 'psql -q -U "$POSTGRES_USER" -d spos_diendap -v ON_ERROR_STOP=1' >/dev/null
cnt() { # $1 = spos_diendap | live; đếm chính xác từng bảng
  docker compose exec -T db sh -c 'D=$1; [ "$D" = live ] && D=$POSTGRES_DB
    for t in $(psql -At -U "$POSTGRES_USER" -d "$D" -c "select tablename from pg_tables where schemaname = current_schema() order by 1"); do
      echo "$t:$(psql -At -U "$POSTGRES_USER" -d "$D" -c "select count(*) from \"$t\"")"; done' sh "$1"
}
cnt spos_diendap > /tmp/kpk-thu.txt
cnt live > /tmp/kpk-that.txt
tables=$(wc -l < /tmp/kpk-thu.txt); rows=$(awk -F: '{s+=$2} END{print s+0}' /tmp/kpk-thu.txt)
echo "Khôi phục vào database tạm: $tables bảng, $rows dòng."
bad=0
[ "$tables" -ge 10 ] || { echo "KHÔNG ĐẠT: chỉ đọc được $tables bảng (bản sao lưu rỗng hoặc hỏng)."; exit 1; }
while IFS=: read -r t n; do
  m=$(grep "^$t:" /tmp/kpk-thu.txt | cut -d: -f2 || true)
  if [ -z "$m" ]; then echo "  THIẾU bảng $t"; bad=1; elif [ "$m" -lt "$n" ]; then echo "  $t: bản sao lưu $m dòng, đang chạy $n dòng (có giao dịch mới sau lúc sao lưu)"; fi
done < /tmp/kpk-that.txt
rm -f /tmp/kpk-thu.txt /tmp/kpk-that.txt
[ $bad = 0 ] && echo 'ĐẠT: bản sao lưu nạp được, đủ bảng.' || { echo 'KHÔNG ĐẠT: thiếu bảng.'; exit 1; }
