#!/usr/bin/env bash
# e2e với MÁY CHỦ THẬT: backend Django (SQLite tạm, dữ liệu mẫu) + bản build thật (không VITE_MOCK) + vite preview chuyển /api.
# Chạy: bash e2e/real.sh   (cần python có gói backend/requirements.txt; PYTHON=… để đổi trình chạy)
# print8-real cần AGENT_PYTHONPATH = thư mục thư viện Python của Print Agent (playwright, pillow, zxing-cpp); thiếu thì bộ đó báo SKIP
set -euo pipefail
export TZ=Asia/Ho_Chi_Minh  # tiệm ở VN: node, Chromium, python cùng giờ VN với máy chủ (chạy sau 17:00 UTC không lệch "hôm nay")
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
cleanup() { [ "${fail:-0}" = 1 ] && { grep -B2 -A40 Traceback "$T/api.log" | tail -80 || true; }; kill $(jobs -p) 2>/dev/null || true; sleep 0.5; [ -n "${PG_PORT:-}" ] && { pgq "drop database if exists spos_e2e_$$ with (force)"; pgq "drop database if exists spos_e2e_$$_s with (force)"; } || true; rm -rf "$T"; }
trap cleanup EXIT
( cd ../backend
  $PY manage.py migrate -v0
  echo 204816 | $PY manage.py adduser "Chủ" --role chu --pin-stdin
  $PY manage.py shell -c "
from core.models import User
for n, r in [('Cô Hoa', 'nha'), ('Lan', 'nv'), ('Hùng', 'nv')]:
    u = User(name=n, role=r); u.set_pin('204816'); u.save()" )
api_up() { ( cd ../backend && exec $PY manage.py runserver $API_PORT --noreload >>"$T/api.log" 2>&1 ) & API_PID=$!; }
api_up
npx vite build --outDir dist-real ${VBUILD_ARGS:-} >/dev/null
# chạy thẳng vite (không qua npx): cleanup tắt được đúng tiến trình, không bỏ lại máy chủ xem trước chiếm cổng 4174
node_modules/.bin/vite preview --outDir dist-real --port 4174 --strictPort >"$T/web.log" 2>&1 &
for _ in $(seq 50); do curl -sf http://localhost:4174/api/v1/auth/users >/dev/null && break; sleep 0.3; done
[ "${NOSEED:-}" = 1 ] || node e2e/seed.mjs   # NOSEED=1: cơ sở dữ liệu trống (kiểm trường hợp mới cài / vừa xoá sạch)
# mỗi bộ chạy trên bản chụp ngay sau dữ liệu mẫu (như chạy riêng): bộ trước sửa keo / KM / cài đặt không làm đỏ bộ sau (2026-12-10).
# SQLite: chép file · PostgreSQL (2026-12-13): CSDL mẫu spos_e2e_<pid>_s (TEMPLATE), mỗi bộ xoá + tạo lại từ mẫu. KEEP=1 tắt.
# Nhóm 20.000 mã (perf20k → hhperf, hhedit, kkperf) dùng chung dữ liệu nên không khôi phục giữa nhóm.
snap=0; if [ "${KEEP:-}" != 1 ]; then
  if [ -n "${PG_PORT:-}" ]; then
    kill $API_PID 2>/dev/null || true; wait $API_PID 2>/dev/null || true   # mẫu TEMPLATE cần CSDL nguồn không còn kết nối
    pgq "create database spos_e2e_$$_s template spos_e2e_$$"; api_up
  else
    $PY -c "import sqlite3,sys; s=sqlite3.connect(sys.argv[1]); d=sqlite3.connect(sys.argv[2]); s.backup(d); d.close()" "$T/db.sqlite3" "$T/seed.sqlite3"
  fi
  cp -a "$T/bk" "$T/bk0"; mkdir -p "$T/media"; cp -a "$T/media" "$T/media0"; snap=1
fi
fresh() {
  [ $snap = 1 ] || return 0
  kill $API_PID 2>/dev/null || true; wait $API_PID 2>/dev/null || true
  if [ -n "${PG_PORT:-}" ]; then pgq "drop database spos_e2e_$$ with (force)"; pgq "create database spos_e2e_$$ template spos_e2e_$$_s"
  else rm -f "$T/db.sqlite3-wal" "$T/db.sqlite3-shm"; cp "$T/seed.sqlite3" "$T/db.sqlite3"; fi
  rm -rf "$T/bk" "$T/media"; cp -a "$T/bk0" "$T/bk"; cp -a "$T/media0" "$T/media"
  api_up; for _ in $(seq 100); do curl -sf http://127.0.0.1:$API_PORT/api/v1/auth/users >/dev/null && return 0; sleep 0.2; done
}
fail=0
for t in ${SUITES:-auth persist import import6 sale3a-real pos3b-real items5-real sale7a-real pur7b-real imp7b-real doc7c-real fin7d-real print8-real prl8-real lats-real loai-real latp-real latc-real latd-real lat0-real late-real h78-real data-real pay3-real save9-real xl-real hoso4-real paydoc-real khung-real d3-real hg-real mm-real sd-real t5-real o15-real lg-real vd-real sq-real kho-real kh-real kt-real gop-real goiy-real g3-real dong-real giao-real km-real gn2-real gh-real in3-real h3-real mh1-real mh4-real bh1-real mh2-real mh6-real bh4-real mh5-real hh5-real hh5b-real hh124-real mh7-real dv1-real dt1-real r1-real gy1-real dv3-real fx1-real dv4-real dvc2-real fx2-real dv5-real dv6-real fx4-real bc1-real hh6-real nx2-real pos2-real dt3-real hh7-real pos3-real pos4-real r2-real cutkeep-real cutunit-real pos6-real pos5-real pos5b-real cl4-real cl4b-real cl3-real rst-real cl2-real dv7-real tre-real qnv-real in6-real in7-real gn5-real mh8-real dv8-real hm1-real dv9-real dv9b-real gc1-real kh1-real hm4-real lt1-real dt2-real small-real cn1-real gn7-real dv10-real nl1-real dv12-real ncc-gia-real pos14-real mh9-real hh9-real dv14-real dv13-real mh10-real gd1-real rs3-real impp1-real qm1-real nx3-real ux3-real tpl-del-real ux4-real ux2-real mv-real lv-real gp-real lv2-real payui-real hhnew-real goq-real nv5-real anh1-real hdr-real mhh1-real mhh2-real mhh3-real sx1-real sx2-real ttdefs-real tt1-real sx3-real bg1-real gm2-real ph1-real scanvi-real cm1-real cm2-real dg1-real dc1-real dc2-real dd1-real bgl-real bdh-real ls-real tka-real hhonly-real vdv-real bkh-real tgc-real psx-real tms-real tem5-real gth-real lch-real alg-real hhx-real pndr-real hdx-real mnu-real scx-real ptt-real hhm-real hhv-real mhg-real qvn-real cbx-real tonam-real cm3-real ghx-real ng-real q1-real bh5-real gb1-real qc1-real ls2-real lshd-real r3-real nq-real lot1-real lot2-real lot3-real lot4-real mh11-real mh12-real gn8-real ts1-real sn1-real ht2-real km1-real km2-real tab2-real km3-real km1b-real tkm-real rl1-real rl2-real kg1-real bhi1-real kho2-real pkh1-real gnd-real cgd-real cgk-real gn1-real dtr1-real timma-real gio1-real gio2-real ts2-real pos15-real dv15-real mh13-real dt4-real pos16-real mh14-real tem6-real anhnew-real ngoai-real gn9-real gn10-real dv16-real dv17-real dv18-real anh3-real anh4-real dv19-real cmgot-real hh10-real cb2-real ttn1-real ttn2-real psd2-real so1-real ud1-real ud2-real ud3-real hen1-real tab1-real prlq1-real posq1-real hddk1-real vc2-real tt2-real ut1-real trg1-real mh15-real mh15b-real qs1-real vl1-real pos23-real cf1-real avg1-real ktm1-real cx2-real pos17-real cod1-real pos0-real pos19-real qd1-real pos20-real nkg1-real pos21-real pos22-real hho1-real hho2-real mua1-real toiuu-real giodt-real gn1-real off1-real off2-real off3-real off4-real off5-real bgl4-real rln1-real khg1-real perf20k-real hhperf-real hhedit-real kkperf-real qsperf-real offperf-real}; do case $t in hhperf-real|hhedit-real|kkperf-real|qsperf-real|offperf-real) ;; *) fresh ;; esac; node e2e/$t.mjs || fail=1; done
# perf20k-real thêm 20.000 mã vào CSDL tạm → nó + các bộ đo trên 20.000 mã (hhperf, hhedit, kkperf) phải ở CUỐI danh sách (đứng giữa làm ~100 bộ sau chậm / đỏ, 2026-12-07)
# danh mục trống: chạy riêng (NOSEED=1 SUITES=empty8 bash e2e/real.sh), vì các bộ trên cần dữ liệu mẫu
[ $fail = 0 ] || { echo '--- api.log ---'; tail -30 "$T/api.log"; }
exit $fail
