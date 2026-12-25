/* GTH-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-24, wireframe gth-1.html) · Hàng hoá › Thương hiệu, 1280 / 390 / 320:
   khung "Có thể trùng" (Bình Minh / BINH MINH / binh-minh) chọn sẵn tên nhiều hàng nhất → Gộp → máy chủ đổi một lượt → Hoàn tác trả lại ·
   "Không trùng" ẩn nhóm, tải lại vẫn ẩn · tick 2 thương hiệu → Gộp vào… (hỏi lại) → máy chủ · không tràn, thanh "Đã chọn" thấy được trên điện thoại. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const T = Date.now() % 100000, { call } = await asUser('Chủ');
const mk = (id, brand) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name: 'Hàng GTH ' + id, alias: '', spec: '', brand, cat: 'dn-van', base: 10000, floor: 0, gp: {}, warranty: 'Không', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
const B = `Bình Minh G${T}`, B2 = `BINH MINH G${T}`, B3 = `binh-minh g${T}`, H = `Hoa Sen H${T}`, H2 = `HOA SEN H${T}`, X = `Xanh X${T}`, X2 = `Nhựa Xanh X${T}`;
await mk('ga' + T, B); await mk('gb' + T, B); await mk('gc' + T, B2); await mk('gd' + T, B3);
const P = `Phú Lâm P${T}`, P2 = `PHU LAM P${T}`, Y = `Yến Y${T}`, Y2 = `Vàng Y${T}`;
await mk('pa' + T, P); await mk('pb' + T, P); await mk('pc' + T, P2); await mk('ya' + T, Y); await mk('yb' + T, Y2); await mk('yc' + T, Y2);
await mk('ha' + T, H); await mk('hb' + T, H2); await mk('xa' + T, X); await mk('xb' + T, X2); await mk('xc' + T, X2);
const br = async (id) => (await call('GET', 'catalog/products?ids=' + id + T))[0].brand;
const brs = (ids) => Promise.all(ids.map(br));
const brw = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await brw.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-testid=br-tab] *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }));
  const tab = async () => { await (await pg.getByTestId('tab-dm').isVisible() ? pg.getByTestId('tab-dm') : pg.getByTestId('tab-ph')).click(); await pg.getByTestId('tab-th').click(); await w(500); };
  let st = '';
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('#q'); await w(800);
    await tab();
    st = 'gợi ý trùng';
    const [gk, gn, gl] = ph ? [`P${T}`, P, 2] : [`G${T}`, B, 3], g = pg.locator(`[data-dup*="${gk}"]`); /* điện thoại: nhóm riêng (nhóm G đã gộp ở 1280) */
    ok(await g.count() === 1 && await g.locator('label').count() === gl && await g.locator('input[type=radio]').first().isChecked() && (await g.locator('label').first().innerText()).includes(gn), `${W}: nhóm "Có thể trùng" ${gl} tên, chọn sẵn ${gn} (nhiều hàng nhất)`);
    ok(!(await over()), `${W}: tab Thương hiệu + khung gợi ý không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gth-${W}.png`, fullPage: true }).catch(() => {});
    if (W === 1280) {
      await g.getByTestId('dup-go').click(); await w(1500);
      ok((await brs(['ga', 'gb', 'gc', 'gd'])).every((b) => b === B), `${W}: Gộp 3 → ${B} (máy chủ, 4 hàng)`);
      await pg.getByRole('button', { name: 'Hoàn tác' }).click(); await w(1500);
      ok(JSON.stringify(await brs(['gc', 'gd'])) === JSON.stringify([B2, B3]), `${W}: Hoàn tác → máy chủ trả tên cũ`);
      await pg.goto(BASE + '#/hang-hoa'); await pg.reload(); await pg.waitForSelector('#q'); await w(800); await tab();
      await pg.locator(`[data-dup*="G${T}"]`).getByTestId('dup-go').click(); await w(1500);
      ok(await pg.locator(`[data-dup*="G${T}"]`).count() === 0 && (await br('gd')) === B, `${W}: gộp lại → nhóm biến mất`);
      st = 'không trùng';
      await pg.locator(`[data-dup*="H${T}"]`).getByTestId('dup-no').click(); await w(1000);
      await pg.reload(); await pg.waitForSelector('#q'); await w(800); await tab();
      ok(await pg.locator(`[data-dup*="H${T}"]`).count() === 0 && (await br('hb')) === H2, `${W}: "Không trùng" → ẩn nhóm, tải lại vẫn ẩn, hàng giữ tên`);
    }
    st = 'tick nhiều';
    const [q1, a1, a2] = ph ? [`Y${T}`, Y, Y2] : [`X${T}`, X, X2];
    await pg.fill('#br-q', q1); await w(400);
    await pg.locator(`[data-brc="${a1}"]`).check(); await pg.locator(`[data-brc="${a2}"]`).check(); await w(300);
    const bar = pg.getByTestId('br-bar');
    ok(await bar.isVisible() && (await bar.innerText()).includes('Đã chọn 2') && (await bar.innerText()).includes('3 hàng'), `${W}: tick 2 → thanh "Đã chọn 2 · 3 hàng"`);
    ok(!(await over()), `${W}: thanh Đã chọn không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gth-bar-${W}.png` }).catch(() => {});
    if (W === 1280) {
      await pg.fill('#br-mto', X); await w(300); await pg.keyboard.press('Enter'); await w(300);
      await pg.click('#br-mgo'); await w(300); await pg.getByTestId('sure-y').click(); await w(1500);
      ok((await brs(['xa', 'xb', 'xc'])).every((b) => b === X), `${W}: Gộp 2 thương hiệu vào ${X} (hỏi lại → máy chủ, 3 hàng)`);
    } else await pg.getByRole('button', { name: 'Bỏ chọn' }).click();
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gth-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await brw.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `gth-real: ${fail} FAIL` : 'gth-real: ALL PASS'); process.exit(fail ? 1 : 0);
