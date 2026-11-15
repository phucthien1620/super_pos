/* Excel từng danh mục (bản dữ liệu giả, "đồng ý T-1…T-6", 2026-10-24) · 1440 · 1024 · 390:
   nút Excel ▾ (Alt+X, ↑↓, Esc) ở Sản phẩm · Thuộc tính · Nhóm hàng · Phiếu nhập · Đơn mua · NCC; thanh chọn "Xuất Excel"; mục đang lọc / đã chọn chỉ hiện khi có;
   hộp Xuất / Nhập báo cần máy chủ (bản giả); nhân viên ngoài không có nút, không có ô tick; không cuộn ngang. Phần máy chủ: e2e/xl-real.mjs */
import { chromium } from 'playwright';
import { bang, reveal, shut } from './bang.mjs';
const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [1024, 768], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t);
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
  const act = () => pg.evaluate(() => document.activeElement?.dataset.testid ?? '');
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const role = async (r) => { await pg.click('[aria-label="Mở menu chức năng"]'); await w(250); await pg.locator('label', { hasText: 'Vai trò (dữ liệu giả)' }).locator('select').selectOption(r); await kb.press('Escape'); await w(250); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(500);
  /* Sản phẩm */
  ok(await pg.locator('#xl-b-dm').isVisible(), 'Sản phẩm: nút Excel ▾ hiện trên thanh công cụ');
  await pg.click('#b-more'); await w();
  ok(!/Nhập \/ xuất Excel/.test(await txt('[data-testid=pop-more]')), '⋯ không còn mục "Nhập / xuất Excel" cũ');
  await kb.press('Escape'); await pg.evaluate(() => document.activeElement?.blur()); await w();
  await kb.press('Alt+x'); await w();
  const m = await txt('[data-testid=xl-pop]');
  ok(/Xuất tất cả \(\d+ hàng\)/.test(m) && /Tải mẫu trống/.test(m) && /Nhập từ file/.test(m) && !/đang lọc|đã chọn/.test(m), 'Alt+X: menu Xuất tất cả (n hàng) · Tải mẫu · Nhập; chưa lọc / chọn thì không có 2 mục kia');
  ok(await act() === 'xl-all' && (await kb.press('ArrowDown'), await act()) === 'xl-tpl' && (await kb.press('ArrowUp'), await act()) === 'xl-all', '↑↓ chuyển mục trong menu');
  await kb.press('Escape'); await w();
  ok(!(await pg.locator('[data-testid=xl-pop]').count()) && await pg.evaluate(() => document.activeElement?.id) === 'xl-b-dm', 'Esc đóng menu, con trỏ về nút Excel');
  await pg.locator('#sp-t tbody input[type=checkbox]').nth(0).check(); await pg.locator('#sp-t tbody input[type=checkbox]').nth(1).check(); await w();
  ok(await pg.locator('#sel-xl').isVisible(), 'tick 2 hàng: thanh "2 hàng đã chọn" có nút Xuất Excel');
  await pg.click('#xl-b-dm'); await w();
  ok(/Xuất đã chọn \(2\)/.test(await txt('[data-testid=xl-pop]')), 'menu có "Xuất đã chọn (2)"');
  await pg.click('[data-testid=xl-sel]'); await w(300);
  ok(/cần máy chủ/.test(await txt('[data-testid=xl-exp]')) && await pg.locator('#xl-go').isDisabled() && await pg.getAttribute('#xl-sc-sel', 'aria-checked') === 'true', 'hộp Xuất (bản giả): phạm vi Đã chọn, báo cần máy chủ, nút Xuất khoá');
  await kb.press('Escape'); await w();
  await pg.click('#xl-b-dm'); await w(); await pg.click('[data-testid=xl-imp]'); await w(300);
  ok(/cần máy chủ/.test(await txt('[data-testid=xl-impbox]')), 'hộp Nhập (bản giả): báo cần máy chủ');
  await kb.press('Escape'); await w();
  if (W === 390) ok(await noH(), '390: Sản phẩm không cuộn ngang');
  /* Thuộc tính, Nhóm hàng */
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+2'); await w(300);
  ok(await pg.locator('#xl-b-tt').isVisible(), 'Thuộc tính dùng chung: nút Excel ▾');
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+4'); await w(300);
  ok(await pg.locator('#xl-b-nhom').isVisible(), 'Nhóm hàng: nút Excel ▾');
  if (W === 390) ok(await noH(), '390: Nhóm hàng không cuộn ngang');
  /* Mua hàng */
  await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(500);
  await reveal(pg, '#xl-b-pn');
  ok(await pg.locator('#xl-b-pn').isVisible() && await pg.locator('[data-testid=pn-pick]').count() > 0, 'Phiếu nhập: nút Excel ▾ + ô tick từng phiếu');
  await pg.click('#xl-b-pn'); await w();
  ok(/theo ngày/.test(await txt('[data-testid=xl-pop]')) && !/Nhập từ file|Tải mẫu/.test(await txt('[data-testid=xl-pop]')), 'menu phiếu: có "Xuất theo ngày / NCC", không có Nhập / Tải mẫu (chỉ xuất)');
  await kb.press('Escape'); await w();
  if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } /* 390: đóng bảng ⋯ */
  await pg.locator('[data-testid=pn-pick]').first().check(); await w();
  ok(W === 390 ? /Xuất 1 phiếu/.test(await txt('#pn-selxl')) : /1 phiếu đã chọn/.test(await txt('[data-testid=pn-selbar]')), 'tick 1 phiếu → "1 phiếu đã chọn · Xuất Excel" (390: nút "Xuất 1 phiếu")');
  await pg.locator('[data-testid=pn-pick]').first().uncheck(); await w();
  if (W === 390) ok(await noH(), '390: Phiếu nhập không cuộn ngang');
  /* nhân viên */
  await role('nv'); await w(300);
  ok(!(await pg.locator('[data-testid=xl-btn]').count()) && !(await pg.locator('[data-testid=pn-pick]').count()), 'nhân viên: không nút Excel, không ô tick');
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(400);
  ok(!(await pg.locator('[data-testid=xl-btn]').count()), 'nhân viên ở Hàng hoá: không nút Excel');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
