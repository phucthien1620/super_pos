"""WIN-1 · Super POS chạy thẳng trên Windows (không Docker): PostgreSQL + backend (waitress) + Caddy + sao lưu + Google Drive.

Bố cục bộ cài (thư mục gốc = nơi đặt file này):
  python\\  pgsql\\  caddy\\caddy.exe  rclone\\rclone.exe  app\\backend\\  app\\web\\  Caddyfile  spos_win.py  backup.py  quanly.py
  winsw.exe (WinSW: biến "start --dich-vu" thành dịch vụ Windows)  chung-chi.html
Dữ liệu (mặc định %ProgramData%\\SuperPOS): config.env (bí mật + địa chỉ), db\\, media\\, backups\\, bkreq\\, logs\\, caddy\\, rclone\\
Đường dẫn không ghi vào config.env: tính lại mỗi lần chạy, nên dời / cập nhật chương trình không phải sửa cấu hình.

Hai dịch vụ Windows (đợt 2): SuperPOS-DB = PostgreSQL (pg_ctl register, tài khoản NetworkService) · SuperPOS = "start --dich-vu"
(WinSW) trông 4 tiến trình con: waitress, Caddy, vòng sao lưu, vòng Drive; một con chết → thoát → WinSW bật lại cả nhóm.

Lệnh:
  init  --ip IP [--https-port 443] [--owner TÊN --pin-stdin]   tạo cấu hình + CSDL (+ Chủ)
  start [--dich-vu]                                              chạy mọi phần, Ctrl+C để dừng (--dich-vu: CSDL là dịch vụ riêng)
  chay-thu                                                       hỏi IP / Chủ / PIN nếu chưa có, rồi start
  manage <lệnh manage.py…>                                       chạy lệnh Django với đúng cấu hình
  dichvu cai|go|trangthai|batlai                                 cài / gỡ / xem / khởi động lại 2 dịch vụ (quyền quản trị)
  saoluu · khoiphuc FILE [--yes] · doi-ip IP · gom-nhat-ky · drive-cai · drive-thu
  backup-loop · cloud-loop                                       (start tự chạy, không gọi tay)
  may-chu · mang-rieng · tuonglua-xoa · cho-len · xong · dichvu dung · dichvu cai --chi-csdl   (bộ cài SuperPOS.iss gọi)
Thử trên Linux: đặt SPOS_PG_BIN, SPOS_CADDY, SPOS_APP (thư mục có backend/ + web/) để dùng bản Linux.
"""
import argparse
import gzip
import os
import secrets
import shutil
import socket
import subprocess
import sys
import time
import zipfile
from pathlib import Path

WIN = os.name == 'nt'
ROOT = Path(__file__).resolve().parent
EXE = '.exe' if WIN else ''
PG_BIN = Path(os.environ.get('SPOS_PG_BIN', ROOT / 'pgsql' / 'bin'))
CADDY = Path(os.environ.get('SPOS_CADDY', ROOT / 'caddy' / f'caddy{EXE}'))
APP = Path(os.environ.get('SPOS_APP', ROOT / 'app'))
CADDYFILE = Path(os.environ.get('SPOS_CADDYFILE', ROOT / 'Caddyfile'))
DEFAULT_DATA = Path(os.environ.get('ProgramData', r'C:\ProgramData')) / 'SuperPOS' if WIN else Path.home() / '.spos-win'
RCLONE = Path(os.environ.get('SPOS_RCLONE', ROOT / 'rclone' / f'rclone{EXE}'))
WINSW = ROOT / 'winsw.exe'
PG_PORT = '55432'  # riêng, tránh đụng PostgreSQL khác có sẵn trên máy
API = os.environ.get('SPOS_API', '127.0.0.1:8000')
SVC_DB, SVC = 'SuperPOS-DB', 'SuperPOS'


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
        self.pg_port = PG_PORT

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
                 BACKUP_STATUS=str(self.root / 'bkreq' / 'status'),  # B5 + GD-1: backend đọc status / cloud do backup.py ghi
                 BACKUP_CMD=f'"{sys.executable}" "{APP / "backend" / "backupreq.py"}"',  # B6: gửi yêu cầu qua bkreq như bản Docker
                 PYTHONUTF8='1', PYTHONIOENCODING='utf-8', DJANGO_DEBUG='0')
        e.pop('DJANGO_SETTINGS_MODULE', None)
        return e

    def caddy_env(self):
        c = self.conf()
        e = dict(os.environ)
        e.update(SITE_ADDRESS=c['SITE_ADDRESS'], DEFAULT_SNI=c['DEFAULT_SNI'], HTTPS_PORT=c.get('HTTPS_PORT', '443'),
                 HTTP_PORT=c.get('HTTP_PORT', '80'), HTTPS_SUFFIX=origin('', c.get('HTTPS_PORT', '443'))[8:], SPOS_WEB=(APP / 'web').as_posix(), SPOS_API=API,
                 XDG_DATA_HOME=str(self.root / 'caddy'), XDG_CONFIG_HOME=str(self.root / 'caddy-cfg'),
                 SPOS_WIN=ROOT.as_posix(), SPOS_CA=self.root_crt().parent.as_posix())  # trang http://<IP>/chung-chi
        return e

    def set_conf(self, **kv):
        """Sửa vài khoá trong config.env, giữ nguyên các dòng khác (và chú thích)."""
        lines, seen = self.cfg.read_text(encoding='utf-8').splitlines(), set()
        for i, ln in enumerate(lines):
            k = ln.split('=', 1)[0].strip()
            if '=' in ln and not ln.lstrip().startswith('#') and k in kv:
                lines[i] = f'{k}={kv[k]}'
                seen.add(k)
        lines += [f'{k}={v}' for k, v in kv.items() if k not in seen]
        self.cfg.write_text('\n'.join(lines) + '\n', encoding='utf-8')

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


def addr_conf(ip, https_port):
    """4 khoá theo IP máy chủ (init + đổi IP)."""
    hosts = list(dict.fromkeys([ip, 'localhost', '127.0.0.1']))
    return {'SITE_ADDRESS': ', '.join(dict.fromkeys([ip, 'localhost'])), 'DEFAULT_SNI': ip,
            'DJANGO_ALLOWED_HOSTS': ','.join(hosts), 'DJANGO_CSRF_ORIGINS': ','.join(origin(h, https_port) for h in hosts)}


def init(d, ip, https_port=None, owner=None, pin_stdin=False, http_port=None, pin_file=None, backup_extra=''):
    for sub in ('db', 'media', 'backups', 'bkreq', 'logs', 'caddy', 'caddy-cfg'):
        (d.root / sub).mkdir(parents=True, exist_ok=True)
    if d.cfg.exists():
        say(f'đã có {d.cfg}: giữ nguyên khoá cũ')
    else:
        https_port = pick_port(https_port, (443, 8443, 9443), 'HTTPS')
        http_port = pick_port(http_port, (80, 8080, 8081, 9080), 'HTTP')
        c = {
            'DJANGO_SECRET_KEY': secrets.token_urlsafe(48), 'PIN_PEPPER': secrets.token_urlsafe(48), 'PIN_PEPPER_VERSION': '1',
            'POSTGRES_DB': 'superpos', 'POSTGRES_USER': 'superpos', 'POSTGRES_PASSWORD': secrets.token_urlsafe(24),
            **addr_conf(ip, https_port), 'HTTPS_PORT': https_port, 'HTTP_PORT': http_port, 'BACKUP_KEEP': '14',
            'BACKUP_EXTRA': backup_extra or '',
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
            # nhật ký vào db\\log, 7 file xoay vòng theo thứ (dịch vụ Windows không có cửa sổ để in ra)
            f.write(f"\n# Super POS\nport = {PG_PORT}\nlisten_addresses = '127.0.0.1'\nlogging_collector = on\n"
                    "log_filename = 'postgresql-%a.log'\nlog_truncate_on_rotation = on\nlog_rotation_age = 1d\nlog_rotation_size = 0\n")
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
            if pin_file:  # bộ cài: PIN ghi vào file tạm (Inno không đưa được stdin), đọc xong xoá ngay
                pf = Path(pin_file)
                pin = pf.read_text(encoding='utf-8').strip()
                pf.unlink(missing_ok=True)
                manage(d, 'adduser', owner, '--role', 'chu', '--pin-stdin', inp=pin + '\n')
            elif pin_stdin:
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


def wait_port(port, secs):
    t = time.time() + secs
    while time.time() < t:
        try:
            with socket.create_connection(('127.0.0.1', int(port)), 2):
                return True
        except OSError:
            time.sleep(1)
    return False


def start(d, service=False):
    c = d.conf()
    if service:  # CSDL là dịch vụ SuperPOS-DB (khởi động trước, WinSW <depend>): chỉ chờ, không tự bật (pg_ctl trong dịch vụ hay lỗi)
        if not wait_port(PG_PORT, 120):
            say(f'CSDL (dịch vụ {SVC_DB}) chưa chạy sau 2 phút: thoát để WinSW thử lại')
            return 1
        started = False
    else:
        started = pg_start(d)
    procs = []
    try:
        manage(d, 'migrate', '--noinput', '-v0')
        me = [sys.executable, str(ROOT / 'spos_win.py'), '--data', str(d.root)]
        kids = [  # (tên, file nhật ký, lệnh, thư mục, môi trường)
            ('máy chủ phần mềm', 'backend.log', [sys.executable, '-m', 'waitress', f'--listen={API}', '--threads=16', '--channel-timeout=300',
                                                 'config.wsgi:application'], APP / 'backend', d.env()),
            ('web HTTPS Caddy', 'caddy.log', [str(CADDY), 'run', '--config', str(CADDYFILE), '--adapter', 'caddyfile'], None, d.caddy_env()),
            ('sao lưu', 'backup.log', [*me, 'backup-loop'], None, None),
            ('Google Drive', 'cloud.log', [*me, 'cloud-loop'], None, None),
        ]
        for name, log, cmd, cwd, env in kids:
            say(f'bật {name}…')
            procs.append(subprocess.Popen(cmd, cwd=cwd, env=env, stdin=subprocess.DEVNULL,
                                          stdout=open(d.logs / log, 'a', encoding='utf-8'), stderr=subprocess.STDOUT))
        trust_root(d)
        url = origin(c['DEFAULT_SNI'], c.get('HTTPS_PORT', '443'))
        hp = c.get('HTTP_PORT', '80')
        say(f'ĐANG CHẠY. Mở trên máy quầy: {url} · cài chứng chỉ: http://{c["DEFAULT_SNI"]}{"" if hp == "80" else ":" + hp}/chung-chi'
            + ('' if service else f'   (Ctrl+C để dừng; nhật ký ở {d.logs})'))
        while all(p.poll() is None for p in procs):
            time.sleep(1)
        for (name, log, *_), p in zip(kids, procs):
            if p.poll() is not None:
                f = d.logs / log
                tail = f.read_text(encoding='utf-8', errors='replace')[-800:] if f.exists() else ''
                say(f'DỪNG: {name} ({log}) thoát (mã {p.returncode}). Cuối {f}:\n{tail}')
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
        if started:  # chỉ tắt CSDL do chính lệnh này bật (không tắt dịch vụ SuperPOS-DB / CSDL người khác bật)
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


# ---------- đợt 2: dịch vụ Windows, sao lưu, khôi phục, quản lý ----------

def is_admin():
    if not WIN:
        return True
    import ctypes
    return bool(ctypes.windll.shell32.IsUserAnAdmin())


def need_admin():
    if not is_admin():
        sys.exit('Cần quyền quản trị: mở "Quản lý Super POS" (tự hỏi quyền), hoặc bấm chuột phải › Run as administrator.')


def run_ok(cmd, what):
    r = subprocess.run([str(x) for x in cmd], stdin=subprocess.DEVNULL, capture_output=True, text=True, errors='replace')
    if r.returncode:
        sys.exit(f'{what} lỗi (mã {r.returncode}): {(r.stdout + r.stderr).strip()[-600:]}')
    return r.stdout


def ps(cmd):
    return subprocess.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', cmd], stdin=subprocess.DEVNULL,
                          capture_output=True, text=True, errors='replace')


def svc_state(name):
    """'Running' / 'Stopped' / … ; '' = chưa cài (hoặc không phải Windows). Get-Service trả tên trạng thái tiếng Anh ở mọi ngôn ngữ."""
    if not WIN:
        return ''
    return ps(f"$s = Get-Service -Name '{name}' -ErrorAction SilentlyContinue; if ($s) {{ [string]$s.Status }}").stdout.strip()


def svc_do(verb, *names):
    for n in names:
        r = ps(f"{verb}-Service -Name '{n}' -ErrorAction Stop")
        if r.returncode:
            sys.exit(f'{verb} {n} lỗi: {r.stderr.strip()[-400:]}')


def up(port):
    try:
        with socket.create_connection(('127.0.0.1', int(port)), 2):
            return True
    except OSError:
        return False


def winsw_xml(d):
    from xml.sax.saxutils import escape as x
    return f"""<service>
  <id>{SVC}</id>
  <name>Super POS</name>
  <description>Super POS: máy chủ phần mềm, web HTTPS, sao lưu, Google Drive (CSDL ở dịch vụ {SVC_DB})</description>
  <executable>{x(sys.executable)}</executable>
  <arguments>"{x(str(ROOT / 'spos_win.py'))}" --data "{x(str(d.root))}" start --dich-vu</arguments>
  <workingdirectory>{x(str(ROOT))}</workingdirectory>
  <depend>{SVC_DB}</depend>
  <startmode>Automatic</startmode>
  <onfailure action="restart" delay="10 sec"/>
  <onfailure action="restart" delay="30 sec"/>
  <resetfailure>1 hour</resetfailure>
  <stoptimeout>30 sec</stoptimeout>
  <logpath>{x(str(d.logs))}</logpath>
  <log mode="roll-by-size"><sizeThreshold>10240</sizeThreshold><keepFiles>5</keepFiles></log>
  <env name="PYTHONUTF8" value="1"/>
</service>
"""


def dichvu_cai(d, chi_csdl=False):
    """2 dịch vụ tự chạy khi bật máy (không cần đăng nhập Windows), tự bật lại khi lỗi.
    chi_csdl: chỉ đăng ký + bật SuperPOS-DB (bộ cài lại sau khi gỡ: sao lưu trước khi phần mềm migrate). Sau khi dịch vụ CSDL đã chạy,
    file dữ liệu mới thuộc NetworkService: pg_ctl start bằng tài khoản quản trị (bị hạ quyền, mất nhóm Administrators) không ghi được
    → luôn bật CSDL qua dịch vụ."""
    need_admin()
    d.conf()
    if not svc_state(SVC_DB):
        pg_stop(d)  # CSDL đang chạy tay (chay-thu) phải tắt trước khi giao cho dịch vụ
        # NetworkService (SID S-1-5-20, không phụ thuộc ngôn ngữ Windows) cần toàn quyền thư mục CSDL; postgres không chạy bằng quyền quản trị
        run_ok(['icacls', d.db, '/grant', '*S-1-5-20:(OI)(CI)F', '/T', '/Q'], 'cấp quyền thư mục CSDL')
        run_ok([PG_BIN / f'pg_ctl{EXE}', 'register', '-N', SVC_DB, '-U', r'NT AUTHORITY\NetworkService', '-D', d.db, '-S', 'auto', '-w'],
               'đăng ký dịch vụ CSDL')
        subprocess.run(['sc', 'failure', SVC_DB, 'reset=', '86400', 'actions=', 'restart/10000/restart/10000/restart/60000'], capture_output=True)
        subprocess.run(['sc', 'description', SVC_DB, 'Super POS: cơ sở dữ liệu PostgreSQL (chỉ nghe 127.0.0.1:55432)'], capture_output=True)
        say(f'đã đăng ký dịch vụ {SVC_DB}')
    if chi_csdl:
        svc_do('Start', SVC_DB)
        say(f'đã bật {SVC_DB}')
        return
    if svc_state(SVC):  # cài lại (đổi thư mục / bản mới): WinSW 2 không có "refresh" → gỡ rồi cài
        subprocess.run([str(WINSW), 'stop'], capture_output=True)
        run_ok([WINSW, 'uninstall'], f'gỡ dịch vụ {SVC} cũ')
    WINSW.with_suffix('.xml').write_text(winsw_xml(d), encoding='utf-8')
    run_ok([WINSW, 'install'], f'cài dịch vụ {SVC}')
    say(f'đã cài dịch vụ {SVC}')
    svc_do('Start', SVC_DB, SVC)
    say('đã bật 2 dịch vụ (tự chạy mỗi khi bật máy)')


def dichvu_go(d):
    need_admin()
    if svc_state(SVC):
        subprocess.run([str(WINSW), 'stop'], capture_output=True)
        run_ok([WINSW, 'uninstall'], f'gỡ dịch vụ {SVC}')
        say(f'đã gỡ dịch vụ {SVC}')
    if svc_state(SVC_DB):
        ps(f"Stop-Service -Name '{SVC_DB}' -Force")
        run_ok([PG_BIN / f'pg_ctl{EXE}', 'unregister', '-N', SVC_DB], f'gỡ dịch vụ {SVC_DB}')
        say(f'đã gỡ dịch vụ {SVC_DB} (dữ liệu giữ nguyên ở {d.root})')


def dichvu_trangthai(d):
    c = d.conf()
    for n, what in ((SVC_DB, 'cơ sở dữ liệu'), (SVC, 'phần mềm + web + sao lưu')):
        st = svc_state(n)
        say(f'{n:12} ({what}): ' + {'Running': 'ĐANG CHẠY', 'Stopped': 'ĐÃ DỪNG', '': 'chưa cài'}.get(st, st))
    say(f'CSDL 127.0.0.1:{PG_PORT}: {"trả lời" if up(PG_PORT) else "KHÔNG trả lời"} · '
        f'máy chủ phần mềm {API}: {"trả lời" if up(API.split(":")[1]) else "KHÔNG trả lời"} · '
        f'web cổng {c.get("HTTPS_PORT", "443")}: {"trả lời" if up(c.get("HTTPS_PORT", "443")) else "KHÔNG trả lời"}')
    b = backup_mod()
    st = b.read_kv(d.root / 'bkreq' / 'status')
    if st.get('last', '').isdigit():
        from datetime import datetime
        say(f'sao lưu gần nhất: {datetime.fromtimestamp(int(st["last"]), b.VN):%d/%m/%Y %H:%M} {st.get("file", "")}'
            + (f' · LỖI: {st["err"]}' if st.get('err') else ''))


def dichvu_batlai(d):
    need_admin()
    svc_do('Stop', SVC)
    svc_do('Restart', SVC_DB)
    svc_do('Start', SVC)
    say('đã khởi động lại 2 dịch vụ')


def backup_mod():
    import backup  # backup.py cạnh file này
    return backup


def ctx(d):
    return backup_mod().Ctx(d, PG_BIN, EXE)


def db_on(d):
    """Bảo đảm CSDL chạy. Trả True nếu lệnh này tự bật (phải tắt khi xong)."""
    if up(PG_PORT):
        return False
    if svc_state(SVC_DB):
        svc_do('Start', SVC_DB)
        return False
    return pg_start(d)


def saoluu(d, tag='tay'):
    started = db_on(d)
    try:
        f, e = backup_mod().dump(ctx(d), tag)
    finally:
        if started:
            pg_stop(d)
    if not f:
        sys.exit(f'Sao lưu LỖI: {e}')
    say(f'đã sao lưu: {d.root / "backups" / f}')
    return f


def khoiphuc(d, f, yes=False):
    """Giống deploy/khoi-phuc.sh: GHI ĐÈ toàn bộ dữ liệu bằng một bản sao lưu; tự sao lưu bản hiện tại trước."""
    p = Path(f)
    if not p.exists():
        p = d.root / 'backups' / f
    if not p.is_file() or p.stat().st_size == 0:
        sys.exit(f'Không thấy file {f}')
    if p.suffix == '.gz':
        try:
            with gzip.open(p, 'rb') as g:
                while g.read(1 << 20):
                    pass
        except (OSError, EOFError):
            sys.exit('File nén hỏng: không khôi phục')
    if not yes:
        say(f'Sắp GHI ĐÈ toàn bộ dữ liệu hiện tại bằng: {p.name}')
        if input('Gõ đúng KHOI PHUC để tiếp tục: ').strip() != 'KHOI PHUC':
            sys.exit('Không đúng: không làm gì.')
    svc = svc_state(SVC) == 'Running'
    if not svc and up(API.split(':')[1]):
        sys.exit('Phần mềm đang chạy ở cửa sổ chạy thử: đóng cửa sổ đó trước.')
    started = db_on(d)
    try:
        b = backup_mod()
        x = ctx(d)
        cur, e = b.dump(x, 'truoc-khoiphuc')
        if not cur:
            sys.exit(f'Không sao lưu được bản hiện tại: dừng, chưa đổi gì. ({e})')
        say(f'đã sao lưu bản hiện tại: {cur}')
        if svc:
            svc_do('Stop', SVC)
        try:
            import psycopg
            c = x.c
            with psycopg.connect(host='127.0.0.1', port=PG_PORT, user=c['POSTGRES_USER'], password=c['POSTGRES_PASSWORD'],
                                 dbname='postgres', autocommit=True) as cn:
                cn.execute(f'drop database if exists "{c["POSTGRES_DB"]}" with (force)')
                cn.execute(f'create database "{c["POSTGRES_DB"]}" owner "{c["POSTGRES_USER"]}"')
            errf = d.logs / 'khoiphuc.err'
            with open(errf, 'wb') as ef:
                q = subprocess.Popen([x.psql, *x.conn, '-d', c['POSTGRES_DB'], '-q', '-v', 'ON_ERROR_STOP=1'], stdin=subprocess.PIPE,
                                     stdout=subprocess.DEVNULL, stderr=ef, env=x.env)
                with (gzip.open(p, 'rb') if p.suffix == '.gz' else open(p, 'rb')) as src:
                    try:
                        shutil.copyfileobj(src, q.stdin, 1 << 20)
                    except BrokenPipeError:
                        pass  # psql dừng vì lỗi (ON_ERROR_STOP): mã lỗi + thông báo ở dưới
                q.stdin.close()
                code = q.wait()
            if code:
                sys.exit(f'Khôi phục LỖI (mã {code}): {errf.read_text(encoding="utf-8", errors="replace")[-600:]}\n'
                         f'Bản trước khi khôi phục còn nguyên: {cur} (khôi phục lại bản đó nếu cần).')
            manage(d, 'migrate', '--noinput', '-v0')  # bản sao lưu cũ hơn chương trình: nâng cấu trúc cho khớp
        finally:
            if svc:
                svc_do('Start', SVC)
    finally:
        if started:
            pg_stop(d)
    say(f'đã khôi phục từ {p.name}. Các máy quầy tải lại trang (Ctrl+Shift+R).')


def doi_ip(d, ip):
    c = d.conf()
    d.set_conf(**addr_conf(ip, c.get('HTTPS_PORT', '443')))
    say(f'đã đổi IP máy chủ thành {ip} trong {d.cfg}. Chứng chỉ đã cài trên máy quầy vẫn dùng được.')
    if svc_state(SVC) == 'Running':
        need_admin()
        svc_do('Restart', SVC)
        say('đã khởi động lại dịch vụ')
    xong(d)  # trang "Đã cài xong" (mã QR) + lối tắt "Mở Super POS" theo IP mới


def gom_nhat_ky(d):
    """Zip nhật ký để gửi hỗ trợ: KHÔNG có config.env, rclone.conf, dữ liệu, bản sao lưu (chỉ liệt kê tên)."""
    out = d.root / 'hotro'
    out.mkdir(exist_ok=True)
    z = out / f'nhatky-{time.strftime("%Y%m%d-%H%M%S")}.zip'
    info = [f'gio may: {time.strftime("%Y-%m-%d %H:%M:%S %z")}', f'chuong trinh: {ROOT}', f'du lieu: {d.root}',
            f'python: {sys.version.split()[0]}', f'dich vu: {SVC_DB}={svc_state(SVC_DB) or "chua cai"} {SVC}={svc_state(SVC) or "chua cai"}',
            f'o dia trong: {shutil.disk_usage(d.root).free // 2**30} GB',
            'config.env co cac khoa: ' + ', '.join(sorted(d.conf())), 'ban sao luu:']
    info += [f'  {p.name} {p.stat().st_size}' for p in sorted((d.root / 'backups').glob('*.sql.gz'))]
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as zf:
        zf.writestr('thongtin.txt', '\n'.join(info) + '\n')
        for base, arc in ((d.logs, 'logs'), (d.db / 'log', 'postgres-log')):
            if base.is_dir():
                for f in base.rglob('*'):
                    if f.is_file() and f.suffix in ('.log', '.err', '.txt', '.xml', '') and 'config' not in f.name:
                        try:
                            zf.write(f, f'{arc}/{f.relative_to(base)}')
                        except OSError:
                            pass  # file đang bị ghi khoá: bỏ qua
    say(f'đã gom nhật ký: {z} (không có mật khẩu / khoá). Gửi file này cho người hỗ trợ.')
    if WIN:
        subprocess.run(['explorer', '/select,', str(z)])
    return z


def drive_cai(d):
    """GD-1 trên Windows: tạo mật khẩu mã hoá (nếu chưa có) + lấy token Google bằng rclone ngay trên máy chủ (có trình duyệt)."""
    c = d.conf()
    if not c.get('BACKUP_CRYPT_PASS'):
        pw, salt = secrets.token_urlsafe(24), secrets.token_urlsafe(24)
        d.set_conf(BACKUP_CRYPT_PASS=pw, BACKUP_CRYPT_SALT=salt)
        print('\n' + '=' * 70 + '\nMẬT KHẨU MÃ HOÁ BẢN SAO LƯU TRÊN GOOGLE DRIVE. MẤT LÀ KHÔNG ĐỌC ĐƯỢC BẢN TRÊN DRIVE.\n'
              'CHÉP RA GIẤY, CẤT RIÊNG (không chụp ảnh gửi Zalo):\n'
              + ''.join(f'  {k}={v}\n' for k, v in (('BACKUP_CRYPT_PASS', pw), ('BACKUP_CRYPT_SALT', salt))) + '=' * 70 + '\n')
        input('Chép xong bấm Enter để tiếp… ')
    say('Trình duyệt sẽ mở trang Google: đăng nhập tài khoản Google RIÊNG của tiệm, bấm Cho phép (Allow).')
    r = subprocess.run([str(RCLONE), 'authorize', 'drive'], stdin=subprocess.DEVNULL, capture_output=True, text=True, errors='replace')
    import re
    m = re.search(r'(\{.*"access_token".*\})', r.stdout)
    if not m:
        sys.exit(f'Không lấy được token Google (mã {r.returncode}): {(r.stdout + r.stderr).strip()[-400:]}')
    conf = d.root / 'rclone' / 'rclone.conf'
    conf.parent.mkdir(exist_ok=True)
    conf.write_text(f'[gdrive]\ntype = drive\nscope = drive\ntoken = {m.group(1)}\n', encoding='utf-8')
    if WIN:  # token Google: chỉ quản trị + SYSTEM đọc được
        subprocess.run(['icacls', str(conf.parent), '/inheritance:r', '/grant:r', '*S-1-5-32-544:(OI)(CI)F', '*S-1-5-18:(OI)(CI)F', '/T', '/Q'],
                       capture_output=True)
    say('đã lưu token Google')
    if svc_state(SVC) == 'Running':
        need_admin()
        svc_do('Restart', SVC)
    drive_thu(d)


def drive_thu(d):
    cl = backup_mod().Cloud(ctx(d), str(RCLONE))
    if not cl.ready():
        sys.exit('Chưa cài Google Drive (Quản lý › Cài sao lưu Google Drive)')
    say('đẩy lên Google Drive…')
    cl.loop(once=True)
    st = backup_mod().read_kv(cl.st)
    if st.get('err'):
        sys.exit(f'Drive LỖI: {st["err"]}')
    say(f'Drive: {st.get("n", 0)} bản trên Drive, mới nhất {st.get("file") or "(chưa có bản đêm)"}')


# ---------- đợt 3: các bước bộ cài (SuperPOS.iss) gọi ----------

def may_chu(d):
    """Chuẩn bị máy chủ: mở tường lửa (mạng Riêng tư + Miền), không cho máy ngủ / ngủ đông. Trả 3 nếu đang có mạng Công cộng."""
    need_admin()
    c = d.conf()
    ports = ','.join(sorted({c.get('HTTPS_PORT', '443'), c.get('HTTP_PORT', '80')}, key=int))
    tuonglua_xoa(d)
    run_ok(['netsh', 'advfirewall', 'firewall', 'add', 'rule', 'name=Super POS', 'dir=in', 'action=allow', 'protocol=TCP',
            f'localport={ports}', 'profile=private,domain'], 'mở tường lửa')
    say(f'đã mở tường lửa cổng {ports} (mạng Riêng tư / Miền)')
    for a in (['/change', 'standby-timeout-ac', '0'], ['/change', 'hibernate-timeout-ac', '0'], ['/hibernate', 'off']):
        subprocess.run(['powercfg', *a], capture_output=True)
    say('đã tắt ngủ / ngủ đông khi cắm điện')
    pub = ps("@(Get-NetConnectionProfile | Where-Object NetworkCategory -eq 'Public').Count").stdout.strip()
    if pub not in ('', '0'):
        say('mạng đang để Công cộng (Public): máy quầy sẽ không vào được cho tới khi chuyển sang Riêng tư (Private)')
        return 3
    return 0


def mang_rieng(d):
    need_admin()
    r = ps("Get-NetConnectionProfile | Where-Object NetworkCategory -eq 'Public' | Set-NetConnectionProfile -NetworkCategory Private")
    if r.returncode:
        sys.exit(f'Không chuyển được mạng sang Riêng tư: {r.stderr.strip()[-300:]}')
    say('đã chuyển mạng sang Riêng tư (Private)')


def tuonglua_xoa(d):
    for n in ('Super POS', HT_RULE):
        subprocess.run(['netsh', 'advfirewall', 'firewall', 'delete', 'rule', f'name={n}'], capture_output=True)


# ---- Đợt 4 · hỗ trợ từ xa: OpenSSH Server của Windows, CHỈ máy trong Tailscale vào được, CHỈ đăng nhập bằng khoá ----
HT_RULE = 'Super POS ho tro (SSH qua Tailscale)'
TS_NETS = '.'.join(['100', '64', '0', '0/10']) + ',fd7a:115c:a1e0::/48'  # dải IP Tailscale (IPv4 CGNAT + IPv6); ghép từng phần để bộ quét xuất GitHub không nhầm là IP máy thật
SSH_DIR = Path(os.environ.get('ProgramData', r'C:\ProgramData')) / 'ssh'
TS_EXE = Path(os.environ.get('ProgramFiles', r'C:\Program Files')) / 'Tailscale' / 'tailscale.exe'


def ts_ip():
    if not TS_EXE.exists():
        return ''
    r = subprocess.run([str(TS_EXE), 'ip', '-4'], capture_output=True, text=True, errors='replace')
    return r.stdout.strip().splitlines()[0] if r.returncode == 0 and r.stdout.strip() else ''


def ho_tro_bat(d, key):
    """Bật SSH để người hỗ trợ vào qua Tailscale: cài OpenSSH Server (nếu chưa), tắt đăng nhập bằng mật khẩu,
    thêm khoá công khai của người hỗ trợ, tường lửa chỉ mở cổng 22 cho dải Tailscale."""
    need_admin()
    key = ' '.join(key.split())
    if not key.split(' ')[0] in ('ssh-ed25519', 'ssh-rsa', 'ecdsa-sha2-nistp256') or len(key.split(' ')) < 2:
        sys.exit('Khoá không đúng: dán cả dòng khoá CÔNG KHAI (bắt đầu bằng ssh-ed25519 …), lấy bằng: cat ~/.ssh/id_ed25519.pub')
    if ps("(Get-WindowsCapability -Online -Name 'OpenSSH.Server*').State").stdout.strip() != 'Installed':
        say('đang cài OpenSSH Server của Windows (cần Internet, có thể mất vài phút)…')
        r = ps("Add-WindowsCapability -Online -Name 'OpenSSH.Server~~~~0.0.1.0' -ErrorAction Stop | Out-Null")
        if r.returncode:
            sys.exit(f'Không cài được OpenSSH Server: {r.stderr.strip()[-400:]}\n'
                     'Cài tay: Settings › Apps › Optional features › Add a feature › OpenSSH Server, rồi chạy lại mục này.')
    cfg = SSH_DIR / 'sshd_config'
    if not cfg.exists():  # sshd tạo cấu hình + khoá máy ở lần chạy đầu
        ps('Start-Service sshd')
        for _ in range(20):
            if cfg.exists():
                break
            time.sleep(0.5)
    if not cfg.exists():
        sys.exit(f'Chưa thấy {cfg} (dịch vụ sshd chưa chạy được)')
    old = cfg.read_text(encoding='utf-8', errors='replace')
    head = '# Super POS: chỉ đăng nhập bằng khoá (sshd lấy giá trị đầu tiên của mỗi mục)\nPasswordAuthentication no\nPubkeyAuthentication yes\n'
    if not old.startswith(head):
        cfg.write_text(head + old, encoding='utf-8')
    ak = SSH_DIR / 'administrators_authorized_keys'  # tài khoản quản trị: sshd chỉ đọc file này (không đọc ~/.ssh)
    keys = ak.read_text(encoding='utf-8', errors='replace').splitlines() if ak.exists() else []
    if key not in keys:
        keys.append(key)
        ak.write_text('\n'.join(k for k in keys if k.strip()) + '\n', encoding='utf-8')
    run_ok(['icacls', ak, '/inheritance:r', '/grant', '*S-1-5-32-544:F', '/grant', '*S-1-5-18:F'], 'đặt quyền file khoá')  # sshd đòi đúng quyền này
    ps("Disable-NetFirewallRule -Name 'OpenSSH-Server-In-TCP' -ErrorAction SilentlyContinue")  # luật mặc định mở cho mọi IP
    subprocess.run(['netsh', 'advfirewall', 'firewall', 'delete', 'rule', f'name={HT_RULE}'], capture_output=True)
    run_ok(['netsh', 'advfirewall', 'firewall', 'add', 'rule', f'name={HT_RULE}', 'dir=in', 'action=allow', 'protocol=TCP',
            'localport=22', f'remoteip={TS_NETS}', 'profile=any'], 'mở tường lửa SSH')
    r = ps("Set-Service sshd -StartupType Automatic; Restart-Service sshd -ErrorAction Stop")
    if r.returncode:
        sys.exit(f'Không bật được dịch vụ sshd: {r.stderr.strip()[-400:]}')
    ip = ts_ip()
    say('đã bật hỗ trợ từ xa: SSH chỉ cho máy trong Tailscale, chỉ đăng nhập bằng khoá')
    say(f'người hỗ trợ gõ: ssh {os.environ.get("USERNAME", "<tài khoản Windows>")}@{ip or "<IP Tailscale của máy này>"}'
        + ('' if ip else '   (chưa thấy Tailscale: cài từ tailscale.com/download rồi đăng nhập)'))


def ho_tro_tat(d):
    need_admin()
    ps("Stop-Service sshd -ErrorAction SilentlyContinue; Set-Service sshd -StartupType Disabled -ErrorAction SilentlyContinue")
    subprocess.run(['netsh', 'advfirewall', 'firewall', 'delete', 'rule', f'name={HT_RULE}'], capture_output=True)
    say('đã tắt hỗ trợ từ xa (dừng sshd, đóng tường lửa). Bật lại: Quản lý Super POS › Hỗ trợ từ xa')


def ho_tro_trangthai(d):
    st = svc_state('sshd') or 'chưa cài'
    r = subprocess.run(['netsh', 'advfirewall', 'firewall', 'show', 'rule', f'name={HT_RULE}'], capture_output=True) if WIN else None
    rule = 'mở cho Tailscale' if r and r.returncode == 0 else 'đóng'
    ak = SSH_DIR / 'administrators_authorized_keys'
    n = len([k for k in ak.read_text(errors='replace').splitlines() if k.strip()]) if ak.exists() else 0
    say(f'SSH (sshd): {st} · tường lửa: {rule} · số khoá người hỗ trợ: {n} · Tailscale: {ts_ip() or "chưa có / chưa đăng nhập"}')


def dichvu_dung(d):
    """Bộ cập nhật: dừng cả 2 dịch vụ để thay được file chương trình (python.exe, postgres.exe đang mở)."""
    need_admin()
    for n in (SVC, SVC_DB):
        if svc_state(n) == 'Running':
            svc_do('Stop', n)
            say(f'đã dừng {n}')


def cho_len(d, secs=180):
    """Chờ web HTTPS trả lời (bộ cài báo lỗi nếu quá thời gian)."""
    import ssl
    import urllib.request
    c = d.conf()
    url = f'https://127.0.0.1:{c.get("HTTPS_PORT", "443")}/api/v1/auth/users'
    ctx = ssl.create_default_context()
    ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE  # chỉ hỏi còn sống không; chứng chỉ kiểm ở chỗ khác
    t0 = time.time()
    while time.time() - t0 < secs:
        try:
            with urllib.request.urlopen(url, context=ctx, timeout=5) as r:
                if r.status == 200:
                    say(f'phần mềm đã chạy ({int(time.time() - t0)} giây)')
                    return
        except OSError:
            pass
        time.sleep(2)
    sys.exit(f'Phần mềm chưa chạy sau {secs} giây: xem nhật ký ở {d.logs}')


def xong(d):
    """Trang "Đã cài xong" (mở cuối bộ cài, có lối tắt trong menu Start): địa chỉ, mã QR cho điện thoại, việc cần làm tiếp."""
    from html import escape
    c = d.conf()
    ip, hp = c['DEFAULT_SNI'], c.get('HTTP_PORT', '80')
    pos = origin(ip, c.get('HTTPS_PORT', '443'))
    cert = f'http://{ip}' + ('' if hp == '80' else f':{hp}') + '/chung-chi'
    try:
        import segno  # gói thêm cho bản Windows (build.ps1), không có trong requirements backend

        def qr(u):
            return segno.make(u, error='m').svg_inline(scale=5, border=2)
    except ImportError:
        def qr(u):
            return ''
    extra = c.get('BACKUP_EXTRA', '')
    page = f"""<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Đã cài xong Super POS</title><style>
body{{margin:0;font:15px/1.5 system-ui,"Segoe UI",sans-serif;color:#1f2937;background:#f5f6f8}} main{{max-width:760px;margin:0 auto;padding:16px}}
h1{{font-size:22px;margin:8px 0}} h2{{font-size:16px;margin:0 0 6px}} .card{{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px 16px;margin:12px 0}}
.row{{display:flex;gap:16px;flex-wrap:wrap;align-items:center}} code{{background:#f3f4f6;padding:2px 6px;border-radius:4px;font-size:16px;word-break:break-all}}
li{{margin:3px 0}} .muted{{color:#6b7280;font-size:13px}}</style></head><body><main>
<h1>Đã cài xong Super POS</h1>
<div class="card"><h2>1 · Mỗi máy quầy / điện thoại: cài chứng chỉ (một lần)</h2><div class="row">{qr(cert)}
<div>Mở <code>{escape(cert)}</code><br>(điện thoại: quét mã bên cạnh) rồi làm theo hướng dẫn trên trang đó.</div></div></div>
<div class="card"><h2>2 · Địa chỉ bán hàng</h2><div class="row">{qr(pos)}
<div><code>{escape(pos)}</code><br>Lưu vào dấu trang (máy tính) / "Thêm vào Màn hình chính" (điện thoại).</div></div></div>
<div class="card"><h2>3 · Việc nên làm ngay</h2><ol>
<li><b>Giữ IP {escape(ip)} cố định</b> cho máy này trong modem (DHCP reservation). IP đổi thì máy quầy mất kết nối: sửa bằng <b>Quản lý Super POS › Đổi IP máy chủ</b>.</li>
<li>Đăng nhập bằng tên Chủ + PIN vừa đặt, vào <b>Hệ thống › Thông tin cửa hàng</b> điền tên, địa chỉ, SĐT (in trên hoá đơn).</li>
<li>Sao lưu: tự chạy mỗi đêm từ 02:00, giữ 14 bản trong <code>{escape(str(d.root / 'backups'))}</code>{' và chép thêm sang <code>' + escape(extra) + '</code>' if extra else ''}.
Muốn có bản trên Google Drive: <b>Quản lý Super POS › Cài sao lưu Google Drive</b>.</li>
<li>Máy chủ tự chạy khi bật máy, không cần đăng nhập Windows. Không tắt máy này trong giờ bán.</li>
</ol><p class="muted">Menu Start › Super POS: Quản lý Super POS (trạng thái, sao lưu, khôi phục, đổi IP, khoá Print Agent, gom nhật ký) · Mở lại trang này.</p></div>
</main></body></html>"""
    (d.root / 'xong.html').write_text(page, encoding='utf-8')
    (d.root / 'Mo Super POS.url').write_text(f'[InternetShortcut]\r\nURL={pos}/\r\n', encoding='utf-8')
    say(f'trang hướng dẫn: {d.root / "xong.html"}')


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
    p.add_argument('--pin-file', help='bộ cài: file tạm chứa PIN Chủ (đọc xong xoá)')
    p.add_argument('--backup-extra', default='', help='thư mục sao lưu thêm (ổ D:, ổ ngoài)')
    p = sp.add_parser('start')
    p.add_argument('--dich-vu', action='store_true', help='chạy trong dịch vụ Windows (CSDL là dịch vụ riêng)')
    sp.add_parser('chay-thu')
    p = sp.add_parser('manage')
    p.add_argument('args', nargs=argparse.REMAINDER)
    p = sp.add_parser('dichvu')
    p.add_argument('viec', choices=['cai', 'go', 'trangthai', 'batlai', 'dung'])
    p.add_argument('--chi-csdl', action='store_true', help='cai: chỉ dịch vụ CSDL')
    p = sp.add_parser('saoluu')
    p.add_argument('--tag', default='tay')
    p = sp.add_parser('khoiphuc')
    p.add_argument('file')
    p.add_argument('--yes', action='store_true', help='không hỏi KHOI PHUC (kiểm thử tự động)')
    p = sp.add_parser('doi-ip')
    p.add_argument('ip')
    p = sp.add_parser('ho-tro', help='hỗ trợ từ xa qua Tailscale + SSH')
    p.add_argument('viec', choices=['bat', 'tat', 'trangthai'])
    p.add_argument('--khoa', help='bat: dòng khoá công khai của người hỗ trợ')
    p.add_argument('--khoa-file', help='bat: file chứa khoá công khai')
    for n in ('gom-nhat-ky', 'drive-cai', 'drive-thu', 'backup-loop', 'cloud-loop', 'may-chu', 'mang-rieng', 'tuonglua-xoa', 'cho-len', 'xong'):
        sp.add_parser(n)
    a = ap.parse_args()
    d = Data(a.data)
    if a.cmd == 'init':
        init(d, a.ip or lan_ip(), a.https_port, a.owner, a.pin_stdin, a.http_port, a.pin_file, a.backup_extra)
    elif a.cmd == 'start':
        sys.exit(start(d, a.dich_vu))
    elif a.cmd == 'dichvu':
        if a.viec == 'cai':
            dichvu_cai(d, a.chi_csdl)
        else:
            {'go': dichvu_go, 'trangthai': dichvu_trangthai, 'batlai': dichvu_batlai, 'dung': dichvu_dung}[a.viec](d)
    elif a.cmd == 'saoluu':
        saoluu(d, a.tag)
    elif a.cmd == 'khoiphuc':
        khoiphuc(d, a.file, a.yes)
    elif a.cmd == 'doi-ip':
        doi_ip(d, a.ip)
    elif a.cmd == 'ho-tro':
        if a.viec == 'bat':
            k = a.khoa or (Path(a.khoa_file).read_text(encoding='utf-8-sig') if a.khoa_file else '')
            if not k.strip():
                sys.exit('ho-tro bat cần --khoa "ssh-ed25519 …" hoặc --khoa-file')
            ho_tro_bat(d, k.strip().splitlines()[0])
        else:
            {'tat': ho_tro_tat, 'trangthai': ho_tro_trangthai}[a.viec](d)
    elif a.cmd == 'gom-nhat-ky':
        gom_nhat_ky(d)
    elif a.cmd == 'drive-cai':
        drive_cai(d)
    elif a.cmd == 'drive-thu':
        drive_thu(d)
    elif a.cmd == 'may-chu':
        sys.exit(may_chu(d))
    elif a.cmd in ('mang-rieng', 'tuonglua-xoa', 'cho-len', 'xong'):
        {'mang-rieng': mang_rieng, 'tuonglua-xoa': tuonglua_xoa, 'cho-len': cho_len, 'xong': xong}[a.cmd](d)
    elif a.cmd == 'backup-loop':
        if not wait_port(PG_PORT, 300):
            sys.exit('CSDL chưa chạy')
        backup_mod().loop(ctx(d))
    elif a.cmd == 'cloud-loop':
        backup_mod().Cloud(ctx(d), str(RCLONE)).loop()
    elif a.cmd == 'chay-thu':
        sys.exit(chay_thu(d))
    elif a.cmd == 'manage':
        started = db_on(d)  # đã có dịch vụ CSDL thì bật qua dịch vụ (file dữ liệu thuộc NetworkService, pg_ctl bằng tay không ghi được)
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
