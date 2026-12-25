/* Lỗi người dùng 2026-12-03: nhập hàng NCC → hộp "Đã nhập kho" gợi ý giá bán mới → Áp → LƯU nhưng máy vẫn giữ giá cũ.
   Nguyên nhân: Áp chỉ đổi giá đơn vị chính; đơn vị phụ có giá riêng (hộp) giữ giá cũ. Sửa: giá riêng đơn vị phụ đổi cùng tỷ lệ, dòng gợi ý báo trước "hộp a → b".
   1280 / 390 / 320 · máy chủ có giá mới cả cái lẫn hộp · POS hiện giá mới. Hàng, số là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, sid = (await call('POST', 'purchase/suppliers', { name: `NCC gợi ý ${T}` })).id;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = `sg${W}${T}`;
  await call('POST', 'catalog/products', { id, code: id.toUpperCase(), name: `Hàng gợi ý ${W} ${T}`, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 20000, floor: 0, costMode: 'bq',
    units: [{ n: 'cái', f: 1 }, { n: 'hộp', f: 10, fixed: 190000 }], saleUnit: 'cái', buyUnit: 'hộp', warranty: 'Không', gp: {} });
  await call('POST', 'purchase/receipts', { uid: 'sg0' + id, sid, short: 'open', lines: [{ pid: id, vid: null, unit: 'hộp', qty: 1, price: 120000, dT: '%', dV: 0, upd: true }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
  const dm = (await call('POST', 'purchase/orders', { orders: [{ sid, lines: [{ pid: id, vid: null, unit: 'hộp', qty: 2, price: 180000 }] }], need: [] })).nos[0];
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 600) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(300);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'nhập hàng';
    await pg.goto(BASE + '#/mua-hang?no=' + dm); await pg.reload(); await w(2500);
    await pg.getByTestId('po-recv').click(); await pg.waitForSelector('#pn-q-0'); await w(500);
    await pg.getByTestId('pn-du-all').click(); await w(300);
    await pg.getByTestId('pn-ok').click(); await pg.waitForSelector('[data-testid=pn-done]', { timeout: 15000 }); await w(1200);
    s = 'áp giá';
    const u = await pg.locator('[data-testid=sg-units]:visible').first().innerText().catch(() => '');
    ok(/hộp 190\.000 → \d/.test(u), `${W}: dòng gợi ý báo trước giá hộp sẽ đổi: "${u}"`);
    await pg.locator('[data-sg=ap]:visible').first().click(); await w(300);
    await pg.getByTestId('sg-ok').click(); await w(2500);
    const p = (await call('GET', 'catalog')).products.find((x) => x.id === id), hop = p.units.find((x) => x.n === 'hộp').fixed;
    ok(p.base > 20000 && hop > 190000 && hop === Math.round(hop / 1000) * 1000, `${W}: máy chủ: giá cái ${p.base}, giá hộp ${hop} (đổi cùng tỷ lệ, làm tròn)`);
    await esc(); await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await pg.fill('#q', id.toUpperCase()); await w(800);
    const tile = (await pg.locator(`[data-pid="${id}"]`).first().innerText()).replace(/\s+/g, ' ');
    ok(tile.includes(p.base.toLocaleString('vi-VN')), `${W}: POS hiện giá mới ${p.base.toLocaleString('vi-VN')}`);
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.slice(0, 400).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `SGU: ${fail} lỗi` : 'SGU: tất cả đạt');
process.exit(fail ? 1 : 0);
