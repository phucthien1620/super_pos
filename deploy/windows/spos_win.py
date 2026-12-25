"""WIN-1 · Super POS chạy thẳng trên Windows (không Docker): PostgreSQL + backend (waitress) + Caddy.

Bố cục bộ cài (thư mục gốc = nơi đặt file này):
  python\\  pgsql\\  caddy\\caddy.exe  app\\backend\\  app\\web\\  Caddyfile  spos_win.py
Dữ liệu (mặc định %ProgramData%\\SuperPOS): config.env (bí mật + địa chỉ), db\\, media\\, backups\\, bkreq\\, logs\\, caddy\\
Đường dẫn không ghi vào config.env: tính lại mỗi lần chạy, nên dời / cập nhật chương trình không phải sửa cấu hình.

Lệnh:
  init  --ip IP [--https-port 443] [--owner TÊN --pin-stdin]   tạo cấu hình + CSDL (+ Chủ)
  start                                                          chạy cả ba phần, Ctrl+C để dừng
  chay-thu                                                       hỏi IP / Chủ / PIN nếu chưa có, rồi start
  manage <lệnh manage.py…>                                       chạy lệnh Django với đúng cấu hình
Thử trên Linux: đặt SPOS_PG_BIN, SPOS_CADDY, SPOS_APP (thư mục có backend/ + web/) để dùng bản Linux.
"""
import argparse
import getpass
import os
import secrets
import socket
import subprocess
import sys
import time
from pathlib import Path

WIN = os.name == 'nt'
ROOT = Path(__file__).resolve().parent
EXE = '.exe' if WIN else ''
PG_BIN = Path(os.environ.get('SPOS_PG_BIN', ROOT / 'pgsql' / 'bin'))
CADDY = Path(os.environ.get('SPOS_CADDY', ROOT / 'caddy' / f'caddy{EXE}'))
APP = Path(os.environ.get('SPOS_APP', ROOT / 'app'))
CADDYFILE = Path(os.environ.get('SPOS_CADDYFILE', ROOT / 'Caddyfile'))
DEFAULT_DATA = Path(os.environ.get('ProgramData', r'C:\ProgramData')) / 'SuperPOS' if WIN else Path.home() / '.spos-win'
PG_PORT = '55432'  # riêng, tránh đụng PostgreSQL khác có sẵn trên máy
API = os.environ.get('SPOS_API', '127.0.0.1:8000')


def say(*a):
    print('[Super POS]', *a, flush=True)


def read_env(p):
    d = {}
    for ln in p.read_text(encoding='utf-8').splitlines():
        ln = ln.strip()
        if ln and not ln.startswith('#') and '=' in ln:
            k, v = ln.split('=', 1)
            d[k.strip()] = v.strip()
    return d


class Data:
    def __init__(self, root):
        self.root = Path(root)
        self.cfg = self.root / 'config.env'
        self.db = self.root / 'db'
        self.logs = self.root / 'logs'

    def conf(self):
        if not self.cfg.exists():
            sys.exit(f'Chưa cài: thiếu {self.cfg}. Chạy lệnh init trước.')
        return read_env(self.cfg)

    def env(self):
        """Biến môi trường cho backend: config.env + đường dẫn tính tại chỗ."""
        c = self.conf()
        e = dict(os.environ)
        e.update(c)
        e.update(POSTGRES_HOST='127.0.0.1', POSTGRES_PORT=PG_PORT, MEDIA_ROOT=str(self.root / 'media'),
                 BACKUP_DIR=str(self.root / 'backups'), BKREQ_DIR=str(self.root / 'bkreq'),
                 PYTHONUTF8='1', PYTHONIOENCODING='utf-8', DJANGO_DEBUG='0')
        e.pop('DJANGO_SETTINGS_MODULE', None)
        return e

    def caddy_env(self):
        c = self.conf()
        e = dict(os.environ)
        e.update(SITE_ADDRESS=c['SITE_ADDRESS'], DEFAULT_SNI=c['DEFAULT_SNI'], HTTPS_PORT=c.get('HTTPS_PORT', '443'),
                 HTTP_PORT=c.get('HTTP_PORT', '80'), HTTPS_SUFFIX=origin('', c.get('HTTPS_PORT', '443'))[8:], SPOS_WEB=(APP / 'web').as_posix(), SPOS_API=API,
                 XDG_DATA_HOME=str(self.root / 'caddy'), XDG_CONFIG_HOME=str(self.root / 'caddy-cfg'))
        return e

    def root_crt(self):
        return self.root / 'caddy' / 'caddy' / 'pki' / 'authorities' / 'local' / 'root.crt'


def pg(*a, **kw):
    return subprocess.run([str(PG_BIN / f'{a[0]}{EXE}'), *a[1:]], **kw)


def pg_start(d):
    if pg('pg_ctl', 'status', '-D', str(d.db), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0:
        return False
    say('bật cơ sở dữ liệu…')
    log = d.logs / 'postgres.log'
    # KHÔNG bắt đầu ra bằng ống (capture_output): trên Windows postgres.exe con thừa hưởng ống → Python chờ ống đóng mãi (treo, CI 2026-12-25)
    # Console ẩn RIÊNG cho postgres (CREATE_NO_WINDOW): nếu thừa hưởng console của cửa sổ/tiến trình bật, khi console đó bị
    # đóng thì mọi tiến trình con postgres mở sau (mỗi kết nối một tiến trình) chết 0xC0000142 → CSDL tắt (CI lượt 3, 2026-12-25)
    nw = {'creationflags': subprocess.CREATE_NO_WINDOW} if os.name == 'nt' else {}
    r = pg('pg_ctl', 'start', '-w', '-t', '120', '-D', str(d.db), '-l', str(log),
           stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **nw)
    if r.returncode != 0:
        tail = log.read_text(encoding='utf-8', errors='replace')[-1500:] if log.exists() else ''
        sys.exit(f'Không bật được PostgreSQL (mã {r.returncode}). Cuối {log}:\n{tail}')
    return True


def pg_stop(d):
    pg('pg_ctl', 'stop', '-w', '-m', 'fast', '-D', str(d.db), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def manage(d, *a, inp=None, check=True):
    r = subprocess.run([sys.executable, 'manage.py', *a], cwd=APP / 'backend', env=d.env(), input=inp, text=True)
    if check and r.returncode != 0:
        sys.exit(f'Lệnh manage.py {a[0]} lỗi (mã {r.returncode})')
    return r.returncode


def lan_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(('8.8.8.8', 80))  # không gửi gì, chỉ hỏi hệ điều hành đi ra mạng bằng IP nào
            return s.getsockname()[0]
    except OSError:
        return '127.0.0.1'


def port_free(p):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind(('0.0.0.0', int(p)))
            return True
        except OSError:  # đang có chương trình dùng, hoặc Windows giữ cổng (IIS / http.sys: lỗi 10013)
            return False


def pick_port(want, choices, what):
    """Cổng đặt tay thì dùng luôn; không thì lấy cổng trống đầu tiên (80 / 443 hay bị IIS, Skype, phần mềm khác chiếm)."""
    if want:
        return str(want)
    for p in choices:
        if port_free(p):
            if p != choices[0]:
                say(f'cổng {choices[0]} đang bị chương trình khác dùng → {what} dùng cổng {p}')
            return str(p)
    sys.exit(f'Không có cổng trống cho {what} (đã thử {", ".join(map(str, choices))})')


def origin(host, port):
    return f'https://{host}' + ('' if port == '443' else f':{port}')


def init(d, ip, https_port=None, owner=None, pin_stdin=False, http_port=None):
    for sub in ('db', 'media', 'backups', 'bkreq', 'logs', 'caddy', 'caddy-cfg'):
        (d.root / sub).mkdir(parents=True, exist_ok=True)
    if d.cfg.exists():
        say(f'đã có {d.cfg}: giữ nguyên khoá cũ')
    else:
        https_port = pick_port(https_port, (443, 8443, 9443), 'HTTPS')
        http_port = pick_port(http_port, (80, 8080, 8081, 9080), 'HTTP')
        hosts = [ip, 'localhost', '127.0.0.1']
        hosts = list(dict.fromkeys(hosts))
        c = {
            'DJANGO_SECRET_KEY': secrets.token_urlsafe(48), 'PIN_PEPPER': secrets.token_urlsafe(48), 'PIN_PEPPER_VERSION': '1',
            'POSTGRES_DB': 'superpos', 'POSTGRES_USER': 'superpos', 'POSTGRES_PASSWORD': secrets.token_urlsafe(24),
            'SITE_ADDRESS': ', '.join(h for h in dict.fromkeys([ip, 'localhost'])), 'DEFAULT_SNI': ip,
            'HTTPS_PORT': https_port, 'HTTP_PORT': http_port,
            'DJANGO_ALLOWED_HOSTS': ','.join(hosts), 'DJANGO_CSRF_ORIGINS': ','.join(origin(h, https_port) for h in hosts),
        }
        body = '# Super POS · cấu hình máy chủ Windows. KHÔNG gửi file này cho ai (có khoá PIN + mật khẩu CSDL).\n'
        d.cfg.write_text(body + ''.join(f'{k}={v}\n' for k, v in c.items()), encoding='utf-8')
        if not WIN:
            d.cfg.chmod(0o600)
        say(f'đã tạo {d.cfg}')
    c = d.conf()
    if not (d.db / 'PG_VERSION').exists():
        say('khởi tạo cơ sở dữ liệu…')
        pw = d.root / 'pw.tmp'
        pw.write_text(c['POSTGRES_PASSWORD'], encoding='utf-8')
        try:
            # C = so chữ theo byte, giống ảnh postgres:16-alpine của bản Docker (sắp xếp tên giống nhau giữa hai bản)
            ilog = d.logs / 'initdb.log'
            with open(ilog, 'w', encoding='utf-8') as f:  # ghi ra file, không dùng ống (xem pg_start)
                r = pg('initdb', '-D', str(d.db), '-U', c['POSTGRES_USER'], f'--pwfile={pw}', '-E', 'UTF8', '--locale=C',
                       '--auth=scram-sha-256', stdin=subprocess.DEVNULL, stdout=f, stderr=subprocess.STDOUT)
        finally:
            pw.unlink(missing_ok=True)
        if r.returncode != 0:
            sys.exit(f'initdb lỗi (mã {r.returncode}):\n' + ilog.read_text(encoding='utf-8', errors='replace')[-1500:])
        with open(d.db / 'postgresql.conf', 'a', encoding='utf-8') as f:
            f.write(f"\n# Super POS\nport = {PG_PORT}\nlisten_addresses = '127.0.0.1'\n")
    started = pg_start(d)
    try:
        import psycopg
        with psycopg.connect(host='127.0.0.1', port=PG_PORT, user=c['POSTGRES_USER'], password=c['POSTGRES_PASSWORD'],
                             dbname='postgres', autocommit=True) as cn:
            if not cn.execute('select 1 from pg_database where datname = %s', (c['POSTGRES_DB'],)).fetchone():
                cn.execute(f'create database "{c["POSTGRES_DB"]}"')
        say('cập nhật cấu trúc dữ liệu (migrate)…')
        manage(d, 'migrate', '--noinput', '-v0')
        if owner:
            if pin_stdin:
                manage(d, 'adduser', owner, '--role', 'chu', '--pin-stdin', inp=sys.stdin.readline())
            else:
                manage(d, 'adduser', owner, '--role', 'chu')
    finally:
        if started:
            pg_stop(d)
    say('cài xong. Chạy: spos_win.py start')


def trust_root(d):
    """Cho máy chủ tin chứng chỉ gốc Caddy (một lần). Kho cả máy (certutil, cần quyền quản trị) không hiện hộp thoại hỏi."""
    crt = d.root_crt()
    mark = crt.with_name('da-tin-may-chu')
    if os.name != 'nt' or mark.exists():
        return
    for _ in range(30):
        if crt.exists():
            break
        time.sleep(0.5)
    else:
        say('chưa thấy chứng chỉ gốc của Caddy (xem caddy.log)')
        return
    r = subprocess.run(['certutil', '-f', '-addstore', 'Root', str(crt)],
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if r.returncode == 0:
        mark.write_text('1')
        say('máy chủ đã tin chứng chỉ HTTPS của cửa hàng')
    else:
        say(f'chưa cài được chứng chỉ (cần quyền quản trị). Cài tay: bấm đúp {crt} → Install Certificate → Local Machine → '
            'Trusted Root Certification Authorities')


def start(d):
    c = d.conf()
    pg_start(d)
    procs = []
    try:
        manage(d, 'migrate', '--noinput', '-v0')
        say('bật máy chủ phần mềm (waitress)…')
        blog = open(d.logs / 'backend.log', 'a', encoding='utf-8')
        names = ['máy chủ phần mềm (backend.log)', 'web HTTPS Caddy (caddy.log)']
        procs.append(subprocess.Popen([sys.executable, '-m', 'waitress', f'--listen={API}', '--threads=16', '--channel-timeout=300',
                                       'config.wsgi:application'], cwd=APP / 'backend', env=d.env(), stdout=blog, stderr=subprocess.STDOUT))
        say('bật web HTTPS (Caddy)…')
        clog = open(d.logs / 'caddy.log', 'a', encoding='utf-8')
        procs.append(subprocess.Popen([str(CADDY), 'run', '--config', str(CADDYFILE), '--adapter', 'caddyfile'],
                                      env=d.caddy_env(), stdout=clog, stderr=subprocess.STDOUT))
        trust_root(d)
        url = origin(c['DEFAULT_SNI'], c.get('HTTPS_PORT', '443'))
        say(f'ĐANG CHẠY. Mở trên máy quầy: {url}   (Ctrl+C để dừng; nhật ký ở {d.logs})')
        while all(p.poll() is None for p in procs):
            time.sleep(1)
        for n, p in zip(names, procs):
            if p.poll() is not None:
                f = d.logs / n.split('(')[1].rstrip(')')
                tail = f.read_text(encoding='utf-8', errors='replace')[-800:] if f.exists() else ''
                say(f'DỪNG: {n} thoát (mã {p.returncode}). Cuối {f}:\n{tail}')
        return 1
    except KeyboardInterrupt:
        say('đang dừng…')
        return 0
    finally:
        for p in procs:
            if p.poll() is None:
                p.terminate()
        for p in procs:
            try:
                p.wait(10)
            except subprocess.TimeoutExpired:
                p.kill()
        pg_stop(d)


def chay_thu(d):
    if not d.cfg.exists():
        ip0 = lan_ip()
        ip = input(f'IP máy chủ trong mạng cửa hàng [{ip0}]: ').strip() or ip0
        while True:
            name = input('Tên thật của chủ cửa hàng (VD Chú Tư): ').strip()
            if name:
                break
        init(d, ip)
        while manage(d, 'adduser', name, '--role', 'chu', check=False) != 0:
            say('chưa tạo được Chủ, nhập lại PIN')
    return start(d)


def main():
    ap = argparse.ArgumentParser(prog='spos_win')
    ap.add_argument('--data', default=str(DEFAULT_DATA), help='thư mục dữ liệu')
    sp = ap.add_subparsers(dest='cmd', required=True)
    p = sp.add_parser('init')
    p.add_argument('--ip', default=None)
    p.add_argument('--https-port', default=None, help='bỏ trống = 443, bận thì 8443…')
    p.add_argument('--http-port', default=None, help='bỏ trống = 80, bận thì 8080…')
    p.add_argument('--owner')
    p.add_argument('--pin-stdin', action='store_true')
    sp.add_parser('start')
    sp.add_parser('chay-thu')
    p = sp.add_parser('manage')
    p.add_argument('args', nargs=argparse.REMAINDER)
    a = ap.parse_args()
    d = Data(a.data)
    if a.cmd == 'init':
        init(d, a.ip or lan_ip(), a.https_port, a.owner, a.pin_stdin, a.http_port)
    elif a.cmd == 'start':
        sys.exit(start(d))
    elif a.cmd == 'chay-thu':
        sys.exit(chay_thu(d))
    elif a.cmd == 'manage':
        started = pg_start(d)
        try:
            sys.exit(manage(d, *a.args, check=False))
        finally:
            if started:
                pg_stop(d)


if __name__ == '__main__':
    if WIN:
        os.system('')  # bật mã màu / UTF-8 cho cửa sổ lệnh cũ
    try:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    except (AttributeError, ValueError):
        pass
    main()
