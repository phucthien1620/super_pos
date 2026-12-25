/* Thanh toán · QR + Bớt lẻ + In soạn (DUYỆT WIREFRAME POS · Thanh toán · QR + Bớt lẻ + In soạn, "đồng ý T-1…T-7"), dữ liệu giả, 1440 · 1024 · 390:
   tự bớt số lẻ dưới 1.000đ mọi hình thức (giỏ = hộp thanh toán) · Bớt nhanh ở giỏ + CẦN THU (Alt+B) điền vào Giảm giá
   · cuối giỏ Giao · In soạn · In tạm · ⋯ Thêm (Giữ bill, Lưu báo giá) · In soạn (Alt+Shift+P) + chip + phiếu bổ sung · In tạm (Alt+P) đếm lần
   · hộp thanh toán 2 tab (Alt+I), tóm tắt in ở chân · chuyển khoản: mã VietQR thật (số tiền, BIN, nội dung) + In QR (Alt+Q)
   · Mẫu in › Thông tin cửa hàng: tài khoản (kiểm STK) + Tự bớt số lẻ; chưa có tài khoản → POS báo, không QR. Máy chủ tự kiểm: pay3-real.mjs.
   Chạy: npm run build:mock && npx vite preview --port 4173 & node e2e/pay3.mjs */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [1024, 768], [390, 844]]) {
  const phone = W < 640, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const ctx = await br.newContext({ viewport: { width: W, height: H }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const modal = () => pg.locator('[data-modal]').last();
  const cartOpen = async () => { if (phone && !(await pg.locator('#cart-lines').isVisible())) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const disc = async (v) => { await cartOpen(); const d = pg.getByLabel('Giảm giá', { exact: true }); await d.fill(String(v)); await d.press('Enter'); await w(); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  for (let i = 0; i < 2; i++) await pg.locator('[role=button][aria-label="Keo dán ống PVC"]').click();
  await disc(400); /* 48.000 − 400 = 47.600 → tự bớt còn 47.000 */

  /* ---- tự bớt lẻ + bớt nhanh ở giỏ ---- */
  ok((await txt('[data-testid=grand]')) === '47.000đ' && /Tự bớt lẻ\s*-600/.test(await txt('[data-testid=t-bot]')), 'giỏ: 47.600 → CẦN THU 47.000đ, dòng "Tự bớt lẻ -600"');
  await pg.click('[data-testid=c-disc]'); await w(); /* GIO-1 */
  ok((await pg.locator('[data-testid=c-bot] [data-bot]').allTextContents()).join('|') === '→ 45.000|→ 40.000', 'giỏ: Bớt nhanh → 45.000 · → 40.000');
  await pg.locator('[data-testid=c-bot] [data-bot="45000"]').click(); await w();
  ok((await txt('[data-testid=grand]')) === '45.000đ' && (await pg.getByLabel('Giảm giá', { exact: true }).inputValue()) === '3.000', 'bấm → 45.000: ô Giảm giá điền 3.000, CẦN THU 45.000đ');
  await disc(400);

  /* ---- cuối giỏ ---- */
  ok((await pg.getByTestId('acts4').locator(':scope > button:not([data-testid=b-pay]) span, :scope > div > button span').allTextContents()).join(' · ') === 'Giao · In ▾ · Thêm', 'PSX-1: cuối giỏ: Giao · In ▾ · Lưu / Giữ ▾');
  await pg.getByTestId('b-more').click(); await w();
  ok(await pg.getByTestId('b-hold').isVisible() && await pg.getByTestId('b-conv').isVisible(), '⋯ Thêm: Giữ bill (F7 · Ctrl+S) + Lưu báo giá');
  await kb.press('Escape'); await w();

  /* ---- In soạn ---- */
  await pg.getByTestId('b-print').click(); await w(200); await pg.getByTestId('b-pick').click(); await w(300); /* PSX-1: In ▾ */
  const slip = await txt('[data-testid=pick-slip]');
  ok(/PHIẾU SOẠN HÀNG/.test(slip) && /2 lon/.test(slip) && !/24\.000/.test(slip), 'In soạn: phiếu không giá, có SL: ' + slip.slice(0, 80));
  await kb.press('Control+Enter'); await w(300);
  await cartOpen();
  ok(/Đã in soạn \d{2}:\d{2}/.test(await txt('[data-testid=c-pick]')), 'in xong: chip "Đã in soạn HH:MM"');
  await pg.locator('[data-testid=line]').first().getByLabel('Tăng').click(); await w();
  ok(/Đã đổi sau khi in soạn/.test(await txt('[data-testid=c-pick]')), 'tăng SL sau khi in: chip "Đã đổi sau khi in soạn · in bổ sung"');
  await pg.getByTestId('c-pick').click(); await w(300);
  const s2 = await txt('[data-testid=pick-slip]');
  ok(/BỔ SUNG/.test(s2) && /ĐỔI SL/.test(s2) && /3 lon/.test(s2), 'bấm chip → phiếu BỔ SUNG chỉ phần đổi (± ĐỔI SL · 3 lon)');
  await kb.press('Control+Enter'); await w(300);
  await cartOpen();
  ok(!/Đã đổi/.test(await txt('[data-testid=c-pick]')), 'in bổ sung → chip về "Đã in soạn"');
  /* ---- In tạm ---- */
  await pg.locator('#q').focus(); await kb.press('Alt+p'); await w(300);
  ok(/TẠM TÍNH – CHƯA THANH TOÁN/.test(await txt('[data-testid=tmp-slip]')) && /CẦN THU\s*71\.000/.test(await txt('[data-testid=tmp-slip]')), 'Alt+P In tạm: "TẠM TÍNH – CHƯA THANH TOÁN", CẦN THU đã bớt lẻ 71.000');
  await kb.press('Control+Enter'); await w(300);
  await cartOpen();
  ok(/Đã in tạm 1 lần/.test(await txt('[data-testid=c-tmp]')), 'in tạm xong: chip "Đã in tạm 1 lần"');

  /* ---- hộp thanh toán ---- */
  await pg.locator('#q').focus(); await kb.press('F9'); await w(300);
  ok((await txt('[data-testid=pay-need]')) === '71.000đ' && /tự bớt lẻ -600/.test(await txt('[data-modal]')), 'CẦN THU 71.000đ (72.000 − 400 → bớt lẻ −600)');
  ok(await pg.getByRole('tab', { name: /Thanh toán/ }).getAttribute('aria-selected') === 'true' && await pg.getByTestId('pay-print').isVisible() && !(await pg.getByLabel('Kiểu làm tròn').count()), '2 tab, tóm tắt in ở chân, không còn ô làm tròn');
  await kb.press('Alt+i'); await w();
  ok(await pg.getByTestId('pay-prt').isVisible() && !(await pg.getByTestId('pay-tab').isVisible()) && await pg.getByTestId('pay-print').isVisible(), 'Alt+I → tab In bill (đủ tuỳ chọn), tóm tắt vẫn thấy');
  ok(/giỏ không đổi nên bỏ tick/.test(await txt('[data-testid=pay-pickd]')) || !(await pg.getByTestId('pay-pickd').count()), 'tab In: đã in soạn + giỏ không đổi → ghi chú bỏ tick Phiếu soạn');
  await kb.press('Alt+i'); await w();
  await kb.press('Alt+2'); await w(300);
  const qr = await pg.getByTestId('pay-qrimg').getAttribute('data-qr');
  ok(await pg.locator('[data-testid=pay-qrimg] svg').isVisible() && (await txt('[data-testid=pay-qr]')) === '71.000đ' && qr.includes('970436') && qr.includes('540571000') && qr.includes('HD B'), 'chuyển khoản: mã VietQR thật (BIN 970436, 54 = 71000, nội dung HD B…) + số tiền đã bớt lẻ');
  await kb.press('Alt+b'); await w(300);
  ok((await txt('[data-testid=pay-need]')) === '70.000đ' && (await txt('[data-testid=pay-qr]')) === '70.000đ' && (await pg.getByTestId('pay-qrimg').getAttribute('data-qr')).includes('540570000'), 'Alt+B Bớt nhanh → 70.000: CẦN THU + QR đổi theo');
  await kb.press('Alt+q'); await w(300);
  ok(/Đã gửi lệnh in Phiếu QR/.test(await toast()), 'Alt+Q: in phiếu QR K80');
  await kb.press('Enter'); await w(500);
  ok(await pg.getByTestId('receipt').isVisible().catch(() => false) || /Hoàn tất|HOÁ ĐƠN/.test(await txt('[data-modal]')), 'Enter → hoàn tất');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }

  /* ---- Mẫu in › Thông tin cửa hàng (một lần ở 1440) ---- */
  if (W === 1440) {
    await ev(() => { location.hash = '#/mau-in'; }); await w(500);
    await pg.locator('[data-t=shop]').click(); await w();
    ok(await pg.locator('[data-bk]').count() === 1 && await pg.locator('#s-bot').inputValue() === '1000', 'Thông tin cửa hàng: 1 tài khoản mẫu + Tự bớt số lẻ dưới 1.000đ');
    await pg.fill('#s-name', 'Ngũ kim Minh Phát'); await pg.click('#bk-add'); await w(); await pg.fill('#bk-no-1', '12ab'); await pg.fill('#bk-nm-1', 'tran thi lan'); await pg.click('#shop-save'); await w();
    ok(/Số tài khoản 2: 6–19 chữ \/ số/.test(await toast()) && await ev(() => document.activeElement.id === 'bk-no-1'), 'STK sai → chặn lưu, con trỏ ở ô STK');
    await pg.fill('#bk-no-1', 'v3sms26012209683122'); await w();
    ok((await pg.inputValue('#bk-no-1')) === 'V3SMS26012209683122' && (await pg.getAttribute('#bk-no-1', 'inputmode')) !== 'numeric', 'STK có chữ (tài khoản ảo loa thanh toán): gõ được chữ, tự viết hoa');
    await pg.fill('#bk-no-1', '1903 5555 0001'); await pg.locator('[aria-label="Ngân hàng 2"]').selectOption('Techcombank'); await w();
    ok((await pg.inputValue('#bk-nm-1')) === 'TRAN THI LAN', 'tên chủ TK tự viết hoa');
    await pg.click('#shop-save'); await w();
    await ev(() => { location.hash = '#/'; }); await w(500);
    await pg.locator('[role=button][aria-label="Keo dán ống PVC"]').click(); await disc(400); await pg.locator('#q').focus(); await kb.press('F9'); await w(300); await kb.press('Alt+2'); await w(300);
    await pg.getByTestId('pay-bank').selectOption('1'); await w();
    ok((await pg.getByTestId('pay-qrimg').getAttribute('data-qr')).includes('970407') && /TRAN THI LAN/.test(await txt('[data-testid=pay-qrbox]')), '2 tài khoản: chọn Techcombank → QR theo BIN 970407 + chủ TK');
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
    await ev(() => { location.hash = '#/mau-in'; }); await w(500); await pg.locator('[data-t=shop]').click(); await w();
    await pg.getByLabel('Bỏ tài khoản 2').click(); await pg.getByLabel('Bỏ tài khoản 1').click(); await pg.locator('#s-bot').selectOption('0'); await pg.click('#shop-save'); await w();
    await ev(() => { location.hash = '#/'; }); await w(500);
    ok((await txt('[data-testid=grand]')) === '23.600đ' && !(await pg.getByTestId('t-bot').count()), '"Không bớt": CẦN THU giữ số lẻ 23.600đ');
    await pg.locator('#q').focus(); await kb.press('F9'); await w(300); await kb.press('Alt+2'); await w(300);
    ok(/Chưa khai tài khoản nhận chuyển khoản/.test(await txt('[data-testid=pay-nobank]')) && !(await pg.getByTestId('pay-qrimg').count()), 'xoá hết tài khoản: POS báo "Chưa khai tài khoản…", không có QR');
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  }
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không cuộn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await ctx.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
