/* Báo giá · Đặt hàng theo Phần B đã duyệt (C1–C5, E1–E3, D1–D4, Q3–Q5, B1–B3) trên Chromium thật, bản dữ liệu giả. Chạy như e2e/pos.mjs.
   Lập / sửa hàng ở giỏ POS → hộp lập phiếu tại chỗ → gửi khách = Đã gửi → trang Báo giá theo dõi; đơn từ báo giá, giao hàng + thu cọc, khách sửa đơn, huỷ hoàn cọc */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const URL = process.env.POS_URL || 'http://localhost:4173/';
const shots = join(tmpdir(), 'spos-shots');
mkdirSync(shots, { recursive: true });
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const open = async (w, h, scheme = 'light') => {
  const pg = await br.newPage({ viewport: { width: w, height: h }, colorScheme: scheme });
  pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && pg.errs.push(m.text()));
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  return pg;
};
let pg = await open(1440, 900);
const w = (t = 150) => pg.waitForTimeout(t), kb = pg.keyboard;
const det = () => pg.getByTestId('detail').innerText();
const pick = (no) => pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: no }).click();
const page = async () => { await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[aria-label="Danh sách phiếu"]'); };
const lines = () => pg.getByTestId('line').count();

/* 1 · C1 · E2 · C3: giỏ POS → "Lưu báo giá" mở hộp ngay trên POS (không chuyển trang), chỉ tóm tắt dòng; lưu xong dọn giỏ + Mở lại giỏ */
await kb.press('F4'); await w(); await kb.type('tung'); await w(); await pg.locator('[data-testid=cust-list] button').first().click(); await w();
await pg.locator('[data-pid=keo]').click(); await pg.locator('[data-pid=bang]').click(); await w();
await (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(); await w(300); /* Lưu báo giá: ngoài giỏ khi đang lập / sửa phiếu, còn lại trong ⋯ Thêm */
ok(await pg.evaluate(() => location.hash) !== '#/bao-gia' && (await pg.getByTestId('qe-lines').innerText()).startsWith('2 dòng hàng'), 'C1 · E2: hộp lập phiếu mở trên POS, tóm tắt 2 dòng của giỏ');
await pg.click('#qe-free-add'); await pg.fill('#fr-n-0', 'Máy bơm 1HP (mua hộ)'); await pg.fill('#fr-p-0', '2.450.000'); await kb.press('Tab'); await w();
await pg.getByRole('radio', { name: 'Giao tận nơi' }).click(); await w();
await pg.click('#qe-save'); await w();
ok(/Nhận hàng/.test(await pg.getByTestId('qe-err').innerText()) && await pg.evaluate(() => document.activeElement.id === 'rv-phone'), 'Q3 giao tận nơi thiếu SĐT: báo lỗi, con trỏ vào ô thiếu');
await pg.fill('#rv-phone', '0903 123 412'); await pg.fill('#rv-addr', '12 Lê Lợi'); await pg.click('#zn-1'); await w();
/* lỗi người dùng 2026-10-31: đổi khách → thông tin giao theo khách mới (không giữ người nhận / SĐT / địa chỉ của khách cũ) */
await pg.click('#e-cust'); await kb.type('chu ba'); await w(); await kb.press('Enter'); await w();
ok((await pg.inputValue('#rv-name')) === 'Chú Ba' && (await pg.inputValue('#rv-phone')) !== '0903 123 412' && (await pg.inputValue('#rv-addr')) !== '12 Lê Lợi' && await pg.getByRole('radio', { name: 'Giao tận nơi' }).getAttribute('aria-checked') === 'true',
  'đổi khách → người nhận / SĐT / địa chỉ theo khách mới, vẫn Giao tận nơi');
await pg.click('#e-cust'); await kb.type('tho dien'); await w(); await kb.press('Enter'); await w();
await pg.fill('#rv-phone', '0903 123 412'); await pg.fill('#rv-addr', '12 Lê Lợi'); await pg.click('#zn-1'); await w();
await pg.click('#e-dt-pct'); await w(); await pg.locator('#e-disc').fill('5'); await kb.press('Tab'); await w();
const tot = await pg.getByTestId('e-tot').innerText();
ok(/Phí giao \(Xã lân cận\)\s*35\.000/.test(await pg.getByTestId('e-sum').innerText()), 'B1 khu vực Xã lân cận: phí gợi ý 35.000 vào tổng');
await pg.click('#qe-s-none'); await w();
await pg.screenshot({ path: join(shots, 'docs-qe.png') });
await pg.click('#qe-save'); await w(400);
ok(await lines() === 0 && /Đã lưu BG-0008/.test(await pg.locator('[role=status], [data-testid=toast-err]').innerText()), 'C3 lưu BG-0008: giỏ dọn để bán khách khác');
await pg.getByTestId('toast-act').click(); await w();
ok(await lines() === 2, 'C3 "Mở lại giỏ": giỏ trở lại, phiếu vẫn giữ');

/* 2 · trang Báo giá: Chưa gửi → C4 Chép Zalo = Đã gửi + hẹn gọi lại 2 ngày · C5 chép lại chỉ đếm thêm */
await page(); await pick('BG-0008'); await w();
ok((await det()).includes('Chưa gửi') && (await pg.locator('[aria-label="Danh sách phiếu"]').innerText()).includes('chưa gửi'), 'phiếu mới mang nhãn Chưa gửi');
ok((await pg.locator('[data-testid=q-sum]').allInnerTexts()).join(' ').replace(/\s+/g, ' ').includes(`TỔNG ${tot}`), 'Q4: tổng phiếu = hàng − giảm 5% + phí giao (như hộp lập)');
await pg.click('#q-zalo'); await w();
const zl = await pg.getByTestId('zalo').inputValue();
ok(zl.startsWith('BÁO GIÁ BG-0008') && zl.includes('Giảm 5%') && zl.includes('Phí giao (Xã lân cận): 35.000đ') && zl.includes('Máy bơm') && !/vốn|lãi/i.test(zl), 'Q1 chữ Zalo: giảm, phí giao, hàng tự do, không vốn / lãi');
ok(await pg.locator('#call-2').getAttribute('aria-checked') === 'true', 'C4 hẹn gọi lại mặc định 2 ngày');
await pg.click('#zl-copy'); await w(300);
ok((await det()).includes('Đã gửi') && (await pg.getByTestId('q-fu').innerText()).includes('Đã gửi khách · Chép Zalo') && /hẹn gọi lại/.test(await pg.getByTestId('q-fu').innerText()), 'C4 chép = Đã gửi khách, ghi Theo dõi, hẹn gọi lại');
await kb.press('Alt+z'); await w(); await pg.click('#zl-copy'); await w(300);
ok(/đã chép 2 lần/.test(await pg.getByTestId('q-fu').innerText()), 'C5 chép lại (Alt+Z) chỉ đếm thêm lần');

/* 3 · E1 sửa trong giỏ → phiên bản mới (Chưa gửi) */
await pg.getByTestId('q-more').click(); await pg.click('#q-edit'); await pg.waitForSelector('[data-testid=c-mk]');
ok((await pg.getByTestId('c-mk').innerText()).includes('Đang sửa BG-0008') && (await pg.locator('#b-conv').innerText()).includes('Lưu phiên bản'), 'E1: nạp vào giỏ POS, nhãn Đang sửa, nút Lưu phiên bản');
await pg.locator('[data-pid=keo]').click(); await w();
await (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(); await w(300); /* Lưu báo giá: ngoài giỏ khi đang lập / sửa phiếu, còn lại trong ⋯ Thêm */
ok(/Sửa BG-0008 → phiên bản 2/.test(await pg.locator('[data-modal]').last().innerText()), 'hộp: Sửa BG-0008 → phiên bản 2');
await pg.fill('#e-why', 'Khách lấy thêm keo'); await pg.click('#qe-s-none'); await pg.click('#qe-save'); await w(300);
await page(); await pick('BG-0008'); await w();
ok((await det()).includes('phiên bản 2') && (await det()).includes('Khách lấy thêm keo') && (await det()).includes('Chưa gửi'), 'v2 lưu lý do, về Chưa gửi');

/* 4 · C2: tạo đơn đặt từ báo giá = cùng hộp, chế độ Đơn đặt; báo giá tự ghi chốt */
await pick('BG-0003'); await w(); await pg.click('#q-order'); await w(300);
const qd = await pg.locator('[data-modal]').last().innerText();
ok(/Lập đơn đặt mới · từ BG-0003/.test(qd) && /hàng tự do: bản giả lập không tạo mã hàng tạm/.test(qd) /* BH-4: bản thật hàng tự do đi theo đơn bằng mã hàng tạm */ && !(await pg.locator('#qe-k-quote').count()), 'hộp ở chế độ Đơn đặt (không đổi loại), hàng tự do → Chạy hàng');
await pg.locator('#e-dep').fill('200.000'); await kb.press('Tab'); await pg.click('#qe-s-none'); await w();
await pg.click('#qe-save'); await w(400);
ok((await det()).includes('DH-0004') && (await det()).includes('từ BG-0003') && await pg.getByRole('tab', { name: /Đơn đặt/ }).getAttribute('aria-selected') === 'true', 'lưu DH-0004 từ BG-0003, mở tab Đơn đặt');
ok(/Cọc còn[\s\S]*200\.000/.test(await pg.getByTestId('o-money').innerText()), 'D1 khối Tiền đơn đặt: cọc còn 200.000');

/* 5 · Q5 · B3: Giao hàng + thu thêm cọc; giao tận nơi → nút chính HẸN GIAO */
await pg.click('#o-ship'); await w();
await pg.getByRole('radio', { name: 'Giao tận nơi' }).click(); await pg.fill('#rv-phone', '0903 123 412'); await pg.fill('#rv-addr', 'Công trình 45'); await w();
ok(await pg.locator('#b-later').evaluate((e) => e.classList.contains('pri')), 'B3 giao tận nơi: nút chính HẸN GIAO');
await pg.locator('#b-dep').fill('100.000'); await kb.press('Tab'); await w();
ok(/Cọc sau khi thu: 300\.000đ/.test(await pg.getByTestId('ship-dep-note').innerText()), 'thu thêm cọc ở hộp Giao hàng: cọc sau khi thu 300.000');
await pg.click('#b-later'); await w(300);
ok((await pg.getByTestId('o-chips').innerText()).includes('Lần 1') && /Thu thêm cọc 100\.000đ/.test(await pg.getByTestId('log').innerText()), 'đợt 1 chờ giao + lịch sử thu cọc');

/* 6 · ORD-12 khách sửa đơn trong giỏ: không giảm dưới SL đã giao → chặn lưu */
await pick('DH-0003'); await w(); await pg.click('#o-edit'); await pg.waitForSelector('[data-testid=c-mk]');
const q0 = pg.locator('[aria-label="Số lượng"]').first(); await q0.fill('1'); await q0.press('Enter'); await w();
await (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(); await w(300); /* Lưu báo giá: ngoài giỏ khi đang lập / sửa phiếu, còn lại trong ⋯ Thêm */
ok(/không giảm dưới SL đã giao/.test(await pg.getByTestId('qe-ocheck').innerText()) && await pg.locator('#qe-save').isDisabled(), 'khách sửa đơn giảm dưới SL đã giao: báo, không lưu được');
await kb.press('Escape'); await w(); await pg.click('#mk-cancel'); await w();

/* 7 · thu cọc + huỷ đơn còn cọc → hoàn cọc (V3) */
await page(); await pg.getByRole('tab', { name: /Đơn đặt/ }).click(); await pick('DH-0002'); await w();
await pg.click('#o-dep'); await pg.locator('#dp').fill('200.000'); await pg.click('#dp-ok'); await w();
ok(/Cọc còn[\s\S]*200\.000/.test(await pg.getByTestId('o-money').innerText()), 'thu cọc 200.000');
await pg.click('#o-more'); await pg.getByRole('menuitem', { name: /Huỷ đơn/ }).click(); await w();
ok(await pg.locator('#cl-mat').isVisible() && await pg.locator('#cl-tt').isVisible(), 'V3 còn cọc: 3 lựa chọn hoàn / trả trước / khách mất cọc');
await pg.locator('#cc-w').fill('Khách đổi ý'); await pg.click('#cl-hoan'); await w(300);
ok((await det()).includes('Đã huỷ') && (await det()).includes('hoàn cọc 200.000đ'), 'V3 huỷ đơn + hoàn cọc');

/* 8 · ORD-13 cách nhận: cả đơn → lấy hộ; đợt đã giao giữ cách cũ */
await pick('DH-0003'); await w();
await pg.getByRole('button', { name: 'Đổi cách nhận' }).click(); await pg.getByRole('radio', { name: 'Người khác lấy hộ' }).click();
await pg.getByRole('button', { name: 'LƯU' }).click(); await w();
ok(/Điền các ô/.test(await pg.getByTestId('dlg-err').innerText()), 'lấy hộ: bắt buộc tên + SĐT');
await pg.getByLabel('Tên người lấy hộ *').fill('Tư (thợ)'); await pg.getByLabel('SĐT người lấy hộ *').fill('0909 111 222');
await pg.getByRole('button', { name: 'LƯU' }).click(); await w();
ok((await pg.getByTestId('recv').innerText()).startsWith('Người khác lấy hộ: Tư'), 'đổi cách nhận cả đơn → lấy hộ');
await pg.click('#bc-1'); await w();
ok((await pg.getByTestId('o-batch').innerText()).includes('Khách tới lấy'), 'đợt 1 đã giao giữ cách nhận lúc giao');
await pg.screenshot({ path: join(shots, 'docs-1440-order.png'), fullPage: true });
ok(pg.errs.length === 0, '1440: không lỗi runtime ' + pg.errs.join(' | '));
await pg.close();

/* tối · màn hẹp */
pg = await open(390, 844, 'dark');
await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[aria-label="Danh sách phiếu"]');
ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '390: không cuộn ngang');
await pg.locator('[aria-label="Danh sách phiếu"] > button').first().click();
ok(await pg.getByTestId('detail').isVisible() && !(await pg.getByLabel('Danh sách phiếu').isVisible()), '390: chạm phiếu → chi tiết');
await pg.screenshot({ path: join(shots, 'docs-390-detail.png') });
await pg.getByRole('button', { name: 'Danh sách' }).click();
ok(await pg.getByLabel('Danh sách phiếu').isVisible(), '390: nút Danh sách quay lại');
ok(pg.errs.length === 0, '390: không lỗi runtime ' + pg.errs.join(' | '));
await pg.close();

/* nhân viên: không thấy đánh giá khách (QEV-06) */
pg = await open(1024, 768);
await pg.click('button[aria-label="Mở menu chức năng"]');
await pg.selectOption('aside[aria-label="Menu chức năng"] select', 'nv');
await pg.getByRole('button', { name: 'Báo giá · Đặt hàng' }).click(); await pg.waitForSelector('[data-testid=detail]');
ok((await pg.getByTestId('detail').innerText()).includes('chỉ Người nhà/Chủ xem'), 'nhân viên: ẩn đánh giá khách (QEV-06)');
/* BG-T1: tab chỉ đếm phiếu còn mở; tổng ở đầu danh sách */
await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[aria-label="Danh sách phiếu"]'); await pg.getByRole('tab', { name: /Báo giá/ }).first().click(); await pg.waitForTimeout(200);
ok(/^\s*· (\d+|99\+) mở$/.test(await pg.getByTestId('tab-n-quote').innerText()) && /Tổng \d+ phiếu/.test(await pg.getByTestId('doc-total').innerText()), 'BG-T1: tab "Báo giá · n mở", đầu danh sách "Tổng n phiếu"');
ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '1024: không cuộn ngang');
ok(pg.errs.length === 0, '1024: không lỗi runtime ' + pg.errs.join(' | '));
await pg.close();

await br.close();
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
