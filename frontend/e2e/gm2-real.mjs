/* GM-2 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-22, wireframe gm-2.html), 1280 / 390 / 320: giỏ mẫu 3 xị + 300 g + 200 g + 3 cái
   · nhân 1,5 → 5 xị (nút "lấy 4 xị"), 450 g, 300 g không nút, 3 cái → 5 cái · nhân 1,3 → 4 xị, 400 g, 250 g; bấm nút → 300 g, tạm tính đổi, bấm lại về
   · Thêm vào giỏ → giỏ có 5 xị · không tràn. Tên hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van', ...o });
const mk = (id, name, u, base) => call('POST', 'catalog/products', P({ id, code: id.toUpperCase(), name, base, units: [{ n: u, f: 1 }], saleUnit: u, buyUnit: u }));
const X = 'gx' + T, B = 'gb' + T, C = 'gc' + T, D = 'gd' + T;
await mk(X, 'Xăng thử GM ' + T, 'lít', 40000); await mk(B, 'Bột bóng thử GM ' + T, 'kg', 80000); await mk(C, 'Bột cứng thử GM ' + T, 'kg', 70000); await mk(D, 'Cọ thử GM ' + T, 'cái', 5000);
await call('POST', 'inventory/adjust', { why: 'e2e gm2', lines: [X, B, C, D].map((pid) => ({ pid, v: 50 })) });
const TID = 'gm2-' + T, NM = 'Mẫu sơn thử ' + T;
await call('PUT', 'pos/tpls/' + TID, { id: TID, name: NM, note: '', scope: 'chung', by: 'Chủ', used: 0, lines: [
  { pid: X, vid: null, unit: 'lít', qty: 0.75, as: '3 xị' }, { pid: B, vid: null, unit: 'kg', qty: 0.3, as: '300 g' }, { pid: C, vid: null, unit: 'kg', qty: 0.2, as: '200 g' }, { pid: D, vid: null, unit: 'cái', qty: 3, as: null }] });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.GM_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500;
  const ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const q = async () => pg.locator('[data-testid=t-prev] [data-testid=t-q]').evaluateAll((l) => l.map((x) => x.value));
  const rd = () => pg.locator('[data-testid=t-prev] [data-testid=t-rd]').allInnerTexts();
  const sum = async () => Number((await pg.getByTestId('t-sum').innerText()).replace(/\D/g, ''));
  const mul = async (v) => { const f = pg.getByLabel('Nhân số lần'); await f.fill(v); await f.press('Tab'); await w(300); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    s = 'mở giỏ mẫu';
    await pg.getByTestId('p-more').click(); await pg.getByTestId('p-tpl').click(); await pg.waitForSelector('[data-testid=t-list] button');
    await pg.locator('[data-testid=t-list] button', { hasText: NM }).click(); await w(300);
    ok((await q()).slice(0, 3).join() === '3 xị,300 g,200 g' && !(await rd()).length, `${W}: nhân 1 giữ đúng mẫu ${(await q()).join(' | ')}`);
    s = 'nhân 1,5';
    await mul('1,5');
    ok((await q()).join() === '1 lít 1 xị,450 g,300 g,5', `${W}: 1,5 phần → ${(await q()).join(' | ')} (PH-1: 5 xị hiện ghép)`);
    ok(JSON.stringify(await rd()) === JSON.stringify(['làm tròn từ 4,5 xị · lấy 1 lít', 'làm tròn từ 4,5 cái · lấy 4 cái']), `${W}: nút chỉ ở dòng bị làm tròn: ${(await rd()).join(' | ')}`);
    ok((await q())[3] === '5', `${W}: 3 cái × 1,5 → 5 cái`);
    s = 'nhân 1,3';
    await mul('1,3');
    ok((await q()).slice(0, 3).join() === '1 lít,400 g,250 g', `${W}: 1,3 phần → ${(await q()).join(' | ')}`);
    const s0 = await sum(), bt = pg.locator('[data-testid=t-prev] [data-testid=t-rd]', { hasText: '260 g' });
    ok(/260 g · lấy 300 g/.test(await bt.innerText()), `${W}: dòng cứng "${await bt.innerText()}"`);
    await bt.focus(); await kb.press('Enter'); await w(300);
    ok((await q())[2] === '300 g' && await bt.getAttribute('aria-pressed') === 'true' && /đã đổi · .* về 250 g/.test(await bt.innerText()) && await sum() > s0, `${W}: Enter trên nút → 300 g, "đã đổi", tạm tính ${s0} → ${await sum()}`);
    ok(!(await pg.evaluate(() => { const m = document.querySelector('[data-modal]'); const bad = []; if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang'); for (const e of m.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1) bad.push(e.tagName); } return bad.length; })), `${W}: hộp giỏ mẫu không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gm2-${W}.png` }).catch(() => {});
    await bt.click(); await w(300);
    ok((await q())[2] === '250 g' && await sum() === s0, `${W}: bấm lại → 250 g`);
    await bt.click(); await w(200); await mul('1,3'); await mul('1,5'); await mul('1,3');
    ok((await q())[2] === '250 g', `${W}: đổi số phần → bỏ lần đổi tay`);
    s = 'thêm vào giỏ';
    await mul('1,5'); await pg.getByTestId('t-add').click(); await w(800);
    if (await pg.getByLabel('Xem giỏ').first().isVisible().catch(() => false)) { await pg.getByLabel('Xem giỏ').first().click(); await w(500); }
    const ct = await pg.locator('body').innerText();
    ok(/1 lít 1 xị/.test(ct) && /450 g/.test(ct), `${W}: giỏ có 1 lít 1 xị, 450 g`);
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gm2-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await call('DELETE', 'pos/tpls/' + TID).catch(() => {});
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `GM2: ${fail} FAIL` : 'GM2: tất cả PASS');
process.exit(fail ? 1 : 0);
