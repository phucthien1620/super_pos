/* QD-1 quy đổi ngược đơn vị trên MÁY CHỦ THẬT ("duyệt QD-1 code thẳng" 2026-12-17) · 1280 / 390 / 320. Hàng, số là ví dụ.
   Hồ sơ hàng (Chủ): đơn vị phụ m = 1,667 kg → tích "quy đổi ngược" → "1 kg ≈ 0,6 m", lưu → máy chủ giữ rv
   · POS: ô hàng bán theo kg "(≈ 0,6 m)", danh sách đơn vị "kg · ≈ 0,6 m" · giỏ "3 kg ≈ 1,8 m" · Alt+I "Quy đổi: 1 kg ≈ 0,6 m" (1280)
   · hàng không bật → không hiện. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => call('POST', 'catalog/products', { alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', cat: 'son', gp: {}, saleUnit: o.units[0].n, buyUnit: o.units[0].n, ...o });
const prod = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const A = `qa${W}${T}`, B = `qb${W}${T}`, NA = `Xích QD ${W}${T}`, NB = `Xích thường QD ${W}${T}`;
  await P({ id: A, code: A.toUpperCase(), name: NA, base: 60000, units: [{ n: 'kg', f: 1 }, { n: 'm', f: 1.667 }] });
  await P({ id: B, code: B.toUpperCase(), name: NB, base: 50000, units: [{ n: 'kg', f: 1 }, { n: 'm', f: 2 }] });
  await call('POST', 'inventory/adjust', { why: 'e2e QD-1', lines: [{ pid: A, vid: '', v: 50 }, { pid: B, vid: '', v: 50 }] });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 860 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 450) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/qd1-${W}-${n}.png` }) : null);
  const find = async (n) => { await pg.fill('#q', n); await w(900); };
  let s = '';
  try {
    s = 'đăng nhập Chủ';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400); await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(700); await esc();
    s = 'hồ sơ: tích quy đổi ngược';
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#q'); await w(1200);
    await find(NA); if (ph) await pg.locator(`#sp-l [data-id="${A}"]`).first().click(); else { await pg.locator(`#sp-t tr[data-id="${A}"]`).hover(); await pg.click(`[aria-label="Mở hồ sơ ${NA}"]`); }
    await pg.waitForSelector('#e-save'); await w(500);
    await pg.locator('#u-rv-1').scrollIntoViewIfNeeded(); await pg.locator('#u-rv-1').click(); await w(200);
    ok((await pg.locator('#u-rv-1').getAttribute('aria-pressed')) === 'true', `${W}: nút "ngược" ở dòng m bật`);
    ok(/1 kg ≈ 0,6 m/.test(await pg.getByTestId('u-rv-t-1').innerText()), `${W}: tích → "1 kg ≈ 0,6 m"`);
    ok(!(await lay()), `${W}: hồ sơ không tràn`); await shot('ed');
    await pg.click('#e-save'); await w(1800); await esc();
    ok((await prod(A)).units[1].rv === true && !(await prod(A)).units[0].rv, `${W}: máy chủ giữ rv ở đơn vị m`);
    s = 'POS ô hàng';
    await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForSelector('#q'); await w(1500); await esc();
    await find(NA);
    const tA = pg.locator(`[data-testid=grid] [data-pid="${A}"]`).first();
    ok((await tA.getByTestId('t-rv').innerText()).trim() === '(≈ 0,6 m)', `${W}: ô hàng bán theo kg → "(≈ 0,6 m)"`);
    ok((await tA.locator('[data-testid=t-unit] option').first().innerText()).includes('kg · ≈ 0,6 m'), `${W}: danh sách đơn vị "kg · ≈ 0,6 m"`);
    ok(!(await lay()), `${W}: lưới không tràn`); await shot('tile');
    await find(NB);
    ok(await pg.locator(`[data-testid=grid] [data-pid="${B}"] [data-testid=t-rv]`).count() === 0, `${W}: hàng không bật → không hiện quy đổi ngược`);
    if (!ph) {
      s = 'Alt+I'; await find(NA); await kb.press('Alt+i'); await w(800);
      ok(/Quy đổi: 1 kg ≈ 0,6 m · 1 m = 1,667 kg/.test(await pg.getByTestId('if-rv').innerText()), `${W}: Alt+I "Quy đổi: 1 kg ≈ 0,6 m · 1 m = 1,667 kg"`); await esc();
    }
    s = 'giỏ';
    await pg.fill('#q', '3*' + NA); await w(900); await kb.press('Enter'); await w(800); await esc();
    if (ph) { await pg.getByLabel('Xem giỏ').click(); await w(500); }
    const ln = pg.locator('[data-testid=line]').filter({ hasText: NA }).first();
    ok((await ln.getByTestId('ln-rv').innerText()).trim() === '3 kg ≈ 1,8 m', `${W}: dòng giỏ "3 kg ≈ 1,8 m" (${await ln.getByTestId('ln-rv').innerText().catch(() => '—')})`);
    ok(!(await lay()), `${W}: giỏ không tràn`); await shot('cart');
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n')[0]}`); await shot('err'); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs[0] : ''));
console.log(fail ? `QD1 FAIL ${fail}` : 'QD1 ALL PASS');
process.exit(fail ? 1 : 0);
