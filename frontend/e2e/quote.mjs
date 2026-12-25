/* Báo giá · Đặt hàng trên POS (Phần B đã duyệt): D2 hộp phiếu Alt+Q (Gia hạn / Giao đợt mới / Sửa tại chỗ), E1 ?new=order lập đơn từ giỏ,
   đợt đầu "lấy ngay phần có sẵn" → bill đợt 1, C4 In = đã gửi khách, gửi báo giá hết hạn → nhắc gia hạn, C3 Mở lại giỏ sau khi gửi, Ctrl+Enter lưu. Bản dữ liệu giả.
   Chạy: VITE_MOCK=1 npx vite build && vite preview --port 4173 & node e2e/quote.mjs */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();

for (const [W, H] of [[1440, 900]]) {
  console.log('--', W);
  const pg = await br.newPage({ viewport: { width: W, height: H } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t), modal = () => pg.locator('[data-modal]').last();
  const toast = () => pg.locator('[role=status], [data-testid=toast-err]').innerText();
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* D2: hộp phiếu Alt+Q ngay trên POS — gia hạn tại chỗ, không chuyển trang */
  await kb.press('Alt+q'); await w();
  ok(await pg.getByTestId('pd').isVisible() && await pg.evaluate(() => !location.hash.startsWith('#/bao-gia')), 'Alt+Q: hộp Báo giá · Đơn đặt mở trên POS');
  ok(/^\d+ mở$|^99\+ mở$/.test(await pg.getByTestId('pd-n-quote').innerText()), 'BG-T1: tab hộp Alt+Q chỉ đếm phiếu còn mở');
  await pg.getByTestId('pd-list').getByRole('button', { name: /BG-0007/ }).click(); await w();
  ok(/HẾT HẠN/.test(await pg.getByTestId('pd-detail').innerText()), 'BG-0007 hết hạn: báo tính lại giá khi lập bill');
  await pg.click('#dd-ext'); await w();
  ok(/gia hạn đến/.test(await toast()) && !/HẾT HẠN/.test(await pg.getByTestId('pd-detail').innerText()), 'D2 Gia hạn tại chỗ: hết nhãn hết hạn');
  /* D2: Giao đợt mới từ hộp phiếu → LẬP BILL NGAY (khách lấy tại quầy) → bill đợt nạp ngay trên POS */
  await pg.getByRole('tab', { name: /Đơn đặt/ }).click(); await w();
  await pg.getByTestId('pd-list').getByRole('button', { name: /DH-0003/ }).click(); await w();
  await pg.click('#dd-ship'); await w();
  ok(await pg.locator('#b-now').evaluate((e) => e.classList.contains('pri')), 'B3 khách tới lấy: nút chính LẬP BILL NGAY');
  await pg.click('#b-now'); await w(300);
  ok(!(await pg.locator('[data-modal]').count()) && (await pg.getByTestId('bill-src').innerText()).includes('DH-0003'), 'lập bill ngay: đóng hộp, bill đợt mới ghi nguồn DH-0003');
  await pg.locator('button[aria-label^="Xoá bill"]').last().click(); await w(); const yes = pg.getByRole('button', { name: 'XOÁ BILL', exact: true }); if (await yes.count()) await yes.click(); await w();

  /* E1: trang Báo giá "＋ Lập đơn đặt ở POS" → bill đang lập đơn; lưu với đợt đầu "lấy ngay" → bill đợt 1 */
  await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[aria-label="Danh sách phiếu"]');
  await pg.getByRole('tab', { name: /Đơn đặt/ }).click(); await w(); await pg.click('#new-o'); await pg.waitForSelector('[data-testid=c-mk]');
  ok((await pg.getByTestId('c-mk').innerText()).includes('Đang lập đơn đặt'), '?new=order: bill mới mang nhãn Đang lập đơn đặt');
  await kb.press('F4'); await w(); await kb.type('tung'); await w(); await pg.locator('[data-testid=cust-list] button').first().click(); await w();
  await pg.locator('[data-pid=keo]').click(); await w();
  ok((await pg.locator('#b-conv').innerText()).includes('Lưu đơn đặt'), 'nút trên giỏ đổi thành "Lưu đơn đặt"');
  const nb = await pg.locator('button[aria-label^="Xoá bill"]').count();
  await pg.click('#b-conv'); await w(300);
  ok(await pg.locator('#qe-k-order').getAttribute('aria-checked') === 'true', 'hộp mở sẵn chế độ Đơn đặt');
  await pg.click('#qe-take-yes'); await pg.click('#qe-s-none'); await w();
  await pg.locator('#e-note').focus(); await kb.press('Control+Enter'); await w(400);
  ok(!(await pg.locator('[data-modal]').count()) && /DH-0004 · lần 1/.test(await pg.getByTestId('bill-src').innerText()), 'Ctrl+Enter lưu DH-0004, đợt 1 "lấy ngay" → bill đợt 1 nạp sẵn');
  ok(await pg.locator('button[aria-label^="Xoá bill"]').count() === nb, 'lỗi 2026-10-31: giỏ vừa lưu thành đơn được dọn, không nạp lại cạnh bill đợt 1');
  await pg.locator('button[aria-label^="Xoá bill"]').last().click(); await w(); if (await yes.count()) await yes.click(); await w();

  /* C4: In = đã gửi khách; gửi báo giá hết hạn → nhắc gia hạn trước */
  await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[aria-label="Danh sách phiếu"]');
  await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: 'BG-0003' }).click(); await w();
  await pg.getByTestId('q-more').click(); await pg.click('#q-print'); await w();
  ok(await pg.getByTestId('call').isVisible(), 'hộp In có Hẹn gọi lại (C4)');
  await modal().getByRole('button', { name: /^IN / }).click(); await w(300);
  ok(/Đã gửi khách · In/.test(await pg.getByTestId('q-fu').innerText()) && /Đã gửi lệnh in BG-0003/.test(await toast()), 'C4 In = đã gửi khách, ghi Theo dõi');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'không cuộn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}

/* màn hẹp: hộp phiếu Alt+Q, hộp Chép Zalo không tràn ngang */
const ph = await br.newPage({ viewport: { width: 390, height: 844 } });
await ph.goto(URL + '?fresh'); await ph.waitForSelector('[data-pid]');
await ph.keyboard.press('Alt+q'); await ph.waitForTimeout(200);
ok(await ph.getByTestId('pd').isVisible() && await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '390: hộp phiếu Alt+Q không cuộn ngang');
await ph.close();

/* gửi báo giá đã hết hạn: cảnh báo + nút Gia hạn rồi gửi (C4) */
const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
await pg.goto(URL + '?fresh#/bao-gia'); await pg.waitForSelector('[aria-label="Danh sách phiếu"]');
await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: 'BG-0007' }).click(); await pg.waitForTimeout(150);
await pg.click('#q-zalo'); await pg.waitForTimeout(150);
ok(await pg.getByTestId('send-exp').isVisible(), 'chép Zalo báo giá hết hạn: cảnh báo gửi giá cũ');
await pg.click('#send-ext'); await pg.waitForTimeout(200);
ok(!(await pg.getByTestId('send-exp').count()) && /Hiệu lực đến/.test(await pg.getByTestId('zalo').inputValue()), 'Gia hạn rồi gửi: hết cảnh báo, chữ Zalo có hạn mới');
await br.close();
console.log(fail ? fail + ' FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
