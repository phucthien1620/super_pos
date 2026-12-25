/* Người dùng 2026-12-02: màn Kho — bấm "+ Đợt kiểm" máy đơ / chậm · Thẻ kho: chọn hàng sau khi tìm chậm. Đo trên 20.000 mã, ~400 nhóm lá
   (chạy SAU perf20k-real + hhperf-real, cùng một lần real.sh). Đo: mở hộp + Đợt kiểm · chọn phạm vi một nhóm (xem trước danh sách) · tạo đợt · Thẻ kho tìm + chọn hàng. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const LIM = +(process.env.HH_LIM || 400);
const br = await chromium.launch(), errs = [];
for (const cpu of [1, 4]) {
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(`cpu${cpu}: ` + e.message));
  const cdp = await ctx.newCDPSession(pg), tag = cpu > 1 ? 'CPU chậm ' + cpu : 'thường';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(500);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816');
    await pg.waitForSelector('[data-pid]', { timeout: 60000 }); await w(1500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await pg.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ type: 'longtask' }); });
    const lt = async (t = 500) => { await w(t); return pg.evaluate(() => { const x = window.__lt; window.__lt = []; return x; }); };
    const big = (a) => Math.max(0, ...a);
    await lt();
    /* KHO-2: Tổng quan (máy chủ tính một lượt 20.000 mã) · bấm ô Không bán (danh sách dài) */
    let t0 = Date.now(); await pg.evaluate(() => { location.hash = '#/kho'; }); await pg.waitForSelector('[data-tile=am]', { timeout: 90000 });
    const ovt = Date.now() - t0, lov = await lt(600);
    t0 = Date.now(); await pg.click('[data-tile=ngu]'); await pg.waitForSelector('[data-testid=ov-list][data-k=ngu] :is(table, p, label)', { timeout: 90000 });
    const ngt = Date.now() - t0, lng = await lt(800), nn = await pg.locator('[data-tile=ngu] b').innerText();
    console.log(`${tag}: Tổng quan ${ovt} ms ${JSON.stringify(lov)} · ô Không bán (${nn} mã) ${ngt} ms ${JSON.stringify(lng)}`);
    ok(big(lov) < LIM * cpu * 2 && ovt < 8000 * cpu, `${tag}: Tổng quan hiện sau ${ovt} ms, treo lớn nhất ${big(lov)} ms`);
    ok(big(lng) < LIM * cpu * 2, `${tag}: danh sách Không bán: treo lớn nhất ${big(lng)} ms`);
    await pg.click('[data-tab=kk]'); await pg.waitForSelector('#kk-new'); await lt(600);
    t0 = Date.now(); await pg.click('#kk-new'); await pg.waitForSelector('#sc-q', { timeout: 90000 });
    const op = Date.now() - t0, lo = await lt(800);
    console.log(`${tag}: mở + Đợt kiểm ${op} ms · ${JSON.stringify(lo)}`);
    ok(big(lo) < LIM * cpu * 2, `${tag}: mở + Đợt kiểm: treo lớn nhất ${big(lo)} ms`);
    await pg.click('#sc-q'); const per = [];
    for (const ch of 'ong mem') { await kb.type(ch); per.push(big(await lt(200))); }
    t0 = Date.now(); await kb.press('Enter'); const pk = await lt(1000), n = await pg.getByTestId('nw-n').innerText();
    console.log(`${tag}: gõ phạm vi ${JSON.stringify(per)} · chọn → ${n} món · ${JSON.stringify(pk)}`);
    ok(big(per) < LIM * cpu, `${tag}: gõ tìm phạm vi: treo lớn nhất ${big(per)} ms / chữ`);
    ok(+n > 0 && big(pk) < LIM * cpu * 2, `${tag}: chọn nhóm (${n} món xem trước): treo lớn nhất ${big(pk)} ms`);
    await kb.press('Escape'); await w(300); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await lt();
    await pg.click('[data-tab=tk]'); await pg.waitForSelector('#tk-item'); const tt = await lt(800);
    await pg.click('#tk-item'); const pt = [];
    for (const ch of 'Z1234') { await kb.type(ch); pt.push(big(await lt(200))); }
    t0 = Date.now(); await kb.press('Enter'); await pg.waitForSelector('[data-testid=tk-open]', { timeout: 60000 });
    const sel = Date.now() - t0, ls = await lt(800);
    console.log(`${tag}: Thẻ kho mở tab ${JSON.stringify(tt)} · gõ ${JSON.stringify(pt)} · chọn → bảng ${sel} ms · ${JSON.stringify(ls)}`);
    ok(big(tt) < LIM * cpu * 2, `${tag}: mở tab Thẻ kho: treo lớn nhất ${big(tt)} ms`);
    ok(big(pt) < LIM * cpu, `${tag}: Thẻ kho gõ tìm: treo lớn nhất ${big(pt)} ms / chữ`);
    ok(big(ls) < LIM * cpu * 2 && sel < 3000 * cpu, `${tag}: Thẻ kho chọn hàng → bảng ${sel} ms, treo lớn nhất ${big(ls)} ms`);
  } catch (e) { ok(false, `${tag}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
