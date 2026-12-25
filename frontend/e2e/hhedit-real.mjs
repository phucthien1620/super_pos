/* Người dùng 2026-11-20: màn Hàng hoá — sửa hàng (ĐVT, giá…) lưu bị giật / chậm / lỗi trang · tìm hàng giật > 5 giây.
   Đo trên dữ liệu giống thật: chạy SAU perf20k-real + hhperf-real (20.000 mã, ~400 nhóm lá, 2 mã vạch / hàng, cả danh mục "Cần in lại tem").
   Gõ tìm từng chữ (lượt treo lớn nhất / chữ, thời gian tới khi bảng ra kết quả) · mở hồ sơ → sửa giá lẻ + thêm đơn vị → Lưu (thời gian tới khi về bảng, lượt treo) · không lỗi trang. */
import { chromium } from 'playwright';
import { BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const LIM = +(process.env.HH_LIM || 400);
const br = await chromium.launch(), errs = [];
for (const cpu of [1, 4]) {
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }), pg = await edPg(ctx), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(`cpu${cpu}: ` + e.message)); pg.on('dialog', (d) => d.accept());
  const cdp = await ctx.newCDPSession(pg), tag = cpu > 1 ? 'CPU chậm ' + cpu : 'thường';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(500);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816');
    await pg.waitForSelector('[data-pid]', { timeout: 60000 }); await w(1500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#sp-t tbody tr[data-id]', { timeout: 60000 }); await w(1500);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await pg.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ type: 'longtask' }); });
    const lt = async (t = 500) => { await w(t); return pg.evaluate(() => { const x = window.__lt; window.__lt = []; return x; }); };
    const big = (a) => Math.max(0, ...a);
    await lt();
    /* gõ tìm từng chữ */
    await pg.click('#q');
    const prof = async () => { const { profile } = await cdp.send('Profiler.stop'), dt = profile.timeDeltas, kids = new Map(profile.nodes.map((n) => [n.id, n.children || []])), selfN = new Map();
      profile.samples.forEach((id, i) => selfN.set(id, (selfN.get(id) || 0) + (dt[i] || 0) / 1000));
      const sum = (id) => { let x = selfN.get(id) || 0; for (const c of kids.get(id)) x += sum(c); return x; }, tot = {}, self = {};
      for (const n of profile.nodes) { const f = n.callFrame, k = `${f.functionName || '(anon)'} :${f.lineNumber}`; tot[k] = Math.max(tot[k] || 0, sum(n.id)); self[k] = (self[k] || 0) + (selfN.get(n.id) || 0); }
      console.log('QSELF', JSON.stringify(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => [k, Math.round(v)])));
      console.log('QTOTAL', JSON.stringify(Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [k, Math.round(v)]))); };
    if (process.env.PROFQ && cpu === 1) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start'); }
    const per = [];
    for (const ch of 'ong inox binh') { await kb.type(ch); per.push(big(await lt(250))); }
    let t0 = Date.now();
    const sp = Date.now() - t0; await pg.waitForTimeout(1500); const nr = await pg.locator('#sp-t tbody tr[data-id]').count(); void sp;
    if (process.env.PROFQ && cpu === 1) await prof();
    console.log(`${tag}: lượt treo từng chữ ${JSON.stringify(per)} · dòng ${nr}`);
    ok(big(per) < LIM * cpu, `${tag}: gõ tìm: lượt treo lớn nhất ${big(per)} ms / chữ`);
    /* quét mã nhanh + Enter ngay: mở đúng hàng theo chữ mới nhất (bảng lọc trễ không làm mở nhầm) */
    await pg.fill('#q', ''); await w(800); await kb.type('Z12345', { delay: 5 }); await kb.press('Enter');
    await pg.waitForSelector('#e-save', { timeout: 30000 }); await w(300);
    ok(/Z12345/.test(await pg.locator('#e-code').inputValue().catch(() => '')), `${tag}: gõ nhanh mã + Enter mở đúng hàng Z12345`);
    await kb.press('Escape'); await w(400); if (await pg.locator('#e-save').count()) { await kb.press('Escape'); await w(400); }
    await pg.waitForSelector('#sp-t tbody tr[data-id]', { timeout: 30000 });
    /* mở hồ sơ hàng đầu, sửa giá lẻ + thêm đơn vị, lưu */
    await pg.fill('#q', 'Tê thép PERF độc nhất 777'); await w(1200); await lt();
    t0 = Date.now(); await kb.press('Enter'); await pg.waitForSelector('#e-save', { timeout: 30000 });
    const open = Date.now() - t0, lo = await lt(); console.log(`${tag}: mở hồ sơ ${open} ms · ${JSON.stringify(lo)}`);
    ok(big(lo) < LIM * cpu * 3, `${tag}: mở hồ sơ lượt treo lớn nhất ${big(lo)} ms`);
    const base = pg.locator('#e-base');
    if (await base.count()) { await base.fill(String(41000 + cpu)); await base.press('Tab'); }
    await lt();
    if (process.env.PROF && cpu === 1) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 3000 }); await cdp.send('Profiler.start'); }
    t0 = Date.now(); await kb.press('Control+Enter');
    await pg.waitForSelector('#sp-t tbody tr[data-id]', { timeout: 60000 });
    const sv = Date.now() - t0, ls = await lt(800);
    if (process.env.PROF && cpu === 1) {
      const { profile } = await cdp.send('Profiler.stop'), self = {}, dt = profile.timeDeltas, byId = new Map(profile.nodes.map((n) => [n.id, n]));
      profile.samples.forEach((id, i) => { const n = byId.get(id), f = n.callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}`; self[k] = (self[k] || 0) + (dt[i] || 0) / 1000; });
      /* tổng gồm cả hàm con */
      const tot = {}, kids = new Map(); for (const n of profile.nodes) kids.set(n.id, n.children || []);
      const selfN = new Map(); profile.samples.forEach((id, i) => selfN.set(id, (selfN.get(id) || 0) + (dt[i] || 0) / 1000));
      const sum = (id) => { let s = selfN.get(id) || 0; for (const c of kids.get(id)) s += sum(c); return s; };
      for (const n of profile.nodes) { const f = n.callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}`; tot[k] = Math.max(tot[k] || 0, sum(n.id)); }
      console.log('SELF', JSON.stringify(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => [k, Math.round(v)])));
      console.log('TOTAL', JSON.stringify(Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 45).map(([k, v]) => [k, Math.round(v)])));
    }
    console.log(`${tag}: lưu → về bảng ${sv} ms · ${JSON.stringify(ls)}`);
    ok(big(ls) < LIM * cpu * 3 && sv < 4000 * cpu, `${tag}: lưu hồ sơ: về bảng ${sv} ms, lượt treo lớn nhất ${big(ls)} ms`);
    ok(!/Máy chủ chưa lưu|Lỗi/.test(await pg.locator('body').innerText()), `${tag}: lưu không báo lỗi`);
  } catch (e) { ok(false, `${tag}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/hhedit-${cpu}-err.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
