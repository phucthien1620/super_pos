/* VL-1 trên MÁY CHỦ THẬT ("duyệt VL-1, code thẳng" 2026-12-15), 1280 / 390 / 320: hộp chọn loại ở POS hiện như ô hàng —
   Danh sách: dưới tên loại "Hôm nay N" · "Vừa bán … × giá (khác giá: nền cam)" · "n giá: a–b ▾" (mở bảng giá hôm nay) · "Giá đổi" (Chủ / Người nhà) ·
   Ma trận: số nhỏ góc ô + chấm cam khi vừa bán khác giá · đầu hộp "Hôm nay cả hàng" · theo menu Hiển thị (tắt số bán hôm nay → ẩn). Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, id = 'vl' + T, nm = `Ống thử VL ${T}`;
const ks = ['21-2', '21-3', '27-2', '27-3'], pr = { '21-2': 40000, '21-3': 42000, '27-2': 50000, '27-3': 52000 };
await call('POST', 'catalog/products', { id, code: 'VL' + T, name: nm, alias: '', spec: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '',
  st: 'ban', cat: 'dn-ong', base: 0, units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây',
  variants: { attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: ['21', '27'] }, { key: 'day', label: 'Dày', values: ['2', '3'] }], price: pr, stock: Object.fromEntries(ks.map((k) => [k, 0])), cost: {} } });
await call('POST', 'inventory/adjust', { why: 'e2e vl1', lines: ks.map((k) => ({ pid: id, vid: k, v: 20 })) });
const sell = (vid, qty, total, n) => call('POST', 'sales/invoices', { uid: `vl1-${T}-${n}`, cid: 'walk', group: 'Lẻ', lines: [{ pid: id, vid, unit: 'cây', qty, total }], need: total, pay: { cash: total }, discount: { type: 'vnd', val: 0 } });
await sell('21-2', 2, 80000, 1); await sell('27-3', 1, 52000, 2); await sell('21-2', 1, 38000, 3); /* lần cuối 21-2 bán 38.000 ≠ giá 40.000 → cam + 2 giá */

/* đo: hàng 100 loại (10 × 10), bán 30 loại hôm nay */
const id2 = 'vlp' + T, nm2 = `Ống đo VL ${T}`, A2 = Array.from({ length: 10 }, (_, i) => String(20 + i)), B2 = Array.from({ length: 10 }, (_, i) => String(1 + i)), K2 = A2.flatMap((a) => B2.map((b) => a + '-' + b));
await call('POST', 'catalog/products', { id: id2, code: 'VLP' + T, name: nm2, alias: '', spec: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '',
  st: 'ban', cat: 'dn-ong', base: 0, units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây',
  variants: { attrs: [{ key: 'phi', label: 'Ø', pre: 'Ø', values: A2 }, { key: 'day', label: 'Dày', values: B2 }], price: Object.fromEntries(K2.map((k, i) => [k, 10000 + i * 100])), stock: Object.fromEntries(K2.map((k) => [k, 0])), cost: {} } });
await call('POST', 'inventory/adjust', { why: 'e2e vl1 đo', lines: K2.map((k) => ({ pid: id2, vid: k, v: 50 })) });
for (let i = 0; i < 30; i++) { /* giá theo máy chủ: gửi thử, sai tổng thì gửi lại đúng số máy chủ tính */
  const inv = (v) => call('POST', 'sales/invoices', { uid: `vl1p-${T}-${i}`, cid: 'walk', group: 'Lẻ', lines: [{ pid: id2, vid: K2[i * 3], unit: 'cây', qty: 1, total: v }], need: v, pay: { cash: v }, discount: { type: 'vnd', val: 0 } });
  await inv(10000 + i * 300).catch((e) => { const m = /"grand":(\d+)/.exec(e.message); if (!m) throw e; return inv(+m[1]); });
}
const br = await chromium.launch(), errs = [];
{ /* 1280, CPU×4: mở hộp + gõ lọc — bật (hn, vb, pd) so với tắt */
  const r = {};
  for (const on of [true, false]) {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
    await pg.addInitScript((v) => localStorage.setItem('spos.grid.shw.v1', JSON.stringify({ hn: v, vb: v, pd: v })), on);
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1000);
    for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(200); }
    await pg.fill('#q', nm2); await w(700);
    const c = await ctx.newCDPSession(pg); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await pg.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ type: 'longtask' }); });
    let t = Date.now(); await pg.locator(`[data-pid="${id2}"] [data-testid=t-name]`).first().click(); await pg.waitForSelector('[data-testid=v-list] tr[data-vid], [data-testid=v-grid]'); const open = Date.now() - t;
    if (!(await pg.getByTestId('v-list').count())) { await pg.getByTestId('v-view').click(); await pg.waitForSelector('[data-testid=v-list] tr[data-vid]'); }
    await w(500); await pg.evaluate(() => { window.__lt = []; });
    await pg.locator('[data-modal] input[placeholder^="Lọc"]').first().click(); await kb.type('2', { delay: 120 }); await kb.type('5', { delay: 120 }); await w(800);
    const lt = await pg.evaluate(() => window.__lt);
    r[on] = { open, lt: Math.round(Math.max(0, ...lt)), hn: await pg.getByTestId('v-hn').count() };
    await ctx.close();
  }
  console.log(`đo 100 loại, CPU×4: mở hộp bật ${r.true.open} ms / tắt ${r.false.open} ms · gõ lọc treo lớn nhất bật ${r.true.lt} ms / tắt ${r.false.lt} ms · số nhãn Hôm nay ${r.true.hn}`);
  ok(r.true.hn > 0 && r.true.open < r.false.open * 1.5 + 300 && r.true.lt < 600, `100 loại: thêm thông tin bán không làm chậm rõ (mở ${r.true.open} so với ${r.false.open} ms · gõ lọc ${r.true.lt} ms)`);
}
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  await pg.addInitScript(() => { const k = 'spos.grid.shw.v1', o = JSON.parse(localStorage.getItem(k) ?? '{}'); if (!('hn' in o)) localStorage.setItem(k, JSON.stringify({ ...o, hn: true, pd: true, vb: true })); });
  const lay = () => pg.evaluate(() => {
    const bad = [], m = [...document.querySelectorAll('[data-modal]')].pop(), R = innerWidth;
    if (document.documentElement.scrollWidth > R + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of (m ?? document).querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right > R + 1 && !e.closest('[class*=overflow-x-auto],[class*=overflow-auto]')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
    return [...new Set(bad)].slice(0, 5);
  });
  const view = async () => { if (await pg.getByTestId('v-view').isVisible()) await pg.getByTestId('v-view').click(); else { if (!(await pg.locator('[data-testid=v-menu]').evaluate((d) => d.open))) await pg.locator('[data-testid=v-menu] summary').click(); await w(200); await pg.locator('[data-testid=v-menu] button', { hasText: /Ma trận|Danh sách/ }).click(); } await w(400); };
  let s = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1000);
    for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(200); }
    s = 'mở hộp chọn loại';
    await pg.fill('#q', nm); await w(700);
    await pg.locator(`[data-pid="${id}"] [data-testid=t-name]`).first().click(); await pg.waitForSelector('[data-modal]'); await w(500);
    if (!(await pg.getByTestId('v-list').count()) && await pg.getByTestId('v-view').count()) { await pg.getByTestId('v-view').click(); await w(300); }
    if (!(await pg.getByTestId('v-list').count())) { await kb.press('Alt+x'); await w(300); }
    s = 'Danh sách';
    ok(/Hôm nay cả hàng:\s*4\s*· 3 HĐ/.test(await pg.getByTestId('v-hnall').innerText()), `${W}: đầu hộp "Hôm nay cả hàng: 4 · 3 HĐ" (${await pg.getByTestId('v-hnall').innerText()})`);
    const row = (k) => pg.locator(`[data-testid=v-list] tr[data-vid="${k}"]`);
    const r1 = await row('21-2').locator('[data-testid=v-info]').innerText(), r4 = await row('27-3').locator('[data-testid=v-info]').innerText();
    ok(/Hôm nay 3/.test(r1) && /Vừa bán 1 cây × 38\.000/.test(r1) && await row('21-2').locator('[data-testid=v-vb]:not([data-same])').count() === 1, `${W}: Ø21 dày 2: Hôm nay 3 · vừa bán khác giá nền cam (${r1.replace(/\n/g, ' ')})`);
    ok(/2 giá: 38\.000–40\.000/.test(await row('21-2').getByTestId('v-lv').innerText()), `${W}: Ø21 dày 2: 2 giá trong ngày`);
    ok(/Hôm nay 1/.test(r4) && await row('27-3').locator('[data-testid=v-vb][data-same]').count() === 1 && !(await row('27-3').getByTestId('v-lv').count()), `${W}: Ø27 dày 3: Hôm nay 1 · vừa bán cùng giá (xám), không "2 giá"`);
    ok(!(await row('21-3').getByTestId('v-hn').count()) && !(await row('21-3').getByTestId('v-vb').count()), `${W}: loại chưa bán không có Hôm nay / Vừa bán`);
    ok(await row('21-2').getByTestId('v-pd').count() + await row('21-3').getByTestId('v-pd').count() >= 1, `${W}: Chủ thấy "Giá đổi" theo loại`);
    ok(!(await lay()).length, `${W}: Danh sách không tràn ${(await lay()).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/vl1-list-${W}.png` }).catch(() => {});
    await row('21-2').getByTestId('v-lv').click(); await pg.waitForSelector('[data-testid=lv-box]'); await w(300);
    ok((await pg.getByTestId('lv-box').innerText()).includes('38.000'), `${W}: bấm "2 giá" mở bảng giá hôm nay của loại`);
    await kb.press('Escape'); await w(300);
    ok(await pg.getByTestId('v-list').count() === 1, `${W}: đóng bảng giá vẫn ở hộp chọn loại`);
    s = 'Ma trận';
    await view();
    {
      ok(await pg.getByTestId('v-mhn').count() === 2 && await pg.getByTestId('v-mdot').count() === 1, `${W}: Ma trận: số nhỏ ở 2 ô đã bán · 1 chấm cam`);
      ok(/Hôm nay bán 3/.test(await pg.locator('[data-testid=v-grid] [data-vid="21-2"]').getAttribute('aria-label')), `${W}: Ma trận: đọc được bằng trình đọc màn hình`);
      ok(!(await lay()).length, `${W}: Ma trận không tràn ${(await lay()).join(' | ')}`);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/vl1-mx-${W}.png` }).catch(() => {});
      await view();
    }
    s = 'ô con';
    await kb.press('Escape'); await w(300);
    for (let i = 0; i < 3 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(200); }
    await pg.fill('#q', nm + ' 21'); await w(800);
    const kid = pg.locator(`[data-testid=kid][data-pid="${id}"][data-vid="21-2"]`);
    ok(await kid.count() === 1, `${W}: tìm "${nm} 21" → có ô con Ø21/2`);
    const kt = await kid.getByTestId('v-info').innerText();
    ok(/Hôm nay 3/.test(kt) && /Vừa bán 1 cây × 38\.000/.test(kt) && /2 giá/.test(kt) && /Giá đổi/.test(kt), `${W}: ô con Ø21/2 hiện như ô hàng (${kt.replace(/\n/g, ' ')})`);
    ok(!(await lay()).length, `${W}: lưới có ô con không tràn ${(await lay()).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/vl1-kid-${W}.png` }).catch(() => {});
    const nb = await pg.evaluate(() => document.querySelectorAll('[data-testid=line]').length);
    await kid.click(); await w(400); ok(await pg.evaluate(() => document.querySelectorAll('[data-testid=line]').length) === nb + 1, `${W}: bấm ô con vẫn thêm vào giỏ (kiểm cách đếm dòng giỏ)`);
    const nb1 = nb + 1;
    await kid.getByTestId('v-lv').click(); await pg.waitForSelector('[data-testid=lv-box]'); await w(300);
    await kb.press('Escape'); await w(300);
    ok(await pg.evaluate(() => document.querySelectorAll('[data-testid=line]').length) === nb1, `${W}: bấm "2 giá" trên ô con không thêm vào giỏ`);
    s = 'tắt Hiển thị';
    await kb.press('Escape'); await w(300);
    await pg.evaluate(() => { for (const k of Object.keys(localStorage).filter((x) => x.startsWith('spos.grid.shw.v1'))) localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) ?? '{}'), hn: false, vb: false, pd: false })); }); /* POS-20: khoá theo người dùng */
    await pg.reload(); await pg.waitForSelector('[data-pid], [data-testid=login]'); await w(800);
    if (await pg.locator('[data-testid=login]').count()) { await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); }
    for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(200); }
    await pg.fill('#q', nm); await w(700);
    await pg.locator(`[data-pid="${id}"] [data-testid=t-name]`).first().click(); await pg.waitForSelector('[data-modal]'); await w(500);
    if (!(await pg.getByTestId('v-list').count())) { await kb.press('Alt+x'); await w(300); }
    ok(!(await pg.getByTestId('v-info').count()) && !(await pg.getByTestId('v-hnall').count()), `${W}: tắt trong menu Hiển thị → hộp chọn loại không hiện`);
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/vl1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
