/* Lọc hàng Cần mua trên MÁY CHỦ THẬT ("DUYỆT MÔ TẢ" 2026-11-29), 1280 / 390 / 320. Hàng là ví dụ.
   gõ không dấu theo tên · theo mã · không khớp báo rõ · "/" nhảy vào ô · ✕ xoá · Chọn tất cả đang hiện chỉ thêm dòng đang hiện, giữ dòng đã tick · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const cat = (await call('GET', 'catalog')).products, nm = (id) => cat.find((p) => p.id === id)?.name ?? id, cd = (id) => cat.find((p) => p.id === id)?.code ?? id;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  await call('PUT', 'purchase/board/need', [{ pid: 'keo', vid: null, qty: 24, src: 'Sắp hết (dưới tối thiểu)', asks: 0, by: 'Chủ' }, { pid: 'bang', vid: null, qty: 10, src: 'Hết hàng', asks: 0, by: 'Chủ' },
    { pid: 'xang', vid: null, qty: 5, src: 'Hết hàng', asks: 0, by: 'Chủ' }]);
  const ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const n = () => pg.locator('[data-testid=need-t] tr[data-i]').count();
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[role=tab]'); await w(1200); await esc();
    await pg.getByRole('tab', { name: /^Cần mua/ }).first().click(); await pg.waitForSelector('[data-testid=need-t]'); await w(600);
    const n0 = await n();
    s = 'lọc';
    const k = nm('keo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
    await pg.fill('#n-q', k); await w(400);
    ok(n0 === 3 && await n() === 1 && (await pg.locator('[data-testid=need-t] tr[data-i]').first().innerText()).includes(nm('keo')), `${W}: gõ không dấu "${k}" → còn 1 dòng`);
    ok(!(await lay()), `${W}: không tràn`);
    await pg.fill('#n-q', cd('bang')); await w(400);
    ok(await n() === 1 && (await pg.locator('[data-testid=need-t] tr[data-i]').first().innerText()).includes(nm('bang')), `${W}: gõ mã ${cd('bang')} → đúng hàng`);
    await pg.locator('[data-testid=need-t] tr[data-i] input[type=checkbox]').first().check(); await w(200);
    await pg.fill('#n-q', 'zzzz khong co'); await w(400);
    ok(/Không có hàng cần mua khớp/.test(await pg.getByTestId('need-none').innerText()), `${W}: không khớp → báo rõ`);
    await pg.getByTestId('n-q-x').click(); await w(400);
    ok(await n() === 3 && await pg.inputValue('#n-q') === '', `${W}: ✕ xoá chữ lọc → đủ 3 dòng`);
    await pg.fill('#n-q', k); await w(400); await pg.locator('#n-all').check(); await w(200); await pg.fill('#n-q', ''); await w(400);
    ok(await pg.locator('[data-testid=need-t] tr[data-i] input[type=checkbox]:checked').count() === 2, `${W}: Chọn tất cả đang hiện chỉ thêm dòng đang hiện, giữ dòng đã tick trước`);
    if (W === 1280) { await pg.locator('body').click({ position: { x: 5, y: 300 } }); await kb.press('/'); await w(200); ok(await pg.evaluate(() => document.activeElement?.id === 'n-q'), `${W}: phím / nhảy vào ô lọc`); }
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.slice(0, 300).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
