#!/bin/sh
# GH-PUB · Cài Super POS lần đầu trên máy chủ cửa hàng: tạo .env (khoá ngẫu nhiên, SPOS_PROD=1, quyền 600) → dựng + chạy → tạo tài khoản Chủ → xuất chứng chỉ.
# Chạy trong thư mục phần mềm: sh deploy/cai-dat.sh
set -e
cd "$(dirname "$0")/.."
docker compose version >/dev/null 2>&1 || { echo "Chưa có Docker Compose: cài Docker bằng lệnh  curl -fsSL https://get.docker.com | sudo sh  (Ubuntu: đừng dùng bản snap / docker.io) rồi chạy lại."; exit 1; }
# CM-1: có lệnh docker nhưng chưa có quyền dùng (Ubuntu mới cài: user chưa vào nhóm docker)
docker info >/dev/null 2>&1 || { echo "Chưa dùng được Docker bằng user $(id -un). Gõ: sudo usermod -aG docker $(id -un)  rồi gõ exit, đăng nhập lại và chạy lại lệnh này."; exit 1; }
if [ -f .env ]; then echo "Đã có .env (máy này đã cài). Cập nhật phiên bản: sh deploy/cap-nhat.sh"; exit 1; fi
command -v python3 >/dev/null 2>&1 || command -v openssl >/dev/null 2>&1 || { echo "Thiếu python3 / openssl để tạo khoá ngẫu nhiên: sudo apt install -y python3"; exit 1; }

rnd() { python3 -c "import secrets; print(secrets.token_urlsafe($1))" 2>/dev/null || openssl rand -base64 "$1" | tr -d '/+=\n'; }
# CM-1: IP của đường ra mạng chính (hostname -I có thể đứng đầu là 172.x của Docker / WSL)
ip=$(ip route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") { print $(i + 1); exit }}')
[ -n "$ip" ] || ip=$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -v '^172\.' | grep . | head -n 1)
printf 'Địa chỉ IP máy chủ trong mạng cửa hàng [%s]: ' "${ip:-192.168.1.10}"; read -r a; a=${a:-${ip:-192.168.1.10}}
echo "Cổng: 1 = 443 (mặc định, gõ https://$a) · 2 = 8443 (Docker rootless hoặc cổng 443 đã bận, gõ https://$a:8443)"
printf 'Chọn [1]: '; read -r c
if [ "$c" = 2 ]; then hp=8080; sp=8443; url="https://$a:8443"; else hp=80; sp=443; url="https://$a"; fi

umask 077
cat > .env <<EOF
# Tạo bởi deploy/cai-dat.sh. KHÔNG chia sẻ / đưa lên mạng file này.
DJANGO_SECRET_KEY=$(rnd 48)
PIN_PEPPER=$(rnd 48)
PIN_PEPPER_VERSION=1
POSTGRES_DB=superpos
POSTGRES_USER=superpos
POSTGRES_PASSWORD=$(rnd 32)
SITE_ADDRESS=$a
DEFAULT_SNI=$a
DJANGO_ALLOWED_HOSTS=$a,localhost,backend
DJANGO_CSRF_ORIGINS=$url
HTTP_PORT=$hp
HTTPS_PORT=$sp
# máy bán thật: lệnh xoá dữ liệu bắt buộc sao lưu + câu xác nhận riêng
SPOS_PROD=1
EOF
chmod 600 .env
umask 022
# CM-1: tạo trước bằng user đang cài; để Docker (chạy root) tự tạo thì thư mục thuộc root → cap-nhat.sh / khoi-phuc.sh / drive.sh không ghi được
mkdir -p backups rclone
echo "Đã tạo .env. Đang dựng phần mềm (lần đầu 5–15 phút)…"
docker compose up -d --build
printf 'Chờ máy chủ sẵn sàng'
i=0; until docker compose exec -T backend python manage.py check >/dev/null 2>&1; do i=$((i + 1)); [ $i -gt 60 ] && { echo; echo "Máy chủ chưa lên: xem docker compose logs backend"; exit 1; }; printf .; sleep 5; done; echo

printf 'Tên thật của chủ cửa hàng (VD Chú Tư, không gõ chữ "Chủ"): '; read -r n
docker compose exec backend python manage.py adduser "$n" --role chu
sh deploy/chung-chi.sh || echo "Chưa xuất được chứng chỉ: chạy lại sau: sh deploy/chung-chi.sh"
echo
echo "XONG. Mở trên máy quầy: $url (cài chung-chi-tiem.crt trước: xem README › Cài chứng chỉ)"
echo "Nên làm tiếp: sao lưu Google Drive: sh deploy/drive.sh cai"
