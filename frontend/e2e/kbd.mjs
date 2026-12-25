/* KBD-01..09 bàn phím thống nhất · SCH-02 gõ nhanh SL*tên · PMM-04..06 khách từng mua + bảng hỗ trợ giá · DRF lưu tạm (POS, phiếu nhập)
   · PUR-13 hàng từng mua của NCC · PUR-14 phiếu nhập không NCC. Chạy: npm run build && npx vite preview --port 4173 & node e2e/kbd.mjs */
import { chromium } from 'playwright';
import { reveal, shut } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();

for (const [W, H] of [[1440, 900], [390, 844]]) {
  console.log('--', W);
  const wide = W >= 1024;
  const pg = await br.newPage({ viewport: { width: W, height: H } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 120) => pg.waitForTimeout(t), act = () => pg.evaluate(() => document.activeElement?.id);
  const modal = () => pg.locator('[data-modal]').last();
  const lines = () => pg.locator('[data-testid=line]');
  const noHScroll = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const cart = async (fn) => { if (!wide) await pg.getByRole('button', { name: 'Xem giỏ' }).first().click(); await w(); const r = await fn(); if (!wide) await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); return r; };
  const blur = () => pg.evaluate(() => document.activeElement?.blur());
  const q = async (t) => { await pg.locator('#q').click(); await pg.fill('#q', t); await w(60); };
  await pg.goto(URL); await pg.waitForSelector('[data-pid]');

  /* vai trò mặc định Chủ */
  await pg.click('button[aria-label="Mở menu chức năng"]'); await w(250);
  ok((await pg.locator('aside[aria-label="Menu chức năng"] select').first().inputValue()) === 'chu', 'POS mở lên ở vai trò Chủ');
  await kb.press('Escape'); await w(250); await pg.evaluate(() => { location.hash = '#/cai-dat?m=drf'; }); await w(800); /* MNU-1: hạn nháp ở Cài đặt cửa hàng */
  await pg.selectOption('#set-drf', '60'); await w(); await pg.evaluate(() => { location.hash = '#/'; }); await w(1000);
  ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('spos.draftcfg.v1')).days)) === 60, 'DRF-07: chọn hạn lưu nháp 60 ngày');
  await kb.press('Escape'); await w(250);

  /* SCH-03 */
  await q('keo'); ok((await pg.locator('[data-hl]').getAttribute('aria-label')) === 'Keo dán ống PVC', 'SCH-03: gõ "keo" → ô viền đậm là Keo dán ống PVC'); await q('');
  /* SCH-02 */
  await q('5*keo dan'); await kb.press('Enter'); await w();
  ok((await cart(() => lines().count())) === 1 && (await pg.locator('#q').inputValue()) === '', '5*keo dan + Enter: thêm 5 lon keo, ô tìm trống');
  ok(await pg.getByTestId('undo').isVisible(), 'hiện nút Hoàn tác');
  await pg.locator('#q').focus(); await kb.press('Control+z'); await w();
  ok((await cart(() => lines().count())) === 0, 'Ctrl+Z hoàn tác đúng phần vừa thêm');
  await q('2 bịch*oc m6'); await kb.press('Enter'); await w();
  ok(await cart(async () => (await lines().first().locator('select[aria-label^="Đơn vị"]').inputValue()) === 'bịch' && (await lines().first().locator('[aria-label="Số lượng"]').inputValue()) === '2'), '2 bịch*oc m6: đúng đơn vị bịch, SL 2');
  await q('3*ong 21 1.6'); await kb.press('Enter'); await w();
  ok(await cart(async () => (await lines().count()) === 2 && (await lines().nth(1).textContent()).includes('Bình Minh Ø21/1.6')), '3*ong 21 1.6: hàng ma trận gõ đủ thông số thêm thẳng đúng loại');
  await q('2*ong 27'); await kb.press('Enter'); await w();
  ok((await modal().textContent()).includes('chọn loại'), '2*ong 27: chưa đủ thông số → mở popup chọn loại');
  ok((await pg.locator('#v-f').inputValue()) === '27', 'ô lọc điền sẵn phần thông số đã gõ (27)');
  await modal().getByLabel('SL Ø27/1.6').press('Enter'); await w();
  ok((await modal().getByLabel('SL Ø27/1.6').inputValue()) === '2', 'popup chọn loại: Enter trên dòng trống lấy SL 2 đã gõ sẵn');
  await kb.press('Escape'); await w();
  ok((await pg.locator('#v-f').inputValue()) === '' && (await pg.locator('[data-modal]').count()) === 1, 'Esc lần 1: xoá ô lọc, chưa đóng popup');
  /* người dùng báo 2026-10-28: chỉ Enter ở ô SL mới về ô lọc; con trỏ ở chỗ khác phải bấm chuột */
  const atF = () => pg.evaluate(() => document.activeElement?.id === 'v-f');
  await modal().locator('[data-testid=v-chips] button[aria-pressed=false]').nth(1).click(); await w();
  ok(await atF(), 'popup chọn loại: bấm chip lọc → con trỏ về ô lọc');
  await modal().locator('[data-testid=v-chips] button[aria-pressed=true]').first().click(); await w();
  await modal().locator('table').first().click({ position: { x: 5, y: 5 } }); await w(); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Enter'); await w();
  ok(await atF(), 'bấm chuột vào bảng / vùng trống rồi Enter → về ô lọc');
  await modal().locator('select').first().focus(); await kb.press('/'); await w();
  ok(await atF(), 'đang ở ô xổ đơn vị, gõ "/" → về ô lọc');
  await kb.press('Escape'); await w();
  await q('2,5*day dien'); await kb.press('Enter'); await w();
  ok((await modal().locator('[aria-label="Số mét khách cần"]').inputValue()) === '2,5', '2,5*day: hàng cắt lẻ mở hộp cắt lẻ điền sẵn 2,5 m');
  await kb.press('Escape'); await w();
  await q('keo'); const t0 = await pg.locator('[data-hl]').getAttribute('aria-label'); /* 2 hàng thường (keo dán, băng keo) */
  await kb.press('ArrowDown'); await w(60); const t1 = await pg.locator('[data-hl]').getAttribute('aria-label');
  await kb.press('Enter'); await w();
  ok(t0 !== t1 && (await cart(async () => (await lines().count()) === 3 && (await lines().last().textContent()).includes(t1))), `ô viền đậm + ↓ chọn ô khác (${t0} → ${t1}), Enter thêm ô đang viền`);
  await pg.locator('#q').focus(); await kb.press('Control+z'); await w();
  await q('1000*keo dan'); await kb.press('Enter'); await w();
  const n0 = await cart(() => lines().count());
  await pg.locator('#q').focus(); await kb.press('Enter'); await w();
  ok(n0 === 2 && (await cart(() => lines().count())) === 3, 'SL ≥ 1.000: Enter lần hai mới thêm');

  /* KBD: F1, giữ Alt, Alt+N */
  await blur(); await kb.press('F1'); await w();
  const help = await pg.getByTestId('keys').textContent();
  ok(help.includes('Alt+N') && help.includes('Ctrl+Enter') && help.includes('SL*tên'), 'F1: bảng phím tắt (màn này + dùng chung)');
  await kb.press('Escape'); await w();
  await kb.down('Alt'); ok(await pg.evaluate(() => document.body.classList.contains('kbd-on')), 'giữ Alt: hiện nhãn phím'); await kb.up('Alt');
  await kb.press('Alt+n'); await w();
  ok((await modal().textContent()).includes('Nhập hàng'), 'Alt+N mở hộp Nhập hàng (nút có data-k)');
  await kb.press('Escape'); await w();

  /* PMM-04: khách từng mua */
  await kb.press('F4'); await w(); await pg.fill('[aria-label="Tìm khách"]', '412'); await pg.click('text=Anh Tùng – thợ điện'); await w();
  ok(!(await pg.locator('[data-hist]').count()), 'chọn khách không tự chuyển tab');
  await blur(); await kb.press('Alt+h'); await w();
  ok((await pg.locator('[data-hist]').count()) === 9, 'Alt+H: tab khách từng mua (9 hàng)');
  await pg.locator('[data-hist="keo||lon"]').click(); await w();
  ok((await cart(() => lines().count())) === 3, 'chạm ô hàng từng mua: thêm đúng loại + đơn vị (keo đã có → cộng)');
  ok(!(await pg.locator('[data-hist] [data-testid=hist-sup]').count()), 'KM-1: ô hàng từng mua không còn nút ₫ riêng');
  const h0 = (await pg.locator('[data-hist]').first().getAttribute('aria-label')).split(' ')[0];
  await pg.click('#b-hsup'); await w();
  ok((await modal().locator('[data-testid=pm-mode] [aria-checked=true]').textContent()).includes('Khách từng mua (9)') && (await act()) === 'pm-q-0', 'KM-1: nút "Hỗ trợ giá · Alt+S" đầu tab: mở bảng hỗ trợ giá, con trỏ ở SL dòng đầu');
  ok((await modal().getByTestId('pm-loss').count()) >= 1, 'bảng: cảnh báo giá cũ lỗ (van: vốn nay > giá bán lần trước)');
  const th = await modal().locator('thead').textContent();
  ok(['Hàng · SL', 'Lần trước', 'Vốn', 'Nay', 'Giá chọn · Lãi'].every((x) => th.includes(x)), 'bảng 5 cột cho Chủ (Hỗ trợ giá v2)');
  ok(await noHScroll(), 'bảng hỗ trợ giá không làm trang cuộn ngang');
  await kb.type('2'); await kb.press('Alt+t'); await w();
  const sugV = await pg.locator('[data-modal] tr[aria-selected=true] input[id^=pm-p-]').inputValue();
  await kb.press('Control+Enter'); await w(250);
  ok(!(await pg.locator('[data-modal]').count()) && (await cart(async () => (await lines().last().textContent()).includes(h0) && (await lines().last().locator('[aria-label="Đơn giá"]').inputValue()) === sugV)), `SL 2 + Alt+T giữ tỷ suất (${sugV}) + Ctrl+Enter: thêm vào giỏ đúng giá`);
  await kb.press('Alt+h'); await w();
  ok((await pg.locator('[data-hist]').count()) === 0, 'Alt+H lần nữa: về tab trước');

  /* PMM-05: bảng từ giỏ, Alt+Shift+G mọi dòng = gần nhất */
  if (wide) {
    await kb.press('Alt+s'); await w();
    const md = () => modal().locator('[data-testid=pm-mode] [aria-checked=true]').textContent();
    ok(/Giỏ hiện tại/.test(await md()), 'P6 Alt+S: bảng Hỗ trợ giá, chế độ Giỏ hiện tại');
    await kb.press('Alt+h'); await w();
    ok(/Khách từng mua/.test(await md()), 'P6 Alt+H trong bảng: cùng bảng, đổi sang Khách từng mua (một bảng, không trùng phím)');
    await kb.press('Alt+c'); await w();
    ok(/Giỏ hiện tại/.test(await md()), 'P6 Alt+C: về chế độ các dòng giỏ');
    await kb.press('Alt+Shift+g'); await w(); await kb.press('Control+Enter'); await w(250);
    const ong = lines().filter({ hasText: 'Bình Minh' }).first().locator('[aria-label="Đơn giá"]'); /* KM-1: dòng thêm từ bảng Hỗ trợ giá giờ là dòng đầu tab (cũng là ống) */
    ok((await ong.inputValue()) === '35.000', 'Alt+Shift+G + Ctrl+Enter: mọi dòng về giá lần trước của khách (ống 35.000)');
    await pg.locator('[role=button][aria-label="Ống PVC Bình Minh"]').click({ button: 'right' }); await pg.getByRole('menuitem', { name: 'Thương lượng giá' }).click(); await w();
    const neg = await modal().textContent();
    ok(neg.includes('Gần nhất KH') && neg.includes('Giữ tỷ suất'), 'thương lượng giá có mốc Gần nhất KH + Giữ tỷ suất');
    await kb.press('Escape'); await w();
  }

  /* DRF-08: tải lại vẫn còn bill; giá đổi thì báo chênh */
  const nB = await pg.locator('[aria-label="Các bill đang mở"] [role=tab]').count();
  await pg.evaluate(() => { const a = JSON.parse(localStorage.getItem('spos.drafts.v1')); const d = a.find((x) => x.id === 'pos-bills'); d.data.bills[0].lines.find((l) => l.override == null).auto -= 500; localStorage.setItem('spos.drafts.v1', JSON.stringify(a)); });
  await pg.reload(); await pg.waitForSelector('[data-pid]'); await w();
  ok((await pg.getByTestId('drf').textContent()).includes('Giá đã thay đổi'), 'tải lại: mở lại bill đang dở, báo giá đổi từ lúc lưu');
  await kb.press('Enter'); await w();
  ok((await cart(() => lines().count())) === 4, 'bill còn đủ 4 dòng sau tải lại');
  await blur(); await kb.press('Control+s'); await w();
  ok((await pg.locator('[aria-label="Các bill đang mở"] [role=tab]').count()) === nB + 1, 'Ctrl+S ở POS = giữ bill');

  /* vai trò nhân viên: bảng ẩn cột vốn */
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  ok(!(await pg.getByTestId('drf').count()), '?fresh: mở POS trống');
  await pg.click('button[aria-label="Mở menu chức năng"]'); await w(250); await pg.selectOption('aside[aria-label="Menu chức năng"] select', 'nv'); await kb.press('Escape'); await w(250);
  await kb.press('F4'); await w(); await pg.fill('[aria-label="Tìm khách"]', '412'); await pg.click('text=Anh Tùng – thợ điện'); await w();
  await blur(); await kb.press('Alt+h'); await w(); await pg.click('#b-hsup'); await w();
  ok(await pg.getByTestId('pm-role').isVisible() && !(await modal().locator('thead').textContent()).includes('Gợi ý'), 'nhân viên: bảng ẩn vốn/gợi ý, có hướng dẫn chọn vai trò');
  await kb.press('Escape'); await w();
  await pg.click('button[aria-label="Mở menu chức năng"]'); await w(250); await pg.selectOption('aside[aria-label="Menu chức năng"] select', 'chu'); await kb.press('Escape'); await w(250);

  /* PUR-14: phiếu nhập không NCC */
  await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(250);
  await blur(); await kb.press('n'); await w();
  ok((await act()) === 'pn-sup', 'N mở hộp nhập (chưa có nháp: vào thẳng phiếu mới)');
  await kb.press('Enter'); await w();
  ok(await pg.getByTestId('pn-nosup').isVisible() && (await act()) === 'pn-place', 'để trống NCC + Enter: mua lẻ, con trỏ ở Nơi mua');
  await pg.getByRole('button', { name: 'Chọn NCC' }).click(); await w(); await kb.press('Alt+m'); await w();
  ok(await pg.getByTestId('pn-nosup').isVisible() && (await act()) === 'pn-place', 'Alt+M: không chọn NCC · mua lẻ');
  const pl = await pg.locator('#pn-place').boundingBox();
  ok(pl.width >= 140, `ô Nơi mua đủ rộng (${Math.round(pl.width)}px)`);
  await kb.type('Chợ Kim Biên'); await kb.press('Enter'); await w();
  ok((await act()) === 'pn-f' && (await pg.locator('#pn-place').inputValue()) === 'Chợ Kim Biên', 'gõ có dấu không nhảy con trỏ, Enter sang ô thêm hàng');
  await kb.type('2*keo'); await kb.press('Enter'); await w();
  ok((await act()) === 'pn-p-0' && (await pg.locator('#pn-q-0').inputValue()) === '2', '2*keo: thêm SL 2, nhảy vào ô giá');
  await kb.type('20000'); await kb.press('Enter'); await w();
  ok((await modal().textContent()).includes('PHẢI TRẢ (mua lẻ)') && (await pg.getByTestId('pn-pay-fixed').textContent()).startsWith('40.000') && !(await modal().getByRole('button', { name: 'Trả đủ' }).count()), 'mua lẻ: trả đủ ngay 40.000, không có ghi nợ');
  await kb.press('Control+Enter'); await w(250);
  ok((await pg.getByTestId('pn-done').textContent()).includes('Mua lẻ · Chợ Kim Biên'), 'nhập kho phiếu mua lẻ');
  await kb.press('Escape'); await w();
  const det = await pg.getByTestId('pur-detail').textContent();
  ok(det.includes('không chọn NCC') && det.includes('PHẢI TRẢ (mua lẻ)'), 'chi tiết phiếu: Mua lẻ / không NCC');
  await pg.getByTestId('assign').locator('select').selectOption('s4'); await pg.getByRole('button', { name: 'Gán NCC cho phiếu' }).click(); await w();
  ok((await pg.getByTestId('pur-detail').textContent()).includes('Tiền Phong') && !(await pg.getByTestId('assign').count()), 'gán NCC sau: phiếu thành của Tiền Phong');

  /* PUR-13 + DRF phiếu nhập */
  await blur(); await kb.press('n'); await w(); await kb.type('binh minh'); await kb.press('Enter'); await w();
  await kb.press('Alt+t'); await w(); await pg.getByTestId('pn-bought').locator('button', { hasText: 'Tất cả' }).click(); await w();
  ok((await pg.getByTestId('pn-bought').textContent()).includes('Từng mua của Bình Minh'), 'chọn NCC → Alt+T mở hàng từng mua của NCC (PUR-16)');
  await pg.getByTestId('pn-bought').locator('label', { hasText: 'Co nối' }).locator('input').check();
  await pg.getByTestId('pn-bought').locator('label', { hasText: 'Ø11' }).locator('input').check();
  await pg.click('#pn-addpick'); await w();
  ok((await pg.locator('[id^=pn-q-]').count()) === 2 && (await act()) === 'pn-f', 'tích 2 dòng → thêm một lượt, về ô tìm');
  ok((await pg.getByTestId('pn-cheaper').count()) === 1 && (await pg.getByTestId('pn-cheaper').textContent()).includes('Minh Hoà'), 'gợi ý NCC khác rẻ hơn (co nối: Minh Hoà)');
  await kb.type('ong 27'); await w();
  ok((await modal().locator('[role=option]').first().textContent()).includes('từng mua'), 'tìm: hàng từng mua lên đầu, có nhãn');
  await pg.check('#pn-only'); await w();
  ok((await modal().locator('[role=option]').count()) === 1, 'Chỉ hàng của NCC này: lọc còn hàng từng mua');
  await pg.locator('#pn-f').focus(); await kb.press('Escape'); await w(60);
  ok((await pg.locator('[data-modal]').count()) === 1 && !(await pg.locator('#pn-f').inputValue()), 'Esc ở ô tìm: xoá ô, không đóng hộp');
  await kb.press('Control+s'); await w();
  ok(!(await pg.locator('[data-modal]').count()), 'Ctrl+S: lưu tạm và đóng');
  await reveal(pg, '[role=radio]:has-text("Nháp (1)")'); await pg.getByRole('radio', { name: /Nháp \(1\)/ }).click(); await w(); await shut(pg);
  { const t = await pg.getByTestId('pur-detail').textContent(); ok(t.includes('Bình Minh đại lý · 2 dòng'), 'bộ lọc Nháp (1): xem nháp · ' + t.slice(0, 120)); }
  await blur(); await kb.press('n'); await w();
  ok(await pg.getByTestId('pn-pick').isVisible() && (await act()) === 'pn-cont', 'có nháp: hỏi tiếp tục, con trỏ ở Tiếp tục');
  await kb.press('Escape'); await w();
  ok((await act()) === 'pn-sup' && (await pg.locator('[data-modal]').count()) === 1, 'Esc = lập phiếu mới');
  await kb.press('Escape'); await w();
  await kb.press('n'); await w(); await kb.press('Enter'); await w();
  ok((await pg.locator('[data-testid=pn-sup-on]').textContent()).includes('Bình Minh') && (await pg.locator('[id^=pn-q-]').count()) === 2, 'Enter = tiếp tục nháp mới nhất');
  await pg.locator('#pn-f').focus(); await kb.press('Alt+d'); await w();
  ok((await pg.locator('#pn-pay').inputValue()) === (await pg.getByTestId('pn-payable').textContent()).replace('đ', ''), 'Alt+D: trả đủ');
  await kb.press('Control+Enter'); await w(250); await kb.press('Escape'); await w();
  await reveal(pg, '[role=radio]:has-text("Nháp")'); await pg.getByRole('radio', { name: /Nháp/ }).click(); await w();
  ok((await pg.getByRole('radio', { name: /Nháp/ }).textContent()).includes('(0)'), 'nhập kho xong: xoá nháp'); await shut(pg);

  ok(await noHScroll(), 'không cuộn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? fail + ' FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
