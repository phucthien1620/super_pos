/* RST trên MÁY CHỦ THẬT ("đồng ý RSTC1…C6", wireframe xoa-sach.html · t128): thẻ "Xoá dữ liệu làm lại" ở màn Dữ liệu & sao lưu —
   chỉ Chủ thấy (Người nhà không thấy, máy chủ trả 403), số lượng hai mức đọc từ máy chủ, nút Chép lệnh, KHÔNG có nút xoá, không tràn. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), nha = await asUser('Cô Hoa');
const api = await call('GET', 'system/reset');
ok(api.prod === false && api.l1.length && api.l2.some(([k]) => k === 'Hàng hoá'), 'máy chủ: số lượng hai mức · ' + JSON.stringify(api.l2.slice(0, 2)));
ok(await nha.call('GET', 'system/reset').then(() => false, () => true), 'Người nhà gọi API thẻ → bị chặn');
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const login = async (who) => {
    await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.evaluate(() => { location.hash = '#/du-lieu'; }); await pg.waitForSelector('[data-testid=bk-guide]'); await w(800);
  };
  try {
    await login('Chủ');
    const card = pg.getByTestId('rst-card');
    await card.scrollIntoViewIfNeeded();
    const hd = api.l1.find(([k]) => k === 'Hoá đơn bán')[1];
    ok(new RegExp(`Hoá đơn bán\\s*${hd.toLocaleString('vi-VN')}`).test(await card.getByTestId('ct1').innerText()) && /Hàng hoá/.test(await card.getByTestId('ct2').innerText()) &&
      !/Hàng hoá/.test(await card.getByTestId('ct1').innerText()), `${W}: Chủ thấy thẻ, số lượng hai mức từ máy chủ (hoá đơn ${hd})`);
    ok(/Đang dùng thử · xoá cần gõ "XOA TAT CA"/.test(await card.getByTestId('rst-st').innerText()), `${W}: trạng thái dùng thử`);
    ok(!(await card.locator('button', { hasText: /xoá/i }).count()), `${W}: không có nút xoá`);
    await card.locator('[data-copy="2"]').focus(); await kb.press('Enter'); await w();
    ok(/Đã chép lệnh: bash deploy\/resetdata\.sh all/.test(await pg.locator('body').innerText()), `${W}: bàn phím Enter ở nút Chép → báo đã chép lệnh mức 2`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && await card.evaluate((c) => c.scrollWidth <= c.clientWidth + 1) &&
      await card.locator('code.truncate').evaluateAll((cs) => cs.every((c) => c.getBoundingClientRect().height < 30)), `${W}: không tràn, câu lệnh một dòng`);
    await ctx.clearCookies(); await login('Cô Hoa');
    ok(!(await pg.getByTestId('rst-card').count()), `${W}: Người nhà không thấy thẻ`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/rst-' + W + '.png', fullPage: true }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
