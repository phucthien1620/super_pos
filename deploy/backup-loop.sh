#!/bin/sh
# Container "backup" (docker-compose): sao lưu PostgreSQL ra /backups (= thư mục backups/ trên máy chủ).
#  · B1 hằng đêm: từ 02:00 giờ Việt Nam, nếu hôm nay chưa có bản "dem-" thì sao lưu (máy tắt lúc 02:00 thì sao lưu ngay khi bật lại)
#  · B2 giữ BACKUP_KEEP bản "dem-" gần nhất (mặc định 14), bản cũ hơn tự xoá; bản "truoc-…" (trước nhập lớn / reset) không tự xoá
#  · B6 backend cần sao lưu trước lô nhập lớn: ghi /bkreq/req-<tên>, container này sao lưu rồi ghi /bkreq/done-<tên> (tên file hoặc "ERR …")
#  · B5 ghi /bkreq/status (lần cuối, tên file, dung lượng, lỗi) để POS cảnh báo khi quá lâu chưa có bản sao lưu
export TZ=ICT-7
KEEP=${BACKUP_KEEP:-14}
mkdir -p /backups /bkreq

status() { # $1=lỗi (trống = thành công)
  { echo "last=$(date +%s)"; echo "file=$2"; echo "size=$3"; echo "err=$1"; } > /bkreq/status.tmp && mv /bkreq/status.tmp /bkreq/status
}

dump() { # $1=tiền tố tên file → in tên file nếu được, trả mã lỗi nếu hỏng
  f="$1-$(date +%Y%m%d-%H%M%S).sql.gz"
  if pg_dump 2>/tmp/err | gzip > "/backups/$f.tmp" && [ "$(wc -c < "/backups/$f.tmp")" -gt 200 ]; then
    mv "/backups/$f.tmp" "/backups/$f"
    status '' "$f" "$(wc -c < "/backups/$f")"
    echo "$f"
  else
    rm -f "/backups/$f.tmp"
    e=$(tail -c 200 /tmp/err | tr '\n' ' ')
    status "${e:-sao lưu thất bại}" '' 0
    return 1
  fi
}

prune() { ls -1t /backups/dem-*.sql.gz 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -f; }

# DV-3 ảnh sửa / BH + HH-7 ảnh hàng (volume media, chỉ đọc): ảnh không đổi sau khi lưu → chép ảnh chưa có sang /backups/media (một bản, không nhân theo đêm);
# ảnh máy chủ đã tự xoá → dời sang /backups/media-xoa, giữ KEEP ngày rồi xoá hẳn. Khôi phục ảnh: chép backups/media trở lại volume media.
media() {
  [ -d /media/sc ] || [ -d /media/sp ] || return 0  # HH-7: cả ảnh hàng (sp)
  mkdir -p /backups/media /backups/media-xoa
  (cd /media && find . -type f) | while read -r f; do [ -e "/backups/media/$f" ] || { mkdir -p "/backups/media/${f%/*}"; cp "/media/$f" "/backups/media/$f"; }; done
  (cd /backups/media && find . -type f) | while read -r f; do [ -e "/media/$f" ] || { mkdir -p "/backups/media-xoa/${f%/*}"; mv "/backups/media/$f" "/backups/media-xoa/$f"; touch "/backups/media-xoa/$f"; }; done
  find /backups/media-xoa -type f -mtime +"$KEEP" -delete
}

echo "backup: bắt đầu (giữ $KEEP bản đêm)"
until pg_isready -q; do sleep 2; done
while true; do
  for r in /bkreq/req-*; do
    [ -e "$r" ] || continue
    tag=${r#/bkreq/req-}
    if out=$(dump "$tag"); then echo "$out" > "/bkreq/done-$tag"; else echo "ERR $(tail -c 200 /tmp/err | tr '\n' ' ')" > "/bkreq/done-$tag"; fi
    rm -f "$r"
  done
  if [ "$(date +%H)" -ge 2 ] && ! ls /backups/dem-"$(date +%Y%m%d)"-*.sql.gz >/dev/null 2>&1; then
    dump dem >/dev/null && prune && media && echo "backup: xong $(date)"
    # lỗi thì thử lại sau 10 phút (không dồn dập)
    [ -s /bkreq/status ] && grep -q '^err=.\+' /bkreq/status && sleep 600
  fi
  sleep 2
done
