/* OFF-1 Đợt 1 trên MÁY CHỦ THẬT, 1280 / 390 / 320. Hàng, khách, số là ví dụ. Trình duyệt đi qua cổng chuyển tiếp của bài này (4198): "tắt máy chủ" = đóng hẳn cổng, cắt mọi kết nối.
   mặc định tắt: không SW, không bản sao · Chủ đặt mã, bật, bật máy · bản sao trên đĩa không vốn · mất máy chủ: chip, thanh toán khoá, màn khác chặn ·
   đóng trình duyệt, mở lại khi máy chủ tắt: vào bằng mã, tìm ra đúng giá, không vốn · có máy chủ lại: PIN → đủ dữ liệu, vốn trên máy chủ còn nguyên · cập nhật phần đổi · gỡ máy xoá sạch. */
import { chromium } from 'playwright';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { asUser, BASE } from './seed.mjs';

const PORT = 4198, U = `http://localhost:${PORT}/`, CODE = '730518', up = new URL(BASE);
let fail = 0, srv = null, swX = ''; const socks = new Set(), errs = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const on = () => new Promise((r) => { srv = http.createServer((q, s) => {
  const p = http.request({ host: up.hostname, port: up.port, path: q.url, method: q.method, headers: { ...q.headers, host: up.host, ...(swX ? { 'if-none-match': '', 'if-modified-since': '', 'accept-encoding': 'identity' } : {}) } }, (x) => {
    if (q.url.startsWith('/sw.js') && swX) { let b = ''; x.setEncoding('utf8'); x.on('data', (d) => { b += d; }); x.on('end', () => { s.writeHead(200, { 'content-type': 'text/javascript' }); s.end(b.replace(/spos-app-\w+/, 'spos-app-' + swX)); }); return; } /* giả bản phần mềm mới */
    s.writeHead(x.statusCode, x.headers); x.pipe(s); });
  p.on('error', () => { s.statusCode = 502; s.end(); }); q.pipe(p); });
  srv.on('connection', (c) => { socks.add(c); c.on('close', () => socks.delete(c)); }); srv.listen(PORT, () => r()); });
const off = () => new Promise((r) => { srv.close(r); socks.forEach((c) => c.destroy()); });
const { call } = await asUser('Chủ');
const von0 = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').costFix;

const WS = (process.env.WS ?? '1280,390,320').split(',').map(Number); /* WS=390: chạy riêng một cỡ */
for (const W of WS) {
  const ph = W < 1024, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'off1-'));
  const go = async () => { const c = await chromium.launchPersistentContext(dir, { viewport: { width: W, height: 860 }, timezoneId: 'Asia/Ho_Chi_Minh', ...(ph ? { isMobile: true, hasTouch: true } : {}) }); const p = c.pages()[0] ?? await c.newPage(); p.on('pageerror', (e) => errs.push(W + ': ' + e.message)); return [c, p]; };
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/off1-${n}-${W}.png` }) : null);
  const pin = async (who) => { await pg.getByTestId('pinbox').waitFor(); await pg.locator('#ucards button', { hasText: who }).first().click(); await pg.keyboard.type('204816'); };
  const pos = async () => { await pg.locator('#q').waitFor({ timeout: 30000 }); };
  const dong = async () => { await pg.waitForTimeout(900); const b = pg.getByRole('button', { name: /TIẾP TỤC BÁN/i }); if (await b.count()) await b.click(); }; /* Đợt 2: vào bằng mã cũng mở lại giỏ đang dở */
  const lay = () => pg.evaluate(() => { const o = [...document.querySelectorAll('[data-testid=off-chip],[data-testid=off-login] *,[data-testid=off-set] *,[data-testid=need-srv] *,[data-testid=off-box] *,[data-testid=t-ft]')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1 || (!/INPUT|SELECT|OPTION/.test(e.tagName) && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline')); }); return document.documentElement.scrollWidth <= innerWidth + 1 && !o.length ? '' : o.map((e) => e.outerHTML.slice(0, 120)).join(' | ') || 'trang tràn'; });
  const big = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetHeight && e.offsetHeight < 43).map((e) => e.textContent).join(), sel);
  const find = async (q) => { await pg.locator('#q').fill(q); await pg.waitForTimeout(700); return (await pg.locator('main').innerText()).replace(/\s+/g, ' '); };
  await call('PUT', 'off/cfg', { on: false }).catch(() => {});
  await on();
  let [cx, pg] = await go();
  await pg.goto(U); await pin('Chủ'); await pos();
  ok(await pg.evaluate(async () => !(await navigator.serviceWorker.getRegistrations()).length && !(await caches.keys()).length), `${W}: máy chưa bật → không giữ gì trên máy`);

  /* Hệ thống › Bán khi mất kết nối */
  await pg.goto(U + '#/cai-dat?m=off'); await pg.getByTestId('off-set').locator('#off-code-e').waitFor();
  if (W === WS[0]) {
    ok(await pg.locator('#off-on').isDisabled() && await pg.locator('#off-here').isDisabled(), `${W}: chưa đặt mã → chưa bật được`);
    await pg.click('#off-code-e'); await pg.fill('#off-code-i', '204816'); await pg.click('#off-code-s');
    ok(/PIN đăng nhập/.test(await pg.getByTestId('off-err').innerText()), `${W}: mã trùng PIN → từ chối`);
    await pg.fill('#off-code-i', CODE); await pg.keyboard.press('Enter'); await pg.locator('#off-code-i').waitFor({ state: 'detached' });
  }
  await pg.locator('#off-on:enabled').click(); await pg.locator('#off-here:enabled').click();
  await pg.locator('[data-modal] input').last().fill('Máy thử ' + W); await pg.keyboard.press('Enter');
  await pg.locator('[data-testid=off-mine][data-ok=true]').waitFor({ timeout: 30000 });
  const mine = await pg.getByTestId('off-mine').innerText();
  ok(/sẵn sàng/.test(mine) && /hàng, \d+ khách/.test(mine), `${W}: bật máy → "${mine.replace(/\s+/g, ' ').slice(0, 110)}"`);
  ok(!(await lay()), `${W}: trang cài đặt không tràn ${await lay()}`); ok(!(await big('[data-testid=off-set] button')), `${W}: nút cài đặt ≥ 44px ${await big('[data-testid=off-set] button')}`);
  await shot('set');

  /* bản sao trên đĩa: dò cả cây, dò cả con số vốn */
  const disk = await pg.evaluate(async (von) => {
    const db = await new Promise((r) => { const q = indexedDB.open('spos-off'); q.onsuccess = () => r(q.result); }), t = db.transaction(['kv', 'ps']);
    const all = (s) => new Promise((r) => { const q = t.objectStore(s).getAll(); q.onsuccess = () => r(q.result); }), [kv, ps] = [await all('kv'), await all('ps')]; db.close();
    const bad = []; const DN = ['cost', 'costFix', 'costCode', 'costAt', 'costR', 'lastR', 'quoteR', 'lastNcc', 'cA', 'tA', 'wage', 'sup', 'adjs'];
    const walk = (o, p) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (DN.includes(k) && v && !(typeof v === 'object' && !Object.keys(v).length)) bad.push(p + k); walk(v, p + k + '.'); } };
    walk(kv, ''); walk(ps, '');
    return { bad, n: ps.flat().length, von: JSON.stringify(ps).includes(':' + von + ','), ls: JSON.stringify({ ...localStorage }) + JSON.stringify(kv) };
  }, von0);
  ok(!disk.bad.length && !disk.von && disk.n > 3, `${W}: bản sao ${disk.n} hàng, không trường vốn ${disk.bad}`);
  ok(!disk.ls.includes(CODE) && !disk.ls.includes('204816'), `${W}: không có mã, PIN trên đĩa`);

  /* đang đăng nhập mà mất máy chủ */
  await pg.goto(U + '#/'); await pg.reload(); await pos(); await pg.waitForTimeout(3500);
  ok(!(await pg.getByTestId('off-chip').count()), `${W}: có máy chủ → không chip`);
  await find('keo dán'); await pg.locator('#q').press('Enter'); await pg.waitForTimeout(400); await find('');
  await off();
  await pg.locator('[data-testid=off-chip][data-k=off]:visible').waitFor({ timeout: 40000 });
  ok(await pg.locator('[data-testid=off-chip]:visible').count() === 1 && !(await pg.getByTestId('live-lost').count()), `${W}: mất máy chủ → một chip "${await pg.locator('[data-testid=off-chip]:visible').innerText()}"`);
  ok(!(await big('[data-testid=off-chip]')) && !(await lay()), `${W}: chip ≥ 44px, không tràn ${await lay()}`);
  ok(/lúc \d\d:\d\d/.test(await find('keo')), `${W}: ô hàng ghi tồn lúc mấy giờ`); ok(!(await lay()), `${W}: ô hàng không tràn ${await lay()}`); await shot('lost');
  await pg.keyboard.press('F9'); await pg.waitForTimeout(400);
  ok(!(await pg.locator('#pay-go, [data-testid=pay-prt]').count()) && /mất kết nối máy chủ/.test(await pg.locator('body').innerText()), `${W}: F9 → chưa thanh toán được, có lý do`);
  if (ph) { await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelector('.bg-black\\/35')?.click()); }
  await pg.locator('[data-testid=off-chip]:visible').click(); ok(/Hàng và giá lấy lúc/.test(await pg.getByTestId('off-box').innerText()) && !(await lay()), `${W}: bấm chip → hộp giờ lấy dữ liệu`); await shot('box');
  await pg.keyboard.press('Escape');
  await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await pg.getByTestId('need-srv').waitFor();
  ok(!(await lay()), `${W}: sang Mua hàng → "cần máy chủ"`); await shot('need');
  await on(); await pg.getByTestId('need-srv').waitFor({ state: 'detached', timeout: 30000 }); ok(true, `${W}: có lại máy chủ → màn tự mở`);

  const may = 'pos-bills-' + await pg.evaluate(() => localStorage.getItem('spos.machine')); /* đúng nháp của máy này, không nhận nhầm của cỡ màn trước */
  let dr = []; for (let i = 0; i < 40 && !dr.some((d) => d.id === may); i++) { await pg.waitForTimeout(500); dr = await call('GET', 'drafts'); }
  ok(dr.some((d) => d.id === may), `${W}: giỏ lập ngay trước lúc mất máy chủ → tự gửi lại khi có lại`);
  /* đóng hẳn trình duyệt, tắt máy chủ, mở lại */
  await cx.close(); await off();
  [cx, pg] = await go(); await pg.goto(U);
  await pg.locator('[data-testid=off-login][data-k=vao]').waitFor({ timeout: 30000 });
  ok(!(await lay()) && !(await big('[data-testid=off-login] button')), `${W}: máy chủ tắt, mở lại → màn mã mất kết nối ${await lay()}`); await shot('code');
  ok(await pg.evaluate(() => document.activeElement?.id) === 'off-code', `${W}: con trỏ sẵn ở ô mã`);
  await pg.keyboard.type('111222'); await pg.getByText('Mã không đúng · còn 4 lần').waitFor(); ok(true, `${W}: sai mã → báo còn 4 lần`);
  for (let i = 0; i < 4; i++) { await pg.locator('#off-code:enabled').waitFor(); await pg.fill('#off-code', ''); await pg.focus('#off-code'); await pg.keyboard.type('11122' + i); await pg.getByText(i < 3 ? `còn ${3 - i} lần` : 'Sai mã 5 lần').waitFor(); }
  await pg.reload(); await pg.locator('[data-testid=off-login][data-k=sai]').waitFor(); ok(await pg.locator('#off-code').isDisabled() && /Thử lại sau [45]:\d\d/.test(await pg.getByTestId('off-login').innerText()) && !(await lay()), `${W}: sai 5 lần → khoá 5 phút, tải lại vẫn khoá`);
  const kv = (k, at) => pg.evaluate(([k, at]) => new Promise((r) => { const q = indexedDB.open('spos-off'); q.onsuccess = () => { const db = q.result, t = db.transaction('kv', 'readwrite'), o = t.objectStore('kv'); if (k === 'lock') o.delete('lock'); else { const g = o.get('meta'); g.onsuccess = () => { const old = g.result.at; o.put({ ...g.result, at: at ?? old }, 'meta'); t.old = old; }; } t.oncomplete = () => { db.close(); r(t.old); }; }; }), [k, at]);
  await kv('lock'); const at0 = await kv('meta', Date.now() - 73 * 36e5); await pg.reload(); await pg.locator('[data-testid=off-login][data-k=cu]').waitFor();
  ok(!(await pg.locator('#off-code').count()) && !(await lay()), `${W}: dữ liệu quá 3 ngày → không cho vào, chỉ còn nút nối lại`); await kv('meta', at0); await pg.reload(); await pg.locator('#off-code:enabled').waitFor();
  await pg.selectOption('#off-who', { label: 'Chủ' }); await pg.focus('#off-code'); await pg.keyboard.type(CODE); await pos(); await dong();
  const t = await find('keo dán'); ok(/Keo dán ống/.test(t) && /24\.000đ/.test(t), `${W}: vào bằng mã → tìm ra đúng giá 24.000đ`);
  await pg.keyboard.press('F3'); await pg.keyboard.down('F3'); await pg.waitForTimeout(300);
  ok(!(await pg.locator('.costbox').count()) && !(await pg.locator('body').innerText()).includes('17.300'), `${W}: chọn tên Chủ vẫn không thấy vốn`); await pg.keyboard.up('F3');
  await find('0893100000001'); await pg.locator('#q').press('Enter'); await pg.waitForTimeout(500);
  await find('0893100000001'); await pg.locator('#q').press('Enter'); await pg.waitForTimeout(500);
  ok((await pg.getByTestId('btab').first().innerText()).includes('1'), `${W}: quét mã vạch → vào giỏ`);
  ok(!(await pg.locator('[data-testid=toast-err]').count()), `${W}: không bật lỗi lặp lại`); await shot('mode');
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.getByTestId('need-srv').waitFor(); ok(true, `${W}: Hàng hoá → cần máy chủ`); await pg.evaluate(() => { location.hash = '#/'; }); await pos();

  /* có máy chủ lại: phải gõ PIN, tải đủ, không gửi bản thiếu vốn lên */
  await on(); await pg.locator('[data-testid=off-chip][data-k=pin]:visible').waitFor({ timeout: 20000 }); ok(!(await lay()), `${W}: có máy chủ → chip gõ PIN không tràn ${await lay()}`); await shot('pin');
  await pg.locator('[data-testid=off-chip]:visible').click(); await pin('Chủ'); await pos(); await pg.getByTestId('btab').nth(1).waitFor({ timeout: 15000 }).catch(() => {}); await pg.waitForTimeout(1500); /* đủ lâu để lần tự ghi danh mục (nếu có) tới máy chủ */
  const k = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
  ok(k.costFix === von0 && k.base === 24000, `${W}: vốn trên máy chủ còn nguyên ${k.costFix}`);
  let sl = 0; for (let i = 0; i < 30 && sl !== 3; i++) { await pg.waitForTimeout(500); sl = ((await call('GET', 'drafts')).find((d) => d.id === may)?.data?.bills ?? []).flatMap((b) => b.lines).filter((l) => l.pid === 'keo').reduce((a, l) => a + l.qty, 0); }
  ok(sl === 3, `${W}: giỏ từ trước (1 keo) + hàng thêm lúc mất kết nối (2 keo) về đủ máy chủ, không mất, không nhân đôi (${sl})`); /* Đợt 2: mở lại đúng giỏ cũ để bán tiếp, không tách giỏ mới */
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForTimeout(800); ok(!(await pg.getByTestId('need-srv').count()), `${W}: Hàng hoá mở lại được`); await pg.evaluate(() => { location.hash = '#/'; }); await pos();

  /* khoá máy lúc mất máy chủ rồi tải lại khi đã có: không được vào thẳng */
  await off(); await pg.locator('[data-testid=off-chip][data-k=off]:visible').waitFor({ timeout: 40000 });
  await pg.keyboard.press('Escape'); await pg.evaluate(() => document.activeElement?.blur()); await pg.keyboard.press('Alt+l'); await pg.getByTestId('off-login').waitFor({ timeout: 25000 });
  await on(); await pg.reload(); await pg.getByTestId('pinbox').waitFor({ timeout: 20000 }); await pg.waitForTimeout(800);
  ok(await pg.getByTestId('login').isVisible(), `${W}: khoá lúc mất kết nối → tải lại vẫn phải gõ PIN`);

  if (W === 1280) { /* bản phần mềm mới: chờ, không tự đổi; bấm là đổi (hộp "mở lại bill đang dở" là thứ có từ trước) */
    await pin('Chủ'); await pos(); swX = 'moi1';
    await pg.evaluate(async () => { const r = (await navigator.serviceWorker.getRegistrations()).find((x) => new URL(x.scope).pathname === '/'); await r.update(); });
    await pg.locator('[data-testid=off-chip][data-k=upd]').waitFor({ timeout: 20000 }); ok(true, 'bản mới → chip Cập nhật, trang không tự tải lại');
    await pg.getByRole('button', { name: /TIẾP TỤC BÁN/i }).click(); await pg.getByTestId('off-chip').click(); await Promise.all([pg.waitForEvent('load'), pg.getByTestId('off-upd').click()]); await pos();
    ok((await pg.evaluate(() => caches.keys())).filter((x) => x.startsWith('spos-app-')).join() === 'spos-app-moi1', 'bấm Cập nhật → tải lại, chỉ còn bản mới'); swX = ''; await cx.close(); [cx, pg] = await go(); await pg.goto(U); await pos();
  } else { await pin('Chủ'); await pos(); }

  /* gỡ máy từ máy khác → lần chép kế tự xoá sạch */
  const m = (await call('GET', 'off/cfg')).mays.find((x) => x.name === 'Máy thử ' + W); await call('DELETE', 'off/mays/' + m.id);
  await pg.evaluate(() => { location.hash = '#/cai-dat?m=off'; }); await pg.locator('#off-code-e').waitFor(); await pg.click('#off-code-e'); await pg.fill('#off-code-i', CODE); await pg.click('#off-code-s'); /* lưu mã = chép ngay */
  await pg.getByTestId('off-mine').waitFor({ state: 'detached', timeout: 20000 }); await pg.waitForTimeout(500);
  let sach = false; for (let i = 0; i < 50 && !sach; i++) { sach = await pg.evaluate(async () => { const db = await new Promise((r) => { const q = indexedDB.open('spos-off'); q.onsuccess = () => r(q.result); }), t = db.transaction(['kv', 'ps']), n = (s) => new Promise((r) => { const q = t.objectStore(s).count(); q.onsuccess = () => r(q.result); }), a = await n('kv'), b = await n('ps'); db.close(); return !a && !b && !(await caches.keys()).length && !(await navigator.serviceWorker.getRegistrations()).length; }); if (!sach) await pg.waitForTimeout(500); } /* bản giữ giỏ tự xoá 15 giây sau khi có máy chủ */
  ok(sach, `${W}: gỡ máy → xoá sạch bản sao, khoá, phần mềm`);
  await cx.close(); await off(); fs.rmSync(dir, { recursive: true, force: true });
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `OFF1: ${fail} FAIL` : 'OFF1: tất cả PASS'); process.exit(fail ? 1 : 0);
