/* NHK-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-02, wireframe nhk-1.html W1–W2) · 1280 / 390 / 320. Hàng, NCC, số là ví dụ.
   Nhận hàng từ đơn mua: SL nhận bắt đầu 0 (chưa đếm, nền trắng) · gõ SL → xanh đủ / vàng lệch · Lưu tạm → thẻ đơn "Đang kiểm dở 1/2", nút "TIẾP TỤC KIỂM HÀNG"
   · bấm lại → mở đúng phiếu tạm (giữ SL, giá), không tạo phiếu thứ hai · còn dòng chưa đếm → hỏi · Bắt đầu lại · Đủ cho n dòng chưa đếm → nhập kho. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, base: 50000, ...o });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = (c) => `nk${c}${W}${T}`;
  for (const c of ['a', 'b']) await call('POST', 'catalog/products', P({ id: id(c), code: id(c).toUpperCase(), name: `Nhận kiểm ${c} ${W} ${T}` }));
  const sid = (await call('POST', 'purchase/suppliers', { name: `NCC nhận kiểm ${W} ${T}` })).id;
  const dm = (await call('POST', 'purchase/orders', { orders: [{ sid, lines: [{ pid: id('a'), vid: null, unit: 'cái', qty: 5, price: 20000 }, { pid: id('b'), vid: null, unit: 'cái', qty: 3, price: 30000 }] }], need: [] })).nos[0];
  const nDr = async () => (await call('GET', 'drafts')).filter((d) => d.kind === 'pn' && d.data?.from === dm).length;
  const ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const at = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await pg.evaluate((x) => { location.hash = x; }, h); await w(1800); };
  const mk = (i) => pg.locator(`[data-mk]`).nth(i).getAttribute('data-mk');
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    s = 'W2 đếm từ 0';
    await at('#/mua-hang?no=' + dm);
    await pg.getByTestId('po-recv').click(); await pg.waitForSelector('#pn-q-0'); await w(600);
    ok(await mk(0) === 'chua' && await mk(1) === 'chua' && /Đã đếm 0\/2/.test(await pg.getByTestId('pn-ckp').innerText()), `${W}: mở nhận hàng: 2 dòng "chưa đếm", "Đã đếm 0/2"`);
    await pg.fill('#pn-q-0', '5'); await kb.press('Tab'); await w(300);
    await pg.fill('#pn-p-0', '21000'); await kb.press('Tab'); await w(300);
    ok(await mk(0) === 'du' && await pg.locator('tr.pn-ok').count() === 1 && /Đã đếm 1\/2/.test(await pg.getByTestId('pn-ckp').innerText()), `${W}: gõ SL bằng đặt → dòng xanh "Đủ", "Đã đếm 1/2"`);
    ok(!(await lay()), `${W}: phiếu nhận hàng không tràn`);
    s = 'W1 lưu tạm';
    await pg.locator('[data-save]').click(); await w(1800);
    ok(await nDr() === 1, `${W}: Lưu tạm → máy chủ có 1 phiếu tạm của ${dm}`);
    ok(/Đang kiểm dở · 1\/2/.test(await pg.getByTestId('po-kd').innerText()) && /TIẾP TỤC KIỂM HÀNG/.test(await pg.getByTestId('po-recv').innerText()), `${W}: thẻ đơn: "Đang kiểm dở · 1/2", nút "TIẾP TỤC KIỂM HÀNG"`);
    s = 'tiếp phiếu tạm';
    await pg.getByTestId('po-recv').click(); await pg.waitForSelector('#pn-q-0'); await w(800);
    ok(await pg.getByTestId('pn-resume').isVisible() && await pg.inputValue('#pn-q-0') === '5' && (await pg.inputValue('#pn-p-0')).replace(/\D/g, '') === '21000', `${W}: bấm lại → mở đúng phiếu tạm (SL 5, giá 21.000 giữ nguyên)`);
    await pg.fill('#pn-q-0', '4'); await kb.press('Tab'); await w(1800);
    ok(await nDr() === 1 && await mk(0) === 'thieu' && await pg.locator('tr.pn-lech').count() === 1, `${W}: sửa SL lệch → dòng vàng "Thiếu", vẫn chỉ 1 phiếu tạm`);
    s = 'hỏi dòng chưa đếm';
    await pg.getByTestId('pn-ok').click(); await w(400);
    ok(/1 dòng chưa đếm/.test(await pg.getByTestId('pn-ask').innerText()), `${W}: NHẬP KHO còn dòng chưa đếm → hỏi "1 dòng chưa đếm"`);
    await pg.click('#pn-ask-back'); await w(400);
    ok(await pg.evaluate(() => document.activeElement?.id) === 'pn-q-1', `${W}: "Quay lại đếm" → con trỏ vào ô SL dòng chưa đếm`);
    s = 'bắt đầu lại';
    await pg.getByTestId('pn-restart').click(); await pg.getByTestId('sure-y').click(); await w(1500);
    ok(await pg.getByTestId('pn-resume').count() === 0 && await mk(0) === 'chua' && (await pg.inputValue('#pn-p-0')).replace(/\D/g, '') === '20000', `${W}: Bắt đầu lại → SL về 0, giá theo đơn mua`);
    await pg.getByTestId('pn-du-all').click(); await w(400);
    ok(await mk(0) === 'du' && await mk(1) === 'du', `${W}: "Đủ cho 2 dòng chưa đếm" → cả hai dòng đủ`);
    await pg.getByTestId('pn-ok').click(); await pg.waitForSelector('[data-testid=pn-done]', { timeout: 15000 }); await w(1200);
    ok(await nDr() === 0, `${W}: nhập kho xong → không còn phiếu tạm`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.slice(0, 500).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `NHK1: ${fail} lỗi` : 'NHK1: tất cả đạt');
process.exit(fail ? 1 : 0);
