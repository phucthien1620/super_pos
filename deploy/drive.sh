#!/bin/sh
# GD-1 · Sao lưu Google Drive (mã hoá). Chạy trong thư mục phần mềm trên máy chủ.
#   deploy/drive.sh cai          một lần: dán token Google + tạo mật khẩu mã hoá trong .env, rồi khởi động lại container cloud
#   deploy/drive.sh thu          đẩy ngay (không chờ bản đêm mới) và in kết quả
#   deploy/drive.sh ds           liệt kê các bản trên Drive
#   deploy/drive.sh tai <file>   tải một bản từ Drive về backups/ (giải mã) → rồi khôi phục bằng deploy/khoi-phuc.sh backups/<file>
#   deploy/drive.sh anh          tải toàn bộ ảnh từ Drive về backups/media (khi máy hỏng)
set -e
cd "$(dirname "$0")/.."
DC="docker compose"
run() { $DC run --rm -T --entrypoint sh cloud -c "$1"; }
ENVF='export RCLONE_CONFIG_SPOS_TYPE=crypt RCLONE_CONFIG_SPOS_REMOTE="gdrive:${DRIVE_DIR:-SuperPOS}"
export RCLONE_CONFIG_SPOS_PASSWORD=$(rclone obscure "$BACKUP_CRYPT_PASS")
[ -n "$BACKUP_CRYPT_SALT" ] && export RCLONE_CONFIG_SPOS_PASSWORD2=$(rclone obscure "$BACKUP_CRYPT_SALT")'

case "$1" in
cai)
  [ -f .env ] || { echo "Chưa có .env"; exit 1; }
  if ! grep -q '^BACKUP_CRYPT_PASS=.' .env; then
    p=$(python3 -c "import secrets; print(secrets.token_urlsafe(24))")
    s=$(python3 -c "import secrets; print(secrets.token_urlsafe(24))")
    printf '\n# GD-1 mật khẩu mã hoá bản sao lưu trên Google Drive. MẤT LÀ KHÔNG ĐỌC ĐƯỢC BẢN TRÊN DRIVE: chép ra giấy, cất riêng.\nBACKUP_CRYPT_PASS=%s\nBACKUP_CRYPT_SALT=%s\n' "$p" "$s" >> .env
    chmod 600 .env
    echo "Đã tạo mật khẩu mã hoá trong .env. CHÉP RA GIẤY, CẤT RIÊNG (không chụp ảnh gửi Zalo):"
    echo "  BACKUP_CRYPT_PASS=$p"
    echo "  BACKUP_CRYPT_SALT=$s"
    echo
  fi
  echo "Trên máy có trình duyệt (VD máy quầy Windows):"
  echo "  1. Tải rclone: https://rclone.org/downloads/ (Windows, Intel/AMD 64 bit), giải nén."
  echo "  2. Mở cửa sổ lệnh trong thư mục đó, gõ:  rclone authorize \"drive\""
  echo "  3. Trình duyệt mở ra: đăng nhập tài khoản Google RIÊNG của tiệm, bấm Cho phép."
  echo "  4. Cửa sổ lệnh in một dòng {\"access_token\":...}: chép nguyên dòng đó."
  printf 'Dán dòng token vào đây rồi Enter: '
  read -r tok
  case "$tok" in \{*access_token*\}) ;; *) echo "Không phải token (phải bắt đầu bằng { và có access_token)"; exit 1;; esac
  mkdir -p rclone
  umask 077
  printf '[gdrive]\ntype = drive\nscope = drive\ntoken = %s\n' "$tok" > rclone/rclone.conf
  chmod 700 rclone
  $DC up -d cloud && $DC restart cloud
  echo "Đã cài. Thử đẩy ngay: deploy/drive.sh thu"
  ;;
thu) $DC exec -T cloud sh -c "$ENVF"'
  rclone copy /backups spos:db --include "dem-*.sql.gz" --max-depth 1 -v && rclone copy /backups/media spos:media && rclone lsf spos:db' ;;
ds) run "$ENVF"'
  rclone lsl spos:db' ;;
tai)
  case "$2" in dem-*.sql.gz) ;; *) echo "Cách dùng: deploy/drive.sh tai dem-YYYYMMDD-HHMMSS.sql.gz (xem tên bằng: deploy/drive.sh ds)"; exit 1;; esac
  $DC run --rm -T -v "$PWD/backups:/dl" --entrypoint sh cloud -c "$ENVF"'
  rclone copy "spos:db/'"$2"'" /dl -v'
  echo "Đã tải về backups/$2 · khôi phục: deploy/khoi-phuc.sh backups/$2" ;;
anh) $DC run --rm -T -v "$PWD/backups:/dl" --entrypoint sh cloud -c "$ENVF"'
  rclone copy spos:media /dl/media -v' ;;
*) sed -n '2,8p' "$0"; exit 1 ;;
esac
