/* KTM-1 ô Khách từng mua ("duyệt và code thẳng" 2026-12-15): hai hàng thẳng cột — Lần cuối giá · ngày · bao lâu · ×SL / Niêm yết giá · từ ngày đổi giá ·
   chênh +n (x%) nền cam khi niêm yết cao hơn · hai giá cùng cột trái · chạm ô vẫn thêm vào giỏ · không tràn 1280 / 390 / 320. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, cid = 'ktm' + T, f = (n) => Math.round(n).toLocaleString('vi-VN');
await call('POST', 'sales/customers', { id: cid, name: 'Chị KTM ' + T, type: 'than', member: false, group: 'Lẻ', phone: '0903 ' + String(T).padStart(6, '0'), limit: 0 });
/* bán keo 3 lon giá 20.000 (thấp hơn niêm yết) */
await call('POST', 'sales/invoices', { uid: 'ktm-' + T, cid, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 3, total: 60000 }], need: 60000, pay: { cash: 60000 }, discount: { type: 'vnd', val: 0 } });
const t0 = new Date(), dm = `${String(t0.getDate()).padStart(2, '0')}/${String(t0.getMonth() + 1).padStart(2, '0')}`;
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 860], [390, 844], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } };
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/ktm1-${W}-${n}.png` }) : null);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    await kb.press('F4'); await w(); await pg.fill('[aria-label="Tìm khách"]', 'KTM ' + T); await w(500); await pg.locator('[data-testid=cust-list] button').first().click(); await w(800); await esc();
    await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+h'); await w(600); await pg.waitForSelector('[data-hist^="keo|"]', { timeout: 8000 });
    const ht = pg.locator('[data-hist^="keo|"]').first();
    const lt = await ht.getByTestId('h-last').innerText(), nt = await ht.getByTestId('h-now').innerText(), now = +(nt.match(/Niêm yết\s+([\d.]+)/)?.[1] ?? '0').replace(/\./g, '');
    ok(/^Lần cuối\s+20\.000\s+/.test(lt) && lt.includes(dm + ' · hôm nay') && /×3/.test(lt), `${W}: hàng Lần cuối: 20.000 · ${dm} · hôm nay · ×3 (${lt.replace(/\s+/g, ' ')})`);
    ok(now > 20000, `${W}: hàng Niêm yết: ${f(now)} theo nhóm giá khách`);
    const dv = await ht.getByTestId('h-dv').innerText().catch(() => ''), pc = Math.round((now - 20000) / 20000 * 100);
    ok(dv.replace(/\s+/g, ' ') === `+${f(now - 20000)} (${pc}%)` && await ht.getByTestId('h-dv').evaluate((e) => e.className.includes('bg-warning')), `${W}: chênh ${dv} nền cam (niêm yết cao hơn)`);
    const pa = await ht.getByTestId('h-pa').count();
    ok(!pa || /^từ \d\d\/\d\d(\/\d\d)? · /.test(await ht.getByTestId('h-pa').innerText()), `${W}: ngày niêm yết "từ dd/mm · bao lâu" (${pa ? 'có mốc' : 'hàng chưa có mốc đổi giá'})`);
    const al = await ht.evaluate((e) => { const b = [...e.querySelectorAll('[data-testid=h-last] b, [data-testid=h-now] b')].map((x) => Math.round(x.getBoundingClientRect().left)); return b.length === 2 && b[0] === b[1]; });
    ok(al, `${W}: hai giá thẳng cột`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-hist] *')].every((e) => e.scrollWidth <= e.clientWidth + 2 || getComputedStyle(e).overflowX !== 'visible')), `${W}: ô không tràn`);
    await shot('hist');
    const n0 = await pg.locator('[data-testid=line]').count();
    await ht.click(); await w(500); await esc();
    ok(await pg.locator('[data-testid=line]').count() === n0 + 1 || (await ht.getByTestId('t-qty').count()) === 1, `${W}: chạm ô → thêm vào giỏ`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang' + (errs.length ? ': ' + errs[0] : ''));
await br.close();
console.log(fail ? `KTM1 FAIL ${fail}` : 'KTM1 ALL PASS');
process.exit(fail ? 1 : 0);
