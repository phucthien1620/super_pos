/* Sửa lỗi 2026-11-25 (người dùng: "cập nhật tồn từ Cần mua, lúc đó có phát sinh thay đổi → một số ô tồn bị âm"), MÁY CHỦ THẬT, 1280 / 390 / 320.
   Lan báo kho đếm 2 (máy 10) → sau lúc đếm xuất 5 (máy 5, biến động −5) → Chờ duyệt tồn: "Tồn sau duyệt" 0 + ghi "không để âm (−3 → 0)"
   → Chủ bấm Cập nhật tồn → tồn 0, không âm · món bình thường vẫn = đếm + biến động · không tràn. Hàng, số là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), lan = (await asUser('Lan')).call;
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', cat: 'dn-van', base: 30000, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...o });
const stock = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id).stock;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, a = 'tam' + W + T, b = 'tbm' + W + T, Na = `Kiểm âm A ${W} ${T}`, Nb = `Kiểm âm B ${W} ${T}`;
  await call('POST', 'catalog/products', P({ id: a, code: a.toUpperCase(), name: Na }));
  await call('POST', 'catalog/products', P({ id: b, code: b.toUpperCase(), name: Nb }));
  await call('POST', 'inventory/adjust', { why: 'e2e tonam', lines: [{ pid: a, v: 10 }, { pid: b, v: 10 }] });
  await lan('POST', 'purchase/counts', { items: [{ pid: a, vid: null, cnt: 2, src: 'het' }, { pid: b, vid: null, cnt: 8, src: 'het' }] });
  await call('POST', 'inventory/adjust', { why: 'e2e tonam: xuất sau lúc đếm', lines: [{ pid: a, v: 5 }, { pid: b, v: 9 }] });
  const ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await w(200); }
    await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await pg.waitForSelector('[role=tablist]'); await pg.getByRole('tab', { name: /Cần mua/ }).first().click(); await w();
    await pg.click('#nv-ton'); await w();
    const R = (n) => pg.locator('[data-testid=ton-t] tr[data-ti]', { hasText: n }).last();
    const na = await R(Na).locator('[data-testid^=t-n-]').innerText(), nb = await R(Nb).locator('[data-testid^=t-n-]').innerText();
    ok(/^0/.test(na) && /không để âm \(−?-3 → 0\)/.test(na), `${W}: tồn sau duyệt A = 0, ghi không để âm · "${na.replace(/\n/g, ' ')}"`);
    ok(nb.trim() === '7', `${W}: món thường B = đếm 8 + biến động −1 = 7 · "${nb}"`);
    const bad = await pg.evaluate(() => { const x = []; if (document.documentElement.scrollWidth > innerWidth + 1) x.push('trang'); return x; });
    ok(!bad.length, `${W}: không tràn ngang trang ${bad.join(',')}`);
    for (const n of [Na, Nb]) await R(n).locator('input[type=checkbox]').check();
    await pg.click('#t-ok'); await w(900);
    ok(await stock(a) === 0 && await stock(b) === 7, `${W}: Cập nhật tồn → A = 0 (không âm), B = 7 · ${await stock(a)} / ${await stock(b)}`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
