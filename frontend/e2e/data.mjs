/* Hệ thống › Dữ liệu & sao lưu (DUYỆT WIREFRAME Hệ thống · Dữ liệu & sao lưu; "đồng ý T-1…T-5"), dữ liệu giả:
   thẻ trạng thái · Sao lưu ngay (Alt+S, Chủ) · danh sách + Tải về hỏi lại PIN Chủ · hướng dẫn khôi phục không có nút · Người nhà chỉ xem · Nhân viên không có quyền
   · có trong menu + Ctrl+K. Quyền / PIN / tên file do máy chủ kiểm: data-real.mjs. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t);
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const role = async (r) => { await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await w(); await pg.locator('label:has-text("Vai trò") select').selectOption(r); await pg.getByRole('button', { name: 'Đóng menu' }).click(); await w(400); };
  await pg.goto(URL); await pg.evaluate(() => localStorage.clear()); await pg.goto(URL + '#/'); await pg.waitForSelector('[data-pid]');
  await kb.press('Control+k'); await w(); await kb.type('du lieu sao luu'); await kb.press('Enter'); await w(600);
  ok(/#\/du-lieu$/.test(pg.url()) && /Dữ liệu & sao lưu/.test(await txt('header')), 'Ctrl+K "du lieu sao luu" → mở màn');
  ok(/✔ Đã sao lưu/.test(await txt('[data-testid=bk-st]')) && /Hằng đêm/.test(await txt('[data-testid=bk-st]')), 'thẻ trạng thái: đã sao lưu, lần gần nhất + loại + dung lượng');
  const n0 = await pg.locator('[data-testid=bk-list] [data-f]').count();
  ok(n0 === 3 && /14 bản/.test(await txt('main')), 'danh sách bản sao lưu + ghi chú giữ 14 bản hằng đêm');
  ok(/khoi-phuc\.sh/.test(await txt('[data-testid=bk-guide]')) && !(await pg.getByRole('button', { name: /khôi phục/i }).count()), 'khôi phục: chỉ hướng dẫn, không có nút');
  await kb.press('Alt+s'); await w(500);
  ok(await pg.locator('[data-testid=bk-list] [data-f]').count() === n0 + 1 && /Bấm tay/.test(await txt('[data-testid=bk-list] [data-f]')) && /Đã sao lưu: tay-/.test(await toast()), 'Alt+S: Sao lưu ngay → bản Bấm tay lên đầu + thông báo');
  await pg.locator('[data-dl]').first().click(); await w();
  ok(await pg.locator('[data-testid=dl-pin]').isVisible() && await pg.evaluate(() => document.activeElement.id === 'dl-p'), 'Tải về: hộp nhập lại PIN Chủ, con trỏ ở ô PIN');
  await kb.type('9999'); await kb.press('Enter'); await w();
  ok(/PIN không đúng/.test(await txt('#dl-e')) && await pg.locator('[data-testid=dl-pin]').isVisible(), 'sai PIN: báo, hộp vẫn mở');
  await kb.type('1234'); await kb.press('Enter'); await w();
  ok(!(await pg.locator('[data-testid=dl-pin]').count()) && /đã ghi nhật ký/.test(await toast()), 'đúng PIN: tải + ghi nhật ký');
  ok(await noH(), 'không cuộn ngang');
  await role('nha');
  ok(!(await pg.locator('#bk-now').count()) && !(await pg.locator('[data-dl]').count()) && await pg.locator('[data-testid=bk-list] [data-f]').count() > 0, 'Người nhà: xem trạng thái + danh sách, không Sao lưu ngay / Tải về');
  await role('nv');
  ok(await pg.locator('[data-testid=noperm]').isVisible(), 'Nhân viên: không có quyền');
  await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await w();
  ok(!(await pg.getByRole('button', { name: 'Hệ thống · Dữ liệu & sao lưu' }).count()), 'menu: nhân viên không thấy mục Dữ liệu & sao lưu');
  await pg.locator('label:has-text("Vai trò") select').selectOption('chu'); await w();
  ok(await pg.getByRole('button', { name: 'Hệ thống · Dữ liệu & sao lưu' }).count() === 1, 'menu Hệ thống: Chủ có mục Dữ liệu & sao lưu');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
