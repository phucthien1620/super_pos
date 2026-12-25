/* Người dùng 2026-12-01: "mỗi lần thêm hàng hoá mới ở màn Hàng hoá thì màn chậm, giật". Đo trên 20.000 mã (chạy SAU perf20k-real + hhperf-real, cùng một lần real.sh):
   + Hàng mới (Alt+A) → gõ tên, giá → THÊM HÀNG (Ctrl+Enter) → về bảng · lặp 3 lần (có chậm dần không) · gõ tìm sau khi thêm · lượt treo lớn nhất. PROF=1: in hàm tốn thời gian lúc lưu. */
import { chromium } from 'playwright';
import { BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const LIM = +(process.env.HH_LIM || 400), T = Date.now() % 100000;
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
    const big = (a) => Math.max(0, ...a), sum = (a) => a.reduce((s, x) => s + x, 0);
    await lt();
    for (let k = 0; k < 3; k++) {
      let t0 = Date.now(); await kb.press('Alt+a'); await pg.waitForSelector('#e-name', { timeout: 30000 });
      const op = Date.now() - t0, lo = await lt(400);
      await pg.fill('#e-name', `Hàng mới đo ${cpu}-${k} ${T}`);
      if (await pg.locator('#e-base').count()) await pg.fill('#e-base', '15000');
      await lt();
      const prof = process.env.PROF && cpu === 1 && k === 0;
      if (prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 2000 }); await cdp.send('Profiler.start'); }
      t0 = Date.now(); await kb.press('Control+Enter');
      await pg.waitForSelector('#e-name', { state: 'detached', timeout: 60000 }); await pg.waitForSelector('#sp-t tbody tr[data-id]', { timeout: 60000 });
      const sv = Date.now() - t0, ls = await lt(2500);
      if (prof) {
        const { profile } = await cdp.send('Profiler.stop'), dt = profile.timeDeltas, kids = new Map(profile.nodes.map((n) => [n.id, n.children || []])), selfN = new Map();
        profile.samples.forEach((id, i) => selfN.set(id, (selfN.get(id) || 0) + (dt[i] || 0) / 1000));
        const tot = {}, self = {}, S = (id) => { let x = selfN.get(id) || 0; for (const c of kids.get(id)) x += S(c); return x; };
        for (const n of profile.nodes) { const f = n.callFrame, key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}`; tot[key] = Math.max(tot[key] || 0, S(n.id)); self[key] = (self[key] || 0) + (selfN.get(n.id) || 0); }
        console.log('SELF', JSON.stringify(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([x, v]) => [x, Math.round(v)])));
        console.log('TOTAL', JSON.stringify(Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([x, v]) => [x, Math.round(v)])));
      }
      await pg.click('#q'); const per = [];
      for (const ch of 'ong') { await kb.type(ch); per.push(big(await lt(250))); }
      await pg.fill('#q', ''); await lt(800);
      console.log(`${tag} lần ${k + 1}: mở ${op} ms ${JSON.stringify(lo)} · lưu → về bảng ${sv} ms · treo sau lưu ${JSON.stringify(ls)} (tổng ${sum(ls)}) · gõ tìm ${JSON.stringify(per)}`);
      ok(big(lo) < LIM * cpu * 3, `${tag} lần ${k + 1}: mở Hàng mới treo lớn nhất ${big(lo)} ms`);
      ok(big(ls) < LIM * cpu * 3 && sv < 4000 * cpu, `${tag} lần ${k + 1}: thêm hàng → về bảng ${sv} ms, treo lớn nhất ${big(ls)} ms`);
      ok(big(per) < LIM * cpu, `${tag} lần ${k + 1}: gõ tìm sau khi thêm: treo lớn nhất ${big(per)} ms / chữ`);
    }
  } catch (e) { ok(false, `${tag}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
