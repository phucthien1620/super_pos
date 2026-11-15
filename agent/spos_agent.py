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
"""
import io
import json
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


# ---------- in ----------
def print_k80(name, imgs, copies, title):
    raw = b''.join(escpos(i) for i in imgs) * copies
    if not WIN:
        return raw
    import win32print
    h = win32print.OpenPrinter(name)
    try:
        win32print.StartDocPrinter(h, 1, (title, None, 'RAW'))
        win32print.StartPagePrinter(h)
        win32print.WritePrinter(h, raw)
        win32print.EndPagePrinter(h)
        win32print.EndDocPrinter(h)
    finally:
        win32print.ClosePrinter(h)
    return raw


def print_gdi(name, browser, html, copies, title, dev):
    """A5 / A4 / tem qua driver: kích thước thật theo DPI máy in; phiếu dài hơn một trang thì cắt nhiều trang."""
    if not WIN:
        return render(browser, html, dpi=OUT_DPI[dev])
    import win32ui
    from PIL import ImageWin
    dc = win32ui.CreateDC()
    dc.CreatePrinterDC(name)
    try:
        dpi, pw, ph = dc.GetDeviceCaps(88), dc.GetDeviceCaps(8), dc.GetDeviceCaps(10)  # LOGPIXELSX, HORZRES, VERTRES
        imgs = render(browser, html, dpi=dpi)
        dc.StartDoc(title)
        for _ in range(copies):
            for img in imgs:
                for top in range(0, img.height, ph):
                    part = img.crop((0, top, min(img.width, pw), min(img.height, top + ph)))
                    dc.StartPage()
                    ImageWin.Dib(part).draw(dc.GetHandleOutput(), (0, 0, part.width, part.height))
                    dc.EndPage()
        dc.EndDoc()
    finally:
        dc.DeleteDC()
    return imgs


def run(browser, j):
    j['printer'] = j['printer'] or os.environ.get('SPOS_PRINTER_' + j['dev'].upper(), '')
    if not j['printer'] and WIN:
        raise RuntimeError(f'Chưa chọn máy in cho loại "{j["dev"]}" (Hệ thống › Mẫu in › Máy in)')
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
        last, ps = 0.0, printers()
        while True:
            try:
                body = {}
                if time.time() - last > 30:  # danh sách máy in Windows: gửi lúc đầu + mỗi 30 giây
                    ps, last = printers(), time.time()
                    body['printers'], body['host'] = ps, socket.gethostname()
                j = call('print/agent/next', body)
                if not j:
                    time.sleep(1)
                    continue
                log('In', j['id'], j['title'], '→', j['printer'] or j['dev'])
                try:
                    run(browser, j)
                    call(f'print/agent/{j["id"]}', {'ok': True})
                except Exception as e:  # lỗi máy in (hết giấy, rút cáp, tắt máy): báo về máy quầy
                    log('Lỗi', j['id'], e)
                    call(f'print/agent/{j["id"]}', {'ok': False, 'err': str(e)[:200]})
            except urllib.error.HTTPError as e:
                log('Máy chủ từ chối', e.code, '(khoá sai?)' if e.code == 403 else '')
                time.sleep(10)
            except (urllib.error.URLError, OSError) as e:
                log('Mất kết nối máy chủ', e)
                time.sleep(3)


if __name__ == '__main__':
    main()
