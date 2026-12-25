/* DG-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-22, wireframe dg-1.html), 1280 / 390 / 320. Hàng, giá là ví dụ (theo giỏ thật người dùng gửi).
   Giỏ: xăng "2 lít 1 xị" 101.250 → hàng 3 "45.000đ/lít", không chip · bóng 900 g (mốc 500 g +10%) 99.000 → "110.000đ/kg" + chip "giá lượng nhỏ",
   bấm / Enter mở cách tính, Esc đóng · dầu "1 xị × 2 phần" → "40.000đ/lít · 1 xị × 2 phần · đong riêng" · cọ (cái) không có giá đơn vị
   · không còn "Lượng nhỏ: theo giá" · giỏ hẹp ghi kèm lượng "2 lít 1 xị · 45.000đ/lít" · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van', ...o });
const X = 'gx' + T, B = 'gb' + T, D = 'gd' + T, C = 'gc' + T;
const SM = [{ at: 0.25, pct: 0 }, { at: 0.5, pct: 0 }];
await call('POST', 'catalog/products', P({ id: X, code: X.toUpperCase(), name: 'Xăng DG ' + T, base: 45000, units: [{ n: 'lít', f: 1 }], saleUnit: 'lít', buyUnit: 'lít', small: SM }));
await call('POST', 'catalog/products', P({ id: B, code: B.toUpperCase(), name: 'Bóng DG ' + T, base: 100000, units: [{ n: 'kg', f: 1 }], saleUnit: 'kg', buyUnit: 'kg', small: [{ at: 0.5, pct: 10 }] }));
await call('POST', 'catalog/products', P({ id: D, code: D.toUpperCase(), name: 'Dầu DG ' + T, base: 40000, units: [{ n: 'lít', f: 1 }], saleUnit: 'lít', buyUnit: 'lít', small: SM }));
await call('POST', 'catalog/products', P({ id: C, code: C.toUpperCase(), name: 'Cọ DG ' + T, base: 20000, units: [{ n: 'Cái', f: 1 }], saleUnit: 'Cái', buyUnit: 'Cái' }));
await call('POST', 'inventory/adjust', { why: 'e2e dg1', lines: [X, B, D, C].map((pid) => ({ pid, v: 200 })) });
const TID = 'dg1-' + T, NM = 'Mẫu DG ' + T;
await call('PUT', 'pos/tpls/' + TID, { id: TID, name: NM, note: '', scope: 'chung', by: 'Chủ', used: 0, lines: [
  { pid: X, vid: null, unit: 'lít', qty: 2.25, as: '2 lít 1 xị' }, { pid: B, vid: null, unit: 'kg', qty: 0.9, as: '900 g' },
  { pid: D, vid: null, unit: 'lít', qty: 0.5, as: '1 xị × 2 phần' }, { pid: C, vid: null, unit: 'Cái', qty: 1 }] });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.DG_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500;
  const ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const ln = (n) => pg.locator('[data-testid=line]').filter({ hasText: n + ' DG ' + T }).first();
  const r3 = async (n) => (await ln(n).getByTestId('ln-r3').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  const lay = () => pg.evaluate(() => { const bad = []; if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang ' + document.documentElement.scrollWidth); for (const e of document.querySelectorAll('[data-testid=line] *')) { const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1 && getComputedStyle(e).display !== 'none') bad.push(e.tagName + ':' + (e.innerText || '').slice(0, 20)); } return bad.slice(0, 4); });
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'giỏ mẫu → giỏ';
    await pg.getByTestId('p-more').click(); await pg.getByTestId('p-tpl').click(); await pg.waitForSelector('[data-testid=t-list] button'); /* POS-15: Giỏ mẫu trong Thêm ▾ */
    await pg.locator('[data-testid=t-list] button', { hasText: NM }).click(); await w(300);
    await pg.getByTestId('t-add').click(); await w(800);
    if (await pg.getByLabel('Xem giỏ').first().isVisible().catch(() => false)) { await pg.getByLabel('Xem giỏ').first().click(); await w(500); }
    const narrow = await ln('Xăng').getByTestId('ln-amt').isVisible();
    s = 'hàng 3';
    const x = await r3('Xăng'), b = await r3('Bóng'), d = await r3('Dầu');
    ok(await ln('Xăng').getByTestId('ln-tot').inputValue() === '101.250' && x === (narrow ? '2 lít 1 xị · 45.000đ/lít' : '45.000đ/lít') && !(await ln('Xăng').getByTestId('ln-dg').count()), `${W}: xăng "${x}" (${narrow ? 'giỏ hẹp' : 'giỏ rộng'}), không chip`);
    ok(await ln('Bóng').getByTestId('ln-tot').inputValue() === '99.000' && b === (narrow ? '900 g · 110.000đ/kg' : '110.000đ/kg') && await ln('Bóng').getByTestId('ln-dg').count() === 1, `${W}: bóng "${b}"`);
    ok(/^40\.000đ\/lít · 1 xị × 2 phần · đong riêng( · ⇄ [\d.]+)?$/.test(d), `${W}: dầu "${d}" (GG-1: chip ⇄ ở cuối)`);
    ok(!(await ln('Cọ').getByTestId('ln-up').count()) && !/Lượng nhỏ: theo giá/.test(x + b + d), `${W}: cọ (cái) không giá đơn vị; không còn "Lượng nhỏ: theo giá"`);
    s = 'cách tính';
    const chip = ln('Bóng').getByTestId('ln-dg'), tip = ln('Bóng').getByTestId('ln-dgtip');
    await chip.focus(); await kb.press('Enter'); await w(200);
    const t = (await tip.innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(await tip.isVisible() && /Giá 1 kg: 100\.000đ/.test(t) && /0,9 kg × 110\.000 = 99\.000/.test(t), `${W}: Enter mở cách tính "${t}"`);
    const L = await lay(); ok(!L.length, `${W}: giỏ không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dg1-${W}.png` }).catch(() => {});
    await kb.press('Escape'); await w(200);
    ok(!(await tip.isVisible()), `${W}: Esc đóng cách tính`);
    if (!ph) { await chip.hover(); await w(200); ok(await tip.isVisible(), `${W}: rê chuột hiện cách tính`); }
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dg1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `DG1: ${fail} FAIL` : 'DG1: tất cả PASS');
process.exit(fail ? 1 : 0);
