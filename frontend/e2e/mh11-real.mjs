/* MH-11 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-28, wireframe mh-11.html W1 · W2 · W3), 1280 / 390 / 320. Hàng, số là ví dụ.
   Đơn mua A 5 + B 3, nhận A 2 (giữ đơn) → chi tiết đơn: Đã nhận (thu gọn) + Còn thiếu · A Chuyển Cần mua, B Bỏ mua (lý do điền sẵn, sửa) → LƯU XỬ LÝ
   → máy chủ: Hoàn tất (thiếu), Cần mua có A 3 nguồn NCC giao thiếu · Hoàn tác → Nhận một phần, Cần mua bớt · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, base: 50000, ...o });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = (c) => `m11${c}${W}${T}`, N = (c) => `Mười một ${c} ${W} ${T}`;
  for (const c of ['a', 'b']) await call('POST', 'catalog/products', P({ id: id(c), code: id(c).toUpperCase(), name: N(c) }));
  const sid = (await call('POST', 'purchase/suppliers', { name: `NCC mười một ${W} ${T}` })).id;
  const dm = (await call('POST', 'purchase/orders', { orders: [{ sid, lines: [{ pid: id('a'), vid: null, unit: 'cái', qty: 5, price: 20000 }, { pid: id('b'), vid: null, unit: 'cái', qty: 3, price: 30000 }] }], need: [] })).nos[0];
  await call('POST', 'purchase/receipts', { uid: 'm11' + id('a'), sid, from: dm, short: 'open', lines: [{ pid: id('a'), vid: null, unit: 'cái', qty: 2, price: 20000, dT: '%', dV: 0, upd: true, ord: 5 }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
  const po = async () => (await call('GET', 'purchase')).po.find((x) => x.no === dm), needA = async () => (await call('GET', 'purchase')).need.find((x) => x.pid === id('a') && x.src === 'ncc');
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const row = (i) => pg.locator(ph ? `[data-pwc="${i}"]` : `[data-pw="${i}"]`);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    s = 'mở đơn';
    await pg.evaluate((n) => { location.hash = '#/mua-hang?no=' + n; }, dm); await pg.waitForSelector('[data-testid=po-short]', { timeout: 20000 }); await w(600);
    const rd = await pg.getByTestId('po-recd').innerText();
    ok(/Đã nhận/.test(rd) && /1 phiếu nhập/.test(rd) && !(await pg.getByTestId('po-recd').evaluate((e) => e.open)), `${W}: Đã nhận thu gọn: "${rd.split('\n')[0]}"`);
    ok(/Còn thiếu \/ không giao · 2 món/.test(await pg.getByTestId('po-wait').innerText()), `${W}: Còn thiếu / không giao · 2 món`);
    ok(!(await lay()), `${W}: chi tiết đơn không tràn`);
    s = 'xử lý';
    await row(0).locator('[data-sa=need]').click(); await row(1).locator('[data-sa=bo]').click(); await w(200);
    await pg.getByTestId('po-short-ok').click(); await w(500);
    ok(await pg.inputValue('#po-why') === 'NCC không có hàng', `${W}: hộp Bỏ mua: lý do điền sẵn "NCC không có hàng"`);
    await pg.fill('#po-why', 'NCC ngừng mẫu này'); await kb.press('Enter'); await w(1800);
    const p1 = await po(), n1 = await needA();
    ok(p1.st === 'Hoàn tất (thiếu)' && p1.lines[1].xs?.[0]?.why === 'NCC ngừng mẫu này' && n1?.qty === 3 && n1.note.includes(dm), `${W}: máy chủ: ${p1.st}, Cần mua ${n1?.qty} (NCC giao thiếu), lý do đã sửa`);
    s = 'hoàn tác';
    await pg.getByRole('button', { name: 'Hoàn tác' }).last().click(); await w(1800);
    const p2 = await po();
    ok(p2.st === 'Nhận một phần' && !p2.lines[0].x && !p2.lines[1].x && !(await needA()), `${W}: hoàn tác cả lần xử lý → ${p2.st}, Cần mua bớt A`);
    ok(/Còn thiếu \/ không giao · 2 món/.test(await pg.getByTestId('po-wait').innerText()), `${W}: màn hiện lại 2 món còn thiếu`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
