"""WIN-1 đợt 3b · Print Agent trên Windows (agent/spos_agent.py dùng chung Python nhúng; Chromium headless shell ở agent/ms-playwright).
Một tiệm chỉ có MỘT Print Agent (máy cắm máy in bill / tem): trên chính máy chủ, hoặc trên một máy quầy ("Chỉ cài Print Agent").

  agent_win.py cai --tu-may-chu [--moi]        máy này là máy chủ: địa chỉ https://localhost…, khoá tự tạo (đã có thì giữ, --moi = tạo lại)
  agent_win.py cai --server 192.168.1.10[:8443] --key-file F
                                                máy quầy: tải chứng chỉ gốc từ máy chủ (lần đầu, trong mạng tiệm), cho máy này tin
                                                chứng chỉ (trình duyệt máy quầy dùng luôn), kiểm HTTPS, ghi agent.env. F đọc xong xoá.
  agent_win.py chay       (lối tắt Startup, pythonw = không cửa sổ) chạy spos_agent.py, chết thì bật lại sau 5 giây; chỉ một bản
  agent_win.py dung       dừng Agent (cập nhật / gỡ / đổi khoá)
  agent_win.py bat        dừng rồi bật lại Agent (không chờ)
  agent_win.py trangthai

Agent chạy trong phiên đăng nhập Windows (không phải dịch vụ) vì máy in Windows gắn với người dùng, và hộp "Mã ghép đôi" (OFF-1) phải
hiện trên màn hình. Dữ liệu: <dữ liệu>/agent/ (agent.env, ca.crt, spos_local.json, agent.log): người dùng thường ghi được.
"""
import argparse
import os
import shutil
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

WIN = os.name == 'nt'
ROOT = Path(__file__).resolve().parent
AGENT = ROOT / 'agent' / 'spos_agent.py'
BROWSERS = ROOT / 'agent' / 'ms-playwright'
DEFAULT_DATA = Path(os.environ.get('ProgramData', r'C:\ProgramData')) / 'SuperPOS' if WIN else Path.home() / '.spos-win'
KEEP = ('SPOS_OUT', 'SPOS_K80_DOTS', 'SPOS_PRINTER_K80', 'SPOS_PRINTER_A4', 'SPOS_PRINTER_TEM', 'SPOS_TEM_SIZE', 'SPOS_LOCAL_PORT')
NW = {'creationflags': subprocess.CREATE_NO_WINDOW} if WIN else {}


def say(*a):
    print('[Print Agent]', *a, flush=True)


def read_env(p):
    d = {}
    if p.exists():
        for ln in p.read_text(encoding='utf-8').splitlines():
            if '=' in ln and not ln.lstrip().startswith('#'):
                k, v = ln.split('=', 1)
                d[k.strip()] = v.strip()
    return d


class Dir:
    def __init__(self, data):
        self.data = Path(data)
        self.p = self.data / 'agent'
        self.env = self.p / 'agent.env'
        self.ca = self.p / 'ca.crt'
        self.log = self.p / 'agent.log'

    def make(self):
        self.p.mkdir(parents=True, exist_ok=True)
        if WIN:  # Agent chạy bằng người dùng thường (không quản trị): cho nhóm Users sửa trong thư mục này
            subprocess.run(['icacls', str(self.p), '/grant', '*S-1-5-32-545:(OI)(CI)M', '/Q'], capture_output=True)

    def write(self, server, key, ca):
        old = read_env(self.env)
        v = {'SPOS_SERVER': server, 'SPOS_AGENT_KEY': key, 'SPOS_CA': str(ca), 'SPOS_LOCAL_FILE': str(self.p / 'spos_local.json')}
        v.update({k: old[k] for k in KEEP if k in old})  # tên máy in / máy in ảo đã đặt tay: giữ
        self.env.write_text('# Print Agent (agent_win.py cai ghi). Thêm tay được: ' + ' '.join(KEEP) + '\n'
                            + ''.join(f'{k}={x}\n' for k, x in v.items()), encoding='utf-8')


def host_port(s):
    """'https://192.168.1.10:8443/#/' · '192.168.1.10' → '192.168.1.10:8443' · '192.168.1.10'"""
    s = s.strip()
    for p in ('https://', 'http://'):
        if s.lower().startswith(p):
            s = s[len(p):]
    s = s.split('/')[0].split('#')[0].strip()
    if not s or ' ' in s or s.count(':') > 1:
        sys.exit(f'Địa chỉ máy chủ không đúng dạng: "{s}" (VD 192.168.1.10 hoặc 192.168.1.10:8443)')
    return s


def fetch(url, ctx, n=0):
    with urllib.request.urlopen(url, context=ctx, timeout=10) as r:
        return r.read(n) if n else r.read()


def cai_xa(a, server, key_file):
    """Máy quầy: chứng chỉ gốc lấy qua HTTPS không kiểm (lần đầu, trong mạng tiệm), rồi kiểm lại HTTPS bằng chính chứng chỉ đó."""
    try:  # file khoá tạm: đọc rồi xoá ngay, kể cả khi lỗi
        key = Path(key_file).read_text(encoding='utf-8-sig').strip()
    finally:
        Path(key_file).unlink(missing_ok=True)
    hp = host_port(server)
    base = 'https://' + hp
    if len(key) < 20 or any(c.isspace() for c in key):
        sys.exit('Khoá Print Agent không đúng (dán đủ cả dòng khoá, lấy ở máy chủ: Quản lý Super POS › Tạo khoá Print Agent mới).')
    try:
        raw = fetch(base + '/chung-chi-tiem.crt', ssl._create_unverified_context())
    except (urllib.error.URLError, OSError) as e:
        sys.exit(f'Không vào được máy chủ {base} ({e}). Kiểm: đúng địa chỉ (trang "Đã cài xong" trên máy chủ), máy chủ đang chạy, '
                 'cùng mạng cửa hàng, tường lửa máy chủ đã mở.')
    if b'-----BEGIN CERTIFICATE-----' not in raw:
        sys.exit(f'{base} không trả chứng chỉ cửa hàng: dùng ĐÚNG IP in trên trang "Đã cài xong" của máy chủ '
                 '(máy chủ chỉ trả lời IP đó), hoặc đây không phải máy chủ Super POS.')
    a.make()
    a.ca.write_bytes(raw)  # đúng từng byte như máy chủ (write_text trên Windows đổi \n thành \r\n)
    try:
        fetch(base + '/api/v1/auth/users', ssl.create_default_context(cafile=str(a.ca)), 1)
    except ssl.SSLError as e:
        sys.exit(f'Chứng chỉ máy chủ không khớp địa chỉ "{hp}" ({e}). Dùng đúng IP in trên trang "Đã cài xong" của máy chủ.')
    except (urllib.error.URLError, OSError) as e:
        if isinstance(getattr(e, 'reason', None), ssl.SSLError):
            sys.exit(f'Chứng chỉ máy chủ không khớp địa chỉ "{hp}" ({e.reason}). Dùng đúng IP in trên trang "Đã cài xong" của máy chủ.')
        if not isinstance(e, urllib.error.HTTPError):
            sys.exit(f'Không vào được {base}/api ({e}).')
    if WIN:  # trình duyệt trên máy quầy này cũng tin HTTPS của tiệm (không cần làm tay trang /chung-chi)
        r = subprocess.run(['certutil', '-f', '-addstore', 'Root', str(a.ca)], capture_output=True)
        say('máy này đã tin chứng chỉ HTTPS của cửa hàng' if r.returncode == 0 else 'chưa cài được chứng chỉ vào Windows (cần quyền quản trị)')
    a.write(base, key, a.ca)
    (a.p / 'Mo Super POS.url').write_text(f'[InternetShortcut]\nURL={base}/\n', encoding='ascii')
    say(f'đã đặt máy chủ {base}')


def cai_may_chu(a, moi):
    import spos_win as W  # cùng thư mục
    d = W.Data(a.data)
    c = d.conf()
    crt = d.root_crt()
    for _ in range(60):  # Caddy tạo chứng chỉ gốc lúc chạy lần đầu
        if crt.exists():
            break
        time.sleep(1)
    else:
        sys.exit(f'Chưa có chứng chỉ gốc {crt}: phần mềm đã chạy chưa? (Quản lý Super POS › Trạng thái)')
    a.make()
    shutil.copyfile(crt, a.ca)
    key = '' if moi else read_env(a.env).get('SPOS_AGENT_KEY', '')
    if not key:
        started = W.db_on(d)
        try:
            r = subprocess.run([sys.executable, 'manage.py', 'agentkey'], cwd=W.APP / 'backend', env=d.env(), capture_output=True, text=True)
        finally:
            if started:
                W.pg_stop(d)
        lines = r.stdout.strip().splitlines()
        if r.returncode != 0 or not lines:
            sys.exit(f'Tạo khoá Print Agent lỗi (mã {r.returncode}): {(r.stdout + r.stderr).strip()[-400:]}')
        key = lines[-1].strip()
        say('đã tạo khoá Print Agent mới (Agent khác đang dùng khoá cũ sẽ ngừng in)')
    a.write(W.origin('localhost', c.get('HTTPS_PORT', '443')), key, a.ca)
    say('Print Agent trên máy chủ: đã đặt')


def procs():
    """Tiến trình Agent của BẢN CÀI NÀY: vòng chạy (agent_win.py chay), spos_agent.py, Chromium trong agent/ms-playwright."""
    if not WIN:
        return []
    root = str(ROOT).replace("'", "''")
    q = (f"Get-CimInstance Win32_Process | Where-Object {{ $_.ExecutablePath -and $_.ExecutablePath.StartsWith('{root}', "
         "[StringComparison]::OrdinalIgnoreCase) -and ($_.CommandLine -match 'agent_win\\.py.*\\schay\\s*$|spos_agent\\.py' -or "
         f"$_.ExecutablePath.StartsWith('{root}\\agent\\', [StringComparison]::OrdinalIgnoreCase)) }} | "
         "ForEach-Object { \"$($_.ProcessId) $($_.Name)\" }")
    r = subprocess.run(['powershell', '-NoProfile', '-Command', q], capture_output=True, text=True, errors='replace', **NW)
    me = os.getpid()
    return [ln.split(' ', 1) for ln in r.stdout.split('\n') if ln.strip() and ln.split(' ', 1)[0].isdigit() and int(ln.split(' ', 1)[0]) != me]


def dung(_a=None):
    ps = procs()  # thứ tự tạo: vòng chạy trước (không cho nó bật lại Agent), rồi Agent + Chromium; /T gỡ cả cây con
    for pid, _ in ps:
        subprocess.run(['taskkill', '/F', '/T', '/PID', pid], capture_output=True, **NW)
    say(f'đã dừng {len(ps)} tiến trình' if ps else 'Agent không chạy')


def bat(a):
    dung()
    exe = Path(sys.executable)
    pyw = exe.with_name('pythonw.exe') if WIN else exe
    subprocess.Popen([str(pyw if pyw.exists() else exe), str(Path(__file__).resolve()), '--data', str(a.data), 'chay'],
                     cwd=str(ROOT), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                     close_fds=True, **({'creationflags': subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP} if WIN else {}))
    say('đã bật Print Agent')


def note(a, *m):
    with open(a.log, 'a', encoding='utf-8') as f:
        f.write(time.strftime('[%Y-%m-%d %H:%M:%S] ') + ' '.join(map(str, m)) + '\n')


def chay(a):
    a.p.mkdir(parents=True, exist_ok=True)
    lock = open(a.p / 'chay.lock', 'a+')
    try:
        if WIN:
            import msvcrt
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        return  # đã có một bản đang chạy (lối tắt Startup + bấm tay)
    while True:
        if a.log.exists() and a.log.stat().st_size > 5_000_000:
            a.log.replace(a.log.with_suffix('.log.1'))
        conf = read_env(a.env)
        if not conf.get('SPOS_AGENT_KEY'):
            note(a, 'chưa đặt máy chủ + khoá: Quản lý Super POS › Print Agent trên máy này')
            time.sleep(30)
            continue
        e = dict(os.environ)
        e.update(conf, PLAYWRIGHT_BROWSERS_PATH=str(BROWSERS), PYTHONUTF8='1', PYTHONIOENCODING='utf-8')
        note(a, 'bật Agent →', conf.get('SPOS_SERVER'))
        with open(a.log, 'a', encoding='utf-8') as f:
            r = subprocess.run([sys.executable, str(AGENT)], cwd=str(a.p), env=e, stdin=subprocess.DEVNULL, stdout=f,
                               stderr=subprocess.STDOUT, **NW)
        note(a, f'Agent dừng (mã {r.returncode}), bật lại sau 5 giây')
        time.sleep(5)


def trangthai(a):
    c = read_env(a.env)
    say('máy chủ:', c.get('SPOS_SERVER') or '(chưa đặt)', '· khoá:', 'có' if c.get('SPOS_AGENT_KEY') else 'chưa có',
        '· máy in ảo: ' + c['SPOS_OUT'] if c.get('SPOS_OUT') else '')
    ps = procs()
    say('đang chạy:', ', '.join(n for _, n in ps) if ps else 'KHÔNG')
    if a.log.exists():
        say('cuối', a.log)
        print('\n'.join(a.log.read_text(encoding='utf-8', errors='replace').splitlines()[-8:]))


def main():
    ap = argparse.ArgumentParser(prog='agent_win')
    ap.add_argument('--data', default=str(DEFAULT_DATA))
    sp = ap.add_subparsers(dest='cmd', required=True)
    p = sp.add_parser('cai')
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument('--tu-may-chu', action='store_true')
    g.add_argument('--server')
    p.add_argument('--key-file')
    p.add_argument('--moi', action='store_true', help='--tu-may-chu: tạo khoá mới dù đã có')
    for n in ('chay', 'dung', 'bat', 'trangthai'):
        sp.add_parser(n)
    o = ap.parse_args()
    a = Dir(o.data)
    if o.cmd == 'cai':
        if o.tu_may_chu:
            cai_may_chu(a, o.moi)
        else:
            if not o.key_file:
                sys.exit('--server cần --key-file')
            cai_xa(a, o.server, o.key_file)
    else:
        {'chay': chay, 'dung': dung, 'bat': bat, 'trangthai': trangthai}[o.cmd](a)


if __name__ == '__main__':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    except (AttributeError, ValueError):
        pass
    main()
