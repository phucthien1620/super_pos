/* TMS-1 trên MÁY CHỦ THẬT ("duyệt cả ba phiếu, chọn (a)" 2026-11-24) · 1280 / 390 / 320: hộp In tem có ô "Mã số" (mặc định tắt → tem như cũ),
   bật → xem trước có Mã số hàng (tem sản phẩm + tem kệ) · tắt lại → mất · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const keo = (await call('GET', 'catalog/products?ids=keo'))[0], NO = keo.no;
ok(!!NO, `keo có Mã số (${NO})`);
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), w = (t = 400) => pg.waitForTimeout(t);
  await pg.addInitScript(() => { try { localStorage.setItem('spos.hh.tem.open', JSON.stringify({ tren: true, giay: true, co: true, ma: true, km: true })); } catch { /* */ } }); /* TEM-5: mở sẵn các mục tuỳ chọn gập */
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const pv = () => pg.getByTestId('tem-prev').innerText().catch(() => '');
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let st = '';
  try {
    await pg.goto(BASE + '#/hang-hoa?tem=keo*2&kind=sp'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('#tem-go'); await w(800);
    for (const k of ['sp', 'ke']) {
      st = 'tem ' + k;
      if (k === 'ke') { await pg.goto(BASE + '#/hang-hoa?tem=keo*2&kind=ke'); await pg.reload(); await pg.waitForSelector('#tem-go'); await w(800); }
      const c = pg.locator('#tm-o-no');
      if (W === 1280) ok(await c.isChecked(), `${W} ${k}: Mã số mặc định bật (TEM-5; trước: tắt)`);
      await c.uncheck(); await w(250);
      ok(!(await pv()).includes(NO), `${W} ${k}: tắt → không in Mã số`);
      await c.check(); await w(250);
      ok((await pv()).includes(NO), `${W} ${k}: bật → xem trước có Mã số ${NO}`);
      ok(!(await over()), `${W} ${k}: không tràn`);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tms-${k}-${W}.png` }).catch(() => {});
    }
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tms-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `tms-real: ${fail} FAIL` : 'tms-real: ALL PASS'); process.exit(fail ? 1 : 0);
