/* Bước 7b · I1 nhập khách / NCC + nợ đầu kỳ trên MÁY CHỦ THẬT (wireframe he-thong-nhap-xuat.html đã duyệt; "đồng ý M1–M6", 2026-10-12):
   mẫu + xuất cùng mẫu, kiểm tra không ghi (SĐT mất số 0, khách đã có giao dịch, nghi trùng theo tên), chỉ nhập dòng đúng, phiếu NĐ-…,
   nợ hiện ở Thu nợ (POS) + Công nợ NCC, CK mặc định NCC tự áp (PUR-23), hoàn tác lô NCC. Chạy qua e2e/real.sh sau sale7a-real (khách "Anh Tùng 7a" đã có HĐ). */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t);
const dl = async (sel) => { const [d] = await Promise.all([pg.waitForEvent('download'), pg.click(sel)]); return d.suggestedFilename(); };
/* Excel từng danh mục (T-1): nút xuất ở thẻ mở hộp Xuất (xem trước, quyền C) → XUẤT FILE */
const dlx = async (sel) => { await pg.click(sel); await pg.waitForSelector('[data-testid=xl-cnt]'); const [d] = await Promise.all([pg.waitForEvent('download'), pg.click('#xl-go')]); return d; };
const xx = async (sel) => { await pg.evaluate(() => { location.hash = '#/xuat-excel'; }); await pg.waitForSelector(sel); const d = await dlx(sel); await pg.evaluate(() => { location.hash = '#/nhap-xuat'; }); await pg.waitForSelector('#st-1'); return d; }; /* HT-2 C8: Xuất Excel là trang riêng */
const csv = (rows) => Buffer.from('﻿' + rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n'));
const login = async () => { if (await pg.locator('[data-testid=login]').count()) { await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await w(800); } };
const { call } = await asUser('Chủ');
const send = async (kind, name, rows) => {
  await pg.click('#st-2'); await w();
  await pg.locator('label', { hasText: { kh: 'Khách hàng + nợ đầu kỳ', ncc: 'Nhà cung cấp + nợ đầu kỳ' }[kind] }).click();
  await pg.setInputFiles('#file', { name, mimeType: 'text/csv', buffer: csv(rows) });
  await pg.waitForSelector('[data-testid=sum]');
};
const commit = async () => { await pg.click('#go4'); await w(300); await pg.click('#o-ok'); await w(); await pg.click('#b-go'); await pg.waitForSelector('[data-testid=done]'); return pg.textContent('[data-testid=done]'); };

await pg.goto(BASE + '#/nhap-xuat'); await pg.waitForSelector('[data-testid=login]'); await login();
await pg.waitForSelector('#t-kh');
await call('POST', 'purchase/suppliers', { name: 'NCC xuất thử ' + Date.now() % 100000, phone: '' }); /* DB mới không có NCC: 0 dòng thì XUẤT FILE khoá (đúng) */
ok(/mau-khach-no-dau-ky-v1\.xlsx/.test(await dl('#t-kh')) && /nha-cung-cap-\d{4}-\d{2}-\d{2}\.xlsx/.test((await xx('#x-ncc')).suggestedFilename()), 'thẻ Khách / NCC: tải mẫu, xuất NCC hiện tại');

/* 1 · khách + nợ đầu kỳ · real.sh làm mới DB mỗi bài → tự tạo khách "Anh Tùng 7a" đã có giao dịch (trước đây nhờ sale7a-real) */
if (!(await call('GET', 'sales/customers')).some((c) => c.id === 'c7a')) {
  await call('POST', 'sales/customers', { id: 'c7a', name: 'Anh Tùng 7a', type: 'than', member: true, group: 'Thợ', phone: '0903 777 412', limit: 100000 });
  await call('POST', 'catalog/products', { id: 'p7b', code: 'P7B', name: 'Hàng thử 7b', alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 10000, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
  await call('POST', 'inventory/adjust', { why: 'e2e 7b', lines: [{ pid: 'p7b', v: 5 }] });
  await call('POST', 'sales/invoices', { uid: 'imp7b-' + Date.now(), cid: 'c7a', group: 'Thợ', need: 10000, pay: { cash: 10000 }, discount: { type: 'vnd', val: 0 }, lines: [{ pid: 'p7b', vid: null, unit: 'cái', qty: 1, total: 10000 }] });
}
await send('kh', 'khach-no-dau-ky.csv', [
  ['Tên khách', 'SĐT', 'Nhóm giá', 'Loại khách', 'Địa chỉ', 'Hạn mức nợ', 'Nợ đầu kỳ', 'Điểm đầu kỳ', 'Ghi chú'],
  ['Thợ Lâm 7b', '0910 700 001', 'Thợ', '', '3 Lê Lợi', '5.000.000', '1.200.000', '40', ''],
  ['Cô Sáu 7b', '0910 700 002', '', 'Mua nhanh', '', '', '', '', 'hay lấy ống'],
  ['Cô Sáu sỉ', '903777221', '', '', '', '', '', '', ''],
  ['Anh Tùng 7a', '0903 777 412', '', '', '', '', '300.000', '', ''],
  ['Anh Tùng 7a Ng', '', 'Đại lý', '', '', '', '', '', ''],
]);
const sum = await pg.textContent('[data-testid=sum]');
ok(/5 dòng/.test(sum) && /2 mới/.test(sum) && /2 lỗi/.test(sum) && /1 nghi trùng/.test(sum), 'kiểm tra (chưa ghi): ' + sum);
ok(/1\.200\.000đ/.test(await pg.textContent('[data-testid=debt-sum]')), 'nợ đầu kỳ sẽ ghi 1.200.000đ');
const prev = await pg.textContent('[data-testid=prev]');
ok(/mất số 0 đầu/.test(prev) && /đã có giao dịch/.test(prev), 'lỗi từng dòng: SĐT 9 số, khách đã có giao dịch không nhận nợ đầu kỳ');
await pg.click('#f-dup'); await w(); await pg.selectOption('#dp-6', 'skip'); await w(300);
const d1 = await commit();
ok(/NĐ-\d{4}/.test(d1) && /1\.200\.000đ/.test(d1), 'đã nhập: ' + d1.trim().slice(0, 120));
const cs = await call('GET', 'sales/customers'), lam = cs.find((c) => c.name === 'Thợ Lâm 7b'), sau = cs.find((c) => c.name === 'Cô Sáu 7b');
ok(lam?.debt === 1200000 && lam.points === 40 && lam.group === 'Thợ' && sau?.type === 'than' && sau.memo === 'hay lấy ống', 'máy chủ: khách mới, nợ + điểm đầu kỳ, nhóm giá, ghi chú');

/* 2 · POS: Thu nợ thấy nợ đầu kỳ */
await pg.goto(BASE + '#/'); await w(1200); await login();
await pg.waitForSelector('[data-pid]'); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
await kb.press('Alt+d'); await w(500);
await pg.getByTestId('debt-list').getByText('Thợ Lâm 7b').click(); await w(800);
ok(/Nợ khác \(đầu kỳ/.test(await pg.getByTestId('debt-inv').innerText()), 'POS Thu nợ: Thợ Lâm 7b · Nợ khác (đầu kỳ) 1.200.000');
while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }

/* 3 · NCC + nợ phải trả đầu kỳ */
await pg.goto(BASE + '#/nhap-xuat'); await w(800); await login(); await pg.waitForSelector('#st-2');
await send('ncc', 'ncc-no-dau-ky.csv', [
  ['Tên NCC', 'SĐT', 'Mã số thuế', 'Địa chỉ', 'Người liên hệ', 'Chiết khấu mặc định', 'Nợ phải trả đầu kỳ'],
  ['Inox Việt 7b', '0283 555 010', '0312345678', 'Q. Tân Phú', 'Chị Mai', '3,5', '8.200.000'],
  ['Sơn Jotun ĐL', '0283 666 777', '', '', '', 'năm', ''],
]);
ok(/1 mới/.test(await pg.textContent('[data-testid=sum]')) && /"năm" không phải số/.test(await pg.textContent('[data-testid=prev]')), 'NCC: 1 mới, chiết khấu "năm" báo lỗi');
await commit();
const s1 = await call('GET', 'purchase'), inox = s1.sup.find((x) => x.name === 'Inox Việt 7b');
ok(s1.open[inox?.id] === 8200000 && inox.ck === 3.5, 'máy chủ: NCC mới, nợ đầu kỳ 8.200.000, CK mặc định 3,5%');

/* 4 · Mua hàng: Công nợ NCC + CK mặc định tự áp khi nhập từ NCC chưa từng mua (PUR-23) */
await pg.goto(BASE + '#/mua-hang'); await w(1200); await login(); await pg.waitForSelector('[role=tab]');
await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w(); /* Lát C: Công nợ NCC → Nhà cung cấp */
await pg.getByRole('button', { name: /Inox Việt 7b/ }).first().click(); await w();
ok(/8\.200\.000/.test(await pg.getByTestId('sup-debt').innerText()), 'Công nợ NCC: Inox Việt 7b 8.200.000');
await kb.press('n'); await pg.waitForSelector('#pn-sup');
await kb.type('Inox Việt 7b'); await w(); await kb.press('Enter'); await pg.waitForSelector('[data-testid=pn-sup-on]');
await kb.type('KEO-100'); await w(); await kb.press('Enter'); await w();
ok((await pg.locator('#pn-d-0').inputValue()).replace('.', ',') === '3,5', 'PUR-23: CK dòng tự điền 3,5% theo NCC');
while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }

/* 5 · hoàn tác lô NCC: NCC mới lưu trữ, nợ đầu kỳ đảo */
await pg.goto(BASE + '#/nhap-xuat'); await w(800); await login(); await pg.waitForSelector('[data-testid=hist]');
const lot = (await call('GET', 'imports')).find((l) => l.kind === 'ncc' && l.st === 'done');
await pg.click('#u-' + lot.no); await pg.waitForSelector('[data-testid=undo]');
ok(/Phiếu nợ đầu kỳ NĐ-…: ghi phiếu đảo/.test(await pg.textContent('[data-testid=undo]')), 'hộp hoàn tác nói rõ: NCC mới lưu trữ, phiếu nợ đầu kỳ ghi đảo');
await pg.click('#u-ok'); await w(1000);
const s2 = await call('GET', 'purchase');
ok(!s2.sup.some((x) => x.name === 'Inox Việt 7b') && !s2.open[inox.id], 'hoàn tác lô ' + lot.no + ': NCC lưu trữ, nợ đầu kỳ về 0');

ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
