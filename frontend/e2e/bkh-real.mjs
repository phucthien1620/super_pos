/* BKH-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-24, wireframe bkh-1.html) · Mẫu in › Bill khách, 1280 / 390 / 320:
   xem trước khách lẻ: "Kính gửi Quý Khách" + Khách / SĐT mỗi thứ một dòng, không chữ "Khách mua nhanh" · sửa dòng chào (Enter lưu máy chủ,
   tải lại vẫn còn) · tắt Thu ngân → còn dòng Máy · không tràn K80 / A5 / A4. Cuối bài trả dòng chào + khối về mặc định. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const pv = async () => (await pg.getByTestId('previews').innerText()).replace(/\u00a0/g, ' '); /* phiếu dùng khoảng trắng không ngắt dòng */
  const open = async () => { await pg.locator('[data-t="Bill khách"]').click(); await w(500); await pg.click('#hi-pv-le'); await w(400); };
  let st = '';
  try {
    await pg.goto(BASE + '#/mau-in'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-t="Bill khách"]'); await w(800);
    st = 'xem trước'; await open();
    let t = await pv();
    ok(t.includes('Kính gửi Quý Khách') && /Anh Ba/.test(t) && /0912 345 678/.test(t) && !t.includes('Khách mua nhanh'), `${W}: khách lẻ: dòng chào + tên + SĐT, không "Khách mua nhanh"`);
    const ov = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.prt-kv span')].some((e) => e.scrollWidth > e.clientWidth + 1));
    ok(!ov, `${W}: trang + phiếu xem trước không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bkh-${W}.png` }).catch(() => {});
    if (W === 1280) {
      st = 'sửa dòng chào';
      await pg.fill('#hi-in', 'Cảm ơn Quý Khách'); await kb.press('Enter'); await w(1200);
      ok((await pv()).includes('Cảm ơn Quý Khách'), `${W}: sửa dòng chào → xem trước đổi`);
      await pg.reload(); await pg.waitForSelector('[data-t="Bill khách"]'); await w(800); await open();
      ok(await pg.locator('#hi-in').inputValue() === 'Cảm ơn Quý Khách', `${W}: tải lại vẫn "Cảm ơn Quý Khách" (lưu máy chủ)`);
      st = 'thu ngân';
      await pg.getByLabel('Thu ngân', { exact: true }).uncheck(); await w(300);
      t = await pv();
      ok(!t.includes('Thu ngân') && /Máy/.test(t), `${W}: tắt Thu ngân → chỉ còn dòng Máy`);
      await pg.getByLabel('Máy (tên máy / quầy)').uncheck(); await w(300);
      ok(!/Máy\s*:?\s*\S/.test((await pv()).replace(/Máy in/g, '')), `${W}: tắt cả Thu ngân + Máy → không in dòng này`);
      await pg.getByLabel('Thu ngân', { exact: true }).check(); await pg.getByLabel('Máy (tên máy / quầy)').check();
      await pg.fill('#hi-in', 'Kính gửi Quý Khách'); await kb.press('Enter'); await w(1000);
    }
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bkh-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `bkh-real: ${fail} FAIL` : 'bkh-real: ALL PASS'); process.exit(fail ? 1 : 0);
