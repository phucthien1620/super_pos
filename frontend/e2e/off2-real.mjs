/* OFF-2 trên MÁY CHỦ THẬT, 1280 / 390 / 320: Chủ đặt mật khẩu xem vốn, chỉ định máy · đĩa không có vốn đọc được, không mật khẩu · vào bằng mã: hỏi mật khẩu, sai báo, đúng hiện vốn + lãi ·
   ẩn khi khoá máy / sau 5 phút · đăng nhập lại: vốn máy chủ còn nguyên · bỏ chỉ định: xoá gói, không còn nút. Hàng, số là ví dụ. "Mất máy chủ" = chặn /api + sw vẫn giữ trang. */
import { chromium } from 'playwright';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { asUser, BASE } from './seed.mjs';

const PORT = 4197, U = `http://localhost:${PORT}/`, CODE = '730518', PW = 'Kho vốn 2026', up = new URL(BASE);
let fail = 0, srv; const socks = new Set(), errs = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const on = () => new Promise((r) => { srv = http.createServer((q, s) => { const p = http.request({ host: up.hostname, port: up.port, path: q.url, method: q.method, headers: { ...q.headers, host: up.host } }, (x) => { s.writeHead(x.statusCode, x.headers); x.pipe(s); }); p.on('error', () => { s.statusCode = 502; s.end(); }); q.pipe(p); });
  srv.on('connection', (c) => { socks.add(c); c.on('close', () => socks.delete(c)); }); srv.listen(PORT, () => r()); });
const off = () => new Promise((r) => { srv.close(r); socks.forEach((c) => c.destroy()); });
const { call } = await asUser('Chủ');
const keo = async () => (await call('GET', 'catalog')).products.find((p) => p.id === 'keo'), von0 = (await keo()).costFix, vt = von0.toLocaleString('vi-VN');
await call('PUT', 'off/cfg', { code: CODE, on: true });

for (const W of (process.env.WS ?? '1280,390,320').split(',').map(Number)) {
  const ph = W < 1024, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'off2-'));
  await on();
  const cx = await chromium.launchPersistentContext(dir, { viewport: { width: W, height: 860 }, timezoneId: 'Asia/Ho_Chi_Minh', ...(ph ? { isMobile: true, hasTouch: true } : {}) }), pg = cx.pages()[0] ?? await cx.newPage();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/off2-${n}-${W}.png` }) : null);
  const pin = async () => { await pg.getByTestId('pinbox').waitFor(); await pg.locator('#ucards button', { hasText: 'Chủ' }).first().click(); await pg.keyboard.type('204816'); };
  const pos = () => pg.locator('#q').waitFor({ timeout: 30000 });
  const find = async (q) => { await pg.locator('#q').fill(q); await pg.waitForTimeout(700); };
  const lay = () => pg.evaluate(() => { const o = [...document.querySelectorAll('[data-testid=off-set] *,[data-modal] *,.costbox')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1); }); return document.documentElement.scrollWidth <= innerWidth + 1 && !o.length ? '' : 'tràn: ' + o.map((e) => e.outerHTML.slice(0, 90)).join(' | '); });
  const small = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetHeight && e.offsetHeight < 43).map((e) => e.textContent).join(), sel);
  const code = async () => { await pg.locator('#off-code:enabled').waitFor({ timeout: 30000 }); await pg.selectOption('#off-who', { label: 'Chủ' }); await pg.focus('#off-code'); await pg.keyboard.type(CODE); await pos(); };
  const kv = () => pg.evaluate(async () => { const db = await new Promise((r) => { const q = indexedDB.open('spos-off'); q.onsuccess = () => r(q.result); }), t = db.transaction(['kv', 'ps']), g = (s, m) => new Promise((r) => { const q = t.objectStore(s)[m](); q.onsuccess = () => r(q.result); }); const [k, v, ps] = await Promise.all([g('kv', 'getAllKeys'), g('kv', 'getAll'), g('ps', 'getAll')]); db.close(); return { k, txt: JSON.stringify(v) + JSON.stringify(ps) + JSON.stringify({ ...localStorage }), meta: v[k.indexOf('meta')] }; });

  await pg.goto(U); await pin(); await pos();
  await pg.goto(U + '#/cai-dat?m=off'); await pg.locator('#off-here:enabled').click();
  await pg.locator('[data-modal] input').last().fill('Máy vốn ' + W); await pg.keyboard.press('Enter');
  await pg.locator('[data-testid=off-mine][data-ok=true]').waitFor({ timeout: 30000 });
  const no = (await call('GET', 'off/cfg')).mays.find((m) => m.name === 'Máy vốn ' + W), box = pg.getByTestId('off-von-' + no.no);
  ok(!(await kv()).k.includes('von'), `${W}: máy chưa chỉ định → không có gói vốn`);
  if (W === 1280 || !(await call('GET', 'off/cfg')).vk) {
    ok(await box.isDisabled(), `${W}: chưa đặt mật khẩu → chưa chọn máy được`);
    await pg.click('#off-pw-e'); await pg.fill('#off-pw-i', '0901234567'); await pg.keyboard.press('Enter');
    await pg.getByTestId('off-err').waitFor(); ok(/cả chữ và số/.test(await pg.getByTestId('off-err').innerText()), `${W}: mật khẩu toàn số → từ chối, có lý do`);
    await pg.fill('#off-pw-i', PW); await shot('set-pw'); await pg.keyboard.press('Enter'); await pg.locator('#off-pw-i').waitFor({ state: 'detached' });
  }
  await pg.waitForTimeout(800); await box.click(); await pg.waitForFunction((t) => document.querySelector(`[data-testid=${t}]`)?.checked, 'off-von-' + no.no);
  let d; for (let i = 0; i < 40; i++) { d = await kv(); if (d.k.includes('von')) break; await pg.waitForTimeout(250); }
  ok(d.k.includes('von') && !!d.meta.von?.h, `${W}: chọn máy → nhận gói vốn đã khoá`);
  ok(!d.txt.includes(':' + von0 + ',') && !d.txt.includes('"costFix":' + von0) && !d.txt.includes(PW), `${W}: trên đĩa không có vốn đọc được, không có mật khẩu`);
  ok(!(await lay()) && !(await small('[data-testid=off-set] button, [data-testid=off-set] label:has(input[type=checkbox])')), `${W}: cài đặt không tràn, ô bấm ≥ 44px ${await lay()}`); await shot('set');

  /* đang đăng nhập mà mất máy chủ: Chủ vẫn xem vốn như thường, không hỏi mật khẩu */
  await pg.goto(U + '#/'); await pos(); await pg.waitForTimeout(3500); await off();
  await pg.locator('[data-testid=off-chip][data-k=off]:visible').waitFor({ timeout: 40000 }); await find('keo dán');
  await pg.keyboard.down('F3'); await pg.waitForTimeout(400); ok(await pg.locator('.costbox:visible').count() > 0 && !(await pg.getByTestId('von-box').count()), `${W}: đang đăng nhập, mất máy chủ → F3 vẫn thấy vốn, không hỏi mật khẩu`); await pg.keyboard.up('F3');

  await pg.reload(); await code(); await find('keo dán');
  ok(!(await pg.locator('.costbox').count()), `${W}: vào bằng mã → vốn đang ẩn`);
  if (ph) { await pg.locator('main button:visible', { hasText: /^Thêm/ }).first().tap(); await pg.getByTestId('p-cost').tap(); } else await pg.getByRole('button', { name: 'Xem vốn lãi' }).click(); /* bấm nút như người dùng */
  await pg.getByTestId('von-box').waitFor(); ok(true, `${W}: bấm nút ${ph ? 'Thêm › Xem vốn / lãi' : 'Vốn'} → hộp mật khẩu`); await pg.keyboard.press('Escape'); await pg.getByTestId('von-box').waitFor({ state: 'detached' });
  await pg.keyboard.press('F3'); await pg.getByTestId('von-box').waitFor();
  ok(await pg.evaluate(() => document.activeElement?.id) === 'von-pw' && !(await lay()) && !(await small('[data-modal] button:not([aria-label])')), `${W}: F3 → hỏi mật khẩu, con trỏ sẵn, không tràn ${await lay()}`); await shot('ask');
  await pg.keyboard.type('sai mat khau 1'); await pg.keyboard.press('Enter'); await pg.getByText('Mật khẩu không đúng · còn 4 lần').waitFor({ timeout: 20000 });
  ok(!(await pg.locator('.costbox').count()), `${W}: sai → báo còn 4 lần, vốn vẫn ẩn`);
  await pg.fill('#von-pw', PW.normalize('NFD')); await pg.keyboard.press('Enter'); await pg.getByTestId('von-box').waitFor({ state: 'detached', timeout: 20000 });
  const cb = (await pg.locator('.costbox:visible').first().innerText()).replace(/\s+/g, ' ');
  ok(cb.includes(vt) && /Lãi/.test(cb) && !/NCC|nhập/i.test(cb), `${W}: đúng mật khẩu → "${cb}"`); ok(!(await lay()), `${W}: ô hàng không tràn ${await lay()}`); await shot('open');
  await pg.locator('#q').press('Enter'); await pg.waitForTimeout(400); if (ph) await pg.getByTestId('m-bar').click(); await pg.waitForTimeout(400);
  const ct = (await pg.locator('.costbox:visible').allInnerTexts()).join(' ').replace(/\s+/g, ' ');
  ok(/Lãi dòng/.test(ct) && /Lãi HĐ/.test(ct) && !/Nhập gần nhất|NCC|undefined/.test(ct) && !(await lay()), `${W}: giỏ hiện vốn, lãi dòng, lãi HĐ; không NCC, giá nhập ${await lay()}`); await shot('cart');
  if (ph) await pg.evaluate(() => document.querySelector('.bg-black\\/35')?.click());

  /* khoá máy → vào lại bằng mã: phải gõ mật khẩu lại */
  await pg.keyboard.press('Escape'); await pg.locator('[aria-label="Mở menu chức năng"]').first().click(); await pg.locator('#d-lock').click(); await code(); await find('keo dán'); ok(!(await pg.locator('.costbox').count()), `${W}: khoá máy rồi vào lại → vốn ẩn`);
  /* tự ẩn sau 5 phút: đồng hồ giả */
  await pg.clock.install(); await pg.keyboard.press('F3'); await pg.locator('#von-pw').fill(PW); await pg.keyboard.press('Enter'); await pg.getByTestId('von-box').waitFor({ state: 'detached', timeout: 20000 });
  ok(await pg.locator('.costbox:visible').count() > 0, `${W}: mở lại được`);
  await pg.clock.fastForward(4 * 6e4); await pg.waitForTimeout(300); const c4 = await pg.locator('.costbox:visible').count(); await pg.clock.fastForward(61e3); await pg.waitForTimeout(300);
  ok(c4 > 0 && !(await pg.locator('.costbox').count()), `${W}: 4 phút còn hiện, quá 5 phút tự ẩn`);

  /* có máy chủ lại → PIN: dữ liệu đủ, không gửi gì sai lên */
  await on(); await pg.reload(); await pin().catch(() => {}); await pos(); await pg.waitForTimeout(1500);
  ok((await keo()).costFix === von0, `${W}: vốn trên máy chủ còn nguyên`);
  await call('PATCH', 'off/mays/' + no.id, { von: false });
  await pg.goto(U + '#/cai-dat?m=off'); await pg.locator('#off-code-e').click(); await pg.fill('#off-code-i', CODE); await pg.click('#off-code-s'); /* lưu mã = chép ngay */
  for (let i = 0; i < 40; i++) { d = await kv(); if (!d.k.includes('von')) break; await pg.waitForTimeout(250); }
  ok(!d.k.includes('von') && !d.meta.von, `${W}: bỏ chọn máy → xoá gói vốn`);
  await pg.goto(U + '#/'); await pos(); await off(); await pg.reload(); await code(); await find('keo dán'); await pg.keyboard.press('F3'); await pg.waitForTimeout(400);
  ok(!(await pg.getByTestId('von-box').count()) && !(await pg.locator('.costbox').count()) && !(await pg.getByRole('button', { name: 'Xem vốn lãi' }).count()), `${W}: máy không được chọn → không có nút, không hỏi`);
  await cx.close(); fs.rmSync(dir, { recursive: true, force: true });
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `OFF2: ${fail} FAIL` : 'OFF2: tất cả PASS'); process.exit(fail ? 1 : 0);
