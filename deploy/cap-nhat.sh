#!/bin/sh
# CN-1 ("đồng ý" 2026-11-15) · Cập nhật phiên bản một bước trên máy chủ đã cài từ GitHub:
#   sao lưu ngay (backups/truoc-capnhat-…sql.gz) → git pull → dựng lại + chạy → chờ máy chủ lên → in trạng thái.
#   sh deploy/cap-nhat.sh
# Sao lưu hỏng thì DỪNG (không cập nhật). Lỗi sau khi cập nhật: lệnh in cách quay lại bản cũ.
set -e
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "Máy này chưa cài (thiếu .env): chạy sh deploy/cai-dat.sh"; exit 1; }
[ -d .git ] || { echo "Thư mục này không lấy từ GitHub (không có .git): không cập nhật bằng lệnh này được"; exit 1; }
echo "Cập nhật Super POS ở thư mục: $(pwd)"

git fetch -q origin
old=$(git rev-parse --short HEAD); new=$(git rev-parse --short '@{u}')
if [ "$old" = "$new" ]; then echo "Đã là bản mới nhất ($old). Không có gì để cập nhật."; exit 0; fi
echo "Có bản mới ($old → $new):"; git log --oneline HEAD..'@{u}' | head -15

mkdir -p backups
f=backups/truoc-capnhat-$(date +%Y%m%d-%H%M%S).sql.gz
printf 'Sao lưu trước khi cập nhật… '
if docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | gzip > "$f.tmp" && [ "$(wc -c < "$f.tmp")" -gt 200 ]; then
  mv "$f.tmp" "$f"; echo "xong: $f"
else
  rm -f "$f.tmp"; echo; echo "SAO LƯU HỎNG: không cập nhật. Kiểm tra máy chủ đang chạy: docker compose ps"; exit 1
fi

git pull -q --ff-only || { echo "Không kéo được bản mới (thư mục có file bị sửa tay?). Xem: git status"; exit 1; }
echo "Đang dựng lại phần mềm (vài phút; Pi lâu hơn)…"
docker compose up -d --build
printf 'Chờ máy chủ sẵn sàng'
i=0; until docker compose exec -T backend python manage.py check >/dev/null 2>&1; do
  i=$((i + 1)); printf .
  if [ $i -gt 60 ]; then
    echo; echo "MÁY CHỦ CHƯA LÊN. Xem lỗi: docker compose logs --tail 50 backend"
    echo "Quay lại bản cũ: git checkout $old && docker compose up -d --build && sh deploy/khoi-phuc.sh $f"
    exit 1
  fi
  sleep 5
done
echo; docker compose ps --format '{{.Service}}: {{.Status}}' 2>/dev/null || docker compose ps
echo "XONG: đã lên bản $new. Bản sao lưu trước khi cập nhật: $f"
