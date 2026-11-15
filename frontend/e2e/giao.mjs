/* Giao nhận ("đồng ý GN-1…GN-4"), dữ liệu giả, 1440 · 390: POS Giao hàng (F8) + Thu hộ khi giao (COD) → F9 nút "Thu khi giao (COD)", phần thiếu là COD (cả khách mua nhanh),
   không ghi nợ → hoàn tất ghi "Thu khi giao (COD)" · không COD thì vẫn "Ghi nợ" · menu Giao nhận → #/giao-nhan (bản giả: báo cần máy chủ). Luồng phiếu giao: e2e giao-real. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const w = (t = 300) => pg.waitForTimeout(t), kb = pg.keyboard;
  try {
    await pg.goto(URL); await pg.evaluate(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
    await pg.fill('#q', '2*keo'); await w(300); await kb.press('Enter'); await w();
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    ok(/Ghi nợ/.test(await pg.locator('[data-pm=debt]').innerText()), 'chưa có giao: nút vẫn là "Ghi nợ"');
    await kb.press('Escape'); await w();
    await pg.locator('#q').focus(); await kb.press('F8'); await w(500);
    await pg.fill('#sh-n', 'Chị Mai'); await pg.fill('#sh-p', '0912222333'); await pg.fill('#sh-a', 'Ấp 3, xã Tân Phú'); await pg.getByLabel('Thu hộ khi giao (COD)').check();
    ok(await pg.locator('#sh-pay').isVisible() && /LƯU & THANH TOÁN · F9/.test(await pg.locator('#sh-pay').innerText()), 'F8-2: hộp Giao hàng có nút "LƯU & THANH TOÁN · F9"');
    if (W > 1000) { await pg.locator('#sh-a').focus(); await kb.press('F9'); } else await pg.click('#sh-pay');
    await pg.waitForSelector('#py-ok'); await w();
    ok(!(await pg.locator('#sh-a').count()), 'F8-2: lưu giao hàng rồi mở thẳng Thanh toán (' + (W > 1000 ? 'phím F9' : 'nút') + ')');
    ok(/Thu khi giao \(COD\)/.test(await pg.locator('[data-pm=debt]').innerText()) && !(await pg.locator('[data-pm=debt]').isDisabled()), 'giao + COD: nút "Thu khi giao (COD)" (khách mua nhanh vẫn chọn được)');
    ok(await pg.locator('[data-pm=debt]').getAttribute('aria-pressed') === 'true', 'bill giao có COD: F9 mở sẵn "Thu khi giao (COD)"');
    await pg.locator('[data-pm=debt]').click(); await w();
    ok(/Người giao thu/.test(await pg.getByTestId('pay-cod').innerText()) && /THU KHI GIAO \(COD\) TOÀN BỘ/.test(await pg.locator('[data-modal]').innerText()), 'chọn COD: "Người giao thu … khi giao", không ghi nợ');
    await pg.locator('[data-pm=cash]').click(); await w(); await pg.locator('#py-cash').fill('20.000'); await w();
    ok(/THIẾU → THU KHI GIAO \(COD\)/.test(await pg.locator('[data-modal]').innerText()), 'trả một phần tiền mặt: phần thiếu → COD (không phải "tự ghi nợ")');
    await pg.click('#py-ok'); await w(800);
    ok(/Thu khi giao \(COD\)/.test(await pg.locator('[data-modal]').innerText()), 'hoàn tất: ghi "Thu khi giao (COD)"');
    { const t = await pg.locator('[data-modal]').innerText(), m = t.match(/Thu hộ \(COD\)\s*([\d.]+)/), k = t.match(/Thu khi giao \(COD\)\s*([\d.]+)/);
      ok(m && k && m[1] === k[1], `bill: "Thu hộ (COD)" = phần thu khi giao (${m?.[1]}), không phải cả tổng`); }
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.click('button[aria-label="Mở menu chức năng"]'); await w(300); await pg.locator('aside[aria-label="Menu chức năng"]').getByText('Giao nhận').click(); await w(600);
    ok(/#\/giao-nhan/.test(pg.url()) && await pg.getByTestId('gn-mock').isVisible(), 'menu Giao nhận → #/giao-nhan (bản giả: báo cần máy chủ)');
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  } catch (e) { ok(false, 'lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/giao-${W}.png` }).catch(() => {}); }
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
