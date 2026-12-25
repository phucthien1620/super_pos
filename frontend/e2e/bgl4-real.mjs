/* BGL-4 ("duyệt BGL-4 code thẳng" 2026-12-20) trên MÁY CHỦ THẬT, 1280 / 390 / 320. Tên, số là ví dụ.
   Giỏ khách mua nhanh: số mới → không hiện gì · gõ SĐT từng xin báo giá + từng mua (số lưu có dấu cách) → một dòng lịch sử, tự điền tên, xoá tên không điền lại ·
   xem từng lần · Nạp vào giỏ (tên + SĐT theo, không để lại bill trống) · Xem hoá đơn · không vốn · bàn phím · không tràn, nút ≥ 44px trên điện thoại. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), errs = [];
const keo = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
const br = await chromium.launch();
for (const [i, W] of [1280, 390, 320].entries()) {
  const ph = W < 640, n = '093377700' + i, sp = `${n.slice(0, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)} ${n.slice(8)}`, T = `${W}-${Date.now() % 1e6}`;
  const q = (await call('POST', 'docs', { kind: 'quote', tel: { ph: sp, name: 'Anh Tư ví dụ', note: '' }, days: 1, lines: [{ pid: 'keo', vid: null, unit: keo.saleUnit, qty: 3, price: keo.base }] })).doc;
  const q2 = (await call('POST', 'docs', { kind: 'quote', tel: { ph: n, name: 'Anh Tư ví dụ', note: '' }, days: 1, lines: [{ pid: 'keo', vid: null, unit: keo.saleUnit, qty: 1, price: keo.base }] })).doc;
  await call('POST', `docs/${q2.no}/act`, { a: 'void', why: 'Báo nhầm' });
  const hd = (await call('POST', 'sales/invoices', { uid: 'bgl4-' + T, cid: 'walk', walk: { name: 'Anh Tư ví dụ', phone: sp }, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: keo.saleUnit, qty: 1, total: keo.base }], need: keo.base, pay: { cash: keo.base }, discount: { type: 'vnd', val: 0 } }));
  const no = hd.no ?? hd.inv?.no ?? hd.invoice?.no;
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: 860 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard;
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=w-hist] *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1); }).map((e) => e.outerHTML.slice(0, 90)).join(' | ') || (document.documentElement.scrollWidth > innerWidth + 1 ? 'trang tràn' : ''));
  const cart = async () => { if (W < 1024 && !(await pg.locator('#c-name').isVisible())) await pg.getByLabel('Xem giỏ').first().click(); if (ph && !(await pg.locator('#w-phone').isVisible())) await pg.click('#c-name'); await pg.locator('#w-phone').waitFor(); };
  const his = pg.getByTestId('w-hist').first();
  await pg.goto(BASE + '#/'); await pg.locator('#ucards button, [role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await cart();
  const r0 = pg.waitForResponse((r) => r.url().includes('docs/tel')); await pg.fill('#w-phone', '0933999111'); await r0; await pg.waitForTimeout(300);
  ok(!(await his.count()), `${W}: số mới → không hiện dòng lịch sử`);
  await pg.fill('#w-phone', sp); await his.waitFor({ timeout: 8000 });
  const t = (await his.locator('summary').innerText()).replace(/\s+/g, ' ');
  ok(/Anh Tư ví dụ · báo giá 2 lần mua 0 không mua 1 đang chờ 1/.test(t) && /đã mua 1 hoá đơn gần nhất hôm nay/.test(t), `${W}: "${t}"`);
  await pg.waitForFunction(() => document.querySelector('#w-name').value === 'Anh Tư ví dụ', null, { timeout: 5000 }); ok(true, `${W}: tự điền tên ghi lần trước`);
  await pg.fill('#w-name', ''); await pg.waitForTimeout(500); ok(await pg.inputValue('#w-name') === '', `${W}: xoá tên → không điền lại`);
  if (ph) { await pg.click('#w-done'); ok(await his.isVisible(), `${W}: gập khung khách vẫn thấy dòng lịch sử`); }
  await his.locator('summary').focus(); await kb.press('Enter'); await his.getByTestId('th-load').first().waitFor();
  const full = await his.innerText(); ok(full.includes(q.no) && full.includes(no) && await his.getByTestId('th-load').count() === 1, `${W}: Enter mở từng lần: ${q.no} + ${no}, chỉ báo giá còn hạn có nút Nạp`);
  ok(!full.includes(Number(keo.costFix).toLocaleString('vi-VN')), `${W}: không hiện vốn`);
  ok(!(await lay()), `${W}: không tràn ${await lay()}`);
  if (ph) ok(await pg.evaluate(() => [...document.querySelectorAll('[data-testid=w-hist] summary, [data-testid=th-load], [data-testid=th-open]')].every((e) => e.getBoundingClientRect().height >= 43.5)), `${W}: chỗ bấm ≥ 44px`);
  ok(await pg.evaluate(() => { const e = document.querySelector('[data-testid=cart-recent]'); return !!e && e.getBoundingClientRect().right <= innerWidth; }), `${W}: giỏ trống: khung hoá đơn gần nhất không lòi phải`);
  if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bgl4-${W}.png` });
  await his.getByTestId('th-load').click(); await pg.getByText(`Đã nạp ${q.no}`).first().waitFor(); await cart();
  ok(await pg.inputValue('#w-name') === 'Anh Tư ví dụ' && (await pg.inputValue('#w-phone')).replace(/\D/g, '') === n && await pg.getByTestId('btab').count() === 1, `${W}: Nạp vào giỏ → tên + SĐT theo, không để lại bill trống`);
  await his.waitFor(); await his.locator('summary').click(); ok(!(await his.getByTestId('th-load').count()), `${W}: báo giá đang ở trong giỏ → không mời nạp lại`);
  await his.getByTestId('th-open').click(); await pg.locator('[data-modal]').waitFor(); await pg.waitForFunction((x) => document.querySelector('[data-modal]')?.textContent.includes(x), no, { timeout: 8000 }); ok(true, `${W}: Xem → mở hoá đơn ${no}`);
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | ')); await br.close();
console.log(fail ? `BGL4: ${fail} FAIL` : 'BGL4: tất cả PASS'); process.exit(fail ? 1 : 0);
