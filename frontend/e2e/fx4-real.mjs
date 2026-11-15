/* FX-4 trên MÁY CHỦ THẬT: menu xổ neo theo nút không rơi ra ngoài màn hình (Excel ở Mua hàng trên PC · Cột, ⋯, Excel ở Hàng hoá trên điện thoại). */
import { chromium } from 'playwright';
import { bang, reveal } from './bang.mjs';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const inside = (sel) => pg.locator(sel).evaluate((e) => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; });
  await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w();
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
  await pg.getByRole('tab', { name: /Đơn mua/ }).first().click(); await w();
  await reveal(pg, '[data-testid=xl-btn]'); await pg.locator('[data-testid=xl-btn]:visible').first().click(); await w(300);
  ok(await inside('[data-testid=xl-pop]'), `${W}: Mua hàng: menu Excel nằm trọn trong màn hình`);
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1500); await esc();
  await reveal(pg, '[data-testid=xl-btn]'); await pg.locator('[data-testid=xl-btn]:visible').first().click(); await w(300);
  ok(await inside('[data-testid=xl-pop]'), `${W}: Hàng hoá: menu Excel trong màn hình`);
  await kb.press('Escape'); await pg.mouse.click(5, 5); await w(200);
  await pg.click('#b-cols'); await w(300);
  ok(await inside('[data-testid=pop-cols]'), `${W}: Hàng hoá: menu Cột trong màn hình`);
  await pg.click('#b-cols'); await pg.click('#b-more'); await w(300);
  ok(await inside('[data-testid=pop-more]'), `${W}: Hàng hoá: menu ⋯ trong màn hình`);
  await pg.context().close();
}
await br.close();
console.log(fail ? `fx4-real: ${fail} FAIL` : 'fx4-real: ALL PASS');
process.exit(fail ? 1 : 0);
