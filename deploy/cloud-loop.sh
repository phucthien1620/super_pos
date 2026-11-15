#!/bin/sh
# GD-1 ("đồng ý GD-1" 2026-11-15) · container "cloud" (ảnh rclone): đẩy bản sao lưu đêm + ảnh lên Google Drive, MÃ HOÁ trước khi gửi.
#  · cài một lần: deploy/drive.sh cai (token Google ở rclone/rclone.conf, mật khẩu mã hoá BACKUP_CRYPT_PASS ở .env)
#  · mỗi khi có bản "dem-" mới (và lúc khởi động): chép mọi bản dem- chưa có lên Drive + ảnh mới (backups/media)
#  · giữ trên Drive: 30 bản đêm gần nhất + bản đầu tiên của mỗi tháng trong 12 tháng gần nhất; còn lại xoá
#  · ghi /bkreq/cloud (on, last = lần đẩy được gần nhất, file, n = số bản trên Drive, err) để POS / Dữ liệu & sao lưu báo
export TZ=ICT-7
ST=${CLOUD_STATUS:-/bkreq/cloud}
BK=${BACKUP_DIR:-/backups}
R=spos  # remote mã hoá, định nghĩa bằng biến môi trường bên dưới (không ghi mật khẩu ra file)
KEEP_D=${CLOUD_KEEP:-30}
KEEP_M=${CLOUD_KEEP_MONTHS:-12}

old() { [ -s "$ST" ] && sed -n "s/^$1=//p" "$ST"; }
st() { # $1=on $2=last $3=file $4=n $5=err
  { echo "on=$1"; echo "last=$2"; echo "file=$3"; echo "n=$4"; echo "err=$5"; } > "$ST.tmp" && mv "$ST.tmp" "$ST"
}

ready() { [ -n "$BACKUP_CRYPT_PASS" ] && grep -q '^\[gdrive\]' "${RCLONE_CONFIG:-/config/rclone/rclone.conf}" 2>/dev/null; }

prune() { # giữ KEEP_D bản mới nhất + bản đầu mỗi tháng (KEEP_M tháng); tên dem-YYYYMMDD-HHMMSS.sql.gz nên xếp tên = xếp thời gian
  L=$(rclone lsf "$R:db" --files-only --include 'dem-*' | sort) || return 1
  K=$(echo "$L" | tail -n "$KEEP_D"; echo "$L" | awk -F- 'NF>1 { m = substr($2, 1, 6); if (!(m in s)) { s[m] = 1; print } }' | tail -n "$KEEP_M")
  echo "$L" | while read -r x; do
    [ -n "$x" ] || continue
    echo "$K" | grep -qxF "$x" || rclone deletefile "$R:db/$x" || return 1
  done
}

push() {
  rclone copy "$BK" "$R:db" --include 'dem-*.sql.gz' --max-depth 1 2>/tmp/cerr \
    && { [ ! -d "$BK/media" ] || rclone copy "$BK/media" "$R:media" 2>>/tmp/cerr; } \
    && prune 2>>/tmp/cerr
}

echo "cloud: bắt đầu"
while ! ready; do st 0 '' '' 0 ''; sleep "${CLOUD_IDLE:-3600}"; done  # chưa cài: không báo lỗi, chờ cài (drive.sh cai khởi động lại container)
export RCLONE_CONFIG_SPOS_TYPE=crypt RCLONE_CONFIG_SPOS_REMOTE="${CLOUD_REMOTE:-gdrive:${DRIVE_DIR:-SuperPOS}}"
RCLONE_CONFIG_SPOS_PASSWORD=$(rclone obscure "$BACKUP_CRYPT_PASS"); export RCLONE_CONFIG_SPOS_PASSWORD
[ -n "$BACKUP_CRYPT_SALT" ] && { RCLONE_CONFIG_SPOS_PASSWORD2=$(rclone obscure "$BACKUP_CRYPT_SALT"); export RCLONE_CONFIG_SPOS_PASSWORD2; }
done_f=''
while true; do
  f=$(ls -1 "$BK"/dem-*.sql.gz 2>/dev/null | sort | tail -n 1); f=${f##*/}  # tên có ngày giờ: xếp tên = xếp thời gian
  if [ -n "$f" ] && [ "$f" != "$done_f" ]; then
    if push; then
      n=$(rclone lsf "$R:db" --files-only --include 'dem-*' | wc -l)
      st 1 "$(date +%s)" "$f" "$n" ''; done_f=$f; echo "cloud: đã đẩy $f ($n bản trên Drive)"
    else
      e=$(tail -c 200 /tmp/cerr | tr '\n' ' ')
      st 1 "$(old last)" "$(old file)" "$(old n)" "${e:-đẩy Drive thất bại}"; echo "cloud: lỗi $e"
      sleep "${CLOUD_RETRY:-1800}"  # thử lại sau 30 phút
    fi
  fi
  [ -n "$CLOUD_ONCE" ] && exit 0
  sleep "${CLOUD_TICK:-300}"
done
