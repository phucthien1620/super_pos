/* AVG-1 trung bình theo kỳ ("duyệt và code thẳng"): Báo cáo › Doanh thu · lãi — Hôm nay không có hàng trung bình · 7 ngày / 30 ngày: thẻ / ngày = máy chủ
   (chia ngày lịch tới hôm nay, ngày có bán) · Tháng này chia số ngày đã qua · Năm nay thêm Doanh thu / tháng · chống tràn 1280 / 390 / 320. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, f = (n) => Math.round(n).toLocaleString('vi-VN');
await call('POST', 'sales/invoices', { uid: 'avg1-' + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 2, total: 48000 }], need: 48000, pay: { cash: 48000 }, discount: { type: 'vnd', val: 0 } });
const t0 = new Date(), iso = (d) => d.toLocaleDateString('sv'), ago = (n) => iso(new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() - n));
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 860], [390, 844], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const txt = (s) => pg.locator(s).first().innerText().catch(() => '');
  const card = (id) => txt(`[data-card=${id}] .text-\\[18px\\]`);
  const ky = async (k) => { await (W < 640 ? pg.selectOption('#rp-kys', k) : pg.click(`[data-testid=rp-ky] [data-v="${k}"]`)); await w(1500); };
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=rp-per] *')].every((e) => e.scrollWidth <= e.clientWidth + 2 || getComputedStyle(e).overflowX !== 'visible'));
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/avg1-${W}-${n}.png` }) : null);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.goto(BASE + '#/bao-cao'); await w(1800);
    ok(await pg.locator('[data-testid=rp-cards]').count() === 1 && await pg.locator('[data-testid=rp-per]').count() === 0, `${W}: Hôm nay: không có hàng trung bình (1 ngày = tổng)`);
    for (const [k, n] of [['7n', 7], ['30n', 30]]) {
      await ky(k);
      const s = await call('GET', `reports/sales?from=${ago(n - 1)}&to=${iso(t0)}&by=ngay`), pe = s.cards.per;
      ok(pe.nd === n && (await card('pdt')) === f(pe.dt) && (await card('plai')) === f(pe.lai) && (await card('phd')) === String(pe.hd).replace('.', ','), `${W}: ${n} ngày: thẻ / ngày = máy chủ (doanh thu ${f(pe.dt)} / ngày)`);
      ok((await card('psdt')) === f(pe.sdt) && (await txt('[data-card=psdt]')).includes(`${pe.ns} / ${n} ngày có bán`) && (await txt('[data-testid=rp-pern]')).includes(`chia ${n} ngày`), `${W}: ${n} ngày: doanh thu / ngày có bán ${f(pe.sdt)} (${pe.ns} / ${n} ngày) + dòng giải thích`);
      ok(await noX(), `${W}: ${n} ngày: hàng trung bình không tràn`);
    }
    await shot('30n');
    await ky('tn');
    const dd = t0.getDate();
    ok(dd === 1 ? await pg.locator('[data-testid=rp-per]').count() === 0 : (await txt('[data-testid=rp-pern]')).includes(`chia ${dd} ngày`), `${W}: Tháng này chia ${dd} ngày đã qua, không chia cả tháng`);
    await ky('nn');
    ok(await pg.locator('[data-card=pm]').count() === 1 && await pg.locator('[data-testid=rp-per] [data-card]').count() === 5 && /tháng/.test(await txt('[data-testid=rp-pern]')) && await noX(), `${W}: Năm nay: 5 thẻ (thêm Doanh thu / tháng), không tràn`);
    await shot('nn');
  } catch (e) { ok(false, `${W}: lỗi ${e.message}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang' + (errs.length ? ': ' + errs[0] : ''));
await br.close();
console.log(fail ? `AVG1 FAIL ${fail}` : 'AVG1 ALL PASS');
process.exit(fail ? 1 : 0);
