/* Lỗi người dùng báo 2026-12-07 "thêm hàng mới không thêm hình ảnh được, phải thêm xong rồi trở lại": chọn ảnh ngay khi tạo hàng (giữ ở máy, lưu hàng xong mới gửi) trên MÁY CHỦ THẬT.
   Hồ sơ hàng mới (Hàng hoá › Alt+A) · hộp Hàng mới (phiếu nhập; cùng hộp với POS) → lưu xong máy chủ có ảnh. 1280. Tên là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), T = Date.now() % 100000;
const imgsOf = async (name) => { for (let i = 0; i < 40; i++) { const p = (await call('GET', 'catalog')).products.find((x) => x.name === name);
  if (p) { const n = ((await call('GET', 'catalog/products?ids=' + p.id))[0].imgs ?? []).length; if (n) return n; } await new Promise((r) => setTimeout(r, 500)); } return 0; };
const br = await chromium.launch(), errs = [];
const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message));
let s = '';
try {
  s = 'đăng nhập';
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  const png = await pg.screenshot({ clip: { x: 0, y: 0, width: 24, height: 24 } }), file = { name: 'anh.png', mimeType: 'image/png', buffer: png };

  s = 'hồ sơ hàng mới';
  const n1 = `Ảnh mới hồ sơ ${T}`;
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#sp-t tbody tr[data-id], #sp-l > button', { timeout: 60000 }); await w(800);
  await kb.press('Alt+a'); await pg.waitForSelector('#e-name'); await w(400);
  await pg.fill('#e-name', n1); if (await pg.locator('#e-base').count()) await pg.fill('#e-base', '15000');
  await pg.locator('[data-testid=img-file]').first().setInputFiles(file); await w(600); for (let i = 0; i < 4 && await pg.locator('#fit-skip').count(); i++) { await pg.click('#fit-skip'); await w(300); } /* ANH-3: hộp Căn ảnh tự mở → Bỏ qua */
  ok(/1\/3 ảnh/.test(await pg.getByTestId('g-n').first().innerText()), 'hồ sơ hàng mới: chọn ảnh trước khi lưu → "1/3 ảnh"');
  await pg.focus('#e-name'); await kb.press('Control+Enter'); await pg.waitForSelector('#e-name', { state: 'detached', timeout: 60000 });
  ok(await imgsOf(n1) === 1, 'hồ sơ hàng mới: lưu xong máy chủ có 1 ảnh');

  s = 'hộp Hàng mới (phiếu nhập)';
  const n2 = `Ảnh mới phiếu ${T}`, sid = (await call('POST', 'purchase/suppliers', { name: `NCC ảnh ${T}` })).id;
  await pg.evaluate((x) => { location.hash = x; }, '#/mua-hang?ncc=' + sid + '&do=pn'); await w(1500);
  if (await pg.getByTestId('pn-pick').count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(800); }
  await pg.click('#pn-nw'); await pg.waitForSelector('#np-name'); await w(300);
  await pg.fill('#np-name', n2); await pg.fill('#np-buy', '5000');
  await pg.locator('[data-modal] [data-testid=img-file]').last().setInputFiles(file); await w(600); for (let i = 0; i < 4 && await pg.locator('#fit-skip').count(); i++) { await pg.click('#fit-skip'); await w(300); } /* ANH-3: hộp Căn ảnh tự mở → Bỏ qua */
  ok(/1\/3 ảnh/.test(await pg.locator('[data-modal] [data-testid=g-n]').last().innerText()), 'hộp Hàng mới: chọn ảnh → "1/3 ảnh"');
  await pg.getByTestId('np-save').click(); await pg.waitForSelector('#np-name', { state: 'detached' });
  ok(await imgsOf(n2) === 1, 'hộp Hàng mới: lưu xong máy chủ có 1 ảnh');
} catch (e) { ok(false, `${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); }
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `ẢNH HÀNG MỚI: ${fail} FAIL` : 'ẢNH HÀNG MỚI: tất cả đạt'); process.exit(fail ? 1 : 0);
