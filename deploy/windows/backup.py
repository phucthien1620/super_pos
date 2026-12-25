"""WIN-1 đợt 2 · Sao lưu trên Windows: bản Python của deploy/backup-loop.sh (container backup) và deploy/cloud-loop.sh (container cloud).
Giữ NGUYÊN giao thức với backend nên backend không phải sửa:
  · <dữ liệu>\\bkreq\\req-<tên> → sao lưu → ghi done-<tên> (tên file, hoặc "ERR …")   (backupreq.py, BACKUP_CMD)
  · <dữ liệu>\\bkreq\\status (last, file, size, err) · <dữ liệu>\\bkreq\\cloud (on, last, file, n, err)   (core/backup.py)
Tên file giống bản Docker (dem-/tay-/truoc-…-YYYYMMDD-HHMMSS.sql.gz) → màn Dữ liệu & sao lưu đọc được, khôi phục chéo Linux ↔ Windows được.
spos_win.py chạy hai vòng này thành tiến trình con (lệnh backup-loop / cloud-loop) và gọi dump() cho lệnh saoluu.
"""
import gzip
import os
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime
from zoneinfo import ZoneInfo

VN = ZoneInfo('Asia/Ho_Chi_Minh')  # Python Windows không có bảng múi giờ: cần gói tzdata (requirements.txt)


def now():
    return datetime.now(VN)


def say(*a):
    print(f'[{now():%Y-%m-%d %H:%M:%S}]', *a, flush=True)


def write_kv(path, **kv):
    """Ghi file trạng thái nguyên khối (tạm rồi đổi tên): backend không bao giờ đọc phải file dở."""
    tmp = f'{path}.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        f.write(''.join(f'{k}={v}\n' for k, v in kv.items()))
    os.replace(tmp, path)


def read_kv(path):
    try:
        return dict(x.split('=', 1) for x in open(path, encoding='utf-8').read().splitlines() if '=' in x)
    except OSError:
        return {}


class Ctx:
    """Đường dẫn + thông tin kết nối, lấy từ spos_win.Data (truyền vào để file này không phụ thuộc vòng)."""
    def __init__(self, d, pg_bin, exe):
        c = d.conf()
        self.d, self.c = d, c
        self.bk = d.root / 'backups'
        self.req = d.root / 'bkreq'
        self.media = d.root / 'media'
        self.pg_dump = str(pg_bin / f'pg_dump{exe}')
        self.psql = str(pg_bin / f'psql{exe}')
        self.keep = int(c.get('BACKUP_KEEP') or 14)
        self.extra = c.get('BACKUP_EXTRA', '').strip()  # thư mục sao lưu thêm (ổ D:, ổ ngoài): chép bản đêm sang
        self.env = {**os.environ, 'PGPASSWORD': c['POSTGRES_PASSWORD'], 'PGCLIENTENCODING': 'UTF8'}
        self.conn = ['-h', '127.0.0.1', '-p', d.pg_port, '-U', c['POSTGRES_USER']]
        for p in (self.bk, self.req):
            p.mkdir(parents=True, exist_ok=True)

    def status(self, err, f='', size=0):
        write_kv(self.req / 'status', last=int(time.time()), file=f, size=size, err=err)


def dump(x, tag):
    """Sao lưu toàn bộ CSDL ra backups\\<tag>-<giờ>.sql.gz. Trả (tên file, '') hoặc ('', lỗi)."""
    f = f'{tag}-{now():%Y%m%d-%H%M%S}.sql.gz'
    out, tmp = x.bk / f, x.bk / f'{f}.tmp'
    errf = x.req / 'pg_dump.err'
    try:
        with open(errf, 'wb') as ef, gzip.open(tmp, 'wb') as gz:
            p = subprocess.Popen([x.pg_dump, *x.conn, '-d', x.c['POSTGRES_DB']], stdout=subprocess.PIPE, stderr=ef,
                                 stdin=subprocess.DEVNULL, env=x.env)  # pg_dump không để lại tiến trình con: đọc ống an toàn
            shutil.copyfileobj(p.stdout, gz, 1 << 20)
            code = p.wait()
        if code == 0 and tmp.stat().st_size > 200:
            os.replace(tmp, out)
            x.status('', f, out.stat().st_size)
            return f, ''
        e = errf.read_bytes()[-200:].decode('utf-8', 'replace').replace('\n', ' ').strip()
    except OSError as ex:
        e = str(ex)
    tmp.unlink(missing_ok=True)
    e = e or 'sao lưu thất bại'
    x.status(e)
    return '', e


def prune(x):
    """Giữ x.keep bản đêm gần nhất; bản tay-/truoc-… không tự xoá (giống bản Docker)."""
    for p in sorted(x.bk.glob('dem-*.sql.gz'), key=lambda p: p.name, reverse=True)[x.keep:]:
        p.unlink(missing_ok=True)


def media(x):
    """Ảnh không đổi sau khi lưu → chép ảnh mới sang backups\\media; ảnh máy chủ đã xoá → dời sang media-xoa, giữ x.keep ngày."""
    if not x.media.is_dir():
        return
    dst, gone = x.bk / 'media', x.bk / 'media-xoa'
    for p in x.media.rglob('*'):
        q = dst / p.relative_to(x.media)
        if p.is_file() and not q.exists():
            q.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, q)
    if dst.is_dir():
        for q in dst.rglob('*'):
            if q.is_file() and not (x.media / q.relative_to(dst)).exists():
                g = gone / q.relative_to(dst)
                g.parent.mkdir(parents=True, exist_ok=True)
                os.replace(q, g)
                os.utime(g)
    if gone.is_dir():
        old = time.time() - x.keep * 86400
        for g in gone.rglob('*'):
            if g.is_file() and g.stat().st_mtime < old:
                g.unlink(missing_ok=True)


def extra(x, f):
    """Chép bản đêm sang thư mục thêm (nếu có), giữ cùng số bản. Lỗi (rút ổ ngoài) chỉ ghi nhật ký, không làm hỏng bản chính."""
    if not x.extra:
        return
    try:
        dst = os.path.join(x.extra, 'SuperPOS-saoluu')
        os.makedirs(dst, exist_ok=True)
        shutil.copy2(x.bk / f, os.path.join(dst, f))
        olds = sorted((n for n in os.listdir(dst) if n.startswith('dem-') and n.endswith('.sql.gz')), reverse=True)[x.keep:]
        for n in olds:
            os.remove(os.path.join(dst, n))
    except OSError as e:
        say(f'chép sang {x.extra} lỗi: {e}')


def serve_requests(x):
    """B6: backend (lô nhập lớn, Sao lưu ngay) ghi req-<tên> rồi đợi done-<tên>."""
    for r in sorted(x.req.glob('req-*')):
        tag = re.sub(r'[^A-Za-z0-9-]', '', r.name[4:]) or 'truoc'
        f, e = dump(x, tag)
        (x.req / f'done-{r.name[4:]}').write_text(f if f else f'ERR {e}', encoding='utf-8')
        r.unlink(missing_ok=True)
        say(f'sao lưu theo yêu cầu "{tag}": {f or "LỖI " + e}')


def loop(x, once=False):
    say(f'sao lưu: bắt đầu (giữ {x.keep} bản đêm{", chép thêm sang " + x.extra if x.extra else ""})')
    wait_err = 0
    while True:
        serve_requests(x)
        t = now()
        if t.hour >= 2 and time.time() >= wait_err and not any(x.bk.glob(f'dem-{t:%Y%m%d}-*.sql.gz')):
            f, e = dump(x, 'dem')
            if f:
                prune(x)
                media(x)
                extra(x, f)
                say(f'sao lưu đêm xong: {f}')
            else:
                say(f'sao lưu đêm LỖI: {e} (thử lại sau 10 phút)')
                wait_err = time.time() + 600  # lỗi thì thử lại sau 10 phút, vẫn phục vụ yêu cầu B6 trong lúc chờ
        if once:
            return
        time.sleep(2)


# ---------- Google Drive (GD-1): rclone.exe, mã hoá trước khi gửi ----------

class Cloud:
    def __init__(self, x, rclone):
        self.x, self.rclone = x, rclone
        self.st = x.req / 'cloud'
        self.conf = x.d.root / 'rclone' / 'rclone.conf'  # token Google; không đưa đi đâu, gom nhật ký cũng bỏ
        self.env = None

    def ready(self):
        if not self.x.c.get('BACKUP_CRYPT_PASS') or not self.conf.exists():
            return False
        return '[gdrive]' in self.conf.read_text(encoding='utf-8', errors='replace')

    def setup_env(self):
        c = self.x.c
        e = {**os.environ, 'RCLONE_CONFIG': str(self.conf), 'RCLONE_CONFIG_SPOS_TYPE': 'crypt',
             'RCLONE_CONFIG_SPOS_REMOTE': c.get('CLOUD_REMOTE') or f'gdrive:{c.get("DRIVE_DIR") or "SuperPOS"}'}
        e['RCLONE_CONFIG_SPOS_PASSWORD'] = self.obscure(c['BACKUP_CRYPT_PASS'])
        if c.get('BACKUP_CRYPT_SALT'):
            e['RCLONE_CONFIG_SPOS_PASSWORD2'] = self.obscure(c['BACKUP_CRYPT_SALT'])
        self.env = e

    def obscure(self, s):
        return subprocess.run([self.rclone, 'obscure', s], capture_output=True, text=True, check=True).stdout.strip()

    def rc(self, *a):
        return subprocess.run([self.rclone, *a], capture_output=True, text=True, env=self.env, stdin=subprocess.DEVNULL)

    def lsf(self):
        r = self.rc('lsf', 'spos:db', '--files-only', '--include', 'dem-*')
        if r.returncode:
            raise RuntimeError(r.stderr[-200:])
        return sorted(n for n in r.stdout.splitlines() if n)

    def prune(self):
        """Giữ CLOUD_KEEP (30) bản mới nhất + bản đầu mỗi tháng trong CLOUD_KEEP_MONTHS (12) tháng gần nhất."""
        names = self.lsf()
        keep = set(names[-int(self.x.c.get('CLOUD_KEEP') or 30):])
        first = {}
        for n in names:
            first.setdefault(n.split('-')[1][:6] if n.count('-') >= 2 else n, n)
        keep |= set(list(first.values())[-int(self.x.c.get('CLOUD_KEEP_MONTHS') or 12):])
        for n in names:
            if n not in keep:
                r = self.rc('deletefile', f'spos:db/{n}')
                if r.returncode:
                    raise RuntimeError(r.stderr[-200:])

    def push(self):
        bk = str(self.x.bk)
        r = self.rc('copy', bk, 'spos:db', '--include', 'dem-*.sql.gz', '--max-depth', '1')
        if r.returncode:
            raise RuntimeError(r.stderr[-200:])
        if (self.x.bk / 'media').is_dir():
            r = self.rc('copy', str(self.x.bk / 'media'), 'spos:media')
            if r.returncode:
                raise RuntimeError(r.stderr[-200:])
        self.prune()

    def loop(self, once=False):
        say('Drive: bắt đầu')
        while not self.ready():  # chưa cài: không báo lỗi, chờ (Quản lý › Cài Google Drive khởi động lại dịch vụ)
            write_kv(self.st, on=0, last='', file='', n=0, err='')
            if once:
                return
            time.sleep(int(self.x.c.get('CLOUD_IDLE') or 3600))
        self.setup_env()
        done = ''
        while True:
            names = sorted(p.name for p in self.x.bk.glob('dem-*.sql.gz'))
            f = names[-1] if names else ''
            if f and f != done:
                try:
                    self.push()
                    n = len(self.lsf())
                    write_kv(self.st, on=1, last=int(time.time()), file=f, n=n, err='')
                    done = f
                    say(f'Drive: đã đẩy {f} ({n} bản trên Drive)')
                except (RuntimeError, OSError) as e:
                    o = read_kv(self.st)
                    err = ' '.join(str(e).split()) or 'đẩy Drive thất bại'
                    write_kv(self.st, on=1, last=o.get('last', ''), file=o.get('file', ''), n=o.get('n', 0), err=err)
                    say(f'Drive: lỗi {err}')
                    if not once:
                        time.sleep(int(self.x.c.get('CLOUD_RETRY') or 1800))
            if once:
                return
            time.sleep(int(self.x.c.get('CLOUD_TICK') or 300))


if __name__ == '__main__':
    sys.exit('Chạy qua spos_win.py (lệnh backup-loop / cloud-loop / saoluu)')
