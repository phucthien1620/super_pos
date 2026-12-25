/* Bước 8 · in thật với MÁY CHỦ THẬT + Print Agent chế độ máy in ảo (SPOS_OUT: ghi ảnh từng trang + lệnh ESC/POS thay vì in).
   Bán → bill K80 tự in (ESC/POS, 576 chấm) → In lại có "BẢN IN LẠI lần 2" → Agent tắt: máy in báo lỗi → máy quầy báo + In lại → bật Agent in tiếp
   → In tem SP 35×22 từ #/hang-hoa?tem=… → đọc lại mã vạch trên ảnh tem (zxing-cpp). Chạy qua e2e/real.sh, cần AGENT_PYTHONPATH (playwright + pillow + zxing-cpp cho Python). */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

if (!process.env.AGENT_PYTHONPATH) { console.log('SKIP print8-real: chưa đặt AGENT_PYTHONPATH (thư viện Python của Print Agent)'); process.exit(0); }
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const PY = process.env.PYTHON || 'python3', BE = new URL('../../backend', import.meta.url).pathname, OUT = mkdtempSync(join(tmpdir(), 'spos-in-'));
const KEY = execFileSync(PY, ['manage.py', 'agentkey'], { cwd: BE, env: process.env }).toString().trim().split('\n').pop();
const PYP = process.env.AGENT_PYTHONPATH;
let agent = null;
const start = () => { agent = spawn(PY, [new URL('../../agent/spos_agent.py', import.meta.url).pathname], { env: { ...process.env, PYTHONPATH: PYP, SPOS_SERVER: BASE.replace(/\/$/, ''), SPOS_AGENT_KEY: KEY, SPOS_OUT: OUT }, stdio: 'ignore' }); };
const stop = () => { agent?.kill(); agent = null; };
process.on('exit', stop); /* lỗi giữa chừng cũng tắt Agent (không để Agent mồ côi hỏi máy chủ) */
const { call } = await asUser('Chủ');
const jobs = async () => (await call('GET', 'print/jobs')).jobs;
const until = async (f, ms = 30000) => { const t = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t > ms) return v; await new Promise((r) => setTimeout(r, 400)); } };

/* L7 thông tin cửa hàng in đầu / cuối phiếu (Chủ) */
const shop = (await call('GET', 'catalog')).shop;
await call('PUT', 'catalog/settings/shop', { ...shop, store: { name: 'Ngũ kim Minh Phát', addr: '12 Lê Lợi', phone: '0909 111 222', foot: 'Đổi trả trong 7 ngày kèm hoá đơn' } });

const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const w = (t = 150) => pg.waitForTimeout(t), toast = () => pg.locator('[role=status], [data-testid=toast-err]').last().innerText();
await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await w(); }
/* IN-7: bộ này thử Print Agent theo cách in ngay khi hoàn tất → tắt "Xem trước khi in" (Mẫu in › Bill khách) */
await pg.evaluate(() => { const k = 'spos.prt.v1', c = JSON.parse(localStorage.getItem(k) || '{}'); c['Bill khách'] = { ...(c['Bill khách'] ?? {}), show: { ...(c['Bill khách']?.show ?? {}), pv: false } }; localStorage.setItem(k, JSON.stringify(c)); });
start();

/* 1 · bán → bill K80 tự gửi lệnh in (L4) → Agent in ESC/POS */
await pg.fill('#q', 'keo dan'); await w(300); await pg.locator('[data-pid=keo]').first().click(); await w();
await pg.keyboard.press('F9'); await pg.waitForSelector('#py-ok'); await w();
await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(300);
const HD = /HD\d{6}/.exec(await pg.locator('[data-modal]').last().innerText())?.[0]; /* các bộ chạy trước còn lệnh bill trong hàng đợi: theo đúng HĐ vừa bán */
const j1 = await until(async () => (await jobs()).find((j) => j.ref === HD && j.st === 'xong'), 60000);
ok(!!j1 && /^Bill khách HD\d{6}$/.test(j1.title) && j1.n === 1, `bill tự in sau thanh toán: ${j1?.title} · Agent báo đã in`);
const png1 = join(OUT, `${j1?.id}-k80-1.png`), bin1 = join(OUT, `${j1?.id}-k80.bin`);
const size = (f) => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
ok(existsSync(png1) && size(png1)[0] === 576 && readFileSync(bin1).subarray(0, 2).equals(Buffer.from([0x1b, 0x40])) && readFileSync(bin1).subarray(-4).equals(Buffer.from([0x1d, 0x56, 0x42, 0x00])),
  'ESC/POS: ảnh 576 chấm (72 mm), đầu ESC @, cuối lệnh cắt giấy');

/* 2 · In lại (L5): máy chủ đếm lần in → dòng "BẢN IN LẠI lần 2" */
await pg.getByTestId('rcp-reprint').click(); await w(300);
const j2 = await until(async () => (await jobs()).find((j) => j.ref === j1.ref && j.n === 2 && j.st === 'xong'));
ok(!!j2, 'In lại hoá đơn: lần in thứ 2 cùng chứng từ, Agent đã in');
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();

/* 3 · máy in lỗi (L4): Agent tắt, lệnh do "Agent" báo lỗi (hết giấy) → máy quầy báo kèm In lại; bật Agent → In lại ra giấy */
stop(); await w(1500);
await pg.keyboard.press('Alt+o'); await w(400); await pg.getByTestId('h-reprint').click(); await pg.getByTestId('rp-go').click(); /* BHI-1 hộp In lại… */ await w(300);
const ag = async (path, body) => (await fetch(BASE + 'api/v1/' + path, { method: 'POST', headers: { Authorization: 'Agent ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
const x = await ag('print/agent/next', {});
await ag(`print/agent/${x.id}`, { ok: false, err: 'Hết giấy' });
await pg.waitForFunction(() => /In lỗi/.test(document.querySelector('[role=status], [data-testid=toast-err]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
ok(/In lỗi: .*Hết giấy/.test(await toast()), 'máy in báo hết giấy → máy quầy báo lỗi (hoá đơn vẫn đã lưu)');
start();
await pg.locator('[role=status], [data-testid=toast-err]').last().getByRole('button', { name: 'In lại' }).click();
const j3 = await until(async () => (await jobs()).find((j) => j.ref === j1.ref && j.n >= 4 && j.st === 'xong'));
ok(!!j3 && j3.n === 4, `bấm In lại trên thông báo → lệnh mới (lần ${j3?.n}) đã in`);
while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await w(); }

/* 4 · H2 In tem SP 35×22 (Chủ; nhân viên ngoài không vào Hàng hoá — MOD-01) mở từ đường dẫn của Nhập hàng / hộp thông tin POS → ảnh tem đúng khổ, mã vạch đọc lại được */
const ctx2 = await br.newContext({ viewport: { width: 1440, height: 900 } }), pc = await ctx2.newPage();
pc.on('pageerror', (e) => errs.push('Chủ: ' + e.message));
await pc.goto(BASE + '#/hang-hoa?tem=keo*3&kind=sp'); await pc.waitForSelector('[data-testid=login]');
await pc.locator('[role=option]', { hasText: 'Chủ' }).click(); await pc.keyboard.type('204816', { delay: 20 }); await pc.waitForSelector('[data-testid=tem-rows]');
{ const d = pc.getByTestId('tm-sec-giay'); if (await d.getAttribute('open') === null) await d.locator('summary').click(); } /* TEM: khổ tem nằm trong mục gập Khổ & giấy */
await pc.getByRole('radio', { name: /35×22/ }).click(); await w();
ok((await pc.locator('#tem-go').innerText()).includes('IN 3 TEM'), 'hộp In tem: 3 tem Keo (SL từ đường dẫn)');
await pc.click('#tem-go'); await w(300);
const jt = await until(async () => (await jobs()).find((j) => j.dev === 'tem' && j.st === 'xong'));
const tems = readdirSync(OUT).filter((f) => f.startsWith(`${jt?.id}-tem-`));
const [tw, th] = tems.length ? size(join(OUT, tems[0])) : [0, 0];
ok(tems.length === 3 && Math.abs(tw - 280) <= 2 && Math.abs(th - 176) <= 2, `3 trang tem, mỗi tem ${tw}×${th} chấm (35×22 mm ở 203 dpi)`);
const dec = execFileSync(PY, ['-I', '-c', `import sys; sys.path.insert(0, ${JSON.stringify(PYP)}); import zxingcpp; from PIL import Image
r = zxingcpp.read_barcodes(Image.open(${JSON.stringify(join(OUT, tems[0] ?? 'x'))})); print(r[0].format.name if r else '', r[0].text if r else '')`]).toString().trim();
ok(/Code128 0893100000001/.test(dec), 'đọc lại mã vạch trên ảnh tem: Code128 ' + dec);

/* 5 · Mẫu in › Thiết lập chung (DUYỆT WIREFRAME 2026-10-12) với Agent thật: trạng thái + tên máy chính, chọn máy in → lưu máy chủ, In thử, In lại lệnh lỗi; Thông tin cửa hàng lưu máy chủ */
await pc.goto(BASE + '#/mau-in'); await pc.waitForSelector('nav [data-t=prn]', { timeout: 8000 }).catch(async (e) => { await pc.screenshot({ path: '/tmp/spos-shots/p8-dbg.png' }); console.log('URL', pc.url(), errs.join(' | ')); throw e; }); await pc.click('nav [data-t=prn]');
await pc.waitForFunction(() => /Print Agent đang chạy/.test(document.querySelector('[data-testid=ag-st]')?.textContent ?? ''), null, { timeout: 40000 }).catch(() => {});
ok((await pc.locator('[data-testid=ag-st]').innerText()).includes(hostname()) && /chạy/.test(await pc.locator('[data-testid=ag-chip]').innerText()), 'Máy in: "Print Agent đang chạy trên máy chính ' + hostname() + '", cột trái "● chạy"');
await pc.waitForFunction(() => [...document.querySelectorAll('#pr-k80 option')].some((o) => o.value === 'Máy in ảo (SPOS_OUT)'));
await pc.selectOption('#pr-k80', 'Máy in ảo (SPOS_OUT)');
const mapped = await until(async () => (await call('GET', 'print/jobs')).map.k80 === 'Máy in ảo (SPOS_OUT)', 10000);
ok(mapped, 'chọn máy in Bill K80 = danh sách máy in Agent gửi về → lưu máy chủ (catalog/settings/printers)');
const nT = Math.max(0, ...(await jobs()).map((j) => j.id)); /* bộ khác (lg-real) cũng In thử: chỉ xét lệnh mới */
await pc.click('#pt-k80');
const jT = await until(async () => (await jobs()).find((j) => j.id > nT && j.title === 'In thử · Bill K80' && j.st === 'xong'));
ok(!!jT && existsSync(join(OUT, `${jT.id}-k80-1.png`)), 'In thử Bill K80: Agent đã in (ảnh ' + jT?.id + ')');
const failed = (await jobs()).find((j) => j.id === x.id);
await pc.locator(`[data-testid=jobs] tr[data-job="${x.id}"]`).getByRole('button', { name: 'In lại' }).click();
const jR = await until(async () => (await jobs()).find((j) => j.id > x.id && j.title === failed.title && j.n === failed.n && j.st === 'xong'));
ok(failed?.st === 'loi' && !!jR, `bảng 20 lệnh: In lại lệnh lỗi "${failed?.err}" → lệnh mới cùng nội dung (lần ${failed?.n}), đã in`);
await pc.click('nav [data-t=shop]'); await pc.fill('#s-phone', '0909 999 888'); await pc.keyboard.press('Control+Enter');
const saved = await until(async () => (await call('GET', 'catalog')).shop.store?.phone === '0909 999 888', 10000);
ok(saved && /Đã lưu thông tin cửa hàng/.test(await pc.locator('[role=status], [data-testid=toast-err]').last().innerText()), 'Thông tin cửa hàng: Ctrl+Enter lưu máy chủ (SĐT mới)');

/* 6 · In tem TK1–TK4 với máy chủ thật: tem kệ mở cho loại Ø21 (vừa đổi giá → Cần in lại tem kệ) → chỉ chọn sẵn Ø21, có tên cửa hàng → in 2 tem, bỏ khỏi Cần in lại */
const ong = (await call('GET', 'catalog')).products.find((p) => p.id === 'ong');
ong.variants.price['21'] += 1000;
await call('PUT', 'catalog/products/ong', ong);
ok((await call('GET', 'catalog')).reprint.includes('ong|21'), 'đổi giá lẻ Ø21 → "Cần in lại tem kệ" có ong|21');
await pc.goto(BASE + '#/'); await pc.goto(BASE + '#/hang-hoa?tem=' + encodeURIComponent('ong:21*2') + '&kind=ke'); await pc.waitForSelector('[data-testid=tem-rows]');
const rows = await pc.evaluate(() => [...document.querySelectorAll('[data-testid=tem-rows] tr[data-key]')].map((r) => r.dataset.key + (r.querySelector('.tem-c').checked ? '*' : '')));
ok(rows.length === 2 && rows.filter((r) => r.endsWith('*')).join() === 'ong|21*', 'TK2: liệt kê Ø21 + Ø27, chỉ chọn sẵn Ø21: ' + rows.join(' '));
await pc.waitForSelector('#tem-go:not([disabled])');
ok((await pc.locator('[data-testid=tem-prev] .tm-pr').innerText()).startsWith(ong.variants.price['21'].toLocaleString('vi-VN')), 'tem kệ in giá MỚI NHẤT từ máy chủ (' + ong.variants.price['21'] + ', máy này vẫn giữ giá cũ trước khi mở hộp)');
await pc.check('#tm-o-store'); await pc.waitForTimeout(150);
ok((await pc.locator('[data-testid=tem-prev] .tm-st').innerText()) === 'Ngũ kim Minh Phát', 'TK4: tem kệ có tên cửa hàng (từ máy chủ)');
await pc.click('#tem-go');
const jK = await until(async () => (await jobs()).find((j) => j.dev === 'tem' && /^2 tem kệ/.test(j.title) && j.st === 'xong'));
ok(!!jK && readdirSync(OUT).filter((f) => f.startsWith(`${jK.id}-tem-`)).length === 2, 'in 2 tem kệ Ø21 (2 trang tem)');
ok(await until(async () => !(await call('GET', 'catalog')).reprint.includes('ong|21'), 10000), 'in xong: ong|21 ra khỏi "Cần in lại tem kệ"');

/* 7 · Dịch vụ (lỗi 2026-11-04: phiếu sửa / BH gửi lệnh nhưng Agent không ra giấy — thiếu [data-page]) → phiếu tiếp nhận K80 + tem 50×30 ra trang thật */
const scv = await call('POST', 'svc/sc', { name: 'Chị Mai in thử', phone: '0912 555 999', hen: new Date(Date.now() + 864e5).toLocaleDateString('sv'), items: [{ name: 'Máy khoan in thử', kind: 'sc', loi: 'Không chạy', tt: 'Trầy nhẹ', pk: 'Sạc' }] });
await pc.goto(BASE + '#/'); await pc.goto(BASE + '#/dich-vu'); await pc.waitForTimeout(1500);
if (!(await pc.getByTestId('sc-in').isVisible())) { await pc.click(`[data-sc="${scv.no}"]`); await pc.waitForTimeout(600); }
await pc.getByTestId('sc-in').click(); await pc.getByTestId('sc-in-tn').click();
const jTmc = await until(async () => (await jobs()).find((j) => j.ref === scv.no && j.dev === 'k80' && j.st !== 'cho' && j.st !== 'in'), 60000);
ok(jTmc?.st === 'xong' && existsSync(join(OUT, `${jTmc.id}-k80-1.png`)) && size(join(OUT, `${jTmc.id}-k80-1.png`))[0] === 576, `Dịch vụ: phiếu tiếp nhận ${scv.no} ra 1 trang K80 (${jTmc?.st} ${jTmc?.err ?? ''})`);
await pc.getByTestId('sc-in').click(); await pc.getByTestId('sc-tem').click(); await pc.waitForTimeout(500);
await pc.locator('#tem-ok').click();
const jTm = await until(async () => (await jobs()).find((j) => j.ref === scv.no + '-tem' && j.st !== 'cho' && j.st !== 'in'), 60000);
const nTm = jTm ? readdirSync(OUT).filter((f) => f.startsWith(`${jTm.id}-`) && f.endsWith('.png')).length : 0;
ok(jTm?.st === 'xong' && nTm === 2, `Dịch vụ: in tem món + tem phụ kiện ra 2 trang (${jTm?.st} ${jTm?.err ?? ''}, ${nTm} trang)`);

stop();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
