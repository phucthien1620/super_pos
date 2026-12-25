/* Nhập / xuất dữ liệu thật (IMP-01..12): tải mẫu, xuất, nhập 2.000 dòng (kiểm tra không ghi, lỗi, nghi trùng, chỉ dòng đúng), hoàn tác lô. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { asUser, BASE } from './seed.mjs';

const shots = join(tmpdir(), 'spos-shots');
mkdirSync(shots, { recursive: true });
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 1366, height: 800 }, acceptDownloads: true });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t);
const dl = async (sel) => { const [d] = await Promise.all([pg.waitForEvent('download'), pg.click(sel)]); return d.suggestedFilename(); };
/* Excel từng danh mục (T-1): nút xuất ở thẻ mở hộp Xuất (xem trước, quyền C) → XUẤT FILE */
const dlx = async (sel) => { await pg.click(sel); await pg.waitForSelector('[data-testid=xl-cnt]'); const [d] = await Promise.all([pg.waitForEvent('download'), pg.click('#xl-go')]); return d; };
const xx = async (sel) => { await pg.evaluate(() => { location.hash = '#/xuat-excel'; }); await pg.waitForSelector(sel); const d = await dlx(sel); await pg.evaluate(() => { location.hash = '#/nhap-xuat'; }); await pg.waitForSelector('#st-1'); return d; }; /* HT-2 C8: Xuất Excel là trang riêng */
const txt = (s) => pg.textContent(s);

/* 2.000 dòng CSV: 1.990 hàng mới, 1 cập nhật (KEO-100), 1 nghi trùng, 8 lỗi */
const head = ['Mã SP', 'Tên hàng', 'Nhóm hàng', 'ĐV gốc', 'Giá lẻ', 'Vốn', 'Tồn đầu', 'Mã vạch'];
const rows = [];
for (let i = 0; i < 1990; i++) rows.push([`OC-${i}`, `Ốc vít inox M${4 + (i % 8)} × ${10 + i} mm`, 'Điện nước > Van & phụ kiện', 'con', 300 + (i % 9) * 100, 200, i % 50, i % 3 ? '' : '0893' + (200000000 + i)]);
rows.push(['KEO-100', '', '', '', '26.000', '', '', '']);
rows.push(['K2', 'Keo dan ong', 'Sơn', 'lon', '23000', '', '', '']);
for (let i = 0; i < 8; i++) rows.push([`BAD-${i}`, i % 2 ? '' : 'Lỗi nhóm', i % 2 ? 'Sơn' : 'Điện nước', 'cái', i === 4 ? '12.5OO' : '1000', '', '', '']);
const csv = '﻿' + [head, ...rows].map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');

await pg.goto(BASE + '#/nhap-xuat');
await pg.waitForSelector('[data-testid=login]');
await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
await pg.waitForSelector('#t-dm');
ok(/mau-danh-muc-v1\.xlsx/.test(await dl('#t-dm')), 'Tải mẫu .xlsx (Alt+T)');
ok(/danh-muc-\d{4}-\d{2}-\d{2}\.xlsx/.test((await xx('#x-dm')).suggestedFilename()), 'Xuất danh mục hiện tại (cùng mẫu, qua hộp Xuất)');
await pg.click('[data-testid=nx-guide] summary'); /* HT-2: hướng dẫn gập mặc định */
const gcol = await pg.$$eval('details table tbody tr td:first-child', (t) => t.map((x) => x.textContent));
ok(gcol.includes('Giá Thợ') && gcol.includes('Giá Đại lý') && gcol.includes('Thương hiệu') && !gcol.some((x) => x.includes('·')) && /để trống ô/.test(await txt('[data-testid=guide-cap]')),
  'IMP-13: hướng dẫn mỗi cột một dòng (Giá Thợ, Giá Đại lý theo nhóm giá thật), không gộp bằng dấu ·');
await pg.click('#go2'); await w();
const t0 = Date.now();
await pg.setInputFiles('#file', { name: 'danh-muc-2000.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
await pg.waitForSelector('[data-testid=sum]', { timeout: 120000 });
const secs = ((Date.now() - t0) / 1000).toFixed(1);
const sum = await txt('[data-testid=sum]');
ok(/2\.000 dòng/.test(sum) && /1\.990 mới/.test(sum) && /1 cập nhật/.test(sum) && /8 lỗi/.test(sum) && /1 nghi trùng/.test(sum), `kiểm tra 2.000 dòng trong ${secs} giây: ${sum}`);
const { call } = await asUser('Chủ');
const before = (await call('GET', 'catalog')).products, keo0 = before.find((p) => p.code === 'KEO-100').base;
ok(!before.some((p) => p.code === 'OC-0'), 'kiểm tra xong: máy chủ chưa ghi gì');
ok(await pg.locator('#f-err').getAttribute('aria-pressed') === 'true' && /nhóm lá/.test(await txt('[data-testid=prev]')) && /"12.5OO" không phải số tiền/.test(await txt('[data-testid=prev]')), 'mở sẵn mục Lỗi: lý do từng dòng');
ok(await pg.locator('[data-testid=prev] td.outline-2').count() >= 4, 'ô sai được tô');
ok(/-loi\.xlsx/.test(await dl('#b-errf')), 'Tải file lỗi');
await pg.click('#f-upd'); await w();
ok((await txt('[data-testid=prev]')).includes(`Giá lẻ: ${keo0.toLocaleString('vi-VN')} → 26.000`), 'dòng cập nhật: giá cũ → mới');
await pg.click('#f-new'); await w();
ok(await pg.locator('[data-testid=prev] tbody tr').count() === 50 && await pg.locator('#more').isVisible(), '50 dòng một lần + Xem thêm');
await pg.click('#f-dup'); await w();
ok(/giống "Keo dán ống" \(KEO-100\)/.test(await txt('[data-testid=prev]')), 'nghi trùng: giống hàng cũ');
await pg.screenshot({ path: join(shots, 'real-import-check.png'), fullPage: false });
await pg.click('#go4'); await pg.waitForSelector('#b-go', { timeout: 120000 }); await w(); /* kiểm lại 2.000 dòng ~40 giây trên PostgreSQL */
ok(await pg.locator('#b-go').isDisabled() && /nghi trùng chưa chọn/.test(await txt('#blk')), 'bước 4: khoá vì nghi trùng chưa chọn');
await pg.click('#st-4'); await w(); /* NX-2: bước 3 = Ghép cột, 4 = Kiểm tra */
await pg.click('#b-dupnew'); await w();
await pg.click('#go4'); await pg.waitForSelector('#b-go', { timeout: 120000 }); await w(); /* kiểm lại 2.000 dòng ~40 giây trên PostgreSQL */
ok(await pg.locator('#b-go').isDisabled() && /Còn 8 dòng lỗi/.test(await txt('#blk')), 'tất cả hoặc không: còn lỗi thì khoá');
await pg.check('#o-ok'); await w();
ok(/Nhập 1\.992 dòng/.test(await txt('#b-go')) && /tự sao lưu/.test(await txt('[data-testid=confirm]')), 'chỉ dòng đúng: Nhập 1.992 dòng; báo tự sao lưu (≥ 500 dòng)');
await kb.press('Control+Enter');
await pg.waitForSelector('[data-testid=done]', { timeout: 120000 });
const done = await txt('[data-testid=done]');
ok(/Đã nhập xong lô NX-0001/.test(done) && /1\.991 mới · 1 cập nhật/.test(done) && /phiếu TĐ-0001/.test(done), 'Ctrl+Enter: ' + done.slice(0, 80));
ok(/Sao lưu trước khi ghi: truoc-NX-0001-\d{8}-\d{6}\.sql\.gz/.test(done), 'lô ≥ 500 dòng: máy chủ tự sao lưu trước khi ghi, báo tên bản (real.sh: lệnh sao lưu giả)');
const after = await call('GET', 'catalog');
const oc = after.products.find((p) => p.code === 'OC-3');
ok(after.products.length === before.length + 1991 && oc.barcode === '0893200000003' && oc.stock === 3, 'máy chủ: 1.991 hàng mới, giữ số 0 đầu mã vạch, tồn đầu vào sổ');
ok(after.products.find((p) => p.code === 'KEO-100').base === 26000, 'KEO-100 cập nhật giá');
ok(/NX-0001/.test(await txt('[data-testid=hist]')), 'lịch sử lô');
await pg.click('#u-NX-0001'); await w();
await pg.click('#u-ok'); await w(3000);
ok(/Đã hoàn tác/.test(await txt('[data-testid=hist]')), 'hoàn tác lô');
const back = await call('GET', 'catalog');
ok(back.products.find((p) => p.code === 'KEO-100').base === keo0 && back.products.find((p) => p.code === 'OC-3').st === 'luu' && back.products.find((p) => p.code === 'OC-3').stock === 0,
  'sau hoàn tác: giá cũ trở lại, hàng mới vào lưu trữ, tồn đầu bị đảo');
/* xuất ra rồi nhập lại y nguyên: không đổi gì */
const d = await xx('#x-dm');
await pg.click('#st-1'); await w();
await pg.click('#go2'); await w();
await pg.setInputFiles('#file', await d.path());
await pg.waitForSelector('[data-testid=sum]', { timeout: 120000 });
ok(/không đổi/.test(await txt('[data-testid=sum]')) && !/mới|cập nhật|lỗi/.test((await txt('[data-testid=sum]')).split(':')[1]), 'xuất ra nhập lại y nguyên: chỉ "không đổi" · ' + (await txt('[data-testid=sum]')).slice(0, 90));
ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'không tràn ngang');
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
