/* Bước 9 · nhiều máy, dữ liệu giả (một máy): nút 🖥 Các quầy + Alt+W, hộp PIN có 2 tab (🔑 Nhập PIN tại đây · 📨 Gửi xin duyệt), báo "chỉ có ở bản thật";
   nhập PIN tại đây vẫn như cũ. Hai máy thật kiểm ở mm-real. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t);
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  if (W >= 1024) { await pg.locator('body').click({ position: { x: 2, y: H - 60 } }); await kb.press('Alt+w'); } else { await pg.getByTestId('umenu').click(); await w(); await pg.getByRole('menuitem', { name: /Các quầy/ }).click(); }
  await w();
  ok(await pg.getByTestId('mm-mock').isVisible(), (W >= 1024 ? 'Alt+W' : 'menu người dùng › Các quầy') + ': hộp Các quầy (bản giả báo chỉ có ở bản thật)');
  await kb.press('Escape'); await w();
  if (W < 1024) { ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang'); ok(!errs.length, 'không lỗi JS ' + errs.join(' | ')); await pg.close(); continue; }
  /* nhân viên sửa giá dưới sàn → hộp PIN 2 tab */
  await pg.click('button[aria-label="Mở menu chức năng"]'); await w(); await pg.selectOption('aside[aria-label="Menu chức năng"] select', 'nv'); await kb.press('Escape'); await w();
  await pg.locator('#q').click(); await pg.fill('#q', '2*keo'); await w(); await kb.press('Enter'); await w();
  const p = pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first(); await p.fill('10.000'); await p.press('Enter'); await w();
  ok(await pg.getByTestId('pin-mode').isVisible() && /Nhập PIN tại đây/.test(await pg.getByTestId('pin-mode').innerText()), 'hộp PIN có 2 tab: Nhập PIN tại đây · Gửi xin duyệt');
  await pg.getByTestId('pin-send').click(); await w();
  ok(/gửi xin duyệt dùng ở bản thật/.test(await pg.locator('[data-modal]').last().innerText()), 'tab Gửi xin duyệt: bản giả báo chỉ có ở bản thật');
  await pg.getByRole('tab', { name: /Nhập PIN tại đây/ }).click(); await pg.fill('#pin-in', '1234'); await pg.press('#pin-in', 'Enter'); await w();
  ok(!(await pg.locator('[data-modal]').count()) && (await p.inputValue()) === '10.000', 'Nhập PIN tại đây vẫn như cũ: dòng nhận giá 10.000');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
