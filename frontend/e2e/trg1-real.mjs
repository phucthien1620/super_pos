/* TRG-1 trên MÁY CHỦ THẬT (wireframe trg-1.html, duyệt 2026-12-13) · 1280 / 390 / 320. Hàng, khách, số là ví dụ.
   Giỏ khách mua nhanh đã có hàng → Đổi / Trả HĐ của khách X → nút chính "⇄ ĐỔI VÀO B…" (Alt+D): hàng trả vào ngăn kéo của chính bill đó,
   bill chuyển sang khách X, không mở bill mới · bill đã có hàng trả → chặn kèm lý do, nút chính về bill mới · thanh toán một lần (KHÁCH BÙ THÊM)
   → máy chủ: HĐ mới ret = HĐ cũ · hàng trả nhiều hơn → HOÀN KHÁCH · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (id, name, base) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const A = `ta${W}${T}`, R = `tr${W}${T}`, C = `tc${W}${T}`, NA = `Ổ cắm đổi ${W} ${T}`, NC = `Băng keo đổi ${W} ${T}`;
  await P(A, NA, 150000); await P(R, `Ổ cắm trả ${W} ${T}`, 85000); await P(C, NC, 20000);
  await call('POST', 'inventory/adjust', { why: 'e2e TRG-1', lines: [{ pid: A, v: 10 }, { pid: R, v: 10 }, { pid: C, v: 10 }] });
  const X = await call('POST', 'sales/customers', { name: `Chị Đổi ${W} ${T}`, type: 'than', group: 'Lẻ', member: false, phone: '07' + String(T).padStart(5, '0') + String(W).slice(0, 3) });
  const sell = (k) => call('POST', 'sales/invoices', { uid: `trg${k}${W}${T}`, cid: X.id, group: 'Lẻ', need: 170000, pay: { cash: 170000 }, discount: { type: 'vnd', val: 0 }, lines: [{ pid: R, vid: null, unit: 'cái', qty: 2, total: 170000 }] });
  const h1 = await sell(1), h2 = await sell(2);
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const add = async (n) => { await esc(); await pg.fill('#q', n); await w(400); await kb.press('Enter'); await w(500); await pg.fill('#q', ''); };
  const openRet = async (no) => { await esc(); await pg.evaluate((x) => { location.hash = '#/?hd=' + x; }, no); await w(900); await pg.getByTestId('h-list').getByText('HĐ ' + no).first().click(); await w(); await pg.locator('[data-modal]').last().getByRole('button', { name: /Đổi \/ Trả/ }).first().click(); await w(); };
  const tabs = () => pg.locator('[data-testid=btab]').count();
  const srv = async () => (await call('GET', 'sales/invoices'));
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'đổi vào bill đang mở';
    await add(NA);
    const n0 = await tabs();
    await openRet(h1.no); await pg.fill('#rq-0', '1'); await w(300);
    const note = await pg.getByTestId('rt-into-note').innerText();
    ok(/có 1 món \(150\.000đ\)/.test(note) && note.includes('Chị Đổi ' + W) && /tính lại/.test(note), `${W}: B đang mở có hàng của khách mua nhanh → ghi chú "chuyển sang Chị Đổi, giá tính lại"`);
    ok(/ĐỔI VÀO B\d+/.test(await pg.locator('[data-modal] [data-k=d]').innerText()) && await pg.locator('#rt-new').isEnabled(), `${W}: nút chính "⇄ ĐỔI VÀO B…" (Alt+D), còn nút "Đổi ở bill mới"`);
    ok(!(await lay()), `${W}: hộp trả không tràn`);
    await kb.press('Alt+d'); await w(800);
    ok(/Đã đổi vào B\d+: hàng trả −85\.000đ/.test(await toast()) && /chuyển sang Chị Đổi/.test(await toast()), `${W}: Alt+D → toast "Đã đổi vào B…, chuyển sang khách"`);
    ok(await tabs() === n0, `${W}: không mở bill mới (${n0} tab)`);
    ok(/KHÁCH BÙ THÊM/.test(await pg.getByTestId('grand-lbl').innerText()) && (await pg.getByTestId(ph ? 'ret-strip' : 'ret-drawer').count()) > 0 && (await pg.locator('[data-testid=btab][aria-selected=true]').innerText()).includes('đổi HĐ ' + h1.no), `${W}: giỏ giữ hàng mới + ngăn kéo hàng trả, nút KHÁCH BÙ THÊM, tab "đổi HĐ"`);
    ok(!(await lay()), `${W}: giỏ không tràn`);
    s = 'chặn khi bill đã có hàng trả';
    await openRet(h2.no); await pg.fill('#rq-0', '1'); await w(300);
    ok(/Không đổi vào B\d+ được: B\d+ đang trả hàng của HĐ/.test(await pg.getByTestId('rt-why').innerText()) && await pg.locator('#rt-into').isDisabled() && /ĐỔI Ở BILL MỚI/.test(await pg.locator('[data-modal] [data-k=d]').innerText()), `${W}: bill đã trả HĐ khác → nút đổi vào khoá, lý do dưới nút, nút chính về bill mới`);
    ok(!(await lay()), `${W}: hộp trả (chặn) không tràn`);
    s = 'thanh toán bù thêm';
    await esc(); await pg.locator('[data-testid=btab][aria-selected=true]').click(); await w(300);
    await kb.press('F9'); await w(800);
    ok(/65\.000/.test(await pg.getByTestId('pay-need').innerText()), `${W}: cần thu 65.000 (150.000 − 85.000)`);
    await kb.press('Control+Enter'); await w(1800);
    let d = await srv(); const inv = d.invoices.find((x) => x.ret === h1.no);
    ok(inv && inv.cid === X.id && d.rets.some((r) => r.hd === h1.no && +r.refund === 85000), `${W}: máy chủ: HĐ mới của Chị Đổi, đổi từ HĐ ${h1.no}, phiếu trả 85.000`);
    s = 'hoàn khách';
    await add(NC);
    await openRet(h2.no); await pg.fill('#rq-0', '1'); await w(300);
    await pg.click('#rt-into'); await w(800);
    ok(/HOÀN KHÁCH/.test(await pg.getByTestId('grand-lbl').innerText()), `${W}: hàng trả 85.000 > hàng mới 20.000 → HOÀN KHÁCH`);
    await kb.press('F9'); await w(800);
    ok(/HOÀN 65\.000đ/.test(await pg.getByTestId('rf-ok').innerText()), `${W}: hộp hoàn khách 65.000`);
    await pg.getByTestId('rf-ok').click(); await w(1800);
    d = await srv();
    ok(d.invoices.some((x) => x.ret === h2.no) && d.rets.some((r) => r.hd === h2.no && +r.refund === 85000), `${W}: máy chủ: HĐ đổi từ ${h2.no}, phiếu trả 85.000`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/trg1-${W}.png`, fullPage: true }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
