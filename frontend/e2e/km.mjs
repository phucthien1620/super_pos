/* Khách từng mua (DUYỆT WIREFRAME Khách từng mua 2026-10-31, "đồng ý KM"), dữ liệu giả, 1440 · 390:
   KM-1 không nút ₫ trên từng ô, một nút "Hỗ trợ giá · Alt+S" đầu tab · KM-2 ở tab gõ tìm = lọc trong hàng từng mua (↑↓, Enter thêm đúng loại + đơn vị, "3*" = SL 3),
   "Tìm trong tất cả hàng", không khớp → tìm tất cả + báo "Khách chưa mua", xoá ô tìm → về tab · KM-3 ô thường có nhãn "Đã mua · dd/mm", ô không cao thêm, khách mua nhanh không có. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const w = (t = 200) => pg.waitForTimeout(t), kb = pg.keyboard, txt = (s) => pg.locator(s).first().innerText();
  const blur = () => pg.evaluate(() => document.activeElement?.blur());
  const lines = () => pg.evaluate(() => [...document.querySelectorAll('[aria-label="Số lượng"]')].map((e) => +e.value.replace(',', '.')));
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  await kb.press('F4'); await w(); await pg.fill('[aria-label="Tìm khách"]', '412'); await pg.click('text=Anh Tùng – thợ điện'); await w();
  await blur(); await kb.press('Alt+h'); await w();
  const hs = await pg.locator('[data-hist]').evaluateAll((es) => es.map((e) => ({ k: e.dataset.hist, n: e.getAttribute('aria-label') })));
  ok(hs.length > 3 && !(await pg.locator('[data-testid=hist-sup]').count()) && /Hỗ trợ giá · Alt\+S/.test(await txt('#b-hsup')), 'KM-1: không nút ₫ trên ô, đầu tab có "Hỗ trợ giá · Alt+S"');
  /* KM-2 */
  const word = hs[0].n.split(' ')[0], want = hs.filter((x) => x.n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').includes(word.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd'))).length;
  await pg.fill('#q', word); await w(300);
  const n = await pg.locator('[data-hist]').count();
  ok(n >= 1 && n <= want + 1 && !(await pg.locator('[data-testid=grid]').count()) && new RegExp(`Tìm "${word}" trong ${hs.length} hàng`).test(await txt('[data-testid=h-find]')), `KM-2: gõ "${word}" ở tab → chỉ hàng từng mua khớp (${n}), vẫn ở tab`);
  ok(await pg.locator('[data-hist]').first().getAttribute('data-hl') === 'true', 'ô đầu viền đậm');
  if (n > 1) { await pg.locator('#q').press('ArrowDown'); await w(); ok(await pg.locator('[data-hist]').nth(1).getAttribute('data-hl') === 'true', '↓ chọn ô kế'); await pg.locator('#q').press('ArrowUp'); await w(); }
  const before = (await lines()).length;
  await pg.fill('#q', '3*' + word); await w(300); await pg.locator('#q').press('Enter'); await w(300);
  const after = await lines();
  ok((after.length === before + 1 && after[after.length - 1] === 3) || /Đã thêm 3 /.test(await txt('[role=status], [data-testid=toast-err]')), '"3*' + word + '" Enter → thêm SL 3 đúng loại + đơn vị lần trước');
  ok(!(await pg.inputValue('#q')) && (await pg.locator('[data-hist]').count()) === hs.length, 'thêm xong xoá ô tìm, về lại tab đủ hàng');
  await pg.fill('#q', word); await w(300); await pg.click('#b-hall'); await w(300);
  ok((await pg.locator('[data-testid=grid] [data-pid]').count()) >= 1 && !(await pg.locator('[data-hist]').count()), '"Tìm trong tất cả hàng" → kết quả từ tất cả hàng');
  await pg.fill('#q', ''); await w(300);
  ok((await pg.locator('[data-hist]').count()) === hs.length, 'xoá ô tìm → về tab Khách từng mua');
  const never = await pg.evaluate((ks) => window.__spos.products.find((p) => !ks.some((k) => k.startsWith(p.id + '|')) && p.code)?.code, hs.map((x) => x.k));
  await pg.fill('#q', never); await w(300);
  ok(/Khách chưa mua/.test(await txt('[data-testid=h-miss]')) && (await pg.locator('[data-testid=grid] [data-pid]').count()) >= 1, `KM-2: "${never}" khách chưa mua → báo + kết quả từ tất cả hàng`);
  await pg.fill('#q', ''); await w(200);
  /* KM-3 */
  await blur(); await kb.press('Alt+h'); await w(); await pg.fill('#q', ''); await w(300);
  const pid = hs[0].k.split('|')[0];
  const tag = await pg.locator(`[data-testid=grid] [data-pid="${pid}"] [data-testid=bought]`).first().textContent().catch(() => '');
  ok(/^Đã mua · \d{2}\/\d{2}$/.test(tag || ''), 'KM-3: ô hàng khách từng mua có nhãn "' + tag + '"');
  const hh = await pg.evaluate((pid) => { const a = document.querySelector(`[data-testid=grid] > [data-pid="${pid}"]`), t = a.querySelector('[data-testid=bought]'), h1 = a.getBoundingClientRect().height; t.style.display = 'none'; const h0 = a.getBoundingClientRect().height; t.style.display = ''; return [h1, h0]; }, pid);
  ok(Math.abs(hh[0] - hh[1]) < 1, `KM-3: nhãn không làm ô cao thêm (${hh.join(' / ')})`);
  await kb.press('F4'); await w(); await pg.getByRole('button', { name: 'Khách mua nhanh', exact: true }).click(); await w(); await kb.press('Escape'); await w();
  ok(!(await pg.locator('[data-testid=bought]').count()), 'khách mua nhanh: không có nhãn Đã mua');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
