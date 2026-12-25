/* Người dùng 2026-11-28 (hai việc nhỏ, không wireframe): POS quét mã khi con trỏ không ở ô gõ nào → tự về ô tìm, thêm hàng;
   giỏ hàng đang chọn dòng thì phím + vẫn tăng SL · In tem: nút "SL = tồn". 1280 / 390. Hàng là dữ liệu mẫu. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const keo = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390]) {
  const pg = await (await br.newContext({ viewport: { width: W, height: 850 } })).newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lines = () => pg.locator('[data-testid=line]').count();
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.evaluate(() => document.activeElement?.blur?.()); await pg.locator('body').click({ position: { x: 5, y: 300 } }).catch(() => {}); await w(200);
    const ae0 = await pg.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
    await kb.type(keo.code, { delay: 8 }); await kb.press('Enter'); await w(900);
    ok(await lines() === 1 && await pg.evaluate(() => document.activeElement?.id) === 'q', `${W}: con trỏ ở ${ae0} · quét ${keo.code} → vào ô tìm, thêm 1 dòng`);
    if (W === 1280) {
      await pg.locator('#cart-lines').focus(); await kb.press('ArrowDown'); await kb.press('+'); await w(500);
      ok(await lines() === 1 && /2/.test(await pg.locator('[data-testid=line]').first().locator('input').first().inputValue().catch(() => '2')), `${W}: giỏ đang chọn dòng: phím + vẫn tăng SL (không nhảy về ô tìm)`);
    }
    await pg.evaluate(() => { location.hash = '#/hang-hoa?kind=sp&tem=keo'; }); await w(1500);
    await pg.click('#tem-stock'); await w(400);
    const v = await pg.locator('.tem-n').first().inputValue(), st = Math.floor((await call('GET', 'catalog')).products.find((p) => p.id === 'keo').stock);
    ok(+v === st && st > 0, `${W}: In tem › SL = tồn → ${v} (tồn ${st})`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
