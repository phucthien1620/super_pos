/* VDV-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-24, wireframe vdv-1.html) · 1280 / 390 / 320:
   bảng Hàng hoá cột Vốn gõ "300k t" → "= 12.500/lon (300.000/thùng)", lưu 12.500/lon · gõ sai đơn vị → báo, không lưu ·
   hồ sơ hàng: ô đơn vị chọn sẵn "thùng" (đơn vị mua mặc định), 310.000/thùng → 12.916,67/lon (2 số lẻ) · POS Sửa vốn theo thùng ·
   không tràn (nhật ký vốn "· 310.000/thùng": pytest catalog/test_vdv.py). Keo: lon, thùng = 24 lon, mua theo thùng. */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const keo = async () => (await call('GET', 'catalog/products?ids=keo'))[0];
const setCd = async (v) => { const k = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo'); await call('PUT', 'catalog/products/keo', { ...k, costMode: 'cd', costFix: v }); };
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await edPg(ctx), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let st = '';
  try {
    await setCd(20000);
    st = 'đăng nhập';
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('#q'); await w(800);
    if (!ph) {
      st = 'bảng';
      await pg.fill('#q', 'keo dan'); await w(700);
      const cell = pg.locator('#c_keo_p_cost');
      await cell.click(); await cell.fill('30000 bao'); await w(200);
      ok(/không có đơn vị "bao" \(có: lon, thùng\)/.test(await pg.getByTestId('cost-hint').innerText().catch(() => '')), `${W}: bảng: gõ sai đơn vị → báo "không có đơn vị bao (có: lon, thùng)"`);
      await cell.fill('300k t'); await w(200);
      ok((await pg.getByTestId('cost-hint').innerText().catch(() => '')).includes('= 12.500/lon (300.000/thùng)'), `${W}: bảng: "300k t" → "= 12.500/lon (300.000/thùng)"`);
      ok(!(await over()), `${W}: bảng không tràn khi có dòng quy đổi`);
      await pg.click('#ch-save'); await w(1500);
      ok((await keo()).costFix === 12500, `${W}: lưu vốn 12.500/lon trên máy chủ`);
    }
    st = 'hồ sơ';
    await setCd(20000);
    await pg.goto(BASE + '#/hang-hoa'); await pg.reload(); await pg.waitForSelector('#q'); await w(800);
    await pg.fill('#q', 'keo dan'); await w(700); await pg.locator('#q').press('Enter'); await pg.waitForSelector('#e-save'); await w(500);
    const gk = pg.getByRole('tab', { name: /Giá · kho/ }); if (await gk.isVisible().catch(() => false)) { await gk.click(); await w(300); } /* điện thoại: hồ sơ chia tab */
    ok(await pg.locator('#e-cost-u').inputValue() === 'thùng' && (await pg.locator('#e-cost').inputValue()) !== '', `${W}: hồ sơ: ô đơn vị chọn sẵn "thùng" (đơn vị mua mặc định)`);
    await pg.locator('#e-cost').fill('310000'); await w(200);
    ok((await pg.getByTestId('e-cost-eq').innerText()).includes('= 12.916,67 / lon · 1 thùng = 24 lon'), `${W}: hồ sơ: 310.000/thùng → "= 12.916,67 / lon"`);
    ok(!(await over()), `${W}: hồ sơ không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/vdv-hs-${W}.png` }).catch(() => {});
    await kb.press('Control+Enter'); await w(1800);
    ok((await keo()).costFix === 12916.67, `${W}: máy chủ lưu 12.916,67 (2 số lẻ)`);
    st = 'POS';
    await setCd(20000);
    await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.fill('#q', 'keo dan'); await w(600);
    await pg.locator('[data-pid="keo"]').first().click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w(600);
    await pg.click('#gp-c-ed'); await w(200);
    ok(await pg.locator('#gp-cu').inputValue() === 'thùng' && (await pg.locator('#gp-cv').inputValue()) === '480.000', `${W}: POS Sửa vốn: mặc định thùng, hiện 480.000/thùng (20.000 × 24)`);
    await pg.fill('#gp-cv', '504000'); await w(150);
    ok((await pg.getByTestId('gp-c-eq').innerText()).includes('= 21.000 / lon (tăng 5%)'), `${W}: POS: 504.000/thùng → "= 21.000 / lon (tăng 5%)"`);
    ok(!(await over()), `${W}: hộp thông tin không tràn`);
    await pg.fill('#gp-why', 'NCC tăng'); await kb.press('Enter'); await w(1800);
    ok((await keo()).costFix === 21000, `${W}: POS lưu vốn 21.000/lon`);
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split("\n")[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/vdv-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `vdv-real: ${fail} FAIL` : 'vdv-real: ALL PASS'); process.exit(fail ? 1 : 0);
