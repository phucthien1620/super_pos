/* OFF-1 Đợt 4 trên MÁY CHỦ THẬT, 1280 / 390 / 320: việc kèm bán hàng lúc mất kết nối. "Tắt máy chủ" = đóng hẳn cổng chuyển tiếp.
   khách mới (bill bán cho khách đó) · giao hàng · khách lấy sau · thu nợ · báo giá · cần mua → hộp chờ gửi ghi từng loại
   có máy chủ: PIN → gửi đủ, đối chiếu từng đồng: một hồ sơ khách, HĐ vào hồ sơ đó, phiếu giao + phiếu lấy sau, nợ giảm đúng, báo giá thật, Cần mua có dòng.
   Hàng, khách, số là ví dụ. */
import { chromium } from 'playwright';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { asUser, BASE } from './seed.mjs';

const PORT = 4198, U = `http://localhost:${PORT}/`, CODE = '730518', up = new URL(BASE);
let fail = 0, srv = null; const socks = new Set(), errs = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const on = () => new Promise((r) => { srv = http.createServer((q, s) => {
  const p = http.request({ host: up.hostname, port: up.port, path: q.url, method: q.method, headers: { ...q.headers, host: up.host } }, (x) => { s.writeHead(x.statusCode, x.headers); x.pipe(s); });
  p.on('error', () => { s.statusCode = 502; s.end(); }); q.pipe(p); });
  srv.on('connection', (c) => { socks.add(c); c.on('close', () => socks.delete(c)); }); srv.listen(PORT, () => r()); });
const off = () => new Promise((r) => { srv.close(r); socks.forEach((c) => c.destroy()); });
const { call } = await asUser('Chủ'), WS = (process.env.WS ?? '1280,390,320').split(',').map(Number);
const hds = async () => (await call('GET', 'sales/invoices')).invoices, custs = async () => { const c = await call('GET', 'sales/customers'); return c.customers ?? c; };
await call('PUT', 'off/cfg', { code: CODE, on: true, ban: true });

for (const W of WS) {
  const ph = W < 1024, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'off5-')), KN = 'Khách Nợ Cũ ' + W, NM = 'Khách Mới Mất Mạng ' + W, PHN = '0977 5' + String(W).padStart(5, '0');
  const kh = await call('POST', 'sales/customers', { name: KN, type: 'than', group: 'Lẻ', member: false, phone: '0913 00' + W, limit: 500000, debt: 0, points: 0, notes: [], billOpts: {}, d0: 50000 });
  await on();
  let cx, pg;
  const go = async () => { cx = await chromium.launchPersistentContext(dir, { viewport: { width: W, height: 860 }, timezoneId: 'Asia/Ho_Chi_Minh', ...(ph ? { isMobile: true, hasTouch: true } : {}) }); pg = cx.pages()[0] ?? await cx.newPage(); pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => void d.accept().catch(() => {})); };
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/off5-${n}-${W}.png` }) : null);
  const w = (t = 400) => pg.waitForTimeout(t), kb = () => pg.keyboard;
  const pin = async () => { await pg.getByTestId('pinbox').waitFor(); await pg.locator('#ucards button', { hasText: 'Chủ' }).first().click(); await kb().type('204816'); };
  const pos = async () => { await pg.locator('#q').waitFor({ timeout: 30000 }); await w(900); const b = pg.getByRole('button', { name: /TIẾP TỤC BÁN/i }); if (await b.count()) await b.click(); };
  const chip = (k, t = 40000) => pg.locator(`[data-testid=off-chip][data-k=${k}]:visible`).waitFor({ timeout: t });
  const lay = () => pg.evaluate(() => { const o = [...document.querySelectorAll('[data-testid=off-chip],[data-modal] *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && !e.closest('.sr-only,.overflow-x-auto,.overflow-auto') && (b.right > innerWidth + 1 || b.left < -1); }); return (document.documentElement.scrollWidth > innerWidth + 1 ? 'trang tràn ' : '') + o.slice(0, 3).map((e) => e.tagName + '.' + String(e.className?.baseVal ?? e.className).slice(0, 50)).join(' | '); });
  const small = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetHeight && e.offsetHeight < 43).map((e) => e.textContent).join(), sel);
  const add = async (n = 1) => { for (let i = 0; i < n; i++) { await pg.locator('#q').fill('0893100000001'); await w(300); await pg.locator('#q').press('Enter'); await w(350); } };
  const nb = async () => { await pg.locator('[aria-label="Bill mới"]:visible').first().click(); await w(); };
  const esc = async () => { for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb().press('Escape'); await w(300); } };
  const khach = async (n) => { await pg.locator('#q').focus(); await kb().press('F4'); await w(500); await kb().type(n); await w(600); await pg.locator('[data-testid=cust-list] button', { hasText: n }).first().click(); await w(500); };
  const tien = async (pm) => { await pg.locator('#q').focus(); await kb().press('F9'); await pg.locator('#py-ok').waitFor({ timeout: 8000 }); await w(300); if (pm) await pg.locator(`[data-pm=${pm}]`).click(); await w(200); };
  const xong = async () => { await pg.locator('#py-ok').click(); await pg.getByTestId('off-done').waitFor({ timeout: 12000 }); return pg.getByTestId('off-tam').innerText(); };
  const moi = async () => { await pg.getByTestId('off-new').click(); await pg.getByTestId('off-done').waitFor({ state: 'detached' }); await w(300); };
  const db = (f) => pg.evaluate(async (f) => { const d = await new Promise((r) => { const q = indexedDB.open('spos-off'); q.onsuccess = () => r(q.result); }), t = d.transaction(['kv', 'queue']), g = (q) => new Promise((r) => { q.onsuccess = () => r(q.result); }); const x = f === 'meta' ? await g(t.objectStore('kv').get('meta')) : (await g(t.objectStore(f).getAll())).map((b) => (b.kind ?? 'ban') + ':' + b.tam); d.close(); return x; }, f);

  await go(); await pg.goto(U); await pin(); await pos();
  await pg.goto(U + '#/cai-dat?m=off'); await pg.locator('#off-here:enabled').click(); await pg.locator('[data-modal] input').last().fill('Máy Đợt 4 ' + W); await kb().press('Enter');
  await pg.locator('[data-testid=off-mine][data-ok=true]').waitFor({ timeout: 30000 });
  for (let i = 0; i < 40 && !(await db('meta'))?.ban; i++) await w(500);
  const no = (await call('GET', 'off/cfg')).mays.find((m) => m.name === 'Máy Đợt 4 ' + W).no, T = (n) => `T${no}-${String(n).padStart(4, '0')}`;
  await pg.goto(U + '#/'); await pg.reload(); await pos(); await w(3000);
  const n0 = (await hds()).length;
  await off(); await chip('off');

  /* 1 · khách mới → bill bán cho khách đó */
  await pg.locator('#q').focus(); await kb().press('F4'); await pg.getByTestId('cust-new').click(); await pg.locator('#nc-n').waitFor();
  await pg.locator('#nc-n').fill(NM); await pg.locator('#nc-n0').fill(PHN); await w(200);
  ok(await pg.getByTestId('nc-off').isVisible() && await pg.locator('#nc-lim').isDisabled() && !(await lay()), `${W}: Khách mới lúc mất kết nối: ghi rõ lưu trên máy, hạn mức khoá, không tràn ${await lay()}`); await shot('nc');
  await pg.getByTestId('nc-save').click(); await pg.locator('#nc-n').waitFor({ state: 'detached' }); await w(400);
  ok((await db('queue')).includes('khach:' + T(1)), `${W}: khách mới lưu trên máy ${T(1)}`);
  await add(1); await tien('cash'); ok(await xong() === T(2), `${W}: bán cho khách mới → ${T(2)}`); await moi();

  /* 2 · giao hàng (khách lẻ) */
  await nb(); await add(1); await pg.locator('#q').focus(); await kb().press('F8'); await pg.locator('#sh-p').waitFor({ timeout: 8000 });
  ok(!(await pg.locator('#sh-d option[value=new]').count()), `${W}: giao hàng mở được, không thêm xe ngoài mới`);
  await pg.locator('#sh-p').fill('0988 111 222'); await pg.locator('#sh-a').fill('12 Lê Lợi'); await w(200); await shot('ship'); ok(!(await lay()), `${W}: hộp giao không tràn ${await lay()}`);
  await pg.locator('#sh-ok').click(); await w(500); await tien('cash'); ok(await xong() === T(3), `${W}: bill giao hàng → ${T(3)}`); await moi();

  /* 3 · khách lấy sau (để sau hết, khách tự đến lấy) */
  await nb(); await add(1); await tien('cash'); await pg.getByTestId('ls-on').click(); await pg.locator('#lt-go').waitFor();
  await pg.locator('#lt-m-ship').click(); await pg.locator('#lt-none').click(); await pg.locator('#lt-wph').fill('0988 333 444'); await pg.locator('#lt-go').click(); await w(300);
  ok(/Đơn đặt giao sau cần máy chủ/.test(await pg.getByTestId('lt-err').innerText()), `${W}: đơn đặt giao sau → báo cần máy chủ`);
  await pg.locator('#lt-m-pickup').click(); await pg.locator('#lt-wnm').fill('Anh áo xanh'); await pg.locator('#lt-go').click(); await w(500);
  if (await pg.locator('[data-pm=cash]').count()) await pg.locator('[data-pm=cash]').click();
  ok(await xong() === T(4), `${W}: khách lấy sau → ${T(4)}`); await moi();

  /* 4 · thu nợ */
  await pg.locator('#q').focus(); await kb().press('Alt+D'); await w(500); await kb().type(KN); await w(500); await kb().press('Enter'); await pg.getByTestId('debt-off').waitFor({ timeout: 8000 });
  ok((await pg.getByTestId('debt-cur').innerText()).includes('50.000') && !(await pg.locator('#dp-disc').count()) && !(await lay()), `${W}: thu nợ lúc mất kết nối: nợ 50.000, không giảm nợ, không tràn ${await lay()}`); await shot('debt');
  await pg.locator('#dp-cash').fill('30000'); await pg.locator('#dp-cash').press('Tab'); await w(200); await pg.locator('#dt-save').click();
  await pg.getByTestId('debt-rcp').waitFor({ timeout: 8000 }); ok((await pg.getByTestId('debt-rcp').innerText()).includes(T(5)) && await pg.getByTestId('debt-tam').isVisible(), `${W}: phiếu thu số tạm ${T(5)}, ghi "lưu trên máy"`); await shot('debt-done'); await esc();

  /* 5 · báo giá cho khách có sẵn */
  await nb(); await add(2); await khach(KN);
  if (ph) { await pg.locator('#q').focus(); await kb().press('Control+k'); await w(400); await kb().type('luu bao gia'); await w(400); await kb().press('Enter'); } else { await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); }
  await pg.locator('#qe-save').waitFor(); await shot('bg'); ok(!(await lay()), `${W}: hộp báo giá không tràn ${await lay()}`);
  await pg.locator('#qe-save').click(); await pg.locator('#qe-save').waitFor({ state: 'detached', timeout: 8000 }); await w(600); await esc();
  ok((await db('queue')).includes('bg:' + T(6)), `${W}: báo giá lưu trên máy ${T(6)}`);

  /* 6 · cần mua */
  if (ph) { await pg.getByTestId('p-more').click(); await pg.getByTestId('p-cm').click(); } else { await pg.locator('#q').blur(); await kb().press('Alt+Shift+M'); }
  await pg.locator('#cm-q').waitFor(); await pg.locator('#cm-q').fill('0893100000001'); await w(500); await kb().press('Enter'); await w(500);
  await pg.getByTestId('cm-n').first().fill('12'); await w(200); await pg.getByTestId('cm-add').click(); await w(800); await esc();
  ok((await db('queue')).includes('mua:' + T(7)), `${W}: Cần mua lưu trên máy ${T(7)}`);

  /* hộp chờ gửi */
  await pg.locator('[data-testid=off-chip]:visible').click(); await pg.getByTestId('off-sum').waitFor(); const bx = (await pg.getByTestId('off-sum').innerText()).replace(/\s+/g, ' ');
  ok(/3 bill/.test(bx) && /1 khách mới/.test(bx) && /1 thu nợ/.test(bx) && /1 báo giá/.test(bx) && /1 cần mua/.test(bx), `${W}: hộp chờ gửi ghi từng loại: ${bx}`);
  ok(!(await lay()) && !(await small('[data-testid=off-box] button')), `${W}: hộp chờ gửi không tràn, nút ≥ 44px ${await lay()}`); await shot('box'); await esc();

  /* có máy chủ: PIN → gửi đủ, đối chiếu */
  await w(1000); await on(); /* phiên đăng nhập còn → máy tự gửi; hết phiên thì hỏi PIN */
  for (let i = 0; i < 80 && (await db('queue')).length; i++) { if (await pg.locator('[data-testid=off-chip][data-k=pin]:visible').count()) { await pg.locator('[data-testid=off-chip]:visible').click(); await pin(); await pos(); } await w(500); }
  ok(!(await db('queue')).length, `${W}: gửi hết hàng chờ`);
  const cs = await custs(), nc = cs.filter((x) => x.name === NM), h = (await hds()).filter((x) => String(x.tam).startsWith(`T${no}-`));
  ok(nc.length === 1, `${W}: một hồ sơ khách mới (${nc.map((x) => x.id)})`);
  ok(h.length === 3 && (await hds()).length === n0 + 3, `${W}: 3 bill → 3 HĐ (${h.map((x) => x.tam + '=' + x.no).join(' ')})`);
  ok(h.find((x) => x.tam === T(2))?.cid === nc[0]?.id || h.find((x) => x.tam === T(2))?.cust === NM || JSON.stringify(h.find((x) => x.tam === T(2)) ?? {}).includes(NM), `${W}: HĐ ${T(2)} vào hồ sơ khách mới`);
  const sh = (await call('GET', 'sales/ships?days=1')).ships, hd3 = h.find((x) => x.tam === T(3))?.no, hd4 = h.find((x) => x.tam === T(4))?.no;
  ok(sh.some((s) => s.hd === hd3 && s.addr === '12 Lê Lợi') && sh.some((s) => s.hd === hd4), `${W}: có phiếu giao ${hd3} + phiếu lấy sau ${hd4}`);
  ok(cs.find((x) => x.id === kh.id)?.debt === 20000, `${W}: nợ khách 50.000 − 30.000 = ${cs.find((x) => x.id === kh.id)?.debt}`);
  const docs = await call('GET', 'docs'), bg = (docs.docs ?? docs).filter((d) => d.cid === kh.id && d.kind === 'quote');
  ok(bg.length === 1, `${W}: báo giá thật ${bg.map((d) => d.no)}`);
  const need = (await call('GET', 'purchase')).need ?? [];
  ok(need.some((x) => x.pid === 'keo' && x.qty >= 12), `${W}: Cần mua có keo ≥ 12`);
  const ox = (await call('GET', 'off/sales')).rows.filter((r) => r.tam.startsWith(`T${no}-`) && r.st === 'xem');
  ok(!ox.length, `${W}: không việc nào kẹt ở Cần xem ${ox.map((r) => r.tam + ' ' + r.err?.message)}`);
  await cx.close(); await off(); fs.rmSync(dir, { recursive: true, force: true });
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `OFF5: ${fail} FAIL` : 'OFF5: tất cả PASS'); process.exit(fail ? 1 : 0);
