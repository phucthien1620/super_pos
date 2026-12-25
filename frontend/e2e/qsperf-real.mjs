/* QS-1b đo: quét liên tục 100 mã ở Hàng hoá (Quét để chọn), 20.000 mã. Chạy SAU perf20k-real trong cùng một lần real.sh (không dựng lại CSDL).
   Mốc 2026-12-14 sau tối ưu (bảng mã dựng sẵn + ô quét không vẽ lại mỗi ký tự): 1280 trung vị ~110 ms · 390 CPU×4 ~350 ms, treo lớn nhất ~210 ms.
   Mốc 2026-12-18 (ghi nhớ gom cỡ ra lẻ / gợi ý kệ / số đếm, chỉ mục mã theo vị trí): 1280 trung vị ~130–150 ms · 390 CPU×4 ~310 ms, tổng treo chạy riêng 8,3 → 1,2 s; chạy sau cả nhóm đo 15,5 → 11,9 s. PROF=1 + VBUILD_ARGS="--minify false" in top hàm.
   Ngưỡng rộng để máy chạy test chậm không báo oan. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
for (const [W, cpu] of [[1280, 1], [390, 4]]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard;
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
  await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816'); await pg.waitForSelector('[data-pid]', { timeout: 60000 });
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#q'); await pg.waitForSelector('#sp-t tbody tr[data-id], #sp-l [data-id]', { timeout: 60000 }); await pg.waitForTimeout(3000); await pg.waitForTimeout(1500);
  if (cpu > 1) { const c = await ctx.newCDPSession(pg); await c.send('Emulation.setCPUThrottlingRate', { rate: cpu }); }
  await pg.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ type: 'longtask', buffered: false }); });
  await pg.click('#b-scp'); await pg.waitForTimeout(500);
  const per = [], prof = process.env.PROF && cpu === 1 ? await ctx.newCDPSession(pg) : null;
  if (prof) { await prof.send('Profiler.enable'); await prof.send('Profiler.setSamplingInterval', { interval: 200 }); await prof.send('Profiler.start'); }
  for (let i = 1; i <= 100; i++) {
    const code = 'Z' + String(i * 7 + 1).padStart(5, '0'), t = Date.now();
    await kb.type(code, { delay: 3 }); await kb.press('Enter');
    await pg.waitForFunction((n) => (document.querySelector('[data-testid=sel-n]')?.textContent ?? '').startsWith(n + ' hàng'), i, { timeout: 30000 });
    per.push(Date.now() - t);
  }
  if (prof) { /* PROF=1: CPU profile 1280 → top hàm theo thời gian tự chạy (build VBUILD_ARGS="--minify false" để có tên) */
    const { profile: P } = await prof.send('Profiler.stop'), self = new Map(), dt = new Map();
    P.samples.forEach((id, i) => dt.set(id, (dt.get(id) ?? 0) + (P.timeDeltas[i] ?? 0)));
    for (const n of P.nodes) { const c = n.callFrame, k = `${c.functionName || '(anon)'} ${c.url.split('/').pop()}:${c.lineNumber + 1}`; self.set(k, (self.get(k) ?? 0) + (dt.get(n.id) ?? 0) / 1000); }
    const ln = new Map(); for (const n of P.nodes) if (n.callFrame.functionName === 'ItemsPage') for (const t of n.positionTicks ?? []) ln.set(t.line, (ln.get(t.line) ?? 0) + t.ticks);
    console.log('PROFLN ' + [...ln].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([l, t]) => l + ':' + t).join(' '));
    console.log('PROF top:\n' + [...self].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `PROF ${Math.round(v)}ms ${k}`).join('\n'));
  }
  const lt = await pg.evaluate(() => window.__lt), s = [...per].sort((a, b) => a - b);
  ok(s[50] < (cpu > 1 ? 1200 : 600), `${W} CPU×${cpu}: quét → tick trung vị ${s[50]} ms`);
  ok(Math.max(0, ...lt) < (cpu > 1 ? 600 : 300), `${W} CPU×${cpu}: treo lớn nhất ${Math.round(Math.max(0, ...lt))} ms`);
  console.log(`${W} CPU×${cpu}: mỗi lần quét (gõ mã + Enter → tick) trung vị ${s[50]} ms · 90% ${s[90]} ms · max ${s[99]} ms · 10 đầu ${per.slice(0, 10).join(',')} · 10 cuối ${per.slice(-10).join(',')}`);
  console.log(`${W} CPU×${cpu}: treo >50ms: ${lt.length} lần · tổng ${Math.round(lt.reduce((a, b) => a + b, 0))} ms · lớn nhất ${Math.round(Math.max(0, ...lt))} ms`);
  await ctx.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
