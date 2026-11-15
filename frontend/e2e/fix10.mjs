/* Sửa lỗi 24/10 (bản dữ liệu giả) · 1440 · 390:
   1. Phiếu nhập: đổi rồi chọn lại NCC không mất đơn giá đã gõ (dòng chưa gõ tay vẫn điền giá lần trước, không về 0)
   2. Hộp Xuất phiếu nhập / đơn mua có ô "Tên hàng gồm tên loại" (nhớ theo máy); danh mục hàng không có ô này */
import { chromium } from 'playwright';
import { bang, reveal, shut } from './bang.mjs';
const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t);
  const num = async (s) => Number((await pg.locator(s).inputValue()).replace(/\D/g, ''));
  const swap = async (q) => { await pg.locator('[data-testid=pn-sup-on] button', { hasText: 'Đổi' }).click(); await w(); await kb.type(q); await kb.press('Enter'); await w(); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  await kb.press('Alt+n'); await w();
  await kb.type('binh minh'); await kb.press('Enter'); await w();
  await kb.type('ong 21 1.8'); await kb.press('Enter'); await kb.type('2'); await kb.press('Enter'); await kb.type('1234567'); await kb.press('Enter'); await w();
  await kb.type('co-pvc21'); await kb.press('Enter'); await kb.type('5'); await kb.press('Enter'); await kb.press('Enter'); await w();
  const p1 = await num('#pn-p-1');
  ok(await num('#pn-p-0') === 1234567 && p1 > 0, 'dòng 1 gõ tay 1.234.567, dòng 2 để giá lần trước ' + p1);
  await swap('kova');
  ok((await pg.locator('[data-testid=pn-sup-on]').textContent()).includes('Kova') && await num('#pn-p-0') === 1234567 && await num('#pn-p-1') > 0, 'đổi sang NCC khác: giá gõ tay giữ nguyên, dòng còn lại không về 0');
  await swap('binh minh');
  ok(await num('#pn-p-0') === 1234567 && await num('#pn-p-1') === p1, 'chọn lại NCC cũ: giá gõ tay giữ nguyên, dòng chưa gõ trở lại giá lần trước của NCC đó');
  await kb.press('Escape'); await w(300);
  if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(300); }
  await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(500);
  await reveal(pg, '#xl-b-pn'); await pg.click('#xl-b-pn'); await w(); await pg.click('[data-testid=xl-all]'); await w(300);
  ok(await pg.locator('#xl-fn').isChecked(), 'Xuất phiếu nhập: ô "Tên hàng gồm tên loại" có, mặc định bật');
  await pg.uncheck('#xl-fn'); await kb.press('Escape'); await w();
  await reveal(pg, '#xl-b-pn'); await pg.click('#xl-b-pn'); await w(); await pg.click('[data-testid=xl-all]'); await w(300);
  ok(!(await pg.locator('#xl-fn').isChecked()), 'mở lại: nhớ lựa chọn đã tắt');
  await pg.check('#xl-fn'); await kb.press('Escape'); await w();
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(500);
  await pg.click('#xl-b-dm'); await w(); await pg.click('[data-testid=xl-all]'); await w(300);
  ok(!(await pg.locator('#xl-fn').count()), 'Xuất danh mục hàng: không có ô này');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
