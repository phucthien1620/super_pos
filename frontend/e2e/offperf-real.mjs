/* OFF-1 1C đo: 20.000 mã. Chạy SAU perf20k-real trong cùng một lần real.sh (không dựng lại CSDL).
   Đo: chép lần đầu, treo trang lúc chép, gõ tìm ở POS trước / sau khi bật, mở lại khi mất máy chủ (mã → ô tìm), tìm khi mất máy chủ. Ngưỡng rộng để máy chạy test chậm không báo oan. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), CODE = '730518';
await call('PUT', 'off/cfg', { code: CODE }); await call('PUT', 'off/cfg', { on: true, ban: true, vpw: 'Do von 2026' });
const br = await chromium.launch();
for (const [W, cpu] of [[1280, 1], [390, 4]]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard;
  const slow = async () => { if (cpu > 1) await (await ctx.newCDPSession(pg)).send('Emulation.setCPUThrottlingRate', { rate: cpu }); };
  const lt = () => pg.evaluate(() => { window.__lt = []; window.__po ??= new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration); }); window.__po.observe({ type: 'longtask' }); });
  const tim = async () => { const a = []; for (let i = 0; i < 12; i++) { const c = 'Z' + String(i * 37 + 1).padStart(5, '0'), t = Date.now(); await pg.locator('#q').fill(c); await pg.waitForFunction((x) => { const e = [...document.querySelectorAll('[data-pid]')]; return e.length > 0 && e.length < 10 && e.some((y) => y.textContent.includes(x)); }, c, { timeout: 30000 }); a.push(Date.now() - t); } await pg.locator('#q').fill(''); return a.sort((x, y) => x - y)[6]; };
  await pg.goto(BASE); await pg.waitForSelector('[data-testid=login]'); await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816'); await pg.waitForSelector('[data-pid]', { timeout: 60000 }); await pg.waitForTimeout(4000); await slow();
  const t0 = await tim();
  await pg.evaluate(() => { location.hash = '#/cai-dat?m=off'; }); await pg.locator('#off-here:enabled').click(); await pg.locator('[data-modal] input').last().fill('Đo ' + W); await pg.waitForTimeout(500);
  await lt(); const t = Date.now(); await kb.press('Enter'); await pg.locator('[data-testid=off-mine]', { hasText: 'lấy lúc' }).waitFor({ timeout: 180000 }); const cop = Date.now() - t, l1 = Math.round(Math.max(0, ...await pg.evaluate(() => window.__lt)));
  await pg.locator('[data-testid=off-mine][data-ok=true]').waitFor({ timeout: 60000 }); console.log(`${W} CPU×${cpu}: ${(await pg.getByTestId('off-mine').innerText()).replace(/\s+/g, ' ')}`);
  ok(cop < 90000 && l1 < (cpu > 1 ? 800 : 300), `${W} CPU×${cpu}: chép lần đầu ${cop} ms · treo trang lớn nhất ${l1} ms`);
  /* OFF-2: thêm gói vốn */
  const no = (await call('GET', 'off/cfg')).mays.find((m) => m.name === 'Đo ' + W).no, has = () => pg.evaluate(() => new Promise((r) => { const q = indexedDB.open('spos-off'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('von'); g.onsuccess = () => { q.result.close(); r(g.result ? Math.round(g.result.ct.length / 1024) : 0); }; }; }));
  await lt(); const tv = Date.now(); await pg.getByTestId('off-von-' + no).click(); let kb0 = 0; while (!(kb0 = await has()) && Date.now() - tv < 60000) await pg.waitForTimeout(50); const lv = Math.round(Math.max(0, ...await pg.evaluate(() => window.__lt)));
  ok(kb0 > 0 && lv < (cpu > 1 ? 800 : 300), `${W} CPU×${cpu}: nhận gói vốn ${kb0} KB sau ${Date.now() - tv} ms · treo trang lớn nhất ${lv} ms`);
  await pg.evaluate(() => { location.hash = '#/'; }); await pg.locator('#q').waitFor(); await pg.waitForTimeout(2500);
  const t1 = await tim(); ok(t1 < Math.max(t0 * 1.6, t0 + 150), `${W} CPU×${cpu}: gõ tìm ở POS trước khi bật ${t0} ms · sau khi bật ${t1} ms`);
  await ctx.setOffline(true); const o = Date.now(); await pg.reload(); await pg.locator('[data-testid=off-login][data-k=vao]').waitFor({ timeout: 60000 }); const mo = Date.now() - o; await slow();
  await pg.focus('#off-code'); const v = Date.now(); await kb.type(CODE); await pg.waitForSelector('[data-pid]', { timeout: 60000 }); const vao = Date.now() - v;
  ok(mo + vao < (cpu > 1 ? 30000 : 12000), `${W} CPU×${cpu}: mất máy chủ, tải lại → màn mã ${mo} ms · gõ mã → thấy hàng ${vao} ms`);
  const t2 = await tim(); ok(t2 < Math.max(t0 * 1.6, t0 + 150), `${W} CPU×${cpu}: gõ tìm khi mất máy chủ ${t2} ms`);
  await pg.keyboard.press('F3'); await pg.locator('#von-pw').fill('Do von 2026'); await lt(); const to = Date.now(); await pg.keyboard.press('Enter'); await pg.locator('.costbox').first().waitFor({ timeout: 60000 }); const mv = Date.now() - to; await pg.waitForTimeout(300); const lo = Math.round(Math.max(0, ...await pg.evaluate(() => window.__lt)));
  ok(mv < (cpu > 1 ? 10000 : 4000), `${W} CPU×${cpu}: gõ mật khẩu → thấy vốn ${mv} ms · treo trang lớn nhất ${lo} ms`);
  const t3 = await tim(); ok(t3 < Math.max(t0 * 1.6, t0 + 150), `${W} CPU×${cpu}: gõ tìm khi đang mở vốn ${t3} ms`);
  /* Đợt 2: bán khi mất máy chủ, từ bấm HOÀN TẤT tới lúc bill đã nằm trên đĩa */
  const ds = []; for (let i = 0; i < 5; i++) {
    if (i) { await kb.press('Enter'); await pg.getByTestId('off-done').waitFor({ state: 'detached' }); }
    await pg.locator('#q').fill('0893100000001'); await pg.waitForTimeout(900); await pg.locator('#q').press('Enter'); await pg.waitForTimeout(700); await pg.locator('#q').focus(); await kb.press('F9'); await pg.locator('#py-ok:enabled').waitFor({ timeout: 20000 });
    await lt(); const tb = Date.now(); await pg.locator('#py-ok').click(); await pg.getByTestId('off-done').waitFor({ timeout: 20000 }); ds.push(Date.now() - tb); }
  ds.sort((a, b) => a - b); ok(ds[2] < (cpu > 1 ? 3000 : 1000), `${W} CPU×${cpu}: bán khi mất máy chủ, bấm HOÀN TẤT → đã lưu trên máy ${ds[2]} ms (chậm nhất ${ds[4]} ms)`);
  await ctx.close();
}
await br.close(); await call('PUT', 'off/cfg', { on: false });
console.log(fail ? `OFFPERF: ${fail} FAIL` : 'OFFPERF: tất cả PASS'); process.exit(fail ? 1 : 0);
