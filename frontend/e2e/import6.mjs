/* Bước 6 · Phần A (DUYỆT WIREFRAME Hệ thống · Nhập/xuất dữ liệu 2026-10-11) với MÁY CHỦ THẬT:
   I2 gợi ý sắp xếp (file chỉ Tên hàng; Enter / E / Del; chưa quyết = giữ như file; kiểm tra lại trước khi ghi) · IMP-14 nhóm mới từ file (sửa tên / bỏ, hoàn tác lô xoá).
   Chạy qua e2e/real.sh (SUITES=import6) */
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
const pg = await br.newPage({ viewport: { width: 1366, height: 900 } });
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t), txt = async (s) => ((await pg.textContent(s)) ?? '').replace(/\s+/g, ' ');
const { call } = await asUser('Chủ');
const csv = (head, rows) => Buffer.from('﻿' + [head, ...rows].map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n'));
const prods = async () => Object.fromEntries((await call('GET', 'catalog')).products.map((p) => [p.name, p]));
const catNames = async () => { const out = {}; const walk = (ns, pre) => ns.forEach((n) => { const p = [...pre, n.name]; out[p.join(' > ')] = n.id; walk(n.children ?? [], p); }); walk((await call('GET', 'catalog')).cats, []); return out; };

await pg.goto(BASE + '#/nhap-xuat');
await pg.waitForSelector('[data-testid=login]');
await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
await pg.waitForSelector('#t-dm');
ok(/chỉ cần cột Tên hàng/.test(await txt('[data-testid=min-file]')), 'bước 1: file tối thiểu chỉ cần cột Tên hàng');

/* ---- I2: file chép từ sổ tay ---- */
const sotay = [['Keo dán ống Tiền Phong 200g', 32000, 10], ['Keo dán ống Tiền Phong 200g', 32000, 8], ['Ống luồn BM phi 20', 9000, 100], ['Ống luồn BM phi 25', 12000, 60],
  ['Ống luồn Bình Minh D32', 16000, 40], ['Van khóa nước', 85000, 6], ['Băng keo đen thùng 24 cuộn', 6000, 96], ['Bộ lục giác 9 cây', 95000, 5]];
await pg.click('#go2'); await w();
await pg.setInputFiles('#file', { name: 'so-tay.csv', mimeType: 'text/csv', buffer: csv(['Tên hàng', 'Giá lẻ', 'Tồn đầu'], sotay) });
await pg.waitForSelector('[data-testid=sug-tab]', { timeout: 20000 }); await w(300);
ok(await pg.evaluate(() => document.activeElement?.id === 'sg-0'), 'mở thẳng tab Gợi ý sắp xếp, con trỏ ở thẻ đầu');
const n = await pg.locator('[data-testid=sug]').count();
ok(n >= 6 && /0\/|\d+\/\d+/.test(await txt('#f-sug')), `${n} thẻ gợi ý · ${await txt('#f-sug')}`);
ok(/không gửi dữ liệu ra ngoài/.test(await txt('[data-testid=sug-head]')) && /giữ như file/.test(await txt('[data-testid=sug-head]')), 'nói rõ chạy trong máy, chưa quyết = giữ như file');
const card = (t) => pg.locator('[data-testid=sug]', { hasText: t });
ok(await card('Nghi trùng trong file').count() === 1 && await card('Gộp thành hàng nhiều loại').count() === 1 && await card('Chuẩn cách viết').count() === 1 && await card('Đơn vị phụ lấy từ tên').count() === 1,
  'có thẻ nghi trùng · gộp nhiều loại · chuẩn cách viết · đơn vị phụ');
ok(/Ø/.test(await txt('[data-testid=sug]:has-text("Gộp thành hàng nhiều loại") table')), 'thẻ gộp có lưới Ø xem trước');
await kb.press('Enter'); await w();
ok(await pg.evaluate(() => document.querySelector('#sg-0').dataset.st === 'ok' && document.activeElement.id === 'sg-1'), 'Enter = đồng ý, sang thẻ kế');
await card('Gộp thành hàng nhiều loại').focus(); await kb.press('e'); await w();
ok(await pg.evaluate(() => document.activeElement.id === 'sge'), 'E = sửa');
await kb.press('Control+a'); await kb.type('Ống luồn điện Bình Minh'); await kb.press('Enter'); await w();
ok(/Đã đồng ý \(đã sửa\)/.test(await txt('[data-testid=sug]:has-text("Gộp thành hàng nhiều loại")')), 'sửa → đồng ý (đã sửa)');
await card('Chuẩn cách viết').focus(); await kb.press('Delete'); await w();
ok(/Bỏ qua · giữ như file/.test(await txt('[data-testid=sug]:has-text("Chuẩn cách viết")')), 'Del = bỏ qua (giữ như file)');
await pg.screenshot({ path: join(shots, 'import6-sug.png'), fullPage: true });
await pg.click('#go4'); await pg.waitForSelector('[data-testid=confirm]', { timeout: 20000 }); await w(300);
ok(/chưa quyết: giữ như file/.test(await txt('[data-testid=c-sug]')), 'bước 4: báo số gợi ý chưa quyết = giữ như file: ' + await txt('[data-testid=c-sug]'));
await pg.click('#c-sug-back'); await w(300);
await pg.click('#sg-all'); await w();
ok(/Gợi ý sắp xếp 0\//.test(await txt('#f-sug')), 'Đồng ý tất cả còn lại → 0 chưa quyết');
await pg.click('#f-all'); await pg.waitForSelector('[data-testid=prev]', { timeout: 20000 }); await w(500);
ok(/theo gợi ý/.test(await txt('[data-testid=prev]')) && /Gộp vào dòng/.test(await txt('[data-testid=prev]')), 'bảng sau kiểm tra lại: nhãn "theo gợi ý", dòng trùng gộp vào dòng đầu');
await pg.click('#go4'); await pg.waitForSelector('[data-testid=confirm]', { timeout: 20000 }); await w(300);
await kb.press('Control+Enter'); await pg.waitForSelector('[data-testid=done]', { timeout: 30000 });
let ps = await prods();
const ol = ps['Ống luồn điện Bình Minh'];
ok(ol && Object.keys(ol.variants.stock).sort().join() === '20,25,32' && ol.brand === 'Bình Minh', 'máy chủ: 3 dòng → 1 hàng nhiều loại Ø20/25/32, thương hiệu Bình Minh');
const keo = ps['Keo dán ống Tiền Phong 200g'];
ok(keo && keo.stock === 18 && keo.brand === 'Tiền Phong', 'máy chủ: 2 dòng trùng → 1 hàng, tồn cộng 18, thương hiệu Tiền Phong');
ok(!!ps['Van khóa nước'] && !ps['Van khoá nước'], 'gợi ý chuẩn cách viết bị bỏ qua: tên giữ như file (khóa)');
ok(ps['Băng keo đen thùng 24 cuộn']?.units.map((u) => u.n + u.f).join() === 'cuộn1,thùng24', 'máy chủ: ĐV gốc cuộn + thùng 24');
ok(ps['Bộ lục giác 9 cây']?.cat === 'chua-phan-nhom', 'không đoán được nhóm → Chưa phân nhóm');

/* ---- IMP-14: nhóm mới ---- */
await pg.click('#st-2'); await w();
await pg.setInputFiles('#file', { name: 'nhom-moi.csv', mimeType: 'text/csv', buffer: csv(['Mã SP', 'Tên hàng', 'Nhóm hàng', 'ĐV gốc', 'Giá lẻ'],
  [['KIM-1', 'Kìm điện 6 inch', 'Dụng cụ > Cầm tay > Kìm', 'cái', 85000], ['TV-1', 'Tua vít 2 đầu', 'Dụng cụ > Cầm tay > Tua vít', 'cái', 25000], ['TH-1', 'Thước cuộn 5 m', 'Dụng cụ > Đo', 'cái', 45000],
    ['P4-1', 'Co PPR 25', 'Điện nước > Ống nhựa > PPR > Ø25', 'cái', 6000], ['DD-1', 'Dây điện Cadivi 1.5', 'Điện nước > Dây điện', 'm', 9500]]) });
await pg.waitForSelector('[data-testid=newcat]', { timeout: 20000 }); await w(300);
ok(/Nhóm mới trong file \(6\)/.test(await txt('[data-testid=newcat]')) && /Điện nước · đã có/.test(await txt('[data-testid=newcat]')), 'khung Nhóm mới: 6 nhóm, nhóm đã có (Điện nước) ghi xám');
ok(/quá 3 cấp/.test(await txt('[data-testid=prev]')), 'quá 3 cấp → lỗi dòng');
await pg.fill('[aria-label="Tên nhóm mới Dụng cụ > Đo"]', 'Dụng cụ đo'); await kb.press('Tab'); await w(1500);
await pg.locator('[data-path="Dụng cụ > Cầm tay > Tua vít"] label', { hasText: /^Bỏ$/ }).click(); await w(1500); /* HH-9C5: Tạo mới / Đưa vào nhóm có sẵn / Bỏ */
ok(/đã bỏ ở khung Nhóm mới/.test(await txt('[data-testid=prev]')) || /đã bỏ ở khung Nhóm mới/.test(await (async () => { await pg.click('#f-err'); await w(); return txt('[data-testid=prev]'); })()), 'bỏ nhóm → dòng của nhóm thành lỗi, có cách gỡ');
await pg.click('#go4'); await pg.waitForSelector('[data-testid=confirm]', { timeout: 20000 }); await w(300);
ok(/Tạo 5 nhóm mới/.test(await txt('[data-testid=c-cat]')), 'bước 4: ' + await txt('[data-testid=c-cat]'));
await pg.check('#o-ok'); await w(); await kb.press('Control+Enter'); await pg.waitForSelector('[data-testid=done]', { timeout: 30000 }); await w(800);
let cs = await catNames();
ok(cs['Dụng cụ > Cầm tay > Kìm'] && cs['Dụng cụ > Dụng cụ đo'] && cs['Điện nước > Dây điện'] && !cs['Dụng cụ > Cầm tay > Tua vít'], 'máy chủ: tạo nhóm mới, đổi tên giữ, nhóm bỏ không tạo');
ok(/5 nhóm mới/.test(await txt('[data-testid=hist] tbody tr:first-child')), 'lịch sử lô ghi số nhóm mới');
await pg.click('[data-testid=hist] tbody tr:first-child button[id^=u-]'); await w(300);
ok(/Nhóm mới tạo trong lô \(5\)/.test(await txt('[data-testid=undo]')), 'hoàn tác: nói rõ xoá nhóm mới');
await pg.click('#u-ok'); await w(1500);
cs = await catNames();
ok(!Object.keys(cs).some((k) => k.startsWith('Dụng cụ')) && !cs['Điện nước > Dây điện'] && cs['Điện nước'], 'hoàn tác lô: nhóm mới đã xoá, nhóm cũ giữ');
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
