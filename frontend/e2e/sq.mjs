/* F1 Sổ quỹ ("đồng ý SQ-1…SQ-4"), dữ liệu giả, 1440 · 390: ☰ có "Tài chính · Sổ quỹ" → #/so-quy (bản giả báo cần máy chủ; số liệu thật: sq-real.mjs)
   · nhân viên ngoài không vào · hộp Thu / Chi ở POS có ô Người nộp / nhận, khoản "Số dư đầu kỳ" chỉ Chủ thấy. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const w = (t = 250) => pg.waitForTimeout(t), kb = pg.keyboard;
  const role = async (r) => { await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await w(); await pg.locator('label:has-text("Vai trò") select').selectOption(r); await pg.getByRole('button', { name: 'Đóng menu' }).click(); await w(400); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  await role('chu');
  await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await w();
  await pg.getByRole('button', { name: 'Sổ quỹ', exact: true }).click(); await w(500);
  ok(/#\/so-quy/.test(pg.url()) && (await pg.getByTestId('sq-mock').count()) === 1, '☰ › Tài chính · Sổ quỹ → #/so-quy (bản giả: báo cần máy chủ)');
  await pg.evaluate(() => { location.hash = '#/'; }); await w(500);
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+t'); await w(400);
  await pg.getByRole('radio', { name: 'Phiếu THU' }).click(); await w();
  ok((await pg.locator('[data-testid=cs-cat] button', { hasText: 'Số dư đầu kỳ' }).count()) === 1 && (await pg.locator('#cs-who').count()) === 1, 'Chủ: hộp Thu / Chi có khoản "Số dư đầu kỳ" + ô Người nộp');
  await kb.press('Escape'); await w();
  await role('nv');
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+t'); await w(400);
  await pg.getByRole('radio', { name: 'Phiếu THU' }).click(); await w();
  ok(!(await pg.locator('[data-testid=cs-cat] button', { hasText: 'Số dư đầu kỳ' }).count()), 'nhân viên ngoài: không có khoản "Số dư đầu kỳ"');
  await kb.press('Escape'); await w();
  await pg.evaluate(() => { location.hash = '#/so-quy'; }); await w(500);
  ok((await pg.getByTestId('sq-nv').count()) === 1, 'nhân viên ngoài mở #/so-quy: báo không vào được');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
