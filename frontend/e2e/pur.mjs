/* PUR Mua hàng · Nhập hàng (popup trên POS + trang #/mua-hang) · PRT-11..13 mẫu in 3 khổ (#/mau-in) */
import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
import { tmpdir } from 'os';

const URL = process.env.POS_URL || 'http://localhost:4173/';
const SHOT = tmpdir() + '/spos-shots/';
mkdirSync(SHOT, { recursive: true });
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  console.log('--', W);
  const pg = await br.newPage({ viewport: { width: W, height: H } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 100) => pg.waitForTimeout(t), act = () => pg.evaluate(() => document.activeElement?.id);
  const modal = () => pg.locator('[data-modal]').last();
  /* < 1024px: đang xem chi tiết thì danh sách ẩn, bấm "Danh sách" để quay lại */
  const row = async (t) => { if (await pg.locator('[aria-label="Danh sách"]').isHidden()) await pg.getByRole('button', { name: 'Danh sách', exact: true }).click(); await pg.locator('[aria-label="Danh sách"] button[aria-current]', { hasText: t }).click(); await w(); };
  await pg.goto(URL); await pg.waitForSelector('[data-pid]');

  /* 1. POS: Alt+N mở hộp Nhập hàng ngay trên POS, luồng bàn phím */
  await kb.press('Alt+n'); await w();
  ok((await act()) === 'pn-sup' && (await pg.evaluate(() => location.hash)) !== '#/mua-hang', 'POS: Alt+N mở hộp Nhập hàng tại POS, con trỏ ở ô NCC');
  const box0 = await modal().boundingBox();
  await kb.type('binh minh'); await kb.press('Enter'); await w();
  ok((await act()) === 'pn-f' && (await pg.locator('[data-testid=pn-sup-on]').textContent()).includes('Bình Minh'), 'Enter chọn NCC, nhảy sang ô thêm hàng');
  await kb.type('ong 21 1.8'); await kb.press('Enter');
  ok((await act()) === 'pn-q-0', 'Enter thêm hàng (đơn vị mua mặc định thùng), con trỏ ở SL');
  await kb.type('2'); await kb.press('Enter');
  ok((await act()) === 'pn-p-0', 'Enter ở SL → ô giá (giá lần trước điền sẵn)');
  await kb.type('1900000'); await kb.press('Enter');
  ok((await act()) === 'pn-f', 'Enter ở giá → về ô tìm');
  await kb.type('co-pvc21'); await kb.press('Enter'); await kb.type('500'); await kb.press('Enter'); await kb.type('2400'); await kb.press('Enter'); await w();
  ok((await pg.locator('#pn-q-1').inputValue()) === '500' && (await pg.locator('#pn-p-1').inputValue()) === '2.400', 'gõ nhanh liền sau Enter không lọt ký tự (tìm theo mã SP)');
  await pg.fill('#pn-d-0', '5'); await pg.locator('#pn-d-0').press('Tab'); await w();
  ok((await pg.locator('#pn-n-0').inputValue()) === '1.805.000' && (await pg.locator('[data-testid=pn-amt-0]').textContent()) === '3.610.000', 'CK dòng 5% → giá sau CK 1.805.000, thành tiền 3.610.000');
  await pg.fill('#pn-n-1', '2280'); await pg.locator('#pn-n-1').press('Tab'); await w();
  ok((await pg.locator('#pn-d-1').inputValue()) === '5', 'gõ giá sau CK 2.280 → CK dòng tự tính 5%');
  await pg.getByRole('button', { name: 'Đổi kiểu CK tổng đơn' }).click();
  await pg.fill('#pn-od', '10000'); await pg.locator('#pn-od').press('Tab'); await pg.fill('#pn-fee', '60000'); await pg.locator('#pn-fee').press('Tab'); await w();
  ok((await pg.locator('[data-testid=pn-payable]').textContent()) === '4.740.000đ', 'tiền hàng 4.750.000 − CK tổng 10.000 = phải trả 4.740.000 (phí xe ngoài không cộng)');
  await pg.getByRole('button', { name: 'Đổi kiểu CK tổng đơn' }).click(); await w();
  const odp = await pg.locator('#pn-od').inputValue();
  await pg.getByRole('button', { name: 'Đổi kiểu CK tổng đơn' }).click(); await w();
  ok(odp === '0,2105' && (await pg.locator('#pn-od').inputValue()) === '10.000' && (await pg.locator('[data-testid=pn-payable]').textContent()) === '4.740.000đ', 'PUR-20: đổi đ → % (0,2105%) → đ vẫn 10.000, không mất CK tổng');
  const cost = await pg.locator('[data-testid=pn-cost-1]').textContent();
  ok(cost.includes('BQ · gợi ý') && cost.includes('2.000 → 2.152') && cost.includes('+7,6%'), 'cột Vốn cũ → mới: co nối theo cách tính ở Hàng hoá (cửa hàng = bình quân), hiện % lệch (PUR-15)');
  await pg.screenshot({ path: SHOT + `pur-${W}-edit.png` });
  await kb.press('Control+Enter'); await w(200);
  const box1 = await modal().boundingBox();
  ok(await pg.locator('[data-testid=pn-done]').isVisible(), 'Ctrl+Enter nhập kho → cùng hộp thoại sang bước kết quả');
  ok(Math.abs(box0.width - box1.width) < 2 && Math.abs(box0.height - box1.height) < 2, 'UI-07: khung không đổi kích thước giữa 2 bước');
  ok((await pg.locator('[data-testid=pn-sug]').textContent()).includes('Co nối') && !(await pg.locator('[data-testid=pn-sug]').textContent()).includes('Ống'), 'gợi ý giá bán cho hàng vốn lệch > 5% (co nối), không gợi ý ống');
  await pg.screenshot({ path: SHOT + `pur-${W}-done.png` });
  await pg.getByRole('button', { name: 'In phiếu nhập' }).click(); await w();
  const sizes = {};
  for (const s of ['K80', 'A5', 'A4']) { await pg.getByRole('radio', { name: new RegExp('^' + s) }).click(); await w(60); sizes[s] = await pg.locator('.prt').evaluate((e) => [e.offsetWidth, e.scrollWidth]); }
  ok(sizes.K80[0] === 280 && sizes.A5[0] === 560 && sizes.A4[0] === 794 && sizes.K80[1] <= 280, 'in phiếu nhập: đủ K80/A5/A4 đúng bề rộng, K80 không tràn');
  await pg.getByRole('radio', { name: /^K80/ }).click(); await w(60);
  ok((await pg.locator('.prt .r2').count()) === 2, 'K80: mỗi món 2 dòng');
  await kb.press('Escape'); await w();
  await pg.selectOption('[data-testid=sg-step]', '100'); await pg.selectOption('[data-testid=sg-up]', 'near'); await w(); /* MH-8: làm tròn 100 gần nhất */
  await pg.getByRole('button', { name: /^Áp Co nối/ }).click(); await pg.getByTestId('sg-ok').click(); await w();
  ok((await pg.locator('[data-pid=co]').textContent()).includes('3.200đ'), 'áp giá: ô co nối trên lưới đổi giá bán theo biên lãi cũ');
  /* U2: ô hàng nhiều loại ghi "N loại · n sắp hết" → kiểm tồn đúng loại Ø21/1.8 ở hộp thông tin (48 + 2 thùng × 60 = 168) */
  await pg.locator('[data-pid=ong]').click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w();
  await pg.locator('[data-testid=if-list] [role=option]', { hasText: 'Ø21/1.8' }).click(); await w();
  ok((await pg.locator('#if-s').inputValue()) === '168', 'cộng kho theo đơn vị gốc (2 thùng = 120 cây) thấy ngay ở hộp thông tin hàng');
  await kb.press('Escape'); await w();

  /* 2. trang Mua hàng: phiếu mới đứng đầu, nợ NCC; nhân viên chỉ kiểm đếm */
  await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(200);
  ok((await pg.locator('[aria-label="Danh sách"] button[aria-current]').first().textContent()).includes('PN-0013'), 'trang Mua hàng: PN-0013 đứng đầu, Đã nhập');
  await pg.click('button[aria-label="Mở menu chức năng"]'); await pg.selectOption('aside[aria-label="Menu chức năng"] select', 'nv'); await kb.press('Escape'); await w();
  ok(!(await pg.locator('[role=tablist]').textContent()).includes('Nhà cung cấp'), 'nhân viên không thấy tab Nhà cung cấp (công nợ NCC)');
  await kb.press('n'); await w();
  await kb.type('inox'); await kb.press('Enter'); await kb.type('oc vit'); await kb.press('Enter'); await kb.type('3'); await kb.press('Enter'); await w();
  ok(!(await pg.locator('[data-testid=pn-table]').textContent()).includes('Đơn giá NCC') && !(await pg.locator('[data-testid=pn-tot]').count()) && (await act()) === 'pn-f', 'nhân viên: không có cột giá, Enter ở SL về ô tìm');
  await kb.press('Control+Enter'); await w();
  await pg.getByRole('button', { name: 'Danh sách', exact: true }).isVisible() && await pg.getByRole('button', { name: 'Danh sách', exact: true }).click().catch(() => {});
  ok((await pg.locator('[aria-label="Danh sách"] button[aria-current]').first().textContent()).includes('Chờ nhập giá'), 'nhân viên gửi → phiếu "Chờ nhập giá"');
  await pg.click('button[aria-label="Mở menu chức năng"]'); await pg.selectOption('aside[aria-label="Menu chức năng"] select', 'chu'); await kb.press('Escape'); await w();

  /* 3. Chủ nhập giá phiếu chờ; nhận hàng từ đơn mua (nhận thiếu, giữ cho đơn khách) */
  await row('PN-0012'); await w();
  await pg.getByRole('button', { name: /NHẬP GIÁ & XÁC NHẬN/ }).click(); await w();
  ok(Number((await pg.locator('#pn-p-0').inputValue()).replace(/\D/g, '')) > 0, 'mở phiếu chờ giá: giá lần trước điền sẵn');
  await pg.locator('[data-testid=pn-ok]').click(); await w(); await kb.press('Escape'); await w();
  ok((await pg.locator('[data-testid=pur-detail]').textContent()).includes('Đã nhập'), 'phiếu chờ giá → Đã nhập');
  await pg.getByRole('tab', { name: /Đơn mua NCC/ }).click(); await row('DM-0004'); await w();
  await pg.getByRole('button', { name: /NHẬN HÀNG/ }).click(); await w();
  ok((await modal().textContent()).includes('giữ cho DH-0002'), 'nhận từ DM-0004: nhãn giữ cho đơn khách DH-0002 đang thiếu');
  await pg.fill('#pn-q-0', '6'); await pg.locator('#pn-q-0').press('Tab'); await w();
  ok((await modal().textContent()).includes('giữ đơn mua chờ đợt sau'), 'nhận thiếu: chọn giữ/đóng đơn mua');
  await pg.locator('[data-testid=pn-ok]').click(); await w();
  ok((await pg.locator('[data-testid=pn-done]').textContent()).includes('cho DH-0002'), 'kết quả báo giữ hàng cho DH-0002');
  await kb.press('Escape'); await w();
  await pg.getByRole('tab', { name: /Đơn mua NCC/ }).click(); await row('DM-0004'); await w();
  ok((await pg.locator('[data-testid=pur-detail]').textContent()).includes('Nhận một phần'), 'DM-0004 → Nhận một phần');

  /* 4. trả nợ NCC + trả hàng NCC */
  /* Lát C: tab Nhà cung cấp (2 cột, thẻ tóm tắt) */
  await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w(); if (await pg.locator('[data-sid=s1]').isHidden()) await pg.getByRole('button', { name: 'Danh sách', exact: true }).click(); await pg.click('[data-sid=s1]'); await w();
  const d0 = Number((await pg.locator('[data-testid=sup-debt]').textContent()).replace(/\D/g, ''));
  await pg.click('[data-testid=sup-sum] button:has-text("Trả nợ")'); await w(); await pg.fill('#pay-a', '1000000'); await pg.locator('#pay-a').press('Tab');
  await pg.getByRole('button', { name: /XÁC NHẬN ĐÃ TRẢ/ }).click(); await w();
  ok((await modal().textContent()).includes('PHIẾU CHI'), 'trả nợ → mở in phiếu chi');
  await kb.press('Escape'); await w();
  ok(Number((await pg.locator('[data-testid=sup-debt]').textContent()).replace(/\D/g, '')) === d0 - 1000000, 'nợ NCC giảm đúng 1.000.000');
  await pg.getByRole('tab', { name: /Phiếu nhập/ }).first().click(); await row('PN-0010'); await w();
  await pg.getByTestId('pn-more').click(); await pg.waitForTimeout(250); await pg.getByTestId('pn-ret').click(); await w();
  await pg.getByLabel('SL trả Co nối PVC Ø21').fill('3'); await pg.getByLabel('SL trả Co nối PVC Ø21').press('Tab');
  await pg.getByRole('button', { name: 'LẬP PHIẾU TRẢ NCC' }).click(); await w();
  ok(/Theo phiếu nhậpPN-0010/.test(await pg.locator('[data-testid=pur-detail]').textContent()) && /Hoàn tất/.test(await pg.getByTestId('tn-st').first().textContent()), 'lập phiếu trả NCC từ PN-0010 (trừ nợ theo giá nhập thực) · MH-2: trả ngay = Hoàn tất');

  /* 5. nháp giữ lại khi đóng nhầm (DRF-04: mở lại thì hỏi, Enter = tiếp tục nháp mới nhất) */
  await kb.press('n'); await w(); await kb.type('kova'); await kb.press('Enter'); await kb.type('son'); await kb.press('Enter'); await w(); await kb.press('Escape'); await w();
  await kb.press('n'); await w(); await kb.press('Enter'); await w();
  ok((await pg.locator('[data-testid=pn-sup-on]').textContent()).includes('Kova') && (await pg.locator('#pn-q-0').count()) === 1, 'đóng nhầm: mở lại khôi phục phiếu nháp');
  await kb.press('Escape'); await w();

  /* 6. mẫu in: đủ 3 khổ, không tràn; khổ mặc định + khối áp chung lưu lại */
  await pg.evaluate(() => { location.hash = '#/mau-in'; }); await w(200);
  const n = await pg.locator('nav[aria-label="Danh sách mẫu in"] button:not([data-t=shop]):not([data-t=prn]):not([data-t=svc])').count(); /* trừ 3 mục Thiết lập chung (DV-4: + Dịch vụ) (không có xem trước 3 khổ) */
  let bad = [];
  for (let i = 0; i < n; i++) {
    await pg.locator('nav[aria-label="Danh sách mẫu in"] button:not([data-t=shop]):not([data-t=prn]):not([data-t=svc])').nth(i).click();
    const r = await pg.locator('[data-testid=previews] .prt').evaluateAll((es) => es.map((e) => e.scrollWidth <= e.offsetWidth + 1));
    if (r.length !== 3 || r.includes(false)) bad.push(i);
  }
  ok(n >= 28 && !bad.length, `mẫu in: ${n} mẫu × 3 khổ, không mẫu nào tràn ngang ${bad.join(',')}`);
  await pg.locator('nav[aria-label="Danh sách mẫu in"] button', { hasText: /^Báo giá/ }).click(); await w();
  await pg.getByRole('radio', { name: 'A5' }).click(); await w();
  ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('spos.prt.v1'))['Báo giá'].def)) === 'A5', 'đổi khổ mặc định lưu lại (PRT-12)');
  await pg.locator('label', { hasText: 'Thông số / tên phụ' }).locator('input').uncheck(); await w();
  ok((await pg.locator('[data-testid=previews] .prt .sb').count()) === 0, 'tắt khối áp chung cả 3 khổ (PRT-13)');
  await pg.screenshot({ path: SHOT + `pur-${W}-mau-in.png` });
  ok(errs.length === 0, 'không lỗi runtime ' + errs.join(' | '));
  await pg.evaluate(() => localStorage.removeItem('spos.prt.v1'));
  await pg.close();
}
await br.close();
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
