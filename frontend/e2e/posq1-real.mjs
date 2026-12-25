/* POS-Q1 (người dùng 2026-12-12, sửa thẳng) trên MÁY CHỦ THẬT: (1) quét hàng → giỏ cuộn tới dòng vừa vào (mới / tăng SL)
   (2) đang ở ô gõ trong giỏ: Esc về ô tìm · máy quét bắn mã nhanh → ô giữ nguyên, mã sang ô tìm, hàng vào giỏ
   (3) bấm vùng trống / dòng trong giỏ rồi quét → vẫn vào giỏ. Mã là ví dụ. 1280 (giỏ thấp để phải cuộn) / 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = String(Date.now() % 100000).padStart(5, '0');
const P = (i) => ({ id: `pq${T}${i}`, code: `77${T}${String(i).padStart(2, '0')}`, name: `Hàng quét Q1 ${T} số ${String(i).padStart(2, "0")}`, alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', st: 'ban', cat: 'dn-van', base: 5000 + i * 100,
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', gp: {} });
const PS = Array.from({ length: 12 }, (_, i) => P(i + 1));
for (const p of PS) await call('POST', 'catalog/products', p);
await call('POST', 'inventory/adjust', { why: 'e2e posq1', lines: PS.map((p) => ({ pid: p.id, v: 50 })) });
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 640], [390, 760]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const scan = async (p) => { await kb.type(p.code, { delay: 4 }); await kb.press('Enter'); await w(500); };
  const lineOf = (p) => pg.locator('#cart-lines [data-testid=line]', { hasText: p.name });
  const seen = (p) => lineOf(p).evaluate((el) => { const r = el.getBoundingClientRect(), c = document.getElementById('cart-lines').getBoundingClientRect(); return r.height > 0 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1; }).catch(() => false);
  const n = () => pg.locator('#cart-lines [data-testid=line]').count();
  const act = () => pg.evaluate(() => document.activeElement?.id || document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName);
  const openCart = async () => { if (W < 1024 && !(await pg.locator('#cart-lines').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); } };
  const closeCart = async () => { if (W < 1024) { await pg.evaluate(() => document.querySelector('.fixed.inset-0.z-30')?.click()); await w(); } };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.locator('#q').focus();
    if (W >= 1024) {
      /* (3) bấm vùng trống trong giỏ rồi quét */
      await scan(PS[0]);
      const cb = await pg.locator('#cart-lines').boundingBox(); await pg.mouse.click(cb.x + cb.width / 2, cb.y + cb.height - 8); await w(200);
      await scan(PS[1]);
      ok(await n() === 2, `${W}: (3) bấm vùng trống trong giỏ rồi quét → hàng vẫn vào giỏ`);
      await lineOf(PS[0]).click({ position: { x: 4, y: 4 } }); await w(200);
      await scan(PS[2]);
      ok(await n() === 3, `${W}: (3) bấm chọn một dòng giỏ rồi quét → hàng vẫn vào giỏ`);
      /* (1) quét nhiều hàng: dòng mới nhất luôn trong tầm nhìn */
      let all = true;
      for (const p of PS.slice(3)) { await scan(p); if (!(await seen(p))) all = false; }
      ok(all && await n() === 12, `${W}: (1) quét 12 hàng → mỗi dòng vừa vào đều nằm trong khung giỏ`);
      ok(!(await seen(PS[0])), `${W}: giỏ đủ dài để phải cuộn (dòng 1 đã khuất)`);
      await pg.locator('#q').focus(); await scan(PS[0]);
      ok(await seen(PS[0]) && /2/.test(await lineOf(PS[0]).locator('[aria-label="Số lượng"]').inputValue()), `${W}: (1) quét lại hàng đầu (tăng SL) → giỏ cuộn lên đúng dòng đó (${await seen(PS[0])} · SL ${await lineOf(PS[0]).locator('[aria-label="Số lượng"]').inputValue().catch(() => '?')} · ${await lineOf(PS[0]).evaluate((el) => { const r = el.getBoundingClientRect(), c = document.getElementById('cart-lines').getBoundingClientRect(); return [r.top, r.bottom, c.top, c.bottom].map(Math.round).join(','); })})`);
      /* (2) đang ở ô SL trong giỏ */
      const q = lineOf(PS[5]).locator('[aria-label="Số lượng"]'); await q.click(); await kb.press('Escape'); await w(200);
      ok((await act()) === 'q', `${W}: (2) ở ô SL bấm Esc → về ô tìm (${await act()})`);
      await q.click(); await w(100); await kb.type('3', { delay: 120 }); await w(150);
      await scan(PS[11]); await w(300);
      ok((await q.inputValue()) === '1' || (await q.inputValue()) === '3', `${W}: (2) máy quét khi đang ở ô SL → ô SL không bị ghi mã (${await q.inputValue()})`);
      ok(/2/.test(await lineOf(PS[11]).locator('[aria-label="Số lượng"]').inputValue()) && (await pg.inputValue('#q')) === '', `${W}: (2) mã sang ô tìm → hàng quét vào giỏ (SL 2)`);
    } else {
      /* điện thoại: giỏ là ngăn kéo — quét 4 hàng, mở giỏ thấy dòng mới nhất */
      for (const p of PS.slice(0, 4)) await scan(p);
      await openCart();
      ok(await seen(PS[3]), `${W}: (1) mở giỏ thấy dòng vừa quét`);
      const q = lineOf(PS[3]).locator('[aria-label="Số lượng"]'); await q.click(); await kb.press('Escape'); await w(200);
      ok((await act()) === 'q' || !(await pg.locator('#cart-lines').isVisible()), `${W}: (2) ở ô SL bấm Esc → thoát về ô tìm`);
      await closeCart();
    }
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
