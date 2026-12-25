/* OFF-1 Đợt 3 trên MÁY CHỦ THẬT + Print Agent máy in ảo (SPOS_OUT): in khi mất máy chủ. "Tắt máy chủ" = đóng cổng chuyển tiếp của trang.
   1280: Hệ thống › Bán khi mất kết nối › Máy in trên máy này: Ghép (6 số ở cửa sổ Agent) → In thử → mất máy chủ, bán → In bill ra máy in ảo (số tạm + mã vạch)
   → Gửi ảnh bill (tải về PNG) → Bỏ ghép → In bill = hộp in trình duyệt → có máy chủ: HĐ ghi lần in lúc mất máy chủ (in lại = lần 3).
   390 / 320 (điện thoại): nút "In khi có mạng" → xếp trên máy → có máy chủ lại tự gửi lệnh in; Gửi ảnh bill; không tràn, nút ≥ 44px. Hàng, số là ví dụ. */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

if (!process.env.AGENT_PYTHONPATH) { console.log('SKIP off4-real: chưa đặt AGENT_PYTHONPATH (thư viện Python của Print Agent)'); process.exit(0); }
const PORT = 4197, U = `http://localhost:${PORT}/`, CODE = '730519', up = new URL(BASE);
let fail = 0, srv = null; const socks = new Set(), errs = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const on = () => new Promise((r) => { srv = http.createServer((q, s) => {
  const p = http.request({ host: up.hostname, port: up.port, path: q.url, method: q.method, headers: { ...q.headers, host: up.host } }, (x) => { s.writeHead(x.statusCode, x.headers); x.pipe(s); });
  p.on('error', () => { s.statusCode = 502; s.end(); }); q.pipe(p); });
  srv.on('connection', (c) => { socks.add(c); c.on('close', () => socks.delete(c)); }); srv.listen(PORT, () => r()); });
const off = () => new Promise((r) => { srv.close(r); socks.forEach((c) => c.destroy()); });

/* Print Agent máy in ảo, cổng tại chỗ 17180 */
const PY = process.env.PYTHON || 'python3', BE = new URL('../../backend', import.meta.url).pathname, OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'off4-in-'));
const KEY = execFileSync(PY, ['manage.py', 'agentkey'], { cwd: BE, env: process.env }).toString().trim().split('\n').pop();
let alog = '';
const agent = spawn(PY, [new URL('../../agent/spos_agent.py', import.meta.url).pathname], { env: { ...process.env, PYTHONPATH: process.env.AGENT_PYTHONPATH, SPOS_SERVER: BASE.replace(/\/$/, ''), SPOS_AGENT_KEY: KEY, SPOS_OUT: OUT, SPOS_LOCAL_FILE: path.join(OUT, 'local.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
agent.stdout.on('data', (d) => { alog += d; }); agent.stderr.on('data', (d) => { alog += d; });
const until = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await new Promise((r) => setTimeout(r, 300)); } return null; };
ok(await until(() => alog.includes('127.0.0.1:17180')), 'Agent mở cổng in tại chỗ 127.0.0.1:17180');
const outL = () => fs.readdirSync(OUT).filter((f) => /^L\d+-k80-\d+\.png$/.test(f));

const { call } = await asUser('Chủ'), WS = (process.env.WS ?? '1280,390,320').split(',').map(Number);
await call('PUT', 'off/cfg', { code: CODE, on: true, ban: true });
try {
  for (const W of WS) {
    const ph = W < 1024, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'off4-'));
    await on();
    let cx, pg;
    const go = async () => { cx = await chromium.launchPersistentContext(dir, { viewport: { width: W, height: 860 }, timezoneId: 'Asia/Ho_Chi_Minh', acceptDownloads: true, ...(ph ? { isMobile: true, hasTouch: true } : {}) }); pg = cx.pages()[0] ?? await cx.newPage(); pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); };
    const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/off4-${n}-${W}.png` }) : null);
    const w = (t = 400) => pg.waitForTimeout(t), kb = () => pg.keyboard;
    const pin = async () => { await pg.getByTestId('pinbox').waitFor(); await pg.locator('#ucards button', { hasText: 'Chủ' }).first().click(); await kb().type('204816'); };
    const pos = async () => { await pg.locator('#q').waitFor({ timeout: 30000 }); await w(900); const b = pg.getByRole('button', { name: /TIẾP TỤC BÁN/i }); if (await b.count()) await b.click(); };
    const chip = (k, t = 40000) => pg.locator(`[data-testid=off-chip][data-k=${k}]:visible`).waitFor({ timeout: t });
    const toast = (re, ms = 15000) => until(async () => re.test((await pg.locator('[role=status]').allInnerTexts()).join(' | ')), ms);
    const wide = () => pg.evaluate(() => { const o = [...document.querySelectorAll('[data-modal] *, [data-testid=pair-box] *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1); }); return o.length ? o.slice(0, 3).map((e) => e.tagName + ':' + e.textContent.slice(0, 20)).join(',') : ''; });
    const small = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetHeight && e.offsetHeight < 43).map((e) => e.textContent).join(), sel);
    const meta = () => pg.evaluate(async () => { const d = await new Promise((r) => { const q = indexedDB.open('spos-off'); q.onsuccess = () => r(q.result); }); const x = await new Promise((r) => { const q = d.transaction('kv').objectStore('kv').get('meta'); q.onsuccess = () => r(q.result); }); d.close(); return x; });
    const sell = async () => {
      if (await pg.locator('[aria-label="Bill mới"]:visible').count()) { await pg.locator('[aria-label="Bill mới"]:visible').first().click(); await w(); }
      await pg.locator('#q').fill('0893100000001'); await w(300); await pg.locator('#q').press('Enter'); await w(400);
      await pg.locator('#q').focus(); await kb().press('F9'); await pg.locator('#py-ok').waitFor({ timeout: 8000 }); await w(300); await pg.locator('[data-pm=cash]').click(); await w(200);
      await pg.locator('#py-ok').click(); await pg.getByTestId('off-done').waitFor({ timeout: 12000 }); return pg.getByTestId('off-tam').innerText();
    };
    const imgDl = async (tam) => { const [d] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }), pg.getByTestId('off-img').click()]); const f = path.join(OUT, `${W}-${d.suggestedFilename()}`); await d.saveAs(f); const b = fs.readFileSync(f);
      return d.suggestedFilename() === `bill-${tam}.png` && b.subarray(1, 4).toString() === 'PNG' && b.readUInt32BE(16) >= 400; }; /* rộng ≥ 400 px (2×) */

    await go(); await pg.goto(U); await pin(); await pos();
    await pg.goto(U + '#/cai-dat?m=off'); await pg.locator('#off-here:enabled').click(); await pg.locator('[data-modal] input').last().fill('Máy in ' + W); await kb().press('Enter');
    await pg.locator('[data-testid=off-mine][data-ok=true]').waitFor({ timeout: 30000 });
    await pg.getByTestId('pair-st').waitFor({ timeout: 10000 });
    ok(await pg.evaluate(() => [...document.querySelectorAll('[data-testid=off-set] > *')].every((e) => e.scrollHeight <= e.clientHeight + 1)), `${W}: mục Bán khi mất kết nối không có khối bị ép chồng chữ`);
    if (!ph) {
      ok(/Chưa ghép/.test(await pg.getByTestId('pair-st').innerText()), `${W}: thấy Print Agent, chưa ghép`);
      const n0 = (alog.match(/MA GHEP DOI/g) ?? []).length;
      await pg.getByTestId('pair-go').click();
      const code = await until(() => { const m = [...alog.matchAll(/MA GHEP DOI: (\d{3}) (\d{3})/g)]; return m.length > n0 ? m.at(-1)[1] + m.at(-1)[2] : null; });
      await pg.locator('#pair-i').fill(code === '000000' ? '111111' : '000000'); await pg.getByTestId('pair-ok').click();
      ok(await until(async () => /không đúng · còn 4 lần/.test(await pg.getByTestId('pair-box').innerText())), `${W}: gõ sai mã → báo còn 4 lần`);
      await pg.locator('#pair-i').fill(code); await pg.getByTestId('pair-ok').click();
      ok(await until(async () => /Đã ghép/.test(await pg.getByTestId('pair-st').innerText())), `${W}: gõ đúng 6 số ở cửa sổ Agent → Đã ghép`);
      ok(!(await wide()) && !(await small('[data-testid=pair-box] button')), `${W}: khung Máy in trên máy này không tràn, nút ≥ 44px ${await wide()}`); await shot('pair');
      const f0 = outL().length; await pg.getByTestId('pair-test').click();
      ok(await until(() => outL().length > f0) && await toast(/Đã in thử/), `${W}: In thử ra máy in ảo`);
    } else { ok(/Điện thoại|Chưa ghép/.test(await pg.getByTestId('pair-st').innerText()) && !(await wide()), `${W}: điện thoại: khung máy in không tràn (${await pg.getByTestId('pair-st').innerText()})`);
      await cx.route(/127\.0\.0\.1:17180/, (r) => r.abort()); await pg.reload(); await pg.getByTestId('pair-st').waitFor({ timeout: 15000 });
      ok(/Điện thoại/.test(await pg.getByTestId('pair-st').innerText()) && /Gửi ảnh bill/.test(await pg.getByTestId('pair-box').innerText()) && !(await wide()), `${W}: điện thoại không thấy Agent → báo dùng Gửi ảnh bill, không báo lỗi`); await pg.getByTestId('pair-box').scrollIntoViewIfNeeded(); await shot('pair-ph');
      await cx.unroute(/127\.0\.0\.1:17180/); }
    ok(await until(async () => (await meta())?.ban, 20000), `${W}: máy nhận công tắc thanh toán`);
    await pg.goto(U + '#/'); await pg.reload(); await pos(); await w(2500);

    await off(); await chip('off');
    const t1 = await sell();
    ok(!(await wide()) && !(await small('[data-testid=off-done] button')), `${W}: màn đã bán có nút In / Gửi ảnh, không tràn, nút ≥ 44px ${await wide()}`); await shot('done');
    ok(await imgDl(t1), `${W}: Gửi ảnh bill → ảnh PNG bill-${t1}.png`);
    if (!ph) {
      const f0 = outL().length, a0 = alog.length; await pg.getByTestId('off-in').click();
      ok(await until(() => outL().length > f0) && await toast(/Đã in Bill khách .* \(máy in trên máy này\)/), `${W}: mất máy chủ, In bill → in thẳng qua Agent`);
      ok(alog.slice(a0).includes('In tai cho Bill khách ' + t1), `${W}: lệnh in mang số tạm ${t1}`);
      await pg.getByRole('button', { name: 'Xem bill', exact: true }).click(); ok(/bán lúc mất máy chủ/.test(await pg.getByTestId('off-see').innerText()), `${W}: bill có mã vạch số tạm + ghi chú`); await kb().press('Escape'); await w();
      /* bỏ ghép → hộp in trình duyệt */
      await pg.evaluate(() => localStorage.removeItem('spos.pair'));
      await pg.evaluate(() => { window.__pr = 0; const f = HTMLIFrameElement.prototype; const d = Object.getOwnPropertyDescriptor(f, 'srcdoc'); Object.defineProperty(f, 'srcdoc', { set(v) { if (/Số tạm/.test(v)) window.__pr++; d.set.call(this, v); }, get() { return d.get.call(this); } }); });
      await pg.getByTestId('off-in').click();
      ok(await toast(/Mở hộp in Bill khách/) && await pg.evaluate(() => window.__pr) === 1, `${W}: chưa ghép → mở hộp in trình duyệt đúng bill`);
    } else {
      ok(/In khi có mạng/.test(await pg.getByTestId('off-in').innerText()), `${W}: điện thoại: nút "In khi có mạng"`);
      await pg.getByTestId('off-in').click();
      const tq = await toast(/Đã xếp "In khi có mạng": Bill khách/), nq = await pg.evaluate(() => JSON.parse(localStorage.getItem('spos.prq') ?? '[]').length);
      ok(tq && nq === 1, `${W}: bấm → xếp trên máy (${nq} lệnh · ${(await pg.locator('[role=status]').allInnerTexts()).join(' | ').slice(0, 160)})`);
    }
    await pg.getByTestId('off-new').click(); await w();
    await on(); await pg.locator('[data-testid=off-chip][data-k=off]').first().waitFor({ state: 'detached', timeout: 40000 }).catch(() => {});
    if (await pg.getByTestId('pinbox').count()) await pin();
    const hd = await until(async () => (await call('GET', 'sales/invoices')).invoices.find((x) => x.tam === t1 && x.no)?.no, 40000);
    ok(!!hd, `${W}: có máy chủ → ${t1} thành ${hd}`);
    const jobs = async () => (await call('GET', 'print/jobs')).jobs;
    if (!ph) {
      ok((await jobs()).some((j) => j.ref === hd && j.st === 'xong' && /in khi mất máy chủ/.test(j.title)), `${W}: máy chủ ghi lần in lúc mất máy chủ của ${hd}`);
      const j = await call('POST', 'print/jobs', { dev: 'k80', title: 'Bill khách ' + hd, ref: hd, html: '<p>BẢN IN LẠI lần ⟦n⟧</p>' }); ok(j.n === 3, `${W}: in lại sau đó = lần ${j.n} (lúc mất máy chủ đã in 2 lần: Agent + hộp in)`);
    } else {
      ok(await until(async () => (await jobs()).some((j) => j.title === 'Bill khách ' + t1 || (j.ref === hd && j.st === 'cho')), 30000) && await pg.evaluate(() => JSON.parse(localStorage.getItem('spos.prq') ?? '[]').length) === 0, `${W}: có máy chủ lại → tự gửi lệnh "In khi có mạng"`);
    }
    await cx.close(); await off(); fs.rmSync(dir, { recursive: true, force: true });
  }
} catch (e) { ok(false, 'lỗi ' + String(e.message).split('\n')[0]); }
agent.kill();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `OFF4: ${fail} FAIL` : 'OFF4: tất cả PASS'); process.exit(fail ? 1 : 0);
