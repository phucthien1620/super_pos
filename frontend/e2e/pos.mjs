/* Kiểm màn POS trên Chromium thật. Chạy: npm run build && npx vite preview --port 4173 & node e2e/pos.mjs
   Ảnh chụp lưu ở $TMPDIR/spos-shots/app-*.png */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const URL = process.env.POS_URL || 'http://localhost:4173/';
const shots = join(tmpdir(), 'spos-shots');
mkdirSync(shots, { recursive: true });
let fail = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) fail++; };

const br = await chromium.launch();
const open = async (w, h, scheme = 'light') => {
  const pg = await br.newPage({ viewport: { width: w, height: h }, colorScheme: scheme });
  pg.errs = [];
  pg.on('pageerror', (e) => pg.errs.push(e.message));
  pg.on('console', (m) => m.type() === 'error' && pg.errs.push(m.text()));
  await pg.goto(URL);
  await pg.waitForSelector('[data-pid]');
  return pg;
};
const noHScroll = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const grand = (pg) => pg.locator('[data-testid=grand]').innerText();
const lines = (pg) => pg.locator('[data-testid=line]').count();
const tile = (pg, name) => pg.locator(`[role=button][aria-label="${name}"]`);

/* 1440: luồng chính */
let pg = await open(1440, 900);
const pay9 = async () => { await pg.locator('body').click({ position: { x: 5, y: 600 } }); await pg.keyboard.press('F9'); };
ok(await noHScroll(pg), '1440: không cuộn ngang');
await pg.screenshot({ path: join(shots, 'app-1440-empty.png') });

await tile(pg, 'Keo dán ống PVC').click();
await tile(pg, 'Keo dán ống PVC').click();
ok((await lines(pg)) === 1 && (await grand(pg)) === '48.000đ', 'chạm ô 2 lần: 1 dòng, CẦN THU 48.000đ');
await tile(pg, 'Keo dán ống PVC').locator('button[aria-label="Giảm 1"]').click();
ok((await grand(pg)) === '24.000đ', 'bấm số trên ô: giảm 1');

await pg.fill('#q', 'binh ong');
ok((await pg.locator('[data-pid]').count()) === 1, 'tìm "binh ong" (không dấu, đảo từ): 1 kết quả');
await pg.keyboard.press('Enter');
ok(await pg.locator('[data-modal]').isVisible(), 'Enter mở popup chọn loại ống');
await pg.getByLabel('SL Ø21/1.6').fill('2'); /* VAR-07: popup dạng dòng, gõ SL ngay trên dòng */
await pg.screenshot({ path: join(shots, 'app-1440-variant.png') });
await pg.click('text=THÊM 1 DÒNG VÀO GIỎ');
ok((await lines(pg)) === 2, 'thêm Ø21/1.6 × 2 vào giỏ');
ok((await grand(pg)) === '100.000đ', 'CẦN THU 24.000 + 2 × 38.000 = 100.000đ');

await pg.keyboard.press('F4');
await pg.fill('[aria-label="Tìm khách"]', '412');
await pg.click('text=Anh Tùng – thợ điện');
ok((await pg.locator('button.tag.solid').innerText()) === 'Giá Thợ' && (await grand(pg)) === '95.000đ', 'F4 chọn khách thợ (tìm theo số 412): nhóm giá Thợ');
const payBtn = pg.locator('aside[aria-label="Giỏ hàng"] button.pri.xl');
ok(await payBtn.isDisabled(), 'cảnh báo ghi chú chưa đọc: chặn THANH TOÁN');
await pg.click('[data-testid=ln-read]');
ok(await payBtn.isEnabled(), 'đọc cảnh báo: mở THANH TOÁN');

/* PMM-05: thẻ giá cũ mở bảng hỗ trợ giá ở đúng dòng, không tự áp; Alt+G giá gần nhất, Ctrl+Enter áp */
const ongLine = pg.locator('[data-testid=line]').filter({ hasText: 'Bình Minh' });
await ongLine.locator('button.tag:has-text("35.000")').click();
ok(await pg.getByTestId('pmt').isVisible() && (await pg.getByRole('button', { name: /ÁP GIÁ 0 DÒNG/ }).isDisabled()), 'bấm thẻ giá cũ: mở bảng hỗ trợ giá, không tự áp');
await pg.keyboard.press('Alt+g'); await pg.keyboard.press('Control+Enter');
await pg.waitForTimeout(200); const ongP = await ongLine.locator('[aria-label="Đơn giá"]').inputValue(); ok(ongP === '35.000', 'áp giá cũ 35.000 cho ống (' + ongP + ')');

/* giá dưới sàn: Người nhà sửa thẳng; Nhân viên cần PIN */
const keoPrice = pg.locator('[data-testid=line]').filter({ hasText: 'Keo dán' }).locator('[aria-label="Đơn giá"]');
await keoPrice.fill('15000');
await keoPrice.press('Enter');
ok(await payBtn.isEnabled(), 'Người nhà sửa giá dưới sàn: tự duyệt');
await pg.click('button[aria-label="Mở menu chức năng"]');
await pg.selectOption('aside[aria-label="Menu chức năng"] select', 'nv');
await pg.keyboard.press('Escape');
await keoPrice.fill('14000');
await keoPrice.press('Enter');
ok(await pg.locator('#pin-in').isVisible(), 'Nhân viên sửa giá dưới sàn: hỏi PIN');
await pg.fill('#pin-in', '1111');
await pg.keyboard.press('Enter');
ok(await pg.locator('text=PIN sai').isVisible(), 'PIN sai báo lỗi');
await pg.fill('#pin-in', '1234');
await pg.keyboard.press('Enter');
await pg.waitForTimeout(100); /* chờ PIN xong ô giá mới nhận giá mới (trước đó hiện giá đang áp) */
ok((await keoPrice.inputValue()) === '14.000', 'PIN đúng: áp giá 14.000');

/* ô tiền giữ con trỏ */
await pg.click('[data-testid=c-disc]'); /* GIO-1: ô Giảm giá trong chip */
const disc = pg.locator('[aria-label="Giảm giá"]');
await disc.click();
await pg.keyboard.type('12345');
ok((await disc.inputValue()) === '12.345', 'ô tiền tự phân cách nghìn');
await disc.evaluate((e) => e.setSelectionRange(2, 2)); /* sau "12" */
await pg.keyboard.type('9');
const v = await disc.inputValue(), caret = await disc.evaluate((e) => e.selectionStart);
ok(v === '129.345' && caret === 3, `gõ giữa số: con trỏ giữ đúng chỗ (${v}, vị trí ${caret})`);
await pg.keyboard.press('Enter');

/* giữ bill, chuyển bill, xoá bill */
await pg.locator('body').click({ position: { x: 5, y: 600 } });
await pg.keyboard.press('F7');
ok((await pg.locator('[aria-label="Các bill đang mở"] [role=tab]').count()) === 2 && (await lines(pg)) === 0, 'F7 giữ bill: mở bill mới trống');
await pg.keyboard.press('Alt+1');
ok((await lines(pg)) === 2, 'Alt+1 về bill 1');
await pg.click('button[aria-label="Xoá bill B2"]');
ok((await pg.locator('[aria-label="Các bill đang mở"] [role=tab]').count()) === 1, 'xoá bill trống không hỏi');
await pg.screenshot({ path: join(shots, 'app-1440-cart.png') });
await pg.click('button[aria-label="Xoá bill B1"]');
ok(await pg.getByRole('button', { name: 'XOÁ BILL', exact: true }).isVisible(), 'xoá bill có hàng: hỏi xác nhận');
await pg.keyboard.press('Escape');
ok(!(await pg.locator('[data-modal]').count()), 'Esc đóng popup');
ok(pg.errs.length === 0, '1440: không lỗi runtime ' + pg.errs.join(' | '));
await pg.close();

/* thanh toán */
pg = await open(1440, 900);
await tile(pg, 'Keo dán ống PVC').click(); await tile(pg, 'Keo dán ống PVC').click();
await pay9();
ok((await pg.getByTestId('pay-need').innerText()) === '48.000đ', 'F9 mở thanh toán, CẦN THU 48.000đ');
ok(await pg.getByRole('button', { name: /HOÀN TẤT/ }).isEnabled() && (await pg.getByTestId('pay-change').innerText()).includes('đưa đủ'), 'P13: ô Khách đưa để trống = đưa đủ, hoàn tất được ngay');
await pg.locator('#py-cash').fill('50.000');
ok((await pg.getByTestId('pay-change').innerText()).includes('THỐI LẠI') && (await pg.getByTestId('pay-change').innerText()).includes('2.000đ'), 'đưa 50.000: THỐI LẠI 2.000đ');
await pg.getByRole('button', { name: /Mệnh giá/ }).click();
await pg.getByRole('button', { name: 'Thêm tờ 20.000' }).click();
await pg.waitForTimeout(100); const dv = await pg.locator('#py-cash').inputValue(); ok(dv === '20.000', 'chọn mệnh giá: tự điền tiền mặt (' + dv + ')');
await pg.getByRole('button', { name: 'Đủ tiền', exact: true }).click();
await pg.waitForTimeout(100); const fv = await pg.locator('#py-cash').inputValue(); ok(fv === '' && (await pg.getByTestId('pay-change').innerText()).includes('đưa đủ'), 'Đủ tiền: ô trống = đưa đủ (' + fv + ')');
await pg.screenshot({ path: join(shots, 'app-1440-pay.png') });
await pg.getByRole('button', { name: /HOÀN TẤT/ }).click();
ok(await pg.getByTestId('receipt').isVisible() && (await pg.getByTestId('receipt').innerText()).includes('TỔNG'), 'hiện bill sau thanh toán');
await pg.screenshot({ path: join(shots, 'app-1440-receipt.png') });
await pg.getByRole('button', { name: /BILL MỚI/ }).click();
ok((await lines(pg)) === 0, 'BILL MỚI: giỏ trống');

/* khách có hồ sơ trả thiếu: tự ghi nợ; vượt hạn mức: chặn */
await tile(pg, 'Keo dán ống PVC').click();
await pg.keyboard.press('F4'); await pg.fill('[aria-label="Tìm khách"]', 'tung nguyen'); await pg.click('text=Anh Tùng Nguyễn');
await pg.keyboard.press('Escape');
await pay9();
await pg.locator('#py-cash').fill('10.000');
ok(await pg.getByRole('button', { name: /GHI NỢ/ }).isDisabled(), 'nợ đã chạm hạn mức: chặn ghi nợ thêm');
await pg.getByRole('button', { name: 'Duyệt vượt hạn mức' }).click();
ok(await pg.getByRole('button', { name: /GHI NỢ/ }).isEnabled(), 'Người nhà duyệt vượt hạn mức: cho ghi nợ');
await pg.keyboard.press('Escape');
ok(pg.errs.length === 0, 'thanh toán: không lỗi runtime ' + pg.errs.join(' | '));
await pg.close();

/* GRD-07: tìm nhóm hàng; thương lượng (NEG-06/07) */
pg = await open(1440, 900);
if (await pg.getByTestId('cat-slim').isVisible().catch(() => false)) { await pg.getByTestId('cat-slim').click(); await pg.waitForTimeout(200); } /* PSX-1 đợt 2: màn < 1366 cột nhóm thu gọn → mở */ 
await pg.getByLabel('Tìm nhóm hàng').fill('nhua ong');
const catBtns = await pg.locator('aside[aria-label="Nhóm hàng"] button[aria-pressed]').allInnerTexts();
ok(catBtns.join('|') === 'Điện nước|Ống nhựa', 'tìm nhóm "nhua ong": còn Ống nhựa + nhóm cha (' + catBtns.join('|') + ')');
await pg.getByLabel('Tìm nhóm hàng').press('Enter');
ok((await pg.locator('[data-pid]').count()) === 1, 'Enter chọn nhóm khớp: lưới lọc theo Ống nhựa');
await pg.getByLabel('Tìm nhóm hàng').fill('xyz');
ok(await pg.locator('text=Không có nhóm khớp').isVisible(), 'không có nhóm khớp: báo rõ');
await pg.getByLabel('Tìm nhóm hàng').press('Escape');
ok((await pg.getByLabel('Tìm nhóm hàng').inputValue()) === '', 'Esc xoá ô tìm nhóm');
await pg.getByRole('button', { name: /Bỏ chọn/ }).click();

await tile(pg, 'Keo dán ống PVC').click({ button: 'right' }); await pg.getByRole('menuitem', { name: 'Thương lượng giá' }).click();
ok((await lines(pg)) === 1 && await pg.locator('[data-modal]').isVisible(), 'bấm ⚖ trên ô: tự thêm 1 lon + mở thương lượng');
await pg.getByRole('button', { name: /−5%/ }).click();
ok((await pg.getByTestId('neg-result').innerText()).includes('22.800đ/lon'), 'mốc −5%: 22.800đ/lon');
await pg.screenshot({ path: join(shots, 'app-1440-nego.png') });
await pg.getByRole('button', { name: 'ÁP GIÁ VÀO DÒNG' }).click();
await pg.waitForTimeout(150); const ngv = await pg.locator('[aria-label="Đơn giá"]').inputValue(); ok(ngv === '22.800', 'áp giá vào dòng giỏ (' + ngv + ')');
ok(pg.errs.length === 0, 'tìm nhóm + thương lượng: không lỗi runtime ' + pg.errs.join(' | '));
await pg.close();

/* giao hàng (DLV-01/03/04/09) */
pg = await open(1440, 900);
await tile(pg, 'Keo dán ống PVC').click();
await pg.keyboard.press('F8');
ok(await pg.locator('text=Khách mua nhanh không lưu hồ sơ nên không nhớ được').isVisible(), 'khách mua nhanh: không có địa chỉ nhớ');
ok(await pg.getByRole('button', { name: 'LƯU', exact: true }).isDisabled(), 'chưa có địa chỉ/SĐT: chưa lưu được');
await pg.keyboard.press('Escape');
await pg.keyboard.press('F4'); await pg.fill('[aria-label="Tìm khách"]', 'tho dien'); await pg.click('text=Anh Tùng – thợ điện');
await pg.keyboard.press('F8');
ok((await pg.locator('#sh-a').inputValue()).startsWith('Công trình 45') && (await pg.locator('#sh-f').inputValue()) === '40.000', 'F8: gợi ý địa chỉ dùng gần nhất + phí đã thương lượng');
await pg.selectOption('#sh-sel', '-1');
await pg.fill('#sh-a', '99 Võ Văn Kiệt, Q.5'); await pg.fill('#sh-p', '0903 999 000');
await pg.locator('#sh-f').fill('35.000');
await pg.screenshot({ path: join(shots, 'app-1440-ship.png') });
await pg.getByRole('button', { name: 'LƯU', exact: true }).click();
ok((await pg.getByTestId('ship-chip').innerText()).includes('99 Võ Văn Kiệt'), 'giỏ hiện thông tin giao');
ok((await grand(pg)) === '57.000đ', 'phí khách chịu cộng vào CẦN THU (22.800 + 35.000 = 57.800, tự bớt lẻ → 57.000)');
await pg.keyboard.press('F8');
ok((await pg.locator('#sh-sel option').count()) === 4, 'địa chỉ mới đã được nhớ (2 cũ + 1 mới)');
await pg.locator('#sh-f').fill('0'); await pg.locator('#sh-f').press('Tab'); /* HH-5b: thu khách 0 = cửa hàng chịu */
await pg.getByRole('button', { name: 'LƯU', exact: true }).click();
ok((await grand(pg)) === '22.000đ', 'cửa hàng chịu phí: không cộng vào bill (22.800 → bớt lẻ 22.000)');
ok(pg.errs.length === 0, 'giao hàng: không lỗi runtime ' + pg.errs.join(' | '));
await pg.close();

/* cắt lẻ (CUT-06..08) */
pg = await open(1440, 900);
const day = tile(pg, 'Dây điện đơn 1.5');
const plan = () => pg.getByTestId('cut-plan').innerText();
const addBtn = () => pg.getByRole('button', { name: /THÊM VÀO GIỎ/ });
ok((await day.locator('button.tag').innerText()).includes('Đoạn dở: 0,9 · 3,2 m'), 'ô hàng cắt lẻ hiện các đoạn dở');
await day.click();
ok((await plan()).includes('#R-0123'), 'chạm ô mở hộp cắt; cần 1 m: gợi ý đoạn 3,2 m');
await pg.getByLabel('Số mét khách cần').fill('0,5'); await pg.getByLabel('Số mét khách cần').press('Enter'); /* CL-4: lượng nhanh 1 · 2 · 5 · 10 m */
ok((await plan()).includes('#R-0123'), 'cần 0,5 m: vẫn cắt 3,2 m để không dư ngắn ở đoạn 0,9 m');
await pg.screenshot({ path: join(shots, 'app-1440-cut.png') });
await pg.locator('[data-modal] div:has(> b:text-is("0,9 m"))').getByRole('button', { name: 'Lấy trọn' }).click();
ok((await plan()).includes('đoạn hết'), 'lấy trọn đoạn 0,9 m: cắt vừa hết');
await addBtn().click();
ok((await pg.locator('[data-testid=line] button.tag').first().innerText()).includes('#R-0131'), 'dòng giỏ có nhãn đoạn cắt');

await day.click();
await pg.getByLabel('Số mét khách cần').fill('3');
await pg.getByLabel('Số mét khách cần').press('Enter');
ok((await plan()).includes('dư 0,2 m') && await addBtn().isDisabled(), 'dòng 2 cần 3 m: dư 0,2 m ngắn → chặn');
await pg.getByRole('button', { name: /giữ đoạn dư/ }).click();
ok(await addBtn().isEnabled(), 'Người nhà duyệt giữ đoạn dư → cho thêm');
await addBtn().click();

await day.click();
await pg.getByLabel('Số mét khách cần').fill('5');
await pg.getByLabel('Số mét khách cần').press('Enter');
ok((await plan()).includes('Không có đoạn dở dài liền') && await addBtn().isDisabled(), 'cần 5 m, không đủ đoạn liền: báo xử lý');
await pg.getByRole('button', { name: /Khui cuộn nguyên/ }).click();
ok(await addBtn().isDisabled(), 'khui cuộn khi còn đoạn dở: phải chọn lý do');
await pg.getByRole('button', { name: 'Chưa tìm thấy đoạn dở trên kệ', exact: true }).click();
await addBtn().click();
ok((await lines(pg)) === 3, '3 đoạn cắt = 3 dòng giỏ');
await pay9();
await pg.getByRole('button', { name: /HOÀN TẤT/ }).click();
await pg.getByRole('button', { name: /BILL MỚI/ }).click();
const left = await day.locator('button.tag').innerText();
ok(left.includes('0,2 · 95 m'), 'sau bill: đoạn dở còn 0,2 m + 95 m dư cuộn mới (' + left + ')');
ok(pg.errs.length === 0, 'cắt lẻ: không lỗi runtime ' + pg.errs.join(' | '));
await pg.close();

/* vốn/lãi (Người nhà, giữ F3) + tối */
pg = await open(1440, 900, 'dark');
await tile(pg, 'Ống PVC Bình Minh').click();
await pg.getByLabel('SL Ø10/1.6').fill('1');
await pg.click('text=THÊM 1 DÒNG VÀO GIỎ');
await pg.locator('body').click({ position: { x: 5, y: 600 } });
await pg.keyboard.down('F3');
ok((await pg.locator('.costbox').count()) > 0, 'giữ F3: hiện vốn/lãi');
await pg.screenshot({ path: join(shots, 'app-1440-dark-cost.png') });
await pg.keyboard.up('F3');
ok((await pg.locator('.costbox').count()) === 0, 'nhả F3: ẩn vốn/lãi');
ok(pg.errs.length === 0, 'tối: không lỗi runtime');
await pg.close();

/* các cỡ màn */
for (const [w, h] of [[1024, 768], [768, 1024], [390, 844]]) {
  pg = await open(w, h);
  await tile(pg, 'Keo dán ống PVC').click();
  ok(await noHScroll(pg), `${w}: không cuộn ngang`);
  await pg.screenshot({ path: join(shots, `app-${w}.png`) });
  if (w < 1024) {
    await pg.click('button[aria-label="Xem giỏ"]');
    ok(await pg.locator('aside[aria-label="Giỏ hàng"]').isVisible(), `${w}: mở giỏ dạng bottom-sheet`);
    await pg.screenshot({ path: join(shots, `app-${w}-cart.png`) });
  }
  ok(pg.errs.length === 0, `${w}: không lỗi runtime`);
  await pg.close();
}

await br.close();
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
