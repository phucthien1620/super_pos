"""Super POS · Print Agent (bước 8 · L1–L7) — chạy trên MÁY CHÍNH (Windows) có cắm máy in.

Mỗi ~1 giây hỏi máy chủ lệnh in kế (không mở cổng trên máy chính), dựng phiếu bằng Chromium không giao diện (đúng mẫu đã duyệt,
tiếng Việt đủ dấu), in ra máy in Windows theo tên Chủ chọn ở Hệ thống › Mẫu in, báo xong / lỗi về máy chủ.
  · k80 (bill, ZY307): gửi thẳng ESC/POS dạng ảnh + cắt giấy (không phụ thuộc khổ giấy cài trong driver)
  · a4 (A5 / A4) và tem: in qua driver Windows, đúng kích thước thật theo DPI máy in

Biến môi trường (khoá KHÔNG ghi vào file):
  SPOS_SERVER     địa chỉ máy chủ, VD https://192.168.1.10 (mặc định https://localhost)
  SPOS_AGENT_KEY  khoá do Chủ tạo: python manage.py agentkey
  SPOS_CA         (tuỳ chọn) file chứng chỉ gốc Caddy nếu Windows chưa tin chứng chỉ nội bộ
  SPOS_OUT        (tuỳ chọn) MÁY IN ẢO: lưu ảnh từng trang + lệnh ESC/POS vào thư mục này thay vì in (thử khi chưa cắm máy in)
  SPOS_K80_DOTS   số chấm ngang giấy K80 (mặc định 576 = 72 mm × 203 dpi)
  SPOS_PRINTER_K80 / _A4 / _TEM  (tuỳ chọn) tên máy in Windows dùng khi Mẫu in chưa chọn máy in cho loại đó
  SPOS_LOCAL_PORT (tuỳ chọn) cổng in tại chỗ cho lúc MẤT MÁY CHỦ (mặc định 17180, chỉ nghe 127.0.0.1)
  SPOS_LOCAL_FILE (tuỳ chọn) chỗ lưu spos_local.json (mặc định cạnh file này)

OFF-1 Đợt 3 · in khi mất máy chủ: trang POS trên CHÍNH máy này gửi lệnh thẳng tới http://127.0.0.1:17180 (không qua máy chủ).
Chỉ nhận trang đã GHÉP ĐÔI: Hệ thống › Bán khi mất kết nối › Ghép → cửa sổ này hiện 6 số → gõ vào trang. File spos_local.json cạnh
file này giữ băm khoá ghép đôi + máy in theo loại (nhớ từ lệnh in máy chủ gửi), không giữ khoá Agent.
"""
import hashlib
import io
import json
import queue
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
import ssl
import socket
import sys
import time
import urllib.error
import urllib.request

from PIL import Image
from playwright.sync_api import sync_playwright

SERVER = os.environ.get('SPOS_SERVER', 'https://localhost').rstrip('/')
KEY = os.environ.get('SPOS_AGENT_KEY', '')
OUT = os.environ.get('SPOS_OUT', '')
K80_DOTS = int(os.environ.get('SPOS_K80_DOTS', '576'))
CA = os.environ.get('SPOS_CA') or None
if CA and not os.path.isfile(CA):  # báo rõ thay vì FileNotFoundError khó hiểu
    sys.exit(f'Khong thay file chung chi SPOS_CA = {CA} · chep ca-tiem.crt vao dung cho (duoi .crt, khong phai .crt.txt) roi setx SPOS_CA lai, mo cmd moi')
CTX = ssl.create_default_context(cafile=CA)
WIN = sys.platform == 'win32' and not OUT
OUT_DPI = {'a4': 200, 'tem': 203}  # máy in ảo


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def popup(text):
    """Hộp thông báo nổi trên cùng (Windows): chay-agent.bat đẩy nhật ký vào agent.log nên cửa sổ đen không hiện gì."""
    if os.name != 'nt':
        return
    import ctypes
    threading.Thread(target=lambda: ctypes.windll.user32.MessageBoxW(0, text, 'Super POS Print Agent', 0x40 | 0x1000 | 0x40000), daemon=True).start()


# ---------- OFF-1 Đợt 3: cổng in tại chỗ ----------
LPORT = int(os.environ.get('SPOS_LOCAL_PORT', '17180'))
LFILE = os.environ.get('SPOS_LOCAL_FILE') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spos_local.json')
LQ = queue.Queue()  # lệnh in từ trang (in ở luồng chính: Chromium không dùng chung giữa các luồng)
_lk = threading.Lock()
_pair = {'code': '', 'until': 0.0, 'tries': 0}


def _h(k):
    return hashlib.sha256(k.encode()).hexdigest()


def lget():
    try:
        with open(LFILE, encoding='utf-8') as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def lput(d):
    with _lk:
        tmp = LFILE + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(d, f, ensure_ascii=False)
        os.replace(tmp, LFILE)


def remember(m):
    """máy in theo loại (Mẫu in › Máy in) máy chủ gửi kèm lệnh in → dùng lại khi mất máy chủ"""
    m = {k: str(v) for k, v in (m or {}).items() if k in ('k80', 'a4', 'tem') and v}
    d = lget()
    if m and d.get('map') != {**d.get('map', {}), **m}:
        d['map'] = {**d.get('map', {}), **m}
        lput(d)


def paired(key, origin):
    return bool(key) and any(x.get('h') == _h(key) and x.get('o') == origin for x in lget().get('keys', []))


class Local(BaseHTTPRequestHandler):
    def log_message(self, *a):  # không ghi nhật ký từng yêu cầu (có khoá trong tiêu đề)
        pass

    def _out(self, code, body=None):
        o = self.headers.get('Origin') or ''
        self.send_response(code)
        if o:
            self.send_header('Access-Control-Allow-Origin', o)
            self.send_header('Vary', 'Origin')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST')
            self.send_header('Access-Control-Allow-Headers', 'content-type, x-pair')
            self.send_header('Access-Control-Allow-Private-Network', 'true')
            self.send_header('Access-Control-Max-Age', '600')
        b = json.dumps(body or {}, ensure_ascii=False).encode()
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_OPTIONS(self):
        self._out(204)

    def do_GET(self):
        if self.path != '/ping':
            return self._out(404, {'err': 'Không có'})
        o = self.headers.get('Origin') or ''
        self._out(200, {'ok': True, 'v': 1, 'host': socket.gethostname(), 'paired': paired(self.headers.get('x-pair', ''), o),
                        'map': lget().get('map', {}), 'printers': printers()})

    def do_POST(self):
        o, key = self.headers.get('Origin') or '', self.headers.get('x-pair', '')
        try:
            n = int(self.headers.get('Content-Length') or 0)
            if n > 8_000_000:
                return self._out(413, {'err': 'Lệnh in quá lớn'})
            d = json.loads(self.rfile.read(n) or b'{}')
        except (ValueError, OSError):
            return self._out(400, {'err': 'Lệnh không đọc được'})
        if not o:
            return self._out(403, {'err': 'Thiếu địa chỉ trang'})
        if self.path == '/pair/start':
            if time.time() < _pair.get('next', 0):  # mỗi 10 giây một mã: trang lạ không dò được 6 số
                return self._out(429, {'err': 'Vừa lấy mã, chờ 10 giây rồi bấm lại'})
            _pair['next'] = time.time() + 10
            _pair.update(code=f'{secrets.randbelow(10 ** 6):06d}', until=time.time() + 120, tries=0)
            log('=' * 40)
            log(f'MA GHEP DOI: {_pair["code"][:3]} {_pair["code"][3:]}  (trang {o}, het han sau 2 phut)')
            log('=' * 40)
            popup(f'Mã ghép đôi: {_pair["code"][:3]} {_pair["code"][3:]}\n\nGõ 6 số này vào trang Super POS (Máy in trên máy này).\nHết hạn sau 2 phút.')
            return self._out(200, {'ok': True})
        if self.path == '/pair':
            c = str(d.get('code') or '').replace(' ', '')
            if not _pair['code'] or time.time() > _pair['until'] or _pair['tries'] >= 5:
                _pair['code'] = ''
                return self._out(403, {'err': 'Mã hết hạn: bấm Ghép lại để lấy mã mới'})
            _pair['tries'] += 1
            if not secrets.compare_digest(c, _pair['code']):
                return self._out(403, {'err': f'Mã không đúng · còn {5 - _pair["tries"]} lần'})
            _pair['code'] = ''
            k = secrets.token_urlsafe(24)
            dd = lget()
            dd['keys'] = ([x for x in dd.get('keys', []) if x.get('o') != o] + [{'h': _h(k), 'o': o, 'at': int(time.time())}])[-10:]
            lput(dd)
            log('Da ghep doi voi trang', o)
            return self._out(200, {'ok': True, 'key': k, 'host': socket.gethostname()})
        if not paired(key, o):
            return self._out(403, {'err': 'Máy này chưa ghép đôi với Print Agent'})
        if self.path == '/unpair':
            dd = lget()
            dd['keys'] = [x for x in dd.get('keys', []) if x.get('h') != _h(key)]
            lput(dd)
            return self._out(200, {'ok': True})
        if self.path != '/print':
            return self._out(404, {'err': 'Không có'})
        dev, html = d.get('dev'), str(d.get('html') or '')
        if dev not in ('k80', 'a4', 'tem') or not html:
            return self._out(400, {'err': 'Lệnh in thiếu loại giấy / nội dung'})
        j = {'id': 'L' + str(int(time.time() * 1000)), 'dev': dev, 'printer': lget().get('map', {}).get(dev, ''), 'title': str(d.get('title') or 'Phiếu')[:120],
             'html': html, 'copies': max(1, min(5, int(d.get('copies') or 1))), 'done': threading.Event(), 'err': ''}
        LQ.put(j)
        if not j['done'].wait(120):
            return self._out(504, {'err': 'Máy in chưa xong sau 2 phút'})
        self._out(200, {'ok': not j['err'], 'err': j['err']})


def serve():
    try:
        srv = ThreadingHTTPServer(('127.0.0.1', LPORT), Local)
    except OSError as e:
        log('Khong mo duoc cong in tai cho', LPORT, e)
        return
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    log('In khi mat may chu: cong 127.0.0.1:%d' % LPORT)


def idle(sec, browser):
    """chờ tới sec giây; trong lúc đó có lệnh in từ trang thì in ngay"""
    try:
        j = LQ.get(timeout=sec)
    except queue.Empty:
        return
    log('In tai cho', j['title'], '→', j['printer'] or j['dev'])
    try:
        run(browser, j)
    except Exception as e:  # noqa: BLE001 — báo về trang
        log('Loi', j['title'], e)
        j['err'] = str(e)[:200]
    j['done'].set()


def call(path, body):
    rq = urllib.request.Request(SERVER + '/api/v1/' + path, data=json.dumps(body).encode(), method='POST',
                                headers={'Authorization': 'Agent ' + KEY, 'Content-Type': 'application/json'})
    with urllib.request.urlopen(rq, timeout=15, context=CTX) as r:
        return json.loads(r.read() or b'null') if r.status == 200 else None


def printers():
    if not WIN:
        return ['Máy in ảo (SPOS_OUT)'] if OUT else []
    import win32print
    return [p[2] for p in win32print.EnumPrinters(win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS)]


# ---------- dựng ảnh ----------
def render(browser, html, width_dots=None, dpi=None):
    """Ảnh từng trang: phần tử [data-page] (tem: mỗi tem / hàng tem một trang) hoặc cả phiếu .prt.
    width_dots: co giãn cho vừa đúng số chấm ngang (K80); dpi: giữ kích thước thật (A5 / A4 / tem)."""
    pg = browser.new_page()
    pg.set_content(html, wait_until='load')
    els = pg.query_selector_all('[data-page]') or pg.query_selector_all('.prt')
    w = els[0].bounding_box()['width'] if els else 1
    pg.close()
    scale = width_dots / w if width_dots else dpi / 96
    ctx = browser.new_context(device_scale_factor=scale)
    pg = ctx.new_page()
    pg.set_content(html, wait_until='load')
    imgs = [Image.open(io.BytesIO(e.screenshot())).convert('L') for e in (pg.query_selector_all('[data-page]') or pg.query_selector_all('.prt'))]
    ctx.close()
    if not imgs:  # phiếu dựng sai (thiếu [data-page] / .prt): báo lỗi về máy quầy thay vì im lặng "đã in"
        raise RuntimeError('Phiếu không có trang để in (thiếu data-page)')
    return imgs


def escpos(img):
    """Ảnh → lệnh ESC/POS (GS v 0 theo dải 240 dòng) + đẩy giấy + cắt."""
    w = (img.width + 7) // 8 * 8
    bw = Image.new('L', (w, img.height), 255)
    bw.paste(img, (0, 0))
    bw = bw.point(lambda v: 0 if v < 160 else 255, '1')  # ngưỡng: chữ xám nhạt vẫn ra mực
    out = bytearray(b'\x1b@')
    for top in range(0, bw.height, 240):
        band = bw.crop((0, top, w, min(bw.height, top + 240)))
        data = bytes(255 - b for b in band.tobytes())  # PIL '1': 1 = trắng; ESC/POS: 1 = chấm đen
        out += b'\x1dv0\x00' + bytes([w // 8 % 256, w // 8 // 256, band.height % 256, band.height // 256]) + data
    return bytes(out + b'\x1bd\x04\x1dVB\x00')


# ---------- hàng in Windows ----------
# 2026-12-20 (tiệm báo: gửi lệnh mà giấy không ra, máy quầy vẫn thấy "đã in"): đưa lệnh vào hàng in Windows luôn thành công kể cả khi máy in tắt.
# Chờ lệnh rời hàng in mới coi là in xong. Lệnh đã rời hàng in mà máy in nuốt mất (máy in không báo lại) thì không biết được.
WAIT = 20        # giây chờ một bản
BAD = [(0x20, 'mất kết nối / tắt máy'), (0x40, 'hết giấy'), (0x400, 'cần người xử lý'), (0x01, 'đang tạm dừng'), (0x202, 'báo lỗi')]  # JOB_STATUS_*
PBAD = [(0x80 | 0x1000, 'mất kết nối / tắt máy'), (0x10, 'hết giấy'), (0x08, 'kẹt giấy'), (0x400000, 'đang mở nắp'), (0x01, 'đang tạm dừng'), (0x100002, 'báo lỗi')]  # PRINTER_STATUS_*


def queued(name):
    """Các lệnh đang trong hàng in Windows của máy in: {số: lệnh}; không đọc được = None (in như cũ, không kiểm)."""
    import win32print
    try:
        h = win32print.OpenPrinter(name)
        try:
            return {j['JobId']: j for j in win32print.EnumJobs(h, 0, 999, 1)}
        finally:
            win32print.ClosePrinter(h)
    except Exception as e:  # noqa: BLE001
        log('Không đọc được hàng in', name, e)
        return None


def why(name, st):
    """Lý do kẹt: trạng thái lệnh, rồi trạng thái máy in."""
    import win32print
    t = next((x for b, x in BAD if st & b), '')
    if not t:
        try:
            h = win32print.OpenPrinter(name)
            try:
                p = win32print.GetPrinter(h, 2)
            finally:
                win32print.ClosePrinter(h)
            t = 'đang đặt ngoại tuyến (Use Printer Offline)' if p['Attributes'] & 0x400 else next((x for b, x in PBAD if p['Status'] & b), '')
        except Exception:  # noqa: BLE001
            pass
    return t or 'không nhận lệnh'


def settle(name, title, before, copies=1, slow=False):
    """Chờ lệnh vừa gửi rời hàng in; kẹt → gỡ lệnh (In lại không ra hai tờ) rồi báo lỗi.
    slow (A4 / tem qua driver): quá giờ mà Windows ghi đang in, không lỗi → coi như đang in."""
    if before is None:
        return
    t0 = time.monotonic()
    while True:
        q = queued(name)
        mine = [j for k, j in (q or {}).items() if k not in before and j['pDocument'] == title and not j['Status'] & 0x1180]  # bỏ qua: đã in / đang xoá / hoàn tất
        if not mine:
            return
        st, wait_s = mine[0]['Status'], time.monotonic() - t0
        if wait_s > WAIT * copies or (wait_s > 6 and any(st & b for b, _ in BAD)):  # lỗi thoáng qua (vừa bật máy in) cho 6 giây
            break
        time.sleep(0.4)
    if slow and st & 0x10 and not any(st & b for b, _ in BAD):
        return
    import win32print
    t, old = why(name, st), len([k for k in q if k in before])
    try:
        h = win32print.OpenPrinter(name)
        try:
            for j in mine:
                win32print.SetJob(h, j['JobId'], 0, None, 5)  # JOB_CONTROL_DELETE
        finally:
            win32print.ClosePrinter(h)
    except Exception as e:  # noqa: BLE001
        log('Không gỡ được lệnh kẹt', e)
        t += ' · lệnh còn trong hàng in Windows, xoá tay trước khi in lại'
    raise RuntimeError(f'Máy in {name}: {t}' + (f' · Windows còn {old} lệnh cũ bị kẹt' if old else ''))


# ---------- in ----------
def print_k80(name, imgs, copies, title):
    raw = b''.join(escpos(i) for i in imgs) * copies
    if not WIN:
        return raw
    import win32print
    before = queued(name)
    h = win32print.OpenPrinter(name)
    try:
        win32print.StartDocPrinter(h, 1, (title, None, 'RAW'))
        win32print.StartPagePrinter(h)
        win32print.WritePrinter(h, raw)
        win32print.EndPagePrinter(h)
        win32print.EndDocPrinter(h)
    finally:
        win32print.ClosePrinter(h)
    settle(name, title, before, copies)
    return raw


def _tem_dc(name, wmm, hmm):
    """Người dùng 2026-11-24 (tem 35×22 in 1 tem bỏ trống 3 tem): driver máy in tem để khổ giấy mặc định cao hơn tem → máy đẩy giấy hết khổ đó.
    Đặt khổ giấy riêng cho lệnh in (DEVMODE DMPAPER_USER, đơn vị 0,1 mm) đúng bằng ảnh tem. Driver không nhận thì dùng khổ cài sẵn như cũ."""
    import win32con
    import win32gui
    import win32print
    import win32ui
    h = win32print.OpenPrinter(name)
    try:
        dm = win32print.GetPrinter(h, 2)['pDevMode']
    finally:
        win32print.ClosePrinter(h)
    dm.PaperSize = 256  # DMPAPER_USER
    dm.PaperWidth, dm.PaperLength = int(round(wmm * 10)), int(round(hmm * 10))
    dm.Fields |= win32con.DM_PAPERSIZE | win32con.DM_PAPERWIDTH | win32con.DM_PAPERLENGTH
    return win32ui.CreateDCFromHandle(win32gui.CreateDC('WINSPOOL', name, dm))


def print_gdi(name, browser, html, copies, title, dev):
    """A5 / A4 / tem qua driver: kích thước thật theo DPI máy in; phiếu dài hơn một trang thì cắt nhiều trang."""
    if not WIN:
        return render(browser, html, dpi=OUT_DPI[dev])
    import win32ui
    from PIL import ImageWin
    before = queued(name)
    dc = win32ui.CreateDC()
    dc.CreatePrinterDC(name)
    try:
        dpi, pw, ph = dc.GetDeviceCaps(88), dc.GetDeviceCaps(8), dc.GetDeviceCaps(10)  # LOGPIXELSX, HORZRES, VERTRES
        # [data-page] = trang / tem đo theo mép giấy (tem kệ A4 TKA-1): bỏ phần lề cứng máy in (PHYSICALOFFSETX/Y) để ô đúng chỗ trên giấy,
        # không thì cả trang dịch phải / xuống ~6 mm và mất mép phải. Phiếu .prt tự có lề: giữ như cũ.
        # Máy in tem cuộn (dev 'tem'): giữ như trước HH-T1 (không trừ lề cứng) — người dùng 2026-11-24: tem 35×22 in 1 tem bỏ trống 3 tem.
        ox, oy = (dc.GetDeviceCaps(112), dc.GetDeviceCaps(113)) if 'data-page' in html and dev != 'tem' else (0, 0)
        bot = max(0, dc.GetDeviceCaps(111) - ph - oy) if oy else 0  # lề cứng dưới: không đẩy thêm trang trắng
        imgs = render(browser, html, dpi=dpi)
        tol = 0
        if dev == 'tem':
            wmm, hmm = imgs[0].width / dpi * 25.4, imgs[0].height / dpi * 25.4
            info = f'driver {pw / dpi * 25.4:.1f}×{ph / dpi * 25.4:.1f} mm'
            if os.environ.get('SPOS_TEM_SIZE', '1') != '0':  # SPOS_TEM_SIZE=0: tắt đặt khổ tự động (dùng khổ cài trong driver)
                try:
                    dc2 = _tem_dc(name, wmm, hmm)
                    dc.DeleteDC()
                    dc = dc2
                    pw, ph = dc.GetDeviceCaps(8), dc.GetDeviceCaps(10)
                    info += f' → đặt {wmm:.1f}×{hmm:.1f} mm ({pw / dpi * 25.4:.1f}×{ph / dpi * 25.4:.1f})'
                except Exception as e:  # noqa: BLE001 — driver không nhận khổ riêng: in như cũ, ghi lại để biết
                    info += f' (không đặt được khổ riêng: {e})'
            tol = int(dpi / 25.4 * 1.5)  # ảnh dài hơn khổ ≤ 1,5 mm (làm tròn) thì không đẩy thêm một trang (= một tem trắng)
            log(f'tem {name}: {info}, ảnh {wmm:.1f}×{hmm:.1f} mm, {len(imgs)} tem × {copies}')
        dc.StartDoc(title)
        for _ in range(copies):
            for img in imgs:
                for top in range(oy, max(oy + 1, img.height - bot - tol), ph):
                    part = img.crop((ox, top, min(img.width, ox + pw), min(img.height, top + ph)))
                    dc.StartPage()
                    ImageWin.Dib(part).draw(dc.GetHandleOutput(), (0, 0, part.width, part.height))
                    dc.EndPage()
        dc.EndDoc()
    finally:
        dc.DeleteDC()
    settle(name, title, before, copies, slow=True)
    return imgs


def run(browser, j):
    j['printer'] = j['printer'] or os.environ.get('SPOS_PRINTER_' + j['dev'].upper(), '')
    if not j['printer'] and WIN:
        raise RuntimeError(f'Chưa chọn máy in cho loại "{j["dev"]}" (Hệ thống › Mẫu in › Máy in)' + (': có máy chủ thì in một phiếu loại này trước' if str(j['id']).startswith('L') else ''))
    if j['dev'] == 'k80':
        imgs = render(browser, j['html'], width_dots=K80_DOTS)
        raw = print_k80(j['printer'], imgs, j['copies'], j['title'])
    else:
        imgs, raw = print_gdi(j['printer'], browser, j['html'], j['copies'], j['title'], j['dev']), None
    if OUT:  # máy in ảo: lưu để xem / kiểm
        for k, img in enumerate(imgs):
            img.save(os.path.join(OUT, f'{j["id"]}-{j["dev"]}-{k + 1}.png'))
        if raw:
            open(os.path.join(OUT, f'{j["id"]}-k80.bin'), 'wb').write(raw)


def main():
    if not KEY:
        sys.exit('Thiếu SPOS_AGENT_KEY (Chủ tạo: python manage.py agentkey)')
    log('Print Agent →', SERVER, '· máy in ảo: ' + OUT if OUT else '')
    with sync_playwright() as p:
        browser = p.chromium.launch()
        serve()
        last, ps = 0.0, printers()
        while True:
            try:
                body = {}
                if time.time() - last > 30:  # danh sách máy in Windows: gửi lúc đầu + mỗi 30 giây
                    ps, last = printers(), time.time()
                    body['printers'], body['host'] = ps, socket.gethostname()
                while not LQ.empty():  # lệnh từ trang trên máy này trước
                    idle(0, browser)
                j = call('print/agent/next', body)
                if not j:
                    idle(1, browser)
                    continue
                remember(j.get('map') or {j['dev']: j['printer']})
                log('In', j['id'], j['title'], '→', j['printer'] or j['dev'])
                try:
                    run(browser, j)
                    call(f'print/agent/{j["id"]}', {'ok': True})
                except Exception as e:  # lỗi máy in (hết giấy, rút cáp, tắt máy): báo về máy quầy
                    log('Lỗi', j['id'], e)
                    call(f'print/agent/{j["id"]}', {'ok': False, 'err': str(e)[:200]})
            except urllib.error.HTTPError as e:
                log('Máy chủ từ chối', e.code, '(khoá sai?)' if e.code == 403 else '')
                idle(10, browser)
            except (urllib.error.URLError, OSError) as e:
                log('Mất kết nối máy chủ', e)
                idle(3, browser)


if __name__ == '__main__':
    main()
