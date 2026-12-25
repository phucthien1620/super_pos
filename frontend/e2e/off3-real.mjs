/* OFF-1 Đợt 2 trên MÁY CHỦ THẬT, 1280 / 390 / 320: bán khi mất kết nối, tự gửi bù. "Tắt máy chủ" = đóng hẳn cổng chuyển tiếp, cắt mọi kết nối.
   công tắc riêng tắt = như Đợt 1 · bật: bán tiền mặt, ghi nợ (vượt hạn mức có lý do), máy tự trừ tồn · giao hàng mở được (Đợt 4) · đóng trình duyệt, mở bằng mã: bill chờ + giỏ dở còn, bán tiếp CK
   có máy chủ: PIN → tự gửi, mỗi bill một HĐ, đúng giờ bán · câu trả lời mất giữa chừng: ≤ 10 giây lưu trên máy, vẫn một HĐ · gỡ máy khi còn bill: bill không mất, Chủ gửi được
   Cần xem: lập lại · tìm bằng số tạm · dòng báo Sổ quỹ, Báo cáo · nhắc trước khi kiểm kho. Hàng, khách, số là ví dụ. */
import { chromium } from 'playwright';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { asUser, BASE } from './seed.mjs';

const PORT = 4196, U = `http://localhost:${PORT}/`, CODE = '730518', up = new URL(BASE);
let fail = 0, srv = null, nuot = false /* chuyển lệnh bán tới máy chủ nhưng không trả lời về */; const socks = new Set(), errs = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const on = () => new Promise((r) => { srv = http.createServer((q, s) => {
  const cam = nuot && q.method === 'POST' && q.url.includes('sales/invoices'), p = http.request({ host: up.hostname, port: up.port, path: q.url, method: q.method, headers: { ...q.headers, host: up.host } }, (x) => { if (cam) { x.resume(); return; } s.writeHead(x.statusCode, x.headers); x.pipe(s); });
  p.on('error', () => { s.statusCode = 502; s.end(); }); q.pipe(p); });
  srv.on('connection', (c) => { socks.add(c); c.on('close', () => socks.delete(c)); }); srv.listen(PORT, () => r()); });
const off = () => new Promise((r) => { srv.close(r); socks.forEach((c) => c.destroy()); });
const { call } = await asUser('Chủ'), WS = (process.env.WS ?? '1280,390,320').split(',').map(Number);
const hds = async () => (await call('GET', 'sales/invoices')).invoices, keoSt = async () => (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').stock;
await call('PUT', 'off/cfg', { code: CODE, on: true, ban: false });

for (const W of WS) {
  const ph = W < 1024, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'off3-')), KN = 'Khách Mất Mạng ' + W;
  const kh = await call('POST', 'sales/customers', { name: KN, type: 'than', group: 'Lẻ', member: false, phone: '0912 00' + W, limit: 100000, debt: 0, points: 0, notes: [], billOpts: {} });
  await on();
  let cx, pg;
  const go = async () => { cx = await chromium.launchPersistentContext(dir, { viewport: { width: W, height: 860 }, timezoneId: 'Asia/Ho_Chi_Minh', ...(ph ? { isMobile: true, hasTouch: true } : {}) }); pg = cx.pages()[0] ?? await cx.newPage(); pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => void d.accept().catch(() => {})); };
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/off3-${n}-${W}.png` }) : null);
  const w = (t = 400) => pg.waitForTimeout(t), kb = () => pg.keyboard, body = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
  const pin = async () => { await pg.getByTestId('pinbox').waitFor(); await pg.locator('#ucards button', { hasText: 'Chủ' }).first().click(); await kb().type('204816'); };
  const pos = async () => { await pg.locator('#q').waitFor({ timeout: 30000 }); await w(900); const b = pg.getByRole('button', { name: /TIẾP TỤC BÁN/i }); if (await b.count()) await b.click(); };
  const chip = (k, t = 40000) => pg.locator(`[data-testid=off-chip][data-k=${k}]:visible`).waitFor({ timeout: t });
  const lay = () => pg.evaluate(() => { const o = [...document.querySelectorAll('[data-testid=off-chip],[data-testid=off-login] *,[data-testid=off-set] *,[data-modal] *,[data-testid=off-news] *,[data-testid=off-lag] *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && !e.closest('[data-testid=off-see],.sr-only,.overflow-x-auto') && (b.right > innerWidth + 1 || b.left < -1); }); return (document.documentElement.scrollWidth > innerWidth + 1 ? 'trang tràn ' : '') + o.slice(0, 3).map((e) => e.tagName + '.' + String(e.className?.baseVal ?? e.className).slice(0, 50)).join(' | '); });
  const small = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetHeight && e.offsetHeight < 43).map((e) => e.textContent).join(), sel);
  const add = async (n = 1) => { for (let i = 0; i < n; i++) { await pg.locator('#q').fill('0893100000001'); await w(300); await pg.locator('#q').press('Enter'); await w(350); } };
  const khach = async () => { await pg.locator('#q').focus(); await kb().press('F4'); await w(500); await kb().type(KN); await w(600); await pg.locator('[data-testid=cust-list] button', { hasText: KN }).first().click(); await w(500); };
  const tien = async (pm) => { await pg.locator('#q').focus(); await kb().press('F9'); await pg.locator('#py-ok').waitFor({ timeout: 8000 }); await w(300); if (pm) await pg.locator(`[data-pm=${pm}]`).click(); await w(200); };
  const xong = async () => { await pg.locator('#py-ok').click(); await pg.getByTestId('off-done').waitFor({ timeout: 12000 }); const t = await pg.getByTestId('off-tam').innerText(); return t; };
  const moi = async () => { await kb().press('Enter'); await pg.getByTestId('off-done').waitFor({ state: 'detached' }); await w(300); };
  const db = (f) => pg.evaluate(async (f) => { const d = await new Promise((r) => { const q = indexedDB.open('spos-off'); q.onsuccess = () => r(q.result); }), t = d.transaction(['kv', 'queue', 'sent']), g = (q) => new Promise((r) => { q.onsuccess = () => r(q.result); }); const x = f === 'key' ? (await g(t.objectStore('kv').get('dev')))?.key : f === 'meta' ? await g(t.objectStore('kv').get('meta')) : (await g(t.objectStore(f).getAll())).map((b) => b.tam); d.close(); return x; }, f);
  const ton = () => pg.evaluate(() => document.querySelector('[data-pid=keo]')?.textContent ?? '');

  await go(); await pg.goto(U); await pin(); await pos();
  await pg.goto(U + '#/cai-dat?m=off'); await pg.locator('#off-here:enabled').click(); await pg.locator('[data-modal] input').last().fill('Máy bán ' + W); await kb().press('Enter');
  await pg.locator('[data-testid=off-mine][data-ok=true]').waitFor({ timeout: 30000 });
  if (W === WS[0]) { /* công tắc riêng tắt → đúng như Đợt 1 */
    await pg.goto(U + '#/'); await pos(); await w(2500); await add(); await off(); await chip('off');
    ok(/vẫn xem được giá/.test(await pg.locator('[data-testid=off-chip]:visible').innerText()), `${W}: chưa bật thanh toán → chip như Đợt 1`);
    await kb().press('F9'); await w(); ok(!(await pg.locator('#py-ok').count()) && /chưa bật thanh toán khi mất kết nối/.test(await body()), `${W}: chưa bật → F9 khoá, có lý do`);
    await on(); await pg.locator('[data-testid=off-chip]').first().waitFor({ state: 'detached', timeout: 40000 }); await pg.goto(U + '#/cai-dat?m=off'); await pg.locator('#off-ban:enabled').click();
    await pg.waitForFunction(() => document.querySelector('#off-ban')?.checked); ok(!(await lay()), `${W}: công tắc thanh toán, không tràn ${await lay()}`); await shot('set');
  }
  for (let i = 0; i < 40 && !(await db('meta'))?.ban; i++) await w(500);
  ok((await db('meta'))?.ban, `${W}: máy nhận công tắc thanh toán`);
  const no = (await call('GET', 'off/cfg')).mays.find((m) => m.name === 'Máy bán ' + W).no, T = (n) => `T${no}-${String(n).padStart(4, '0')}`;
  await pg.goto(U + '#/'); await pg.reload(); await pos(); await w(3000);
  const s0 = await keoSt(), n0 = (await hds()).length, t0 = Date.now();

  await off(); await chip('off'); ok(/vẫn bán được/.test(await pg.locator('[data-testid=off-chip]:visible').innerText()), `${W}: mất máy chủ → chip "vẫn bán được"`);
  if (await pg.locator('[aria-label="Bill mới"]:visible').count()) { await pg.locator('[aria-label="Bill mới"]:visible').first().click(); await w(); }
  await add(2); await tien('cash');
  ok((ph ? /LƯU TRÊN MÁY/.test(await pg.locator('#py-ok').innerText()) : await pg.getByTestId('py-off').isVisible()) && !(await lay()), `${W}: thanh toán ghi rõ "lưu trên máy", không tràn ${await lay()}`); await shot('pay');
  ok(await xong() === T(1), `${W}: bán tiền mặt → số tạm ${T(1)}`); ok(!(await lay()) && !(await small('[data-testid=off-done] button')), `${W}: màn đã bán không tràn ${await lay()}`); await shot('done');
  await pg.getByRole('button', { name: 'Xem bill', exact: true }).click(); ok((await pg.getByTestId('off-see').innerText()).includes(T(1)), `${W}: xem bill có số tạm`); await shot('see'); await kb().press('Escape'); await w();
  await pg.getByTestId('off-new').focus(); await moi(); ok(/1 bill chờ gửi/.test(await pg.locator('[data-testid=off-chip]:visible').innerText()), `${W}: chip "1 bill chờ gửi"`);
  await pg.locator('#q').fill('keo dán'); await w(700); ok((await ton()).includes(String(s0 - 2)), `${W}: máy tự trừ tồn còn ${s0 - 2}`); await pg.locator('#q').fill(''); await w(300);

  /* ghi nợ: vượt hạn mức có lý do, trong hạn mức thì bán được */
  await add(5); await khach(); await tien('debt'); await w(300);
  const lm = await pg.locator('[data-modal]').last().innerText(); ok(/Vượt hạn mức|vượt hạn mức/.test(lm), `${W}: ghi nợ 120.000 quá hạn mức 100.000 → báo`); await shot('limit'); ok(!(await lay()), `${W}: không tràn ${await lay()}`);
  await kb().press('Escape'); await w();
  if (ph) { await pg.evaluate(() => document.querySelector('.bg-black\\/35')?.click()); await w(); }
  await pg.locator('[aria-label="Bill mới"]:visible').first().click(); await w(); await add(2); await khach(); await tien('debt');
  ok(/nợ lúc/.test(await pg.getByTestId('py-debtoff').innerText()), `${W}: ghi nợ ghi rõ số nợ lấy lúc nào`);
  ok(await xong() === T(2), `${W}: ghi nợ 48.000 → ${T(2)}`); await moi();

  /* giỏ dở */
  await pg.locator('[aria-label="Bill mới"]:visible').first().click(); await w(); await add(1);
  /* đóng hẳn trình duyệt lúc máy chủ tắt */
  await w(1500); await cx.close(); await go(); await pg.goto(U); await pg.locator('#off-code:enabled').waitFor({ timeout: 30000 });
  ok(/2 bill chờ gửi/.test(await pg.getByTestId('off-login').innerText()) && !(await lay()), `${W}: mở lại lúc máy chủ tắt → màn mã báo 2 bill chờ`); await shot('code');
  await pg.selectOption('#off-who', { label: 'Chủ' }); await pg.focus('#off-code'); await kb().type(CODE); await pos(); await w(800);
  const tabs = await pg.getByTestId('btab').count(); ok(tabs >= 2, `${W}: giỏ dở còn nguyên (${tabs} giỏ)`);
  await pg.locator('#q').fill('keo dán'); await w(700); ok((await ton()).includes(String(s0 - 4)), `${W}: mở lại vẫn trừ đúng tồn ${s0 - 4}`); await pg.locator('#q').fill('');
  await pg.locator('[aria-label="Bill mới"]:visible').first().click(); await w(); await add(3); await tien('ck'); ok(/Xem điện thoại nhận tiền/.test(await pg.getByTestId('py-ckoff').innerText()), `${W}: chuyển khoản nhắc xem điện thoại`);
  ok(await xong() === T(3), `${W}: vào bằng mã, bán CK → ${T(3)}`); ok(/xem điện thoại nhận tiền/.test(await pg.getByTestId('off-done').innerText()), `${W}: màn đã bán nhắc tiền CK`); await moi();
  await pg.locator('[data-testid=off-chip]:visible').click(); await pg.getByTestId('off-sum').waitFor(); const bx = await pg.getByTestId('off-box').innerText();
  ok(/3 bill · 168\.000đ/.test(bx) && [1, 2, 3].every((n) => bx.includes(T(n))) && !(await lay()) && !(await small('[data-testid=off-box] button')), `${W}: hộp bill chờ: 3 bill 168.000đ, không tràn ${await lay()}`); await shot('box'); await kb().press('Escape'); await w();
  await add(1); await pg.locator('#q').focus(); await kb().press('F8'); await w(600); await shot('f8'); ok(await pg.locator('[data-modal]').count() > 0, `${W}: giao hàng mở được khi mất kết nối (Đợt 4)`); while (await pg.locator('[data-modal]').count()) { await kb().press('Escape'); await w(300); }

  /* máy chủ có lại: PIN → gửi đủ */
  await w(1500); await on(); await chip('pin'); ok(/gõ PIN để gửi 3 bill/.test(await pg.locator('[data-testid=off-chip]:visible').innerText()) && !(await lay()), `${W}: có máy chủ → "gõ PIN để gửi 3 bill"`); await shot('pin');
  await pg.locator('[data-testid=off-chip]:visible').click(); await pin(); await pos(); await chip('xong', 30000).catch(() => {}); await shot('sent');
  for (let i = 0; i < 40 && (await db('queue')).length; i++) await w(500);
  let h = (await hds()).filter((x) => String(x.tam).startsWith(`T${no}-`)); ok(!(await db('queue')).length && h.length === 3 && (await hds()).length === n0 + 3, `${W}: gửi đủ 3 bill, mỗi bill một HĐ (${h.map((x) => x.tam + '=' + x.no).join(' ')})`);
  ok(await keoSt() === s0 - 7, `${W}: tồn máy chủ ${s0} − 7`);
  const c1 = (await call('GET', 'sales/customers')); ok((c1.customers ?? c1).find((x) => x.id === kh.id)?.debt === 48000, `${W}: nợ khách 48.000`);
  ok(h.every((x) => x.gui), `${W}: HĐ có giờ gửi bù`);

  /* câu trả lời mất đúng lúc bấm HOÀN TẤT */
  await w(800); await pg.locator('[aria-label="Bill mới"]:visible').first().click(); await w(); await add(1); await tien('cash'); nuot = true; const t8 = Date.now(); await pg.locator('#py-ok').click(); await pg.getByTestId('off-done').waitFor({ timeout: 14000 }); const s8 = (Date.now() - t8) / 1000; nuot = false;
  ok(s8 < 10 && await pg.getByTestId('off-tam').innerText() === T(4), `${W}: máy chủ không trả lời → ${s8.toFixed(1)} giây lưu trên máy ${T(4)}`); await moi();
  for (let i = 0; i < 80 && (await db('queue')).length; i++) await w(500);
  h = (await hds()); ok(!(await db('queue')).length && h.length === n0 + 4 && h.filter((x) => x.tam === T(4)).length === 1 && await keoSt() === s0 - 8, `${W}: gửi bù đúng bill đó → vẫn một HĐ, trừ kho một lần`);

  /* tìm bằng số tạm */
  const hd1 = h.find((x) => x.tam === T(1)).no; await pg.locator('#q').fill(T(1)); await pg.getByTestId('doc-hit').waitFor({ timeout: 8000 }); await w(700);
  ok((await pg.getByTestId('doc-sum').innerText()).includes(hd1), `${W}: gõ ${T(1)} ở ô tìm → ${hd1}`); await shot('tam'); await kb().press('Enter'); await w(900); ok((await body()).includes(hd1), `${W}: Enter mở ${hd1}`); await shot('hist');
  while (await pg.locator('[data-modal]').count()) { await kb().press('Escape'); await w(300); }

  /* bill không lập được → Cần xem */
  const key = await db('key'), meta = await db('meta');
  const r = await pg.request.post(BASE + 'api/v1/off/sales', { headers: { 'X-Off-Key': key, Authorization: 'Bearer ' + (await (await pg.request.post(BASE + 'api/v1/auth/pin', { data: { user: (await (await pg.request.get(BASE + 'api/v1/auth/users')).json()).find((x) => x.name === 'Chủ').id, pin: '204816' } })).json()).access },
    data: { uid: 'xem-' + W, tam: T(90), by: meta.people.find((x) => x.name === 'Chủ').id, ma: true, at: new Date().toISOString(), gen: meta.gen, body: { uid: 'xem-' + W, cid: 'walk', need: 45000, pay: { cash: 45000 }, change: 0, lines: [{ pid: 'da-xoa', vid: null, unit: 'cái', qty: 3, total: 45000, nm: 'Van khoá kiểu cũ đã bỏ khỏi danh mục' }] } } });
  ok(r.status() === 201 && (await r.json()).st === 'xem', `${W}: hàng không còn → giữ lại, không mất (${r.status()})`);
  await pg.goto(U + '#/so-quy'); await pg.reload(); await pg.getByTestId('off-news').waitFor({ timeout: 20000 }); const nw = await pg.getByTestId('off-news').innerText(); ok(/1 bill chưa lập được hoá đơn/.test(nw) && !(await lay()), `${W}: Sổ quỹ báo bill chưa vào sổ, không tràn ${await lay()}`); await shot('quy');
  await pg.goto(U + '#/bao-cao'); await pg.getByTestId('off-news').waitFor({ timeout: 20000 }); ok(!(await lay()), `${W}: Báo cáo có dòng báo, không tràn ${await lay()}`); await shot('bc');
  await pg.getByTestId('off-news').getByRole('button', { name: 'Xem' }).click(); await pg.getByTestId('ox-list').waitFor(); if (ph) await pg.locator(`[data-tam="${T(90)}"]`).click(); await pg.getByTestId('ox-det').waitFor(); ok(!(await lay()) && !(await small('[data-testid=ox-det] button')), `${W}: Cần xem không tràn, nút ≥ 44px ${await lay()} ${await small('[data-testid=ox-det] button')}`); await shot('xem');
  await pg.getByTestId('ox-det').getByRole('button', { name: /thành hàng gõ tay/ }).click(); await pg.getByTestId('ox-none').waitFor({ timeout: 10000 }).catch(async () => ok(false, 'Cần xem: ' + (await pg.locator('[data-modal]').last().innerText()).replace(/\s+/g, ' '))); const hx = (await hds()).find((x) => x.tam === T(90)); ok(hx?.total === 45000 || hx?.need === 45000 || !!hx, `${W}: ghi thành hàng gõ tay → ${hx?.no}, hết việc`); await kb().press('Escape');

  /* nhắc trước khi kiểm kho (máy khác còn bill): giả câu trả lời của máy chủ */
  await pg.route('**/off/sales*', async (x) => { const a = await x.fetch(), j = await a.json(); await x.fulfill({ response: a, json: { ...j, lag: [{ no: 9, name: 'Điện thoại giao hàng', pend: 2, seen: new Date().toISOString() }] } }); });
  await pg.goto(U + '#/kho'); await pg.reload(); await pg.locator('[data-tab=kk]').click(); await pg.locator('#kk-new').click(); await pg.getByTestId('off-lag').waitFor({ timeout: 15000 }); ok(/T9 Điện thoại giao hàng \(2 bill chờ gửi\)/.test(await pg.getByTestId('off-lag').innerText()) && !(await lay()), `${W}: tạo đợt kiểm → nhắc máy còn bill ${await lay()}`); await shot('kk'); await pg.unroute('**/off/sales*'); while (await pg.locator('[data-modal]').count()) { await kb().press('Escape'); await w(300); }

  /* gỡ máy khi còn bill chờ: bill không mất, Chủ đăng nhập là gửi được */
  await pg.goto(U + '#/'); await pos(); await w(1500); await off(); await chip('off'); await pg.locator('[aria-label="Bill mới"]:visible').first().click(); await w(); await add(1); await tien('cash'); const t5 = await xong(); await moi(); await pg.reload(); await pg.locator('#off-code:enabled').waitFor({ timeout: 30000 });
  await call('DELETE', 'off/mays/' + (await call('GET', 'off/cfg')).mays.find((m) => m.no === no).id); await on(); await pg.reload(); await pg.locator('#q, [data-testid=pinbox]').first().waitFor({ timeout: 30000 }); if (await pg.getByTestId('pinbox').count()) await pin(); await pos();
  for (let i = 0; i < 40 && (await db('queue')).length; i++) await w(500);
  ok(!(await db('queue')).length && (await hds()).filter((x) => x.tam === t5).length === 1, `${W}: gỡ máy khi còn ${t5} → bill không mất, Chủ đăng nhập là gửi xong`);
  ok((await hds()).every((x) => !x.tam || x.no), `${W}: ${Math.round((Date.now() - t0) / 1000)} giây`);
  await cx.close(); await off(); fs.rmSync(dir, { recursive: true, force: true });
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `OFF3: ${fail} FAIL` : 'OFF3: tất cả PASS'); process.exit(fail ? 1 : 0);
