/* Đợt 28/11 · Lượt 1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-28, wireframe dot-1128.html NH-2 + BG-2), 1280 / 390 / 320. Hàng, số là ví dụ.
   NH-2a/b phiếu nhập nhập nhầm mã → Điều chỉnh phiếu › Đổi sang hàng → kho món sai −, món đúng +, nợ NCC không đổi
   NH-2c/d nhận hàng theo đơn mua: Thiếu 1 · Không giao → khung "Lệch 2 dòng", dòng không giao không vào phiếu · In phiếu kiểm đếm (không giá)
   BG-2 báo giá đã chốt "chờ lập bill" + HĐ bán riêng → "Đã bán ở HĐ khác…" gắn HĐ → hết chờ lập bill · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, base: 50000, ...o });
const st = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id).stock;
const debt = async (sid) => (await call('GET', `purchase/suppliers/${sid}/ledger`)).end; /* nợ NCC cuối sổ */
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = (c) => `l1${c}${W}${T}`, N = (c) => `Lượt một ${c} ${W} ${T}`;
  for (const c of ['a', 'b', 'c', 'd']) await call('POST', 'catalog/products', P({ id: id(c), code: id(c).toUpperCase(), name: N(c) }));
  const sid = (await call('POST', 'purchase/suppliers', { name: `NCC lượt một ${W} ${T}` })).id;
  const pn = (await call('POST', 'purchase/receipts', { uid: 'l1' + id('a'), sid, lines: [{ pid: id('a'), vid: null, unit: 'cái', qty: 10, price: 30000, dT: '%', dV: 0, upd: true }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' })).no;
  const pn2 = (await call('POST', 'purchase/receipts', { uid: 'l1b' + id('a'), sid, lines: [{ pid: id('a'), vid: null, unit: 'cái', qty: 2, price: 30000, dT: '%', dV: 0, upd: true }, { pid: id('c'), vid: null, unit: 'cái', qty: 3, price: 10000, dT: '%', dV: 0, upd: true }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' })).no;
  const dm = (await call('POST', 'purchase/orders', { orders: [{ sid, lines: [{ pid: id('c'), vid: null, unit: 'cái', qty: 5, price: 20000 }, { pid: id('d'), vid: null, unit: 'cái', qty: 3, price: 20000 }] }] })).nos[0];
  const cu = await call('POST', 'sales/customers', { name: 'Khách lượt một ' + W + T, type: 'than', phone: '0905' + String(T + W).padStart(6, '0'), limit: 0 });
  const bg = (await call('POST', 'docs', { uid: 'bg' + id('b'), kind: 'quote', cid: cu.id, lines: [{ pid: id('b'), vid: null, unit: 'cái', qty: 2, price: 50000 }], days: 7 })).doc.no;
  await call('POST', `docs/${bg}/act`, { a: 'result', cq: [2] });
  await call('POST', 'inventory/adjust', { why: 'e2e lượt 1', lines: [{ pid: id('b'), v: 20 }] });
  const hd = (await call('POST', 'sales/invoices', { uid: 'hd' + id('b'), cid: cu.id, group: 'Lẻ', lines: [{ pid: id('b'), vid: null, unit: 'cái', qty: 2, total: 100000 }], need: 100000, pay: { cash: 100000 }, discount: { type: 'vnd', val: 0 } })).no;
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t), txt = (s) => pg.locator(s).first().innerText();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    s = 'NH-2 đổi hàng';
    const d0 = await debt(sid), a0 = await st(id('a')), b0 = await st(id('b'));
    await pg.evaluate((n) => { location.hash = '#/mua-hang?no=' + n; }, pn); await w(1800);
    await pg.getByTestId('pn-more').click(); await pg.waitForTimeout(250); await pg.getByTestId('pn-dcn-open').click(); await w(600);
    await pg.locator('#dc-to-0').click(); await pg.locator('#dc-to-0').fill(N('b')); await w(500); await kb.press('Enter'); await w(400);
    ok(/−10 cái .*\+10 cái/.test(await txt('[data-d="0"]')), `${W}: Đổi sang hàng: "${(await txt('[data-d="0"]')).replace(/\s+/g, ' ')}"`);
    ok((await txt('[data-to="0"]')).includes(N('b')), `${W}: tên hàng đúng hiện đủ dưới ô chọn`);
    ok(!(await lay()), `${W}: hộp điều chỉnh không tràn`);
    await pg.fill('#dc-why', 'Nhân viên nhập nhầm mã'); await pg.getByTestId('dc-ok').click(); await w(1800);
    ok(await st(id('a')) === a0 - 10 && await st(id('b')) === b0 + 10 && await debt(sid) === d0 && d0 === 390000, `${W}: máy chủ: món sai −10, món đúng +10, nợ NCC giữ ${d0}`);
    await esc();
    s = 'NH-2b bỏ dòng nhập thừa';
    const c0 = await st(id('c')), d1 = await debt(sid);
    await pg.evaluate((n) => { location.hash = '#/mua-hang?no=' + n; }, pn2); await w(1800);
    await pg.getByTestId('pn-more').click(); await pg.waitForTimeout(250); await pg.getByTestId('pn-dcn-open').click(); await w(600);
    await pg.getByTestId('dc-rm-1').click(); await w(300);
    ok(/bỏ dòng .*tồn −3/.test(await txt('[data-d="1"]')), `${W}: Bỏ dòng: "${(await txt('[data-d="1"]')).replace(/\s+/g, ' ')}"`);
    await pg.fill('#dc-why', 'Nhân viên nhập thừa'); await pg.getByTestId('dc-ok').click(); await w(1800);
    const r2 = (await call('GET', 'purchase')).rc?.find((x) => x.no === pn2);
    ok(await st(id('c')) === c0 - 3 && await debt(sid) === d1 - 30000 && r2?.lines.length === 1, `${W}: máy chủ: bỏ dòng → tồn −3, nợ NCC −30.000, phiếu còn 1 dòng`);
    await esc();
    s = 'NH-2 kiểm đếm';
    await pg.evaluate((n) => { location.hash = '#/mua-hang?no=' + n; }, dm); await w(1800);
    await pg.getByTestId('po-recv').click(); await w(1200);
    await pg.fill('#pn-q-0', '4'); await kb.press('Tab'); await w(300);
    await pg.locator('[data-testid=pn-mk-1] [data-mk-b=khong]').click(); await w(300);
    ok(/Thiếu 1/.test(await txt('[data-testid=pn-mk-0]')) && /Lệch 2 dòng/.test(await txt('[data-testid=pn-lech]')) && /không giao/.test(await txt('[data-testid=pn-lech]')), `${W}: kiểm đếm: thiếu 1, không giao → "${(await txt('[data-testid=pn-lech]')).slice(0, 80)}"`);
    await pg.getByTestId('pn-kd').click(); await w(800);
    const pv = await pg.locator('[data-modal]').last().innerText();
    ok(/PHIẾU KIỂM ĐẾM/.test(pv) && /______/.test(pv) && !/20\.000/.test(pv), `${W}: In phiếu kiểm đếm: ô đếm trống, không có giá`);
    ok(!(await lay()), `${W}: nhận hàng không tràn`);
    await kb.press('Escape'); await w(400);
    await pg.locator('[data-short=need]').check(); await pg.getByTestId('pn-ok').click(); await w(2200);
    const nd = (await call('GET', 'purchase')).need.filter((x) => x.src === 'ncc' && [id('c'), id('d')].includes(x.pid));
    ok(nd.length === 2 && nd.some((x) => x.pid === id('c') && x.qty === 1) && nd.some((x) => x.pid === id('d') && x.qty === 3), `${W}: phần thiếu vào Cần mua: ${nd.map((x) => x.qty).join(', ')}`);
    await esc();
    s = 'BG-2';
    await pg.evaluate((n) => { location.hash = '#/bao-gia?sel=' + n; }, bg); await w(1800);
    if (!(await pg.getByTestId('q-more').isVisible().catch(() => false))) { await pg.getByRole('button', { name: new RegExp(bg) }).first().click().catch(() => {}); await w(800); }
    await pg.getByTestId('q-more').click(); await pg.locator('#q-link').click(); await pg.fill('#q-link-inv', hd); await pg.click('#q-link-ok'); await w(1500);
    const d = (await call('GET', 'docs')).find((x) => x.no === bg);
    ok(d?.bill === hd && !(await pg.getByTestId('wait-link').count()), `${W}: ${bg} gắn ${hd} → hết "chờ lập bill"`);
    ok(!(await lay()), `${W}: báo giá không tràn`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
