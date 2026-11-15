/* Kho K1 ("đồng ý K1-1…K1-4"), dữ liệu giả, 1440 · 390: ☰ có "Kho" → #/kho (bản giả báo cần máy chủ; luồng thật: kho-real.mjs) · nhân viên ngoài cũng thấy mục Kho (việc kiểm kho được giao). */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const w = (t = 250) => pg.waitForTimeout(t);
  const role = async (r) => { await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await w(); await pg.locator('label:has-text("Vai trò") select').selectOption(r); await pg.getByRole('button', { name: 'Đóng menu' }).click(); await w(400); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  for (const r of ['chu', 'nv']) {
    await role(r);
    await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await w();
    await pg.getByRole('button', { name: 'Kho', exact: true }).click(); await w(500);
    ok(/#\/kho/.test(pg.url()) && (await pg.getByTestId('kho-mock').count()) === 1, `${r}: ☰ › Kho → #/kho (bản giả: báo cần máy chủ)`);
    await pg.evaluate(() => { location.hash = '#/'; }); await w(500);
  }
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
