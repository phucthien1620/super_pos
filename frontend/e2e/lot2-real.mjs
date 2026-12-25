/* Đợt 28/11 · Lượt 2 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-28, wireframe dot-1128.html MA-1 + TEM-2), 1280 / 390 / 320. Hàng, số là ví dụ.
   MA-1 ô tìm POS: gõ số HĐ → dòng PHIẾU (khách, tiền) · Enter mở Hoá đơn đúng số · BG → trang Báo giá · mã lô L… → phiếu nhập gốc · mã hàng không bị nhận nhầm là phiếu
   TEM-2 phiếu nhập 2 thùng → "In tem lại": SL 2 thùng · đổi đơn vị lon → 48 · SL = tồn theo đơn vị tem · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, base: 50000, ...o });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = (c) => `l2${c}${W}${T}`, N = (c) => `Lượt hai ${c} ${W} ${T}`;
  await call('POST', 'catalog/products', P({ id: id('a'), code: id('a').toUpperCase(), name: N('a') }));
  await call('POST', 'catalog/products', P({ id: id('t'), code: id('t').toUpperCase(), name: N('t'), units: [{ n: 'lon', f: 1 }, { n: 'thùng', f: 24 }], saleUnit: 'lon', buyUnit: 'thùng', base: 20000 }));
  const sid = (await call('POST', 'purchase/suppliers', { name: `NCC lượt hai ${W} ${T}` })).id;
  const pn = (await call('POST', 'purchase/receipts', { uid: 'l2' + id('t'), sid, lines: [{ pid: id('t'), vid: null, unit: 'thùng', qty: 2, price: 400000, dT: '%', dV: 0, upd: true }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' })).no;
  await call('POST', 'inventory/adjust', { why: 'e2e lượt 2', lines: [{ pid: id('a'), v: 10 }] });
  const cu = await call('POST', 'sales/customers', { name: 'Khách lượt hai ' + W + T, type: 'than', phone: '0906' + String(T + W).padStart(6, '0'), limit: 0 });
  const hd = (await call('POST', 'sales/invoices', { uid: 'hd' + id('a'), cid: cu.id, group: 'Lẻ', lines: [{ pid: id('a'), vid: null, unit: 'cái', qty: 2, total: 100000 }], need: 100000, pay: { cash: 100000 }, discount: { type: 'vnd', val: 0 } })).no;
  const bg = (await call('POST', 'docs', { uid: 'bg' + id('a'), kind: 'quote', cid: cu.id, lines: [{ pid: id('a'), vid: null, unit: 'cái', qty: 1, price: 50000 }], days: 7 })).doc.no;
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t), txt = (s) => pg.locator(s).first().innerText();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const home = async () => { await esc(); await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForSelector('#q'); await w(600); };
  const q = async (s) => { await pg.fill('#q', s); await w(900); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    s = 'MA-1 HĐ';
    await q(hd.toLowerCase().replace(/^hd0+/, 'hd'));
    const sum = await txt('[data-testid=doc-sum]');
    ok(sum.includes(hd) && sum.includes('Khách lượt hai') && /100\.000/.test(sum), `${W}: gõ số HĐ rút gọn → dòng PHIẾU "${sum.replace(/\s+/g, ' ').slice(0, 90)}"`);
    ok(!(await lay()), `${W}: dòng PHIẾU không tràn`);
    await kb.press('Enter'); await w(1500);
    ok((await pg.locator('[data-modal]').last().innerText().catch(() => '')).includes(hd), `${W}: Enter → Hoá đơn mở đúng ${hd}`);
    s = 'MA-1 BG';
    await home(); await q(bg);
    ok(/báo giá/.test(await txt('[data-testid=doc-sum]')), `${W}: ${bg} → dòng PHIẾU báo giá`);
    await pg.getByTestId('doc-go').click(); await w(1500);
    ok(/#\/bao-gia/.test(await pg.evaluate(() => location.hash)), `${W}: Mở → trang Báo giá`);
    s = 'MA-1 mã lô';
    await home(); await q('L' + pn.replace(/\D/g, '').replace(/^0+/, '').padStart(4, '0') + '·261128');
    ok((await txt('[data-testid=doc-sum]')).includes(pn), `${W}: mã lô → phiếu nhập gốc ${pn}`);
    await kb.press('Enter'); await w(1800);
    ok(/#\/mua-hang/.test(await pg.evaluate(() => location.hash)) && (await pg.locator('main').innerText()).includes(pn), `${W}: Enter → Mua hàng mở ${pn}`);
    s = 'MA-1 mã hàng';
    await home(); await q(id('a').toUpperCase());
    ok(!(await pg.getByTestId('doc-hit').count()), `${W}: mã hàng không bị nhận nhầm là phiếu`);
    await pg.fill('#q', ''); await w(300);
    s = 'TEM-2';
    await pg.evaluate((n) => { location.hash = '#/mua-hang?no=' + n; }, pn); await w(1800);
    await pg.getByTestId('pn-more').click(); await pg.waitForTimeout(250); await pg.getByTestId('pn-retem').click(); await w(1800);
    const ttl = await pg.locator('[data-modal]').last().innerText();
    ok(/#\/mua-hang/.test(await pg.evaluate(() => location.hash)), `${W}: In tem lại mở ngay tại Mua hàng`);
    const n0 = await pg.locator('.tem-n').first().inputValue(), u0 = await pg.locator('.tem-u').first().inputValue();
    ok(ttl.includes('từ ' + pn) && n0 === '2' && u0 === 'thùng', `${W}: In tem lại ${pn}: SL ${n0} ${u0}`);
    await pg.locator('.tem-u').first().selectOption('lon'); await w(400);
    ok(await pg.locator('.tem-n').first().inputValue() === '48' && (await pg.getByTestId('tem-cv').count()) > 0, `${W}: đổi đơn vị tem lon → SL 48`);
    await pg.click('#tem-stock'); await w(400);
    ok(await pg.locator('.tem-n').first().inputValue() === '48', `${W}: SL = tồn theo đơn vị tem (48 lon)`);
    await pg.locator('.tem-u').first().selectOption('thùng'); await w(300);
    ok(await pg.locator('.tem-n').first().inputValue() === '2', `${W}: về thùng → SL 2`);
    await pg.click('#tem-nhap'); await w(300);
    ok(await pg.locator('.tem-n').first().inputValue() === '2' && await pg.locator('.tem-u').first().inputValue() === 'thùng', `${W}: Theo nhập → 2 thùng`);
    ok(!(await lay()), `${W}: hộp In tem không tràn`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
