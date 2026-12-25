/* IN-C3 / IN-C4 với MÁY CHỦ THẬT + Print Agent máy in ảo (SPOS_OUT) ("đồng ý IN-C3, IN-C4, IN-C5"). Chạy qua e2e/real.sh, cần AGENT_PYTHONPATH.
   Chưa chọn phông = Lexend; lệnh In thử gửi kèm phông Lexend (Print Agent không cần cài) và Agent in ra khác phông "Như cũ";
   Thông tin cửa hàng: nhiều SĐT (≤ 60 ký tự), chọn phông Tahoma → máy chủ lưu, tải lại còn. */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

if (!process.env.AGENT_PYTHONPATH) { console.log('SKIP in3-real: chưa đặt AGENT_PYTHONPATH'); process.exit(0); }
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const PY = process.env.PYTHON || 'python3', BE = new URL('../../backend', import.meta.url).pathname, OUT = mkdtempSync(join(tmpdir(), 'spos-in3-')), PYP = process.env.AGENT_PYTHONPATH;
const KEY = execFileSync(PY, ['manage.py', 'agentkey'], { cwd: BE, env: process.env }).toString().trim().split('\n').pop();
const agent = spawn(PY, [new URL('../../agent/spos_agent.py', import.meta.url).pathname], { env: { ...process.env, PYTHONPATH: PYP, SPOS_SERVER: BASE.replace(/\/$/, ''), SPOS_AGENT_KEY: KEY, SPOS_OUT: OUT }, stdio: 'ignore' });
process.on('exit', () => agent.kill());
const { call } = await asUser('Chủ');
const shop0 = (await call('GET', 'catalog')).shop;
await call('PUT', 'catalog/settings/printers', { k80: 'Máy in ảo', a4: 'Máy in ảo', tem: '' });
const until = async (f, ms = 60000) => { const t = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t > ms) return v; await new Promise((r) => setTimeout(r, 400)); } };
const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [], posts = [];
pg.on('pageerror', (e) => errs.push(e.message));
pg.on('request', (r) => { if (r.method() === 'POST' && /print\/jobs$/.test(r.url())) posts.push(r.postData() ?? ''); });
const w = (t = 200) => pg.waitForTimeout(t);
const login = async () => { await pg.goto(BASE + '#/mau-in'); await w(1500); if (await pg.locator('[data-testid=login]').count()) { await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); } await w(800); while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await w(); } };
const testK80 = async () => {
  const n0 = Math.max(0, ...(await call('GET', 'print/jobs')).jobs.map((j) => j.id));
  await pg.locator('[data-t=prn]').click(); await w(500); await pg.click('#pt-k80'); await w();
  const j = await until(async () => (await call('GET', 'print/jobs')).jobs.find((x) => x.id > n0 && /In thử/.test(x.title) && x.st === 'xong'));
  const f = join(OUT, `${j?.id}-k80-1.png`); return existsSync(f) ? readFileSync(f) : null;
};
try {
  const { font, ...st0 } = shop0.store ?? {}; void font;
  await call('PUT', 'catalog/settings/shop', { ...shop0, store: st0 }); /* cửa hàng chưa chọn phông */
  await login();
  const a = await testK80(), html = posts.at(-1) ?? '';
  ok(/@font-face\{font-family:'Lexend'[^}]*data:font\/woff2;base64,/.test(html) && /font-family:\s*'Lexend'/.test(html), `chưa chọn phông → lệnh in gửi kèm phông Lexend (${Math.round(html.length / 1024)}KB)`);
  ok(!!a, 'Print Agent in xong lệnh có phông kèm');
  await pg.locator('[data-t=shop]').click(); await w();
  if (!(await pg.inputValue('#s-name'))) { await pg.fill('#s-name', 'Ngũ kim Minh Phát'); await pg.click('#shop-save'); await w(800); } /* tên bắt buộc */
  await pg.locator('[data-t=look]').click(); await w(); /* HT-2: phông ở trang Giao diện phiếu */
  ok(await pg.locator('[data-testid=shop-font] [aria-checked=true]').getAttribute('data-font') === 'Lexend' && await pg.locator('[data-testid=shop-font] [role=radio]').count() === 5, 'Thông tin cửa hàng: 5 phông, đang chọn Lexend');
  await pg.locator('[data-testid=shop-font] [data-font=""]').click(); await pg.click('#shop-save'); await w(800);
  const b = await testK80();
  ok(!!a && !!b && !a.equals(b) && !/@font-face/.test(posts.at(-1) ?? ''), 'phông "Như cũ": không gửi kèm phông, bản in khác Lexend');
  await pg.locator('[data-t=look]').click(); await w(); await pg.locator('[data-testid=shop-font] [data-font=Arial]').click(); await pg.click('#shop-save'); await w(800);
  const c = await testK80();
  ok(!!c && !a.equals(c), 'Agent in Lexend khác Arial: phông gửi kèm được dùng thật (không rơi về Arial)');
  await pg.locator('[data-t=shop]').click(); await w();
  await pg.fill('#s-phone', '0900 000 000, 0918 333 444 - 028 3812 3456'); await pg.click('#shop-save'); await w(800); await pg.locator('[data-t=look]').click(); await w(); await pg.locator('[data-font=Tahoma]').click();
  ok(/ĐT: 0900 000 000 · 0918 333 444 · 028 3812 3456/.test((await pg.locator('[data-pv=K80] [data-testid=prt-tel]').innerText()).replace(/ /g, ' ')) && /Tahoma/.test(await pg.locator('[data-pv=K80] .prt').evaluate((e) => getComputedStyle(e).fontFamily)), 'xem trước: "ĐT:" tách số bằng " · ", phông Tahoma');
  await pg.click('#shop-save'); await w(800);
  const st = (await call('GET', 'catalog')).shop.store;
  ok(st.font === 'Tahoma' && st.phone === '0900 000 000, 0918 333 444 - 028 3812 3456', 'máy chủ lưu phông Tahoma + 3 SĐT (43 ký tự)');
  await pg.reload(); await w(500); await login(); await pg.locator('[data-t=look]').click(); await w();
  ok(await pg.locator('[data-testid=shop-font] [aria-checked=true]').getAttribute('data-font') === 'Tahoma', 'tải lại: còn Tahoma');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} catch (e) { ok(false, 'lỗi: ' + e.message); }
await call('PUT', 'catalog/settings/shop', shop0); /* trả lại cho các bộ sau */
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
