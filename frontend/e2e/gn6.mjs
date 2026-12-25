/* GN2-6 "LƯU · không in" ("đồng ý GN-C1"), dữ liệu giả: Thanh toán (Ctrl+Enter) · Thu nợ (2 nút, bỏ ô tick in) · Thu cọc (2 nút, Ctrl+Enter). */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const w = (t = 250) => pg.waitForTimeout(t), kb = pg.keyboard, modal = () => pg.locator('[data-modal]').last();
await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
await pg.locator('[data-pid=keo]').click(); await w();
await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
ok(!await pg.locator('#py-save').count() && /^HOÀN TẤT · Enter/.test((await pg.locator('#py-ok').innerText()).replace(/\s+/g, ' ')), 'Thanh toán: không còn nút "LƯU · không in", nút chính "HOÀN TẤT · Enter"');
await kb.press('Control+Enter'); await w(600);
ok(/Phiếu sẽ in:\s*không in/.test(await modal().innerText()), 'Ctrl+Enter → lưu HĐ, phiếu in: không in');
while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
/* Thu nợ */
await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+d'); await w(400);
const first = modal().getByText('Anh Tùng – thợ điện').first(); if (await first.count()) { await first.click(); await w(400); }
ok(await pg.locator('#dt-save').count() === 1 && /THU NỢ & IN/.test(await pg.locator('#dt-ok').innerText()) && !(await modal().getByText('In phiếu thu K80').count()), 'Thu nợ: 2 nút LƯU · không in / THU NỢ & IN, bỏ ô tick in');
while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
/* Thu cọc */
await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[aria-label="Danh sách phiếu"]');
await pg.getByRole('tab', { name: /Đơn đặt/ }).click(); await w(); await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: 'DH-0003' }).click(); await w();
await pg.click('#o-dep'); await w(300);
ok(/LƯU · không in/.test(await pg.locator('#dp-save').innerText()) && /THU CỌC & IN/.test(await pg.locator('#dp-ok').innerText()), 'Thu cọc: 2 nút');
await pg.locator('#dp').fill('100.000'); await kb.press('Control+Enter'); await w(500);
ok(/Đã thu cọc 100\.000đ.* · không in/.test(await pg.locator('[role=status], [data-testid=toast-err]').innerText()), 'Ctrl+Enter → thu cọc, không in');
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
