/* DTR-1 trên MÁY CHỦ THẬT (lỗi người dùng 2026-12-19) · 1280 / 390 / 320. Hàng, khách, số là ví dụ.
   HĐ khách lấy sau, thu khi lấy, CHƯA LẤY → Đổi / Trả: hộp ghi rõ chưa thu, hàng trả trừ vào số chưa thu, không hoàn tiền mặt ·
   đổi hàng: Thanh toán ghi số HĐ cũ chưa thu + tổng còn thu khi lấy, gói cập nhật đúng tổng · khách trả trước một phần → chỉ hoàn phần dư · trả hết → gói huỷ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (id, name, base) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', buyPrice: 1000, cost: 1000 });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const R = `dr${W}${T}`, A = `da${W}${T}`, NA = `Van đổi ${W} ${T}`;
  await P(R, `Van trả ${W} ${T}`, 100000); await P(A, NA, 130000);
  await call('POST', 'inventory/adjust', { why: 'e2e DTR-1', lines: [{ pid: A, v: 10 }, { pid: R, v: 20 }] });
  const X = await call('POST', 'sales/customers', { name: `Anh Chờ ${W} ${T}`, type: 'than', group: 'Lẻ', member: false, phone: '07' + String(T).padStart(5, '0') + String(W).slice(0, 3) });
  const sell = (k, cash, cod) => call('POST', 'sales/invoices', { uid: `dtr${k}${W}${T}`, cid: X.id, group: 'Lẻ', need: cash + cod, pay: { cash, cod }, discount: { type: 'vnd', val: 0 }, lay: { k: 1 }, lines: [{ pid: R, vid: null, unit: 'cái', qty: 2, total: 200000 }] });
  const h1 = await sell(1, 0, 200000), h2 = await sell(2, 150000, 50000), h3 = await sell(3, 0, 200000);
  const h4 = await call('POST', 'sales/invoices', { uid: `dtr4${W}${T}`, cid: X.id, group: 'Lẻ', need: 199000, pay: { cash: 199000 }, discount: { type: 'vnd', val: 1000 }, lines: [{ pid: R, vid: null, unit: 'cái', qty: 2, total: 200000 }] });
  const h5 = await call('POST', 'sales/invoices', { uid: `dtr5${W}${T}`, cid: X.id, group: 'Lẻ', need: 199000, pay: { cash: 199000 }, discount: { type: 'vnd', val: 1000 }, lines: [{ pid: R, vid: null, unit: 'cái', qty: 2, total: 200000 }] });
  const ship = (no) => call('GET', 'sales/ships?no=' + no), ret = async (hd) => (await call('GET', 'sales/invoices')).rets.filter((r) => r.hd === hd);
  const ph = W < 500, ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-modal] button, [data-modal] .alert')].some((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1); }));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const tx = async (id) => (await pg.getByTestId(id).last().innerText()).replace(/\s+/g, ' ');
  const shot = (n) => process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dtr1-${n}-${W}.png` }) : null;
  const openRet = async (no, cho = true) => { await esc(); await pg.evaluate((x) => { location.hash = '#/?tra=' + x; }, no); await pg.waitForSelector('#rq-0'); if (cho) await pg.waitForSelector('[data-testid=rt-cho]'); await w(500); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'chỉ trả, chưa thu đồng nào';
    await openRet(h1.no); await pg.fill('#rq-0', '1'); await w(300);
    ok(/Khách chưa lấy hàng · chưa thu 200\.000đ/.test(await tx('rt-cho')), `${W}: hộp ghi "Khách chưa lấy hàng · chưa thu 200.000đ"`);
    ok(/ 0đ$/.test(await tx('rt-sum')) && /100\.000đ/.test(await tx('rt-con')) && /TRỪ 100\.000đ/.test(await pg.locator('#rt-only').innerText()), `${W}: cửa hàng hoàn 0đ · còn thu khi khách lấy 100.000 · nút CHỈ TRẢ · TRỪ 100.000đ`);
    ok(!(await lay()), `${W}: hộp trả không tràn`); await shot('tra');
    await pg.click('#rt-only'); await w(1500);
    ok(/trừ 100\.000đ chưa thu, còn thu khi khách lấy 100\.000đ · không hoàn tiền/.test(await toast()), `${W}: thông báo trừ chưa thu, không hoàn tiền`);
    const s1 = await ship(h1.ship); ok(s1.cod === 100000 && s1.st === 'cho' && s1.lines[0].qty === 1, `${W}: máy chủ: gói còn 1 cái, thu 100.000`);
    await pg.getByRole('button', { name: /Mở gói/ }).click(); await w(900);
    ok(/100\.000/.test(await tx('ly-left')), `${W}: "Mở gói" → hộp Khách lấy hàng còn thu 100.000`);
    s = 'đổi hàng';
    await openRet(h1.no); await pg.fill('#rq-0', '1'); await w(300); await pg.click('#rt-sua'); await w(700);
    await pg.fill('#q', NA); await w(500); await kb.press('Enter'); await w(700); await esc();
    if (!ph) ok(/HĐ cũ chưa thu .*100\.000.*Còn thu khi khách lấy 130\.000đ/.test((await pg.locator('[data-testid=ret-drawer] [data-testid=rd-cu]').innerText()).replace(/\s+/g, ' ')), `${W}: ngăn kéo: HĐ cũ chưa thu 100.000 · còn thu 130.000`);
    ok(!(await lay()), `${W}: giỏ không tràn`);
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(500);
    ok(/30\.000/.test(await tx('pay-need')) && /100\.000/.test(await tx('pay-cu')) && /130\.000/.test(await tx('pay-cu-con')), `${W}: Thanh toán: thu thêm 30.000 · HĐ cũ chưa thu 100.000 · còn thu khi lấy 130.000`);
    ok(/Thu khi khách lấy/.test(await pg.locator('[data-pm=debt]').innerText()) && !(await lay()), `${W}: hình thức "Thu khi khách lấy", không tràn`); await shot('pay');
    await kb.press('Control+Enter'); await w(1800);
    const s2 = await ship(h1.ship); ok(s2.cod === 130000 && s2.n === 1 && s2.how === 'lay', `${W}: máy chủ: cùng gói, thu đủ 130.000 (${s2.cod})`);
    s = 'trả trước một phần';
    await openRet(h2.no); await pg.fill('#rq-0', '1'); await w(300); await pg.click('#rt-sua'); await w(700); await kb.press('F9'); await w(700);
    ok(/trừ 50\.000đ/.test(await tx('rf-cod')) && /HOÀN 50\.000đ/.test(await pg.getByTestId('rf-ok').innerText()) && !(await lay()), `${W}: đã trả trước 150.000: trừ 50.000 chưa thu, hoàn 50.000`); await shot('hoan');
    await pg.getByTestId('rf-ok').click(); await w(1500);
    ok((await ship(h2.ship)).cod === 0, `${W}: máy chủ: gói không còn thu`);
    s = 'trả hết';
    await openRet(h3.no); await pg.click('#rt-all'); await w(300); await pg.click('#rt-only'); await w(1500);
    const r3 = await ret(h3.no); ok((await ship(h3.ship)).st === 'huy' && r3.length === 1 && /Trừ chưa thu/.test(r3[0].how), `${W}: trả hết → gói tự huỷ, phiếu trả ghi "Trừ chưa thu"`);
    s = 'DTR-2 bill có giảm giá';
    await openRet(h4.no, false); await pg.click('#rt-all'); await w(300);
    ok(/ 199\.000đ$/.test(await tx('rt-sum')) && /không hoàn 1\.000đ/.test(await tx('rt-giam')) && !(await lay()), `${W}: HĐ 200.000 giảm 1.000 → chỉ hoàn 199.000, ghi rõ lý do, không tràn`); await shot('giam');
    await pg.click('[data-modal] [data-main]'); await w(1500);
    const r4 = await ret(h4.no); ok(r4.length === 1 && +r4[0].refund === 199000, `${W}: máy chủ: phiếu trả 199.000`);
    await openRet(h5.no, false); await pg.click('#rt-all'); await w(300); await kb.press('Alt+d'); await w(700);
    await pg.fill('#q', NA); await w(500); await kb.press('Enter'); await w(700); await esc(); await kb.press('F9'); await w(700);
    ok(/HOÀN 69\.000đ/.test(await pg.getByTestId('rf-ok').innerText()), `${W}: đổi lấy hàng 130.000 → hoàn 69.000 (199.000 − 130.000)`);
    await pg.getByTestId('rf-ok').click(); await w(1500);
    const r5 = await ret(h5.no); ok(r5.length === 1 && +r5[0].refund === 199000, `${W}: máy chủ nhận đổi hàng, phiếu trả 199.000`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); await shot('loi'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `DTR-1: ${fail} FAIL` : 'DTR-1: tất cả PASS');
process.exit(fail ? 1 : 0);
