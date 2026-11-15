#!/usr/bin/env bash
# e2e với MÁY CHỦ THẬT: backend Django (SQLite tạm, dữ liệu mẫu) + bản build thật (không VITE_MOCK) + vite preview chuyển /api.
# Chạy: bash e2e/real.sh   (cần python có gói backend/requirements.txt; PYTHON=… để đổi trình chạy)
# print8-real cần AGENT_PYTHONPATH = thư mục thư viện Python của Print Agent (playwright, pillow, zxing-cpp); thiếu thì bộ đó báo SKIP
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PYTHON:-python3}
T=$(mktemp -d)
# cổng riêng (mặc định 8010) để không đụng máy chủ dev của ./dev.sh ở cổng 8000
API_PORT=${API_PORT:-8010}
export DJANGO_DEBUG=1 SQLITE_PATH=$T/db.sqlite3 PIN_RATE=1000/min REAL_URL=http://localhost:4174/ API_URL=http://127.0.0.1:$API_PORT
# Dữ liệu & sao lưu: thư mục sao lưu tạm + lệnh sao lưu giả (thay container backup): ghi tay-….sql.gz + file trạng thái, in tên file
mkdir -p "$T/bk"
cat > "$T/fakebk.py" <<'PY'
import os, sys, time
d = os.environ['BACKUP_DIR']; f = f"{sys.argv[1]}-{time.strftime('%Y%m%d-%H%M%S')}.sql.gz"
open(os.path.join(d, f), 'wb').write(b'sao-luu-gia ' + f.encode())
open(os.environ['BACKUP_STATUS'], 'w').write(f'last={int(time.time())}\nfile={f}\nsize=40\nerr=\n')
print(f)
PY
export MEDIA_ROOT=$T/media BACKUP_DIR=$T/bk BACKUP_STATUS=$T/bk/status BACKUP_CMD="${PY:-python3} $T/fakebk.py"
printf "last=%s\nfile=dem-mau.sql.gz\nsize=40\nerr=\n" "$(date +%s)" > "$T/bk/status"   # mới sao lưu: các bộ khác không thấy chip ⚠
printf x > "$T/bk/dem-20261019-020001.sql.gz"
# PG_PORT=…: chạy trên PostgreSQL (như máy tiệm) thay SQLite — CSDL tạm spos_e2e_<pid>, xoá khi xong. SQLite không bắt được lỗi khoá FOR UPDATE / cột quá dài
pgq() { $PY -c "import psycopg,sys; psycopg.connect(host='127.0.0.1', port=$PG_PORT, user='${PG_USER:-spos}', password='${PG_PASS:-x}', dbname='postgres', autocommit=True).execute(sys.argv[1])" "$1"; }
if [ -n "${PG_PORT:-}" ]; then
  export POSTGRES_HOST=127.0.0.1 POSTGRES_PORT=$PG_PORT POSTGRES_USER=${PG_USER:-spos} POSTGRES_PASSWORD=${PG_PASS:-x} POSTGRES_DB=spos_e2e_$$
  pgq "create database spos_e2e_$$"
fi
cleanup() { [ "${fail:-0}" = 1 ] && { grep -B2 -A40 Traceback "$T/api.log" | tail -80 || true; }; kill $(jobs -p) 2>/dev/null || true; sleep 0.5; [ -n "${PG_PORT:-}" ] && pgq "drop database if exists spos_e2e_$$ with (force)" || true; rm -rf "$T"; }
trap cleanup EXIT
( cd ../backend
  $PY manage.py migrate -v0
  echo 204816 | $PY manage.py adduser "Chủ" --role chu --pin-stdin
  $PY manage.py shell -c "
from core.models import User
for n, r in [('Cô Hoa', 'nha'), ('Lan', 'nv'), ('Hùng', 'nv')]:
    u = User(name=n, role=r); u.set_pin('204816'); u.save()" )
( cd ../backend && exec $PY manage.py runserver $API_PORT --noreload >"$T/api.log" 2>&1 ) &
npx vite build --outDir dist-real >/dev/null
# chạy thẳng vite (không qua npx): cleanup tắt được đúng tiến trình, không bỏ lại máy chủ xem trước chiếm cổng 4174
node_modules/.bin/vite preview --outDir dist-real --port 4174 --strictPort >"$T/web.log" 2>&1 &
for _ in $(seq 50); do curl -sf http://localhost:4174/api/v1/auth/users >/dev/null && break; sleep 0.3; done
[ "${NOSEED:-}" = 1 ] || node e2e/seed.mjs   # NOSEED=1: cơ sở dữ liệu trống (kiểm trường hợp mới cài / vừa xoá sạch)
fail=0
for t in ${SUITES:-auth persist import import6 sale3a-real pos3b-real items5-real sale7a-real pur7b-real imp7b-real doc7c-real fin7d-real print8-real prl8-real lats-real loai-real latp-real latc-real latd-real lat0-real late-real h78-real data-real pay3-real save9-real xl-real hoso4-real paydoc-real khung-real d3-real hg-real mm-real sd-real t5-real o15-real lg-real vd-real sq-real kho-real kh-real kt-real gop-real goiy-real g3-real dong-real giao-real km-real gn2-real gh-real in3-real h3-real mh1-real mh4-real bh1-real mh2-real mh6-real bh4-real mh5-real hh5-real hh5b-real hh124-real mh7-real dv1-real dt1-real r1-real gy1-real dv3-real fx1-real dv4-real dvc2-real fx2-real dv5-real dv6-real fx4-real bc1-real hh6-real nx2-real pos2-real dt3-real hh7-real pos3-real pos4-real r2-real cutkeep-real cutunit-real pos6-real pos5-real pos5b-real cl4-real cl4b-real cl3-real rst-real cl2-real hh8-real dv7-real tre-real qnv-real in6-real in7-real gn5-real mh8-real dv8-real hm1-real dv9-real dv9b-real gc1-real kh1-real hm4-real lt1-real dt2-real small-real cn1-real gn7-real dv10-real nl1-real dv12-real ncc-gia-real pos14-real mh9-real hh9-real dv14-real dv13-real mh10-real gd1-real rs3-real perf20k-real}; do node e2e/$t.mjs || fail=1; done
# danh mục trống: chạy riêng (NOSEED=1 SUITES=empty8 bash e2e/real.sh), vì các bộ trên cần dữ liệu mẫu
[ $fail = 0 ] || { echo '--- api.log ---'; tail -30 "$T/api.log"; }
exit $fail
