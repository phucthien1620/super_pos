/* Excel từng danh mục với MÁY CHỦ THẬT ("đồng ý T-1…T-6", 2026-10-24), 1440 + 390:
   nút Excel ▾ (Alt+X, ↑↓, Esc) ở Sản phẩm · Thuộc tính · Nhóm hàng · Phiếu nhập · Đơn mua · NCC; thanh "n đã chọn → Xuất Excel";
   hộp Xuất: phạm vi chọn sẵn, xem trước theo trang tính (máy chủ trả), tải file; phiếu nhập: Chi tiết + Tổng phiếu, theo ngày + NCC;
   hộp Nhập tại màn (Thuộc tính, file CSV) ghi lô; Người nhà xuất cần PIN Chủ; nhân viên không có nút / ô tick. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { bang, reveal, shut } from './bang.mjs';
import { asUser, BASE, selAct } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC Excel thử', phone: '0283777001', term: 30 })).id;
const L = (qty, price) => ({ pid: 'keo', vid: null, unit: 'lon', qty, price, dT: '%', dV: 0, upd: false });
const draft = (uid, lines, kw = {}) => ({ uid, sid, lines, dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt', ...kw });
await call('POST', 'purchase/receipts', draft('xl1', [L(2, 20000), L(3, 21000)], { pay: 10000 }));
await call('POST', 'purchase/receipts', draft('xl2', [L(1, 19000)]));
const br = bang(await chromium.launch());

async function login(who, W = 1440, H = 900, hash = '#/hang-hoa') {
  const ctx = await br.newContext({ viewport: { width: W, height: H }, acceptDownloads: true }), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await pg.keyboard.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); }
  await pg.evaluate((h) => { location.hash = h; }, hash); await pg.waitForTimeout(900);
  return { pg, errs, ctx };
}
const txt = async (pg, s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
const go = async (pg) => { const [d] = await Promise.all([pg.waitForEvent('download'), pg.click('#xl-go')]); return d; };

{ /* ===== Chủ · 1440 ===== */
  const { pg, errs } = await login('Chủ'), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  await reveal(pg, '#xl-b-dm'); /* HHX-1: Excel ở Sản phẩm nằm trong ⋯ */
  ok(await pg.locator('#xl-b-dm').count() === 1 && !(await pg.locator('#b-excel').count()), 'Sản phẩm: ⋯ có nút Excel ▾, không còn mục Nhập / xuất cũ');
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+x'); await w();
  const m = await txt(pg, '[data-testid=xl-pop]');
  ok(/Xuất tất cả/.test(m) && /Tải mẫu trống/.test(m) && /Nhập từ file/.test(m) && /Lịch sử nhập/.test(m) && !/đang lọc|đã chọn/.test(m), 'Alt+X mở menu: Xuất tất cả · Tải mẫu · Nhập · Lịch sử (chưa lọc / chọn: không có 2 mục kia)');
  ok(await pg.evaluate(() => document.activeElement?.dataset.testid) === 'xl-all' && (await kb.press('ArrowDown'), await pg.evaluate(() => document.activeElement?.dataset.testid)) === 'xl-tpl', 'menu: focus mục đầu, ↓ sang mục sau');
  await kb.press('Escape'); await w();
  ok(!(await pg.locator('[data-testid=xl-pop]').count()), 'Esc đóng menu');
  /* tick 2 hàng → thanh chọn → Xuất Excel */
  await pg.getByLabel('Chọn Ống PVC Bình Minh', { exact: true }).check(); await pg.getByLabel('Chọn Keo dán ống', { exact: true }).check(); await w();
  await selAct(pg, 'sel-xl'); await pg.waitForSelector('[data-testid=xl-cnt]'); await w(500);
  ok(await pg.getAttribute('#xl-sc-sel', 'aria-checked') === 'true' && /Đã chọn \(2\)/.test(await txt(pg, '#xl-sc-sel')), 'thanh chọn → hộp Xuất, phạm vi "Đã chọn (2)" chọn sẵn');
  const tabs = await pg.locator('[data-testid=xl-tab]').allTextContents();
  ok(tabs.length === 4 && /Cơ bản/.test(tabs[0]) && /Loại/.test(tabs[1]) && /Bổ sung/.test(tabs[2]) && /Thuộc tính/.test(tabs[3]), 'xem trước 4 trang tính (NX-2): Cơ bản + Loại + Bổ sung + Thuộc tính · ' + tabs.join(' | '));
  const head = await pg.locator('[data-testid=xl-pv] thead th').allTextContents(), rows = await pg.locator('[data-testid=xl-pv] tbody tr').count();
  ok(head[0] === 'Mã SP' && head.includes('Tồn hiện tại (chỉ xem)') && rows >= 2, `bảng phẳng: cột Mã SP … Tồn hiện tại · ${rows} dòng xem trước`);
  await pg.locator('[data-testid=xl-tab]').nth(3).click(); await w();
  ok((await pg.locator('[data-testid=xl-pv] thead th').allTextContents()).join('|').startsWith('Thuộc tính|Tiền tố|Hậu tố|Hậu tố cách khoảng|Tên gọi khác ký hiệu|Kiểu|Giá trị'), 'trang tính Thuộc tính: Thuộc tính · Tiền tố · Hậu tố · cách khoảng · Tên gọi khác ký hiệu · Kiểu · Giá trị …');
  const d = await go(pg); await w(500);
  ok(/^danh-muc-\d{4}-\d{2}-\d{2}\.xlsx$/.test(d.suggestedFilename()) && /Đã xuất .*nhật ký/.test((await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ')), 'XUẤT FILE: tải danh-muc-<ngày>.xlsx, báo đã ghi nhật ký');
  await pg.click('text=Bỏ chọn'); await w();
  /* đang lọc */
  await pg.fill('#q', 'keo'); await w(400);
  await reveal(pg, '#xl-b-dm'); await pg.click('#xl-b-dm'); await w();
  ok(/Xuất đang lọc \(\d+\)/.test(await txt(pg, '[data-testid=xl-pop]')), 'đang tìm "keo": menu có "Xuất đang lọc (n)"');
  await kb.press('Escape'); await pg.fill('#q', ''); await w();
  /* Thuộc tính: nhập tại màn bằng file CSV */
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+2'); await w(400);
  await pg.click('#xl-b-tt'); await w(); await pg.click('[data-testid=xl-imp]'); await w(400);
  ok(await pg.locator('[data-testid=xl-impbox]').count() === 1 && /1 · Chọn file/.test(await txt(pg, '[data-testid=xl-impbox]')), 'Thuộc tính › Nhập từ file: hộp nổi 3 bước ngay trên màn');
  const csv = '﻿' + ['Thuộc tính,Tiền tố,Giá trị,Mã giá trị (SKU),Tên gọi khác,Lưu trữ', 'Chiều,,Trái,TR,,', 'Chiều,,Phải,PH,,', 'Độ dày (mm),,9.9,,,'].join('\n');
  await pg.setInputFiles('#file', { name: 'thuoc-tinh.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await pg.waitForSelector('[data-testid=sum]', { timeout: 30000 });
  ok(/3 dòng/.test(await txt(pg, '[data-testid=sum]')) && /3 mới/.test(await txt(pg, '[data-testid=sum]')), 'kiểm tra (chưa ghi gì): 3 dòng · 3 mới · ' + (await txt(pg, '[data-testid=sum]')).slice(0, 80));
  ok(!(await call('GET', 'catalog')).attrDefs.some((a) => a.label === 'Chiều'), 'kiểm tra chưa ghi gì vào máy chủ');
  await pg.click('#go4'); await w(300); await kb.press('Control+Enter'); await pg.waitForSelector('[data-testid=done]', { timeout: 30000 });
  const defs = (await call('GET', 'catalog')).attrDefs;
  ok(defs.some((a) => a.label === 'Chiều' && a.values.join() === 'Trái,Phải') && defs.find((a) => a.label === 'Độ dày (mm)')?.values.includes('9.9'), 'Ctrl+Enter ghi lô: máy chủ có thuộc tính Chiều (Trái, Phải) + giá trị 9.9');
  ok(/chưa hoàn tác được/.test(await txt(pg, '[data-testid=done]')), 'lô Thuộc tính: báo chưa hoàn tác được (D-5)');
  await kb.press('Escape'); await w(400);
  /* Nhóm hàng: xuất tất cả */
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+4'); await w(400);
  await pg.click('#xl-b-nhom'); await w(); await pg.click('[data-testid=xl-all]'); await pg.waitForSelector('[data-testid=xl-cnt]'); await w(400);
  ok((await pg.locator('[data-testid=xl-pv] thead th').allTextContents()).join('|') === 'Đường dẫn nhóm|Mã nhóm|Cách tính vốn|Bảo hành|Điều kiện BH|Bộ mẫu hàng mới|Số hàng (chỉ xem)'
    && /Điện nước > /.test(await txt(pg, '[data-testid=xl-pv] tbody')), 'Nhóm hàng: xem trước đường dẫn "A > B", mã nhóm, vốn, bảo hành, điều kiện BH (DV-4), bộ mẫu, số hàng');
  await kb.press('Escape'); await w();
  /* Mua hàng › Phiếu nhập */
  await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(900);
  await pg.click('#pn-selmode'); await w(); /* MH-13: ô tick chỉ hiện khi bấm "Chọn" */
  const picks = pg.locator('[data-testid=pn-pick]');
  ok(await picks.count() >= 2 && await pg.locator('#xl-b-pn').count() === 1, 'Phiếu nhập: ô tick từng phiếu + Excel ▾');
  await picks.nth(0).check(); await picks.nth(1).check(); await w();
  ok(/2 phiếu đã chọn/.test(await txt(pg, '[data-testid=pn-selbar]')), 'tick 2 phiếu → "2 phiếu đã chọn · Xuất Excel"');
  await pg.click('#pn-selxl'); await pg.waitForSelector('[data-testid=xl-cnt]'); await w(500);
  ok(/^2 phiếu · \d+ dòng hàng$/.test((await txt(pg, '[data-testid=xl-cnt]')).trim()), 'dòng đếm: ' + await txt(pg, '[data-testid=xl-cnt]'));
  const ph = await pg.locator('[data-testid=xl-pv] thead th').allTextContents();
  ok(ph.slice(0, 3).join('|') === 'Số phiếu|Ngày nhập|NCC' && ph.includes('Giá nhập thực') && (await pg.locator('[data-testid=xl-tab]').allTextContents()).some((t) => /Tổng phiếu \(2\)/.test(t)), 'Chi tiết: Số phiếu · Ngày nhập · NCC … · tab Tổng phiếu (2)');
  await pg.click('#xl-sc-day'); await w(); await pg.locator('[data-testid=xl-exp] [role=radio]', { hasText: 'Hôm nay' }).click(); /* MH-3: trang có thêm thanh lọc ngày */ await pg.selectOption('#xl-sup', sid); await w(800);
  ok(/^2 phiếu · 3 dòng hàng$/.test((await txt(pg, '[data-testid=xl-cnt]')).trim()), 'Theo ngày · Hôm nay + NCC Excel thử: 2 phiếu · 3 dòng hàng (đúng NCC)');
  const d2 = await go(pg);
  ok(/^phieu-nhap-\d{4}-\d{2}-\d{2}\.xlsx$/.test(d2.suggestedFilename()), 'tải phieu-nhap-<ngày>.xlsx');
  /* Đơn mua + NCC */
  await pg.locator('[role=tab]', { hasText: 'Đơn mua NCC' }).first().click(); await w(500);
  ok(await pg.locator('#xl-b-po').count() === 1, 'Đơn mua NCC: có Excel ▾');
  await pg.locator('[role=tab]', { hasText: 'Nhà cung cấp' }).first().click(); await w(500);
  await pg.click('#xl-b-ncc'); await w();
  ok(/Tải mẫu trống.*Nhập từ file/.test(await txt(pg, '[data-testid=xl-pop]')), 'NCC: Excel ▾ có Tải mẫu + Nhập (kèm nợ đầu kỳ)');
  ok(!errs.length, 'không lỗi JS (Chủ) ' + errs.join(' | '));
}
{ /* ===== Người nhà: xuất cần PIN Chủ ===== */
  const { pg, errs } = await login('Cô Hoa'), w = (t = 300) => pg.waitForTimeout(t);
  await reveal(pg, '#xl-b-dm'); await pg.click('#xl-b-dm'); await w();
  ok(/cần PIN Chủ/.test(await txt(pg, '[data-testid=xl-pop]')), 'Người nhà: menu ghi "cần PIN Chủ duyệt"');
  await pg.click('[data-testid=xl-all]'); await pg.waitForSelector('[data-testid=xl-cnt]'); await w(400);
  ok(/PIN Chủ/.test(await txt(pg, '#xl-go')) && await pg.locator('[data-testid=xl-pinnote]').count() === 1, 'hộp Xuất: nút "XUẤT FILE (PIN Chủ)" + dòng nhắc');
  await pg.click('#xl-go'); await w(400);
  ok(/Cần Chủ duyệt/.test(((await pg.locator('[data-modal]').last().textContent()) ?? '')) && !(await pg.locator('[role=radio]', { hasText: 'Cô Hoa' }).count()), 'bấm XUẤT: hộp PIN chỉ Chủ duyệt (không chọn được Người nhà)');
  await pg.fill('#pin-in', '204816');
  const [d] = await Promise.all([pg.waitForEvent('download'), pg.keyboard.press('Enter')]); await w(500);
  ok(/^danh-muc-/.test(d.suggestedFilename()) && /Chủ duyệt/.test((await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ')), 'PIN Chủ đúng → tải file, báo "(Chủ duyệt)"');
  ok(!errs.length, 'không lỗi JS (Người nhà) ' + errs.join(' | '));
}
{ /* ===== Nhân viên: không có nút / ô tick ===== */
  const { pg } = await login('Lan', 1440, 900, '#/mua-hang');
  ok(!(await pg.locator('[data-testid=xl-btn]').count()) && !(await pg.locator('[data-testid=pn-pick]').count()), 'nhân viên ở Mua hàng: không nút Excel, không ô tick');
}
{ /* ===== 390px ===== */
  const { pg, errs } = await login('Chủ', 390, 844);
  await reveal(pg, '#xl-b-dm');
  ok(await pg.locator('#xl-b-dm').isVisible() && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '390: Sản phẩm có nút Excel, không cuộn ngang');
  await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await pg.waitForTimeout(800);
  await reveal(pg, '#xl-b-pn');
  ok(await pg.locator('#xl-b-pn').isVisible() && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '390: Phiếu nhập có nút Excel, không cuộn ngang');
  ok(!errs.length, 'không lỗi JS (390) ' + errs.join(' | '));
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
