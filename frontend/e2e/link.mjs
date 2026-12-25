/* GRD-08 mã SP · QUO-13 sau khi chốt báo giá · ORD-08/09/13 lập bill đợt (cách nhận riêng, trừ cọc) */
import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
import { tmpdir } from 'os';

const URL = process.env.POS_URL || 'http://localhost:4173/';
const SHOT = tmpdir() + '/spos-shots/';
mkdirSync(SHOT, { recursive: true });
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
const w = (t = 120) => pg.waitForTimeout(t);
const cart = () => pg.locator('[data-testid=bill-src]');
const go = async (h) => { await pg.evaluate((x) => { location.hash = x; }, h); await w(); };
const pick = (no) => pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: no }).click();
await pg.goto(URL); await pg.waitForSelector('[data-pid]');

/* 1. mã SP trên ô hàng, tìm/quét theo mã */
ok((await pg.locator('[data-pid=oc]').textContent()).includes('OC-M6-30'), 'ô hàng hiện mã SP (OC-M6-30)');
ok((await pg.locator('[data-pid=ong]').textContent()).includes('PVC-BM-…'), 'hàng ma trận hiện mã gốc PVC-BM-…');
const q = pg.getByPlaceholder(/Quét mã/);
await q.fill('oc-m6-30'); await q.press('Enter'); await w();
ok((await pg.locator('[aria-label="Số lượng"]').count()) === 1 && (await q.inputValue()) === '', 'gõ đúng mã SP + Enter thêm hàng như quét mã vạch');
await q.fill('PVC-BM-21-16'); await w();
ok((await pg.locator('[data-pid]').count()) === 1, 'tìm theo mã từng loại của hàng ma trận');
await q.fill('');
await pg.click('button[aria-label="Xoá bill B1"]'); await w(); const yes = pg.getByRole('button', { name: 'XOÁ BILL', exact: true }); if (await yes.count()) await yes.click(); await w();

/* 2. báo giá đã chốt chưa lập → lập bill phần chốt → thanh toán → SL chốt theo thực bán */
await go('#/bao-gia'); await pick('BG-0006'); await w();
ok(await pg.locator('[data-testid=wait-link]').isVisible(), 'BG-0006 chốt chưa lập: khung "chờ lập bill/đơn" + 2 nút');
await pg.getByRole('button', { name: 'Lập bill phần chốt ở POS' }).click(); await w(200);
ok((await pg.evaluate(() => location.hash)) === '#/' && (await cart().textContent()).includes('BG-0006'), 'chuyển POS, bill mới ghi "Lập từ BG-0006"');
ok((await pg.locator('[aria-label="Số lượng"]').evaluateAll((x) => x.map((e) => e.value))).join(',') === '60,1', 'giỏ nạp đúng SL chốt (60 ốc, 1 bộ vòi)');
await pg.keyboard.press('F9'); await w(); await pg.getByRole('button', { name: /HOÀN TẤT/ }).click(); await w();
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();
await go('#/bao-gia'); await pick('BG-0006'); await w();
const det = () => pg.locator('[data-testid=detail]').textContent();
ok(!(await pg.locator('[data-testid=wait-link]').count()) && /bill \d{8}/.test(await det()), 'thanh toán xong: báo giá gắn bill, hết nhãn chờ (không lập trùng)');

/* 3. báo giá hết hạn: chốt → bước tiếp theo → tạo đơn từ phần chốt */
await pick('BG-0007'); await w();
await pg.getByRole('button', { name: 'Ghi nhận kết quả' }).click(); await w();
const box0 = await pg.locator('[data-modal]').boundingBox();
await pg.getByRole('button', { name: 'Chốt hết' }).click(); await pg.getByRole('button', { name: 'LƯU KẾT QUẢ' }).click(); await w();
const box1 = await pg.locator('[data-modal]').boundingBox();
ok(await pg.locator('[data-testid=res-next]').isVisible() && (await pg.locator('[data-modal]').textContent()).includes('đã hết hạn'), 'lưu có chốt → cùng hộp thoại sang "Bước tiếp theo" (báo hết hạn)');
ok(Math.abs(box0.height - box1.height) < 2 && Math.abs(box0.width - box1.width) < 2, 'UI-07: khung không đổi kích thước giữa 2 bước');
await pg.screenshot({ path: SHOT + 'link-next.png' });
await pg.locator('[data-modal]').getByRole('button', { name: /Tạo đơn đặt từ phần chốt/ }).click(); await w(300);
ok(/Lập đơn đặt mới · từ BG-0007/.test(await pg.locator('[data-modal]').last().innerText()), 'C2: mở hộp lập phiếu chế độ Đơn đặt, nạp SL chốt');
await pg.click('#qe-s-none'); await pg.click('#qe-save'); await w(300);
ok((await det()).includes('DH-0004') && (await det()).includes('từ BG-0007'), 'tạo DH-0004 từ phần chốt, mở tab Đơn đặt');

/* 4. đợt giao: cách nhận riêng khi tạo → lập bill đợt → trừ cọc → đợt Đã giao */
await pick('DH-0003'); await w();
await pg.click('#o-ship'); await w();
ok((await pg.locator('[data-modal]').textContent()).includes('Cách nhận lần này'), 'hộp Giao hàng có mục "Cách nhận lần này"');
await pg.getByRole('radio', { name: 'Người khác lấy hộ' }).click();
await pg.click('#b-later'); await w();
ok(await pg.locator('[data-modal]').isVisible() && /dấu \*/.test(await pg.getByTestId('dlg-err').textContent()), 'lấy hộ thiếu tên/SĐT: chưa tạo đợt');
await pg.fill('#rv-name', 'Tư'); await pg.fill('#rv-phone', '0909 111 222');
await pg.click('#b-later'); await w();
await pg.click('#bc-2'); await w();
ok((await pg.getByTestId('o-batch').textContent()).includes('(riêng lần này)') && (await pg.locator('[data-testid=log]').textContent()).includes('Lần 2: khách chọn cách nhận riêng'), 'đợt 2 lưu cách nhận riêng + ghi lịch sử');
await pg.getByRole('button', { name: 'Lập bill lần này' }).click(); await w(200);
const src = await cart().textContent();
ok(src.includes('DH-0003 · lần 2') && src.includes('cọc còn 428.000'), 'bill đợt: ghi nguồn + cọc còn lại');
ok((await pg.locator('body').textContent()).includes('Trừ cọc DH-0003') && (await pg.locator('body').textContent()).includes('Người khác lấy hộ: Tư'), 'giỏ trừ cọc, ghi chú người lấy hộ để đối chiếu');
await pg.screenshot({ path: SHOT + 'link-batch.png' });
await pg.click('[data-testid=ln-read]'); await w();
await pg.keyboard.press('F9'); await w(); await pg.getByRole('button', { name: /HOÀN TẤT/ }).click(); await w();
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();
await go('#/bao-gia'); await pg.getByRole('tab', { name: /Đơn đặt/ }).click(); await pick('DH-0003'); await w();
ok((await pg.locator('#bc-2').textContent()).includes('✔') && !(await pg.getByTestId('o-money').textContent()).includes('428.000'), 'thanh toán: đợt 2 Đã giao, cọc đã trừ');

ok(errs.length === 0, 'không lỗi runtime ' + errs.join(' | '));
await br.close();
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
