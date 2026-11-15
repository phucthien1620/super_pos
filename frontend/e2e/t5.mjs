/* T5 · POS-10 duyệt giá dưới sàn theo mức ("đồng ý T5-1…T5-5", 2026-10-25; DUYỆT WIREFRAME POS · T5 duyệt theo mức), dữ liệu giả, nhân viên ngoài:
   hạ dưới sàn → PIN → nhãn "✔ Duyệt từ 10.000"; sửa lên (vẫn dưới sàn) / về đúng mức → không hỏi; hạ thấp hơn → hỏi lại "thấp hơn mức đã duyệt";
   đổi đơn vị = mất mức. Máy chủ chặn mức ở t5-real / pytest. */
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
  await pg.click('button[aria-label="Mở menu chức năng"]'); await w(); await pg.selectOption('aside[aria-label="Menu chức năng"] select', 'nv'); await kb.press('Escape'); await w();
  await pg.locator('#q').click(); await pg.fill('#q', '2*keo'); await w(); await kb.press('Enter'); await w();
  if (W < 640) { await pg.getByLabel('Xem giỏ').click(); await w(); }
  const p = pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first();
  const set = async (v) => { await p.fill(v); await p.press('Enter'); await w(); };
  const pinOpen = async () => (await pg.locator('#pin-in').count()) > 0;
  const tag = async () => ((await pg.getByTestId('ln-apv').count()) ? await pg.getByTestId('ln-apv').innerText() : '');
  await set('10.000');
  ok(await pinOpen(), 'hạ dưới sàn: hỏi PIN');
  await pg.fill('#pin-in', '1234'); await pg.press('#pin-in', 'Enter'); await w();
  ok(/Duyệt từ 10\.000 · PIN/.test(await tag()), 'duyệt xong: nhãn "✔ Duyệt từ 10.000 · PIN" — ' + (await tag()));
  await set('12.000');
  ok(!(await pinOpen()) && (await p.inputValue()) === '12.000' && /Duyệt từ 10\.000/.test(await tag()), 'sửa lên (vẫn dưới sàn): không hỏi PIN, giữ mức 10.000');
  await set('10.000');
  ok(!(await pinOpen()), 'về đúng mức đã duyệt: không hỏi');
  await set('9.000');
  ok(await pinOpen() && /thấp hơn mức đã duyệt 10\.000đ/.test(await pg.locator('[data-modal]').last().innerText()), 'hạ thấp hơn mức đã duyệt: hỏi PIN lại, ghi "thấp hơn mức đã duyệt 10.000đ"');
  await kb.press('Escape'); await w();
  ok((await p.inputValue()) === '10.000', 'huỷ PIN: giữ giá cũ 10.000');
  await set('9.000'); await pg.fill('#pin-in', '1234'); await pg.press('#pin-in', 'Enter'); await w();
  ok(/Duyệt từ 9\.000/.test(await tag()), 'duyệt lại: mức mới 9.000');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
