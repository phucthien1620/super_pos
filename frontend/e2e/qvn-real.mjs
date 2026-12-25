/* QVN-1 trên MÁY CHỦ THẬT (người dùng 2026-11-25: quét "VCHL-WS207" ra "VCHL-Ứ207" khi bộ gõ tiếng Việt Telex đang bật) · 1280 / 390:
   POS gõ chuỗi lỗi + Enter → đúng hàng vào giỏ · lưới tìm vẫn ra hàng · phiếu nhập: ô thêm hàng ra đúng hàng · Hàng hoá ô Mã SP tự đổi về không dấu. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const T = Date.now() % 100000, ID = 'qv' + T, CODE = 'VCHL-WS' + (T % 1000), BAD = 'VCHL-Ứ' + (T % 1000), NAME = `Vòi chậu QVN ${T}`;
const { call } = await asUser('Chủ');
await call('POST', 'catalog/products', { id: ID, code: CODE, name: NAME, alias: '', spec: '', brand: '', cat: 'dn-van', base: 250000, floor: 0, gp: {}, warranty: 'Không', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390]) {
  const ph = W < 768, ctx = await br.newContext({ viewport: { width: W, height: 860 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  let st = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); await esc();
    st = 'POS';
    await pg.fill('#q', BAD); await w(800);
    ok(await pg.locator(`[data-pid="${ID}"]`).count() > 0, `${W}: lưới POS ra đúng hàng khi gõ "${BAD}"`);
    await kb.press('Enter'); await w(700);
    const ln = await pg.locator('[data-testid=line]').allInnerTexts();
    ok(ln.some((t) => t.includes(NAME)), `${W}: Enter (như máy quét) → ${NAME} vào giỏ`);
    if (!ph) {
      st = 'phiếu nhập';
      await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await pg.waitForSelector('[role=tab]'); await w(600);
      await kb.press('n'); await pg.waitForSelector('#pn-f, [data-testid=pn-pick]', { state: 'attached' });
      if (await pg.getByTestId('pn-pick').count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await pg.waitForSelector('#pn-f', { state: 'attached' }); } /* có nháp của bộ khác: lập mới */
      await pg.fill('#pn-f', BAD); await w(600);
      ok((await pg.getByTestId('pn-hits').innerText().catch(() => '')).includes(NAME), `${W}: phiếu nhập: ô thêm hàng ra đúng hàng`);
      await esc(); await esc();
      st = 'Mã SP';
      await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1200); await esc();
      await kb.press('Alt+a'); await pg.waitForSelector('#e-code'); await pg.fill('#e-code', 'TEST-Ứ1'); await w(200);
      ok(await pg.inputValue('#e-code') === 'TEST-WS1', `${W}: ô Mã SP: "TEST-Ứ1" tự đổi về "${await pg.inputValue('#e-code')}"`);
    }
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
await call('PUT', 'catalog/products/' + ID, { ...(await call('GET', 'catalog/products?ids=' + ID))[0], st: 'luu' }).catch(() => {});
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'qvn-real: ALL PASS');
process.exit(fail ? 1 : 0);
