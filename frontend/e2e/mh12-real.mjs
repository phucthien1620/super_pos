/* MH-12 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-28, wireframe mh-11.html W4–W9), 1280 / 390 / 320. Hàng, số là ví dụ.
   W4 dải Việc mua hàng → Đơn còn thiếu · W5 lọc Còn thiếu · W6 phiếu nhập: "theo đơn mua · còn thiếu" + ⋯ Thêm · W7 Cần mua: NCC giao thiếu, không gợi ý NCC cũ ·
   W9 hồ sơ NCC tóm tắt → đơn còn thiếu · W8 nhận phần còn lại → "Có hàng lỗi? Trả NCC…" mở hộp Trả NCC điền sẵn · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, base: 50000, ...o });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = (c) => `m12${c}${W}${T}`, N = (c) => `Mười hai ${c} ${W} ${T}`;
  for (const c of ['a', 'b']) await call('POST', 'catalog/products', P({ id: id(c), code: id(c).toUpperCase(), name: N(c) }));
  const ncc = `NCC mười hai ${W} ${T}`, sid = (await call('POST', 'purchase/suppliers', { name: ncc })).id, sid2 = (await call('POST', 'purchase/suppliers', { name: `NCC khác ${W} ${T}` })).id;
  await call('PUT', 'purchase/quotes/one', { sid: sid2, pid: id('a'), vid: null, unit: 'cái', price: 21000 }).catch(() => {});
  const dm = (await call('POST', 'purchase/orders', { orders: [{ sid, lines: [{ pid: id('a'), vid: null, unit: 'cái', qty: 5, price: 20000 }, { pid: id('b'), vid: null, unit: 'cái', qty: 3, price: 30000 }] }], need: [] })).nos[0];
  const pn = (await call('POST', 'purchase/receipts', { uid: 'm12' + id('a'), sid, from: dm, short: 'open', lines: [{ pid: id('a'), vid: null, unit: 'cái', qty: 2, price: 20000, dT: '%', dV: 0, upd: true, ord: 5 }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' })).no;
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t), txt = (s) => pg.locator(s).first().innerText();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const at = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await pg.evaluate((x) => { location.hash = x; }, h); await w(1800); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    s = 'W4 + W5';
    await at('#/mua-hang');
    if (W <= 760) { await pg.click('#b-lo'); await w(400); } /* MH-13: điện thoại — Việc mua hàng trong bảng Lọc */
    ok(/Đơn còn thiếu \d+/.test(await txt('[data-testid=pur-viec]')), `${W}: dải Việc mua hàng có "Đơn còn thiếu"`);
    ok(!(await lay()), `${W}: trang Mua hàng không tràn (có dải việc)`);
    await pg.click('[data-viec=thieu]'); await w(800);
    const fOn = async () => (ph ? /Còn thiếu/.test(await txt('[data-testid=lo-tags]')) : await pg.getByTestId('po-f-thieu').getAttribute('aria-pressed') === 'true');
    ok(await fOn() && (await pg.locator('body').innerText()).includes(dm), `${W}: bấm → Đơn mua lọc Còn thiếu, có ${dm}`);
    s = 'W6';
    await at('#/mua-hang?no=' + pn);
    ok(/còn thiếu 2 món/.test(await txt('[data-testid=pn-from]')), `${W}: phiếu nhập: "${(await txt('[data-testid=pn-from]')).replace(/\s+/g, ' ')}"`);
    await pg.getByTestId('pn-more').click(); await w(300);
    ok(await pg.getByTestId('pn-ret').isVisible() && await pg.getByTestId('pn-dcn-open').isVisible() && await pg.getByTestId('pn-retem').isVisible(), `${W}: ⋯ Thêm: Trả hàng NCC · Điều chỉnh · In tem lại`);
    await kb.press('Escape'); await w(200);
    ok(!(await lay()), `${W}: chi tiết phiếu nhập không tràn`);
    await pg.getByTestId('pn-from').click(); await w(900);
    ok(await pg.getByTestId('po-short').count() === 1, `${W}: bấm → chi tiết ${dm} (phần thiếu)`);
    s = 'W7';
    await call('POST', `purchase/orders/${dm}/short`, { lines: [{ i: 0, a: 'need' }] });
    await at('#/mua-hang?need=1');
    const tr = pg.locator('tr', { hasText: N('a') }).first();
    ok(/NCC giao thiếu/.test(await tr.innerText()), `${W}: Cần mua: nguồn "NCC giao thiếu"`);
    const sv = await tr.locator('input[id^=n-s-]').inputValue().catch(() => '');
    ok(sv !== ncc, `${W}: Cần mua không gợi ý NCC cũ (đang: "${sv || 'chưa chọn'}")`);
    s = 'W9';
    await at('#/mua-hang?ncc=' + sid);
    ok(/1 đơn đang đặt \(1 còn thiếu\)/.test(await txt('[data-testid=sup-viec]')), `${W}: hồ sơ NCC: "${(await txt('[data-testid=sup-viec]')).replace(/\s+/g, ' ')}"`);
    await pg.click('[data-sv=po]'); await w(900);
    ok(await fOn(), `${W}: bấm → Đơn mua lọc Còn thiếu của NCC`);
    s = 'W8';
    await at('#/mua-hang?no=' + dm);
    await pg.getByTestId('po-recv').click(); await w(1200); if (await pg.getByTestId('pn-du-all').count()) { await pg.getByTestId('pn-du-all').click(); await w(300); } /* NHK-1: đếm từ 0 */ await pg.getByTestId('pn-ok').click(); await pg.waitForSelector('[data-testid=pn-loi]', { timeout: 15000 }); await w(400);
    await pg.getByTestId('pn-loi').click(); await w(800);
    const md = await pg.locator('[data-modal]').last().innerText();
    ok(/Trả hàng NCC/.test(md) && md.includes(N('b')), `${W}: "Có hàng lỗi? Trả NCC…" → hộp Trả NCC điền sẵn món của phiếu`);
    ok(!(await lay()), `${W}: hộp Trả NCC không tràn`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
