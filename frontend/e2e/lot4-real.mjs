/* Đợt 28/11 · Lượt 4 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-28, wireframe dot-1128.html DH-1), 1280 / 390 / 320. Hàng, số là ví dụ.
   Giỏ 10 hàng A + 2 hàng B → Thanh toán › "Lấy một phần / giao sau…": A giao sau 6, B lấy hết · địa chỉ, hẹn ngày · trả bây giờ 300.000
   → Đơn đặt (giữ tồn) lần 1 lấy ngay nạp vào bill (trừ cọc) → thanh toán xong: HĐ phần lấy ngay, đơn còn lần 2 giao sau. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, base: 50000, ...o });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = (c) => `l4${c}${W}${T}`, N = (c) => `Lượt bốn ${c} ${W} ${T}`;
  for (const c of ['a', 'b']) await call('POST', 'catalog/products', P({ id: id(c), code: id(c).toUpperCase(), name: N(c), base: c === 'a' ? 50000 : 20000 }));
  await call('POST', 'inventory/adjust', { why: 'e2e lượt 4', lines: [{ pid: id('a'), v: 30 }, { pid: id('b'), v: 30 }] });
  const cu = await call('POST', 'sales/customers', { name: 'Khách lượt bốn ' + W + T, type: 'than', group: 'Lẻ', member: false, phone: '0907' + String(T + W).padStart(6, '0'), limit: 0, debt: 0, points: 0, notes: [] });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const add = async (q) => { await pg.locator('#q').click(); await pg.fill('#q', q); await w(700); await kb.press('Enter'); await w(900); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    s = 'giỏ';
    await add('10*' + id('a').toUpperCase()); await add('2*' + id('b').toUpperCase());
    await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(cu.name); await w(500); await pg.locator('[data-testid=cust-list] button', { hasText: cu.name }).click(); await w(500);
    if (await pg.locator('#cm-ok').count()) { await pg.click('#cm-ok'); await w(400); }
    await esc();
    s = 'DH-1 hộp';
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('[data-testid=ls-on]'); await pg.getByTestId('ls-on').click(); await pg.waitForSelector('#lt-go'); /* PSD-1 W2 */
    await pg.fill('#lt-n-0', '4'); await kb.press('Tab'); await pg.fill('#lt-n-1', '2'); await kb.press('Tab'); await pg.click('#lt-m-ship'); await pg.click('#lt-go'); await pg.waitForSelector('#sp-addr'); await w(400);
    ok(await pg.inputValue('#sp-l-0') === '6', `${W}: hộp Lấy sau / Giao sau → đơn giao sau điền sẵn giao sau 6`);
    await pg.fill('#sp-addr', '12 Lê Lợi'); await pg.fill('#sp-pay', '300000'); await kb.press('Tab'); await w(300);
    const sum = await pg.getByTestId('sp-sum').innerText();
    ok(/lần 1 lấy ngay 240\.000/.test(sum) && /lần 2 giao 300\.000/.test(sum) && /còn thu khi giao 240\.000/.test(sum), `${W}: tóm tắt "${sum.replace(/\s+/g, ' ').slice(0, 150)}"`);
    ok(!(await lay()), `${W}: hộp lấy một phần không tràn`);
    await pg.getByTestId('sp-ok').click(); await w(2500);
    const d = (await call('GET', 'docs')).find((x) => x.kind === 'order' && x.cid === cu.id);
    ok(d && d.batches.length === 2 && d.batches[1].due && d.batches[0].recv?.mode === 'pickup', `${W}: máy chủ: ${d?.no} 2 lần giao, lần 2 có hẹn`);
    s = 'thanh toán lần 1';
    await pg.waitForSelector('#py-ok', { timeout: 10000 });
    const tt = await pg.locator('[data-modal]').last().innerText();
    ok(/cọc/.test(tt), `${W}: hộp Thanh toán mở lại cho phần lấy ngay, có trừ cọc`);
    await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-go]', { timeout: 15000 }); await pg.getByTestId('rcp-go').click(); await w(1800); await esc();
    const d2 = (await call('GET', 'docs')).find((x) => x.no === d.no);
    ok(d2.batches[0].st !== 'Chờ giao' && d2.batches[1].st === 'Chờ giao', `${W}: lần 1 xong (${d2.batches[0].st}), lần 2 chờ giao`);
    ok(d2.dep - d2.depUsed === 60000, `${W}: cọc còn ${d2.dep - d2.depUsed} cho lần 2 (còn thu khi giao 240.000)`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
