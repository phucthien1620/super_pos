/* Dữ liệu & sao lưu với máy chủ THẬT ("đồng ý T-1…T-5"): chip ⚠ trên POS khi quá 24 giờ chưa sao lưu (B5) → bấm mở màn · danh sách bản trong thư mục sao lưu
   · Sao lưu ngay (Alt+S) qua lệnh sao lưu (real.sh: lệnh giả thay container backup) → hết chip · Tải về: sai PIN báo còn mấy lần, đúng PIN tải đúng file
   · máy chủ tự chặn: Người nhà không sao lưu / tải, tên file lạ (../) không tải được. Chạy qua e2e/real.sh. */
import { writeFileSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const ST = process.env.BACKUP_STATUS, { call } = await asUser('Chủ'), nha = await asUser('Cô Hoa');
writeFileSync(ST, `last=${Math.floor(Date.now() / 1000) - 26 * 3600}\nfile=dem-mau.sql.gz\nsize=40\nerr=\n`); /* 26 giờ chưa sao lưu */
const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
await pg.goto(BASE + '#/');
await pg.waitForSelector('[data-testid=login]');
await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
await pg.waitForSelector('[data-pid]'); await w(800); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }

ok(/Chưa sao lưu 26 giờ/.test(await txt('[data-testid=bk-chip]')), 'B5: POS có chip ⚠ "Chưa sao lưu 26 giờ"');
await pg.setViewportSize({ width: 390, height: 844 }); await w(500);
ok(await pg.locator('[data-testid=bk-chip]').isVisible() && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '390: chip vẫn thấy, không cuộn ngang');
await pg.setViewportSize({ width: 1440, height: 900 }); await w(300);
await pg.click('[data-testid=bk-chip]'); await w(800);
ok(/#\/du-lieu$/.test(pg.url()) && /Chưa sao lưu 26 giờ/.test(await txt('[data-testid=bk-st]')), 'bấm chip → màn Dữ liệu & sao lưu, thẻ đỏ');
ok(await pg.locator('[data-testid=bk-list] [data-f="dem-20261019-020001.sql.gz"]').count() === 1, 'danh sách đọc từ thư mục sao lưu của máy chủ');
await kb.press('Alt+s'); await w(1500);
const made = await pg.locator('[data-testid=bk-list] [data-f]').first().getAttribute('data-f');
ok(/^tay-\d{8}-\d{6}\.sql\.gz$/.test(made) && /✔ Đã sao lưu/.test(await txt('[data-testid=bk-st]')), 'Alt+S → máy chủ sao lưu, bản Bấm tay lên đầu, thẻ xanh: ' + made);
await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-pid]'); await w(800);
ok(!(await pg.locator('[data-testid=bk-chip]').count()), 'sao lưu xong → hết chip trên POS');
/* tải về */
await pg.evaluate(() => { location.hash = '#/du-lieu'; }); await w(800);
await pg.locator(`[data-dl="${made}"]`).click(); await w();
await kb.type('111111'); await kb.press('Enter'); await w(600);
ok(/PIN không đúng.*còn 4 lần/.test(await txt('#dl-e')), 'sai PIN: máy chủ báo, còn 4 lần trước khi khoá');
const dlP = pg.waitForEvent('download');
await kb.type('204816'); await kb.press('Enter');
const d = await dlP;
ok(d.suggestedFilename() === made && readFileSync(await d.path()).toString() === 'sao-luu-gia ' + made, 'đúng PIN: tải đúng file từ máy chủ');
/* máy chủ tự kiểm (không tin giao diện) */
const e1 = await nha.call('POST', 'system/backups').catch((e) => e.message);
const e2 = await nha.call('POST', 'system/backups/download', { f: made, pin: '204816' }).catch((e) => e.message);
const e3 = await call('POST', 'system/backups/download', { f: '../db.sqlite3', pin: '204816' }).catch((e) => e.message);
ok(/403/.test(e1) && /403/.test(e2) && /404/.test(e3), 'máy chủ chặn: Người nhà không sao lưu / tải; tên file lạ (../) không tải được');
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
