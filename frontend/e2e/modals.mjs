/* UI-07: mọi popup có kích thước cố định, thao tác bên trong không làm khung co giãn; báo popup nào thân phải cuộn ở 1440×900 */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
await pg.goto(URL); await pg.waitForSelector('[data-pid]');
const box = () => pg.locator('[data-modal]').last().boundingBox();
const scroll = () => pg.locator('[data-modal] > div:nth-child(2)').last().evaluate((e) => e.scrollHeight - e.clientHeight);
const esc = async () => { await pg.keyboard.press('Escape'); await pg.waitForTimeout(80); };
const tile = (n) => pg.locator(`[role=button][aria-label="${n}"]`);
/* mở popup, ghi kích thước, chạy các thao tác, kiểm khung không đổi */
async function check(name, openFn, acts = []) {
  await openFn(); await pg.waitForTimeout(120);
  const a = await box(); const over = await scroll();
  let same = true;
  for (const f of acts) { await f(); await pg.waitForTimeout(100); const b = await box(); if (Math.abs(b.width - a.width) > 1 || Math.abs(b.height - a.height) > 1) same = false; }
  ok(same, `${name}: ${Math.round(a.width)}×${Math.round(a.height)}${acts.length ? ' giữ nguyên khi thao tác' : ''}${over > 0 ? ` · THÂN CUỘN ${over}px` : ''}`);
}

await tile('Keo dán ống PVC').click();
await check('Khách (F4)', () => pg.keyboard.press('F4'), [() => pg.getByLabel('Tìm khách').fill('zzz'), () => pg.getByLabel('Tìm khách').fill('')]); await esc();
await check('Ghi chú HĐ', async () => { await pg.getByTestId('c-more').click(); await pg.getByRole('menuitem', { name: 'Ghi chú HĐ' }).click(); }); await esc();
await pg.locator('[data-testid=line]').first().click(); /* Dòng giỏ v3: thao tác dòng trong menu ⋯ */
await check('Ghi chú dòng', async () => { await pg.locator('[data-testid=line]').first().getByRole('button', { name: /Thao tác dòng/ }).click(); await pg.getByRole('menuitem', { name: /Ghi chú · bảo hành/ }).click(); }); await esc();
await check('Chọn loại ống', () => tile('Ống PVC Bình Minh').click(), [() => pg.getByLabel('SL Ø21/1.6').fill('2'), () => pg.getByLabel('SL Ø10/1.6').fill('1'), () => pg.getByRole('button', { name: /Đã chọn/ }).click()]); await esc();
await check('Cắt lẻ', () => tile('Dây điện đơn 1.5').click(), [() => pg.getByLabel('Số mét khách cần').fill('5').then(() => pg.getByLabel('Số mét khách cần').press('Enter')), () => pg.getByRole('button', { name: /Khui cuộn nguyên/ }).click()]); await esc();
await check('Thương lượng', async () => { await tile('Keo dán ống PVC').click({ button: 'right' }); await pg.getByRole('menuitem', { name: 'Thương lượng giá' }).click(); }, [() => pg.getByRole('button', { name: /−5%/ }).click()]); await esc();
await check('Giao hàng (F8)', () => pg.keyboard.press('F8'), [() => pg.locator('#sh-f').fill('0')]); await esc();
await check('Thanh toán (F9)', () => pg.keyboard.press('F9'), [() => pg.getByRole('button', { name: /Mệnh giá/ }).click(), () => pg.locator('#py-cash').fill('10.000')]);
await pg.getByRole('button', { name: 'Đủ tiền', exact: true }).click(); await pg.waitForTimeout(80);
await check('Hoàn tất (bill)', () => pg.getByRole('button', { name: /HOÀN TẤT/ }).click()); await pg.getByRole('button', { name: /BILL MỚI/ }).click();
await tile('Keo dán ống PVC').click();
await check('Xoá bill', () => pg.locator('button[aria-label^="Xoá bill B"]').first().click()); await esc();
await pg.click('button[aria-label="Mở menu chức năng"]'); await pg.selectOption('aside[aria-label="Menu chức năng"] select', 'nv'); await esc();
const price = pg.locator('[aria-label="Đơn giá"]'); await price.fill('10000');
await check('PIN', () => price.press('Enter')); await esc();

/* C1 · C2 (Phần B): hộp lập phiếu mở ngay trên POS; đổi Báo giá ↔ Đơn đặt, cách nhận không làm khung co giãn */
await check('Lưu báo giá (hộp lập phiếu)', () => (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(), [() => pg.click('#qe-k-order'), () => pg.click('#qe-k-quote'), () => pg.getByRole('radio', { name: 'Giao tận nơi' }).click()]); await esc();
await check('Báo giá · Đơn đặt (Alt+Q)', () => pg.keyboard.press('Alt+q'), [() => pg.getByRole('tab', { name: /Đơn đặt/ }).click()]); await esc();
await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[data-testid=detail]');
await check('Ghi nhận kết quả', () => pg.getByRole('button', { name: 'Ghi nhận kết quả' }).click(), [() => pg.getByRole('button', { name: 'Không chốt dòng nào' }).click(), () => pg.getByRole('button', { name: 'Chốt hết' }).click()]); await esc();
await pg.getByRole('tab', { name: /Đơn đặt/ }).click();
await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: 'DH-0003' }).click();
await check('Giao hàng', () => pg.click('#o-ship'), [() => pg.getByRole('radio', { name: 'Giao tận nơi' }).click(), () => pg.locator('#b-dep').fill('100.000')]); await esc();
await check('Cách nhận', () => pg.getByRole('button', { name: 'Đổi cách nhận' }).click(),
  ['Giao tận nơi', 'Người khác lấy hộ', 'Gửi xe / chành', 'Khách tới lấy'].map((n) => () => pg.getByRole('radio', { name: n }).click())); await esc();
await check('Thu cọc', () => pg.click('#o-dep')); await esc();
await check('Chốt thiếu', async () => { await pg.click('#o-more'); await pg.getByRole('menuitem', { name: /Chốt thiếu/ }).click(); }); await esc();

ok(errs.length === 0, 'không lỗi runtime ' + errs.join(' | '));
await br.close();
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
