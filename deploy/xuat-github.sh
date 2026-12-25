#!/bin/sh
# GH-PUB ("đồng ý GH-PUB" 2026-11-15) · Xuất bản sạch để đưa lên GitHub: chép phần được phép sang thư mục riêng (mặc định ../super_pos_public),
# thêm README / HUONG-DAN / LICENSE (deploy/github), quét bí mật + thông tin riêng của tiệm; thấy là DỪNG (không xuất).
# Thư mục làm việc của tiệm không bị đổi. Mỗi lần cập nhật: chạy lại, rồi commit + push trong thư mục xuất.
#   sh deploy/xuat-github.sh [thư mục xuất]
# Từ cấm riêng của tiệm (tên tiệm, SĐT thật, tên người thật, IP…): mỗi dòng một từ trong .github-chan (không bao giờ được xuất).
set -e
cd "$(dirname "$0")/.."
OUT=${1:-../super_pos_public}
CHAN=.github-chan
[ -f "$CHAN" ] || { echo "Thiếu $CHAN (từ cấm riêng của tiệm, mỗi dòng một từ)"; exit 1; }
mkdir -p "$OUT"

rsync -a --delete --delete-excluded \
  --exclude=node_modules --exclude=dist --exclude=dist-real --exclude=__pycache__ --exclude=.pytest_cache --exclude=.ruff_cache \
  --exclude='*.pyc' --exclude='*.sqlite3' --exclude=media --exclude=.env --exclude='.env.*.local' --exclude='*.crt' --exclude='*.pem' --exclude='*.key' \
  --exclude=deploy/github --exclude=out-win --exclude=test-results --exclude=playwright-report --exclude='*.log' --exclude=.vscode --exclude=.claude \
  backend frontend agent deploy "$OUT/"
cp docker-compose.yml .env.example dev.sh deploy/github/README.md deploy/github/HUONG-DAN.md deploy/github/LICENSE "$OUT/"
mkdir -p "$OUT/.github/workflows" && cp deploy/github/windows.yml "$OUT/.github/workflows/windows.yml"  # WIN-1: kiểm bản Windows trên GitHub Actions
cat > "$OUT/.gitignore" <<'EOF'
.env
backups/
rclone/
*.crt
chung-chi-tiem.crt
**/__pycache__/
.pytest_cache/
.ruff_cache/
*.sqlite3
backend/media/
frontend/node_modules/
frontend/dist/
frontend/dist-real/
out-win/
EOF

# ---- quét: bất kỳ dòng nào khớp → DỪNG ----
bad=0
hit() { echo "CHẶN ($1):"; echo "$2" | head -20; bad=1; }
G() { grep -rIn --exclude-dir=.git --exclude=xuat-github.sh "$@" "$OUT" 2>/dev/null || true; }  # bỏ qua chính lệnh quét (chứa mẫu tìm)
r=$(grep -v '^[[:space:]]*#' "$CHAN" | sed '/^[[:space:]]*$/d' | while read -r w; do G -iF -- "$w"; done); [ -z "$r" ] || hit "từ cấm của tiệm" "$r"
r=$(G -E 'BEGIN [A-Z ]*PRIVATE KEY|ghp_[A-Za-z0-9]{20,}|github_pat_|AKIA[0-9A-Z]{16}|"(access|refresh)_token": *"[^"]'); [ -z "$r" ] || hit "khoá / token" "$r"
r=$(G -E '(SECRET_KEY|PIN_PEPPER|POSTGRES_PASSWORD|BACKUP_CRYPT_(PASS|SALT)|SPOS_AGENT_KEY)=[^$%[:space:]"'"'"']{8,}'); [ -z "$r" ] || hit "mật khẩu trong file" "$r"
r=$(G -E '(^|[^0-9.])100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.[0-9]{1,3}\.[0-9]{1,3}'); [ -z "$r" ] || hit "IP Tailscale (100.64–127.x)" "$r"
r=$(G -E '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}' | grep -viE 'noreply|example\.|@anthropic|@types/|@tanstack|@vitejs|@playwright|@tailwindcss|@testing-library|@[a-z-]+/[a-z]' || true); [ -z "$r" ] || hit "địa chỉ email" "$r"
r=$(G -F '__CHU_BAN_QUYEN''__'); [ -z "$r" ] || hit "chưa điền người giữ bản quyền (LICENSE: thay __CHU_BAN_QUYEN__ trong deploy/github/LICENSE)" "$r"
r=$(find "$OUT" -path "$OUT/.git" -prune -o -type f -size +5M -print); [ -z "$r" ] || hit "file lớn hơn 5 MB" "$r"
r=$(find "$OUT" -path "$OUT/.git" -prune -o \( -name '.env' -o -name '*.sql' -o -name '*.sql.gz' -o -name 'rclone.conf' -o -name '*.sqlite3' \) -print); [ -z "$r" ] || hit "file dữ liệu / cấu hình riêng" "$r"
if [ $bad = 1 ]; then echo; echo "KHÔNG xuất được: sửa các chỗ trên (hoặc bỏ khỏi bản xuất) rồi chạy lại. Thư mục $OUT chưa commit gì."; exit 1; fi

[ -d "$OUT/.git" ] || git -C "$OUT" init -q -b main
echo "Quét sạch. Bản xuất: $OUT ($(find "$OUT" -path "$OUT/.git" -prune -o -type f -print | wc -l) file)"
echo "Tiếp theo (anh/chị tự làm):"
echo "  cd $OUT && git add -A && git status --short | head && git commit -m \"Super POS <phiên bản>\""
echo "  lần đầu: tạo kho trống trên github.com (không tick README), rồi:"
echo "  git remote add origin https://github.com/<tài khoản>/super-pos.git && git push -u origin main"
echo "  lần sau: git push"
