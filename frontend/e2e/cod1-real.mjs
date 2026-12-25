/* COD-1 ("duyệt COD-1 code thẳng" 2026-12-16): bill giao COD → hộp Thanh toán có sẵn "Khách trả trước / cọc" (tiền mặt / CK / thẻ) ngay trong lựa chọn COD,
   phần còn lại người giao thu · dòng lớn "TRẢ TRƯỚC x · NGƯỜI GIAO THU y" · nút không chữ "ghi nợ" · máy chủ: tiền mặt trả trước + phiếu giao COD phần còn lại ·
   hộp Giao hàng nhắc nhập cọc ở bước Thanh toán · không tràn 1280 / 390 / 320. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, n = (s) => +String(s).replace(/\D/g, '');
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 860], [390, 844], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t), PH = '0906' + String(T).padStart(5, '0') + (W % 10);
  pg.on('pageerror', (e) => errs.push(e.message));
  const shot = (x) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/cod1-${W}-${x}.png` }) : null);
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-modal] *')].some((e) => e.offsetWidth && e.getBoundingClientRect().right > innerWidth + 1));
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.fill('#q', '2*keo'); await w(); await kb.press('Enter'); await w();
    await pg.locator('#q').focus(); await kb.press('F8'); await w(600);
    await pg.fill('#sh-n', 'COD1 ' + T); await pg.fill('#sh-p', PH); await pg.fill('#sh-a', `${T} Lê Lợi`);
    await pg.getByLabel('Thu hộ khi giao (COD)').check(); await w(200);
    ok(/nhập ở bước Thanh toán/.test(await pg.getByTestId('sh-pre').innerText()), `${W}: hộp Giao hàng nhắc nhập trả trước / cọc ở bước Thanh toán`);
    await pg.locator('#sh-a').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    ok(await pg.getByTestId('pay-pre').isVisible() && await pg.locator('[data-pm=debt]').getAttribute('aria-pressed') === 'true', `${W}: COD chọn sẵn, có khối "Khách trả trước / cọc"`);
    const need = n(await pg.getByTestId('pay-change').locator('b').last().innerText());
    await pg.locator('#py-cash').fill('20000'); await w();
    const big = (await pg.getByTestId('pay-change').innerText()).replace(/\s+/g, ' '), bt = (await pg.locator('#py-ok').innerText()).replace(/\s+/g, ' ');
    ok(/TRẢ TRƯỚC 20\.000 · NGƯỜI GIAO THU/.test(big) && n(big.split('THU')[1]) === need - 20000, `${W}: "${big}" (tổng ${need})`);
    ok(/THU KHI GIAO [\d.]+ & HOÀN TẤT/.test(bt) && !/GHI NỢ/.test(bt), `${W}: nút "${bt}"`);
    ok(/Người giao thu [\d.]+đ/.test(await pg.getByTestId('pay-cod').innerText()), `${W}: dòng "Người giao thu …" theo phần còn lại`);
    ok(!(await over()), `${W}: hộp Thanh toán không tràn`);
    await shot('pay');
    if (W === 1280) {
      await pg.locator('#py-cash').fill(String(need)); await w();
      ok(/TRẢ ĐỦ/.test(await pg.getByTestId('pay-change').innerText()) && /trả đủ/.test(await pg.getByTestId('pay-cod').innerText()), `${W}: trả trước đủ → "TRẢ ĐỦ", không còn thu khi giao`);
      await pg.locator('#py-cash').fill('20000'); await w();
      await kb.press('Control+Enter'); await w(2500);
      while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
      const s = (await call('GET', 'sales/ships?days=7')).ships.find((x) => x.phone === PH || (x.name ?? '').includes('COD1 ' + T));
      ok(!!s && (s.need ?? s.cod) === need - 20000, `${W}: máy chủ: phiếu giao COD còn thu ${s ? s.need ?? s.cod : '?'} (= ${need} − 20.000)`);
    } else { await kb.press('Escape'); await w(); }
  } catch (e) { ok(false, `${W}: lỗi ${e.message}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang' + (errs.length ? ': ' + errs[0] : ''));
await br.close();
console.log(fail ? `COD1 FAIL ${fail}` : 'COD1 ALL PASS');
process.exit(fail ? 1 : 0);
