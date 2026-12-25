/* Lỗi 2026-11-29 trên MÁY CHỦ THẬT, 1280 / 390 / 320: tem khách lấy sau in khác máy in ở mỗi máy quầy (theo lựa chọn tem Dịch vụ lưu riêng từng máy).
   Sửa: Cài đặt › Máy in › "Tem gói khách lấy sau" chung mọi máy (shop.lsMay). Máy này đã chọn K80 ở Dịch vụ → cài chung "Máy in tem" → In lại tem đi máy tem;
   đổi chung sang K80 → đi K80 · không tràn, không lỗi JS. Tên, số là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const keo = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
const last = async (no) => (await call('GET', 'print/jobs')).jobs.find((j) => j.title.startsWith('Tem ' + no));
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, tag = `${W}-${T}`;
  const A = await call('POST', 'sales/customers', { name: `Chị Tư LS2 ${tag}`, type: 'than', group: 'Lẻ', member: false, phone: '09' + String(T).padStart(5, '0') + String(W).slice(-3), limit: 0, debt: 0, points: 0, notes: [], billOpts: {} });
  const b = await call('POST', 'sales/invoices', { uid: 'ls2b-' + tag, cid: A.id, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: keo.saleUnit, qty: 1, total: keo.base }], need: keo.base, pay: { cash: keo.base }, discount: { type: 'vnd', val: 0 }, lay: { k: 2 } });
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(() => { try { localStorage.setItem('spos.sc.may', 'k80'); } catch { /* */ } }); /* máy này từng chọn "K80 (cắt rời)" ở tiếp nhận sửa chữa */
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const reprint = async () => {
    await pg.goto(BASE + '#/giao-nhan'); await pg.waitForSelector('#gn-q'); await w(600); if (!(await pg.locator('#gn-lay').isVisible())) { await pg.click('#gn-flt'); await w(300); } /* GN-8: điện thoại lọc nằm trong nút Lọc */
    await pg.click('#gn-lay'); await w(400); await pg.locator(`[data-pg="${b.ship}"]`).getByText(b.ship, { exact: true }).click(); /* giữa thẻ là SĐT (gọi) */ await w(500);
    await pg.click('#pg-tem'); await w(1200); await esc();
  };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    for (const [v, dev] of [['tem', 'tem'], ['k80', 'k80']]) {
      s = 'Cài đặt › Máy in ' + v;
      await pg.goto(BASE + '#/cai-dat?m=prn'); await pg.waitForSelector('[data-testid=prn-ls]'); await w(500);
      await pg.locator(`[data-lsm=${v}]`).click(); await w(900);
      ok((await call('GET', 'catalog')).shop.lsMay === v && await pg.locator(`[data-lsm=${v}]`).getAttribute('aria-checked') === 'true', `${W}: máy chủ lưu tem khách lấy sau = ${v}`);
      ok(!(await lay()), `${W}: mục Máy in không tràn`);
      s = 'In lại tem ' + v;
      await reprint();
      const j = await last(b.ship);
      ok(j?.dev === dev, `${W}: In lại tem ${b.ship} → ${j?.dev} (cần ${dev}; máy này nhớ K80 ở Dịch vụ)`);
    }
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.slice(0, 400).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
await call('PUT', 'catalog/settings/shop', { ...(await call('GET', 'catalog')).shop, lsMay: 'tem' });
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
