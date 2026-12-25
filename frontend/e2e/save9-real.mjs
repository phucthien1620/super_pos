/* Hồ sơ hàng chờ máy chủ trả lời rồi mới đóng (lỗi người dùng báo 2026-10-24: chưa lưu được mà hộp tự thoát, mất dữ liệu đã điền).
   Lần gửi đầu bị chặn (máy chủ trả 400) → hồ sơ vẫn mở, còn tên + giá, báo lý do; lần sau lưu được → đóng, máy chủ có hàng. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]'); await w(400);
await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(800);
await kb.press('Alt+a'); await w(400);
const NAME = 'Hàng thử lưu lỗi ' + Date.now() % 100000;
await pg.fill('#e-name', NAME); await w();
if (await pg.locator('#tab-loai').isVisible().catch(() => false)) { await pg.click('#tab-loai'); await w(); }
await pg.fill('#e-base', '31000'); await w();
let n = 0;
await pg.route('**/api/v1/catalog/products', (r) => { if (r.request().method() === 'POST' && !n++) r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'invalid', message: 'Thử lỗi máy chủ', details: {} }) }); else r.continue(); });
await kb.press('Control+Enter'); await w(2500);
ok(await pg.locator('[data-testid=ed]').isVisible() && /Máy chủ chưa lưu: Thử lỗi máy chủ/.test(await pg.textContent('#e-err')), 'máy chủ từ chối: hồ sơ vẫn mở, báo lý do ngay trong hồ sơ');
ok((await pg.inputValue('#e-name')) === NAME && (await pg.inputValue('#e-base')) === '31.000', 'dữ liệu đã điền còn nguyên (tên, giá lẻ)');
await kb.press('Control+Enter'); await w(2500);
ok(!(await pg.locator('[data-testid=ed]').count()) && new RegExp('Đã thêm ' + NAME).test((await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ')), 'lưu lại: máy chủ nhận → hồ sơ đóng, báo đã thêm');
ok((await call('GET', 'catalog')).products.some((p) => p.name === NAME && p.base === 31000), 'máy chủ có hàng mới đúng giá 31.000 (một hàng, không trùng)');
ok((await call('GET', 'catalog')).products.filter((p) => p.name === NAME).length === 1, 'không tạo trùng hàng sau lần lỗi');
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
