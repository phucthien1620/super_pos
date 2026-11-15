"""BACKUP_CMD của backend (IMP-08 / B6): nhờ container "backup" sao lưu rồi đợi. Dùng: python backupreq.py <tên>; in tên file sao lưu ở dòng cuối.
Backend chạy bằng tài khoản không có quyền ghi thư mục backups/, nên chỉ gửi yêu cầu qua ổ chung /bkreq."""
import os
import re
import sys
import time

D = os.environ.get('BKREQ_DIR', '/bkreq')
tag = re.sub(r'[^A-Za-z0-9-]', '', sys.argv[1] if len(sys.argv) > 1 else 'truoc') or 'truoc'
req, done = f'{D}/req-{tag}', f'{D}/done-{tag}'
if os.path.exists(done):
    os.remove(done)
open(req, 'w').close()
for _ in range(580):
    if os.path.exists(done):
        out = open(done, encoding='utf-8').read().strip()
        os.remove(done)
        if out.startswith('ERR'):
            sys.exit(out)
        print(out)
        sys.exit(0)
    time.sleep(1)
if os.path.exists(req):
    os.remove(req)
sys.exit('container sao lưu không trả lời (đã bật chưa? docker compose ps)')
