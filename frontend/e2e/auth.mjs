/* Đăng nhập thật (AUTH-01..07) trên máy chủ thật: chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BASE } from './seed.mjs';

const shots = join(tmpdir(), 'spos-shots');
mkdirSync(shots, { recursive: true });
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const pg = await br.newPage({ viewport: { width: 1366, height: 768 } });
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t);
const msg = () => pg.textContent('#msg');
const card = (n) => pg.locator('[role=option]', { hasText: n });
const typePin = async (p) => { await kb.type(p, { delay: 20 }); await w(500); };
const lines = () => pg.locator('[data-testid=line]').count();

await pg.goto(BASE);
await pg.waitForSelector('[data-testid=login] [role=option]'); /* danh sách người dùng tải sau khung (PostgreSQL chậm hơn) */
ok(await pg.locator('[role=option]').count() === 4, `màn đăng nhập: 4 thẻ người dùng (${await pg.locator('[role=option]').count()})`);
await pg.screenshot({ path: join(shots, 'real-login.png') });
await card('Lan').click();
await typePin('000001');
ok(/PIN không đúng · còn 4 lần/.test(await msg()), 'sai PIN: còn 4 lần (máy chủ đếm)');
await typePin('204816');
await pg.waitForSelector('[data-pid]');
ok(!(await pg.locator('[data-testid=login]').count()), 'đúng PIN: vào POS, danh mục từ máy chủ');
ok(await pg.locator('[data-pid=keo]').count() === 1 && !(await pg.locator('[data-pid=khoa]').count()), 'lưới hàng là dữ liệu máy chủ (không còn hàng mẫu)');
await pg.screenshot({ path: join(shots, 'real-pos.png') });
await pg.reload();
await pg.waitForSelector('[data-pid]');
ok(!(await pg.locator('[data-testid=login]').count()), 'tải lại trang: vẫn đăng nhập (refresh cookie HttpOnly)');
await pg.click('[data-pid=keo]', { position: { x: 24, y: 16 } }); await w(); /* giữa ô là ô chọn đơn vị (lon ▾): bấm vào tên */
ok(await lines() === 1, 'thêm keo vào giỏ');
await pg.click('[aria-label="Mở menu chức năng"]'); await w(250);
ok(await pg.locator('#d-lock').isVisible() && !(await pg.locator('#d-users').count()) && !(await pg.locator('aside[aria-label="Menu chức năng"] select').count()), 'menu: Khoá máy / Đổi người; nhân viên không có Người dùng; không còn ô đổi vai trò giả');
await kb.press('Escape'); await w(250);
await kb.press('Alt+l'); await w(400);
ok(/Máy đã khoá/.test(await pg.textContent('[data-testid=lockban]')) && (await card('Lan').getAttribute('aria-selected')) === 'true', 'Alt+L khoá máy: chọn sẵn Lan');
await typePin('204816');
await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
ok(await lines() === 1, 'mở lại: bill đang mở giữ nguyên');
/* PIN duyệt dưới giá sàn: chọn người duyệt + PIN, máy chủ kiểm */
const price = pg.locator('[data-testid=line]').filter({ hasText: 'Keo dán' }).locator('[aria-label="Đơn giá"]');
await price.fill('14000'); await price.press('Enter'); await w(400);
ok(await pg.locator('#pin-in').isVisible() && await pg.locator('[role=radiogroup][aria-label="Người duyệt"] [role=radio]').count() === 2, 'nhân viên dưới giá sàn: hộp PIN + chọn người duyệt (Chủ / Cô Hoa), không còn PIN 1234');
await pg.fill('#pin-in', '111111'); await kb.press('Enter'); await w(800);
ok(/PIN sai · còn 4 lần/.test(await pg.textContent('[data-modal]')), 'PIN duyệt sai: máy chủ đếm');
await pg.fill('#pin-in', '204816'); await kb.press('Enter');
{ /* chờ hộp đóng thay vì chờ cố định 1,2 s: máy Windows 2 nhân của GitHub (argon2 + Chromium) chậm hơn (WIN-1) */
  const t0 = Date.now();
  await pg.locator('#pin-in').waitFor({ state: 'detached', timeout: 6000 }).catch(() => {});
  ok(!(await pg.locator('#pin-in').count()), `PIN Chủ đúng: duyệt xong (${Date.now() - t0} ms)`);
  if (await pg.locator('#pin-in').count()) console.log('  hộp PIN còn mở:', (await pg.textContent('[data-modal]'))?.replace(/\s+/g, ' ').slice(0, 300));
}
/* Hùng: sai 5 lần → tạm khoá → Chủ mở khoá → PIN tạm → bắt đặt PIN mới */
await kb.press('Alt+u'); await w(600);
ok(await pg.locator('[data-testid=login]').count() === 1 && !(await pg.locator('[data-testid=lockban]').count()), 'Alt+U đổi người dùng');
await card('Hùng').click();
for (let i = 0; i < 5; i++) await typePin('000001');
ok(/Tạm khoá đến \d\d:\d\d/.test(await msg()), 'sai 5 lần: tạm khoá 15 phút');
await pg.click('#b-unlock'); await w();
await typePin('204816'); await w(600);
const tmp = (await pg.textContent('#tmp-pin'))?.trim() ?? '';
ok(/^\d{6}$/.test(tmp), 'Chủ gõ PIN: hiện PIN tạm ' + tmp);
await pg.click('[data-modal] button:has-text("Xong")'); await w(500);
ok(/PIN tạm/.test(await card('Hùng').textContent()), 'thẻ Hùng: PIN tạm, hết khoá');
await card('Hùng').click();
await typePin(tmp); await w(500);
ok(await pg.locator('[data-testid=chg]').isVisible(), 'đăng nhập bằng PIN tạm: hộp đặt PIN mới');
await kb.press('Escape'); await w();
ok(await pg.locator('[data-testid=chg]').isVisible(), 'Esc không đóng được');
await typePin('123456');
ok(/dãy liên tiếp/.test(await pg.textContent('#c-msg')), 'PIN yếu bị từ chối');
await typePin('730519'); await typePin('730519'); await w(800);
await pg.waitForSelector('[data-pid]');
ok(!(await pg.locator('[data-testid=chg]').count()), 'đặt PIN mới xong: vào máy');
/* Chủ: ☰ › Người dùng */
await kb.press('Alt+u'); await w(600);
await card('Chủ').click(); await typePin('204816');
await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(600);
await pg.click('[aria-label="Mở menu chức năng"]'); await w(250);
await pg.click('#d-users'); await w(600);
ok(await pg.locator('[data-testid=users] tbody tr').count() === 4, 'Người dùng: 4 người');
await pg.fill('#u-name', 'Tuấn'); await pg.click('#u-add'); await w(800);
ok(/^\d{6}$/.test((await pg.textContent('#new-pin'))?.trim() ?? ''), 'thêm Tuấn: máy tạo PIN tạm');
await pg.screenshot({ path: join(shots, 'real-users.png') });
ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'không tràn ngang');
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
