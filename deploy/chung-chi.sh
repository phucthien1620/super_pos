#!/bin/sh
# GH-PUB · Xuất chứng chỉ gốc (CA) nội bộ của Caddy ra chung-chi-tiem.crt để cài lên máy quầy / điện thoại (README › Cài chứng chỉ).
# Chứng chỉ gốc không chứa khoá bí mật, chia sẻ trong cửa hàng được.
set -e
cd "$(dirname "$0")/.."
i=0; until docker compose exec -T web test -f /data/caddy/pki/authorities/local/root.crt 2>/dev/null; do
  i=$((i + 1)); [ $i -gt 12 ] && { echo "Caddy chưa tạo chứng chỉ: mở https://<IP máy chủ> một lần rồi chạy lại"; exit 1; }; sleep 5; done
docker compose cp web:/data/caddy/pki/authorities/local/root.crt chung-chi-tiem.crt
echo "Đã xuất chung-chi-tiem.crt (chép sang máy quầy / điện thoại để cài)."
