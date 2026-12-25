/* SX-2 trên MÁY CHỦ THẬT ("đồng ý", wireframe sx-2.html W1–W4), 1280 / 390 / 320 (điện thoại: di động thật):
   W2 hộp combo Tối thiểu / Mỗi mẻ · W1 ô món POS "sẵn N · trộn thêm được M" + nhãn cần trộn · W3 Hàng hoá chip Cần trộn (gợi ý, tối đa, thiếu → Cần mua)
   · W4 POS nhãn Cần trộn (Chủ thấy, nhân viên không quyền Trộn không thấy) → Trộn… điền số gợi ý → trộn → rời danh sách. Tên là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van', ...o });
const st = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = await chromium.launch(), errs = [];
for (const W of (process.env.SX_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, B = 'tb' + W + T, C = 'tc' + W + T, H = 'th' + W + T, M = 'tm' + W + T, HN = 'Hỗn hợp thử ' + W + ' ' + T, CN = 'Chất C thử ' + W + ' ' + T;
  await call('POST', 'catalog/products', P({ id: B, code: 'TB-' + W + T, name: 'Bột B thử ' + W + ' ' + T, base: 20000, costFix: 10000, units: [{ n: 'kg', f: 1 }], saleUnit: 'kg', buyUnit: 'kg' }));
  await call('POST', 'catalog/products', P({ id: C, code: 'TC-' + W + T, name: CN, base: 30000, costFix: 15000, units: [{ n: 'lon', f: 1 }], saleUnit: 'lon', buyUnit: 'lon' }));
  await call('POST', 'inventory/adjust', { why: 'e2e sx3', lines: [{ pid: B, v: 20 }, { pid: C, v: 3 }] });
  await call('POST', 'catalog/products', P({ id: H, code: 'TH-' + W + T, name: HN, base: 0, nopos: true, units: [{ n: 'kg', f: 1 }], saleUnit: 'kg', buyUnit: 'kg',
    cb: { pack: true, job: 'tron', back: false, items: [{ pid: B, vid: '', unit: 'kg', q: 0.5 }, { pid: C, vid: '', unit: 'lon', q: 0.5 }] } }));
  await call('POST', `catalog/products/${H}/pack`, { mode: 'd', n: 2.5 }); /* B 18,75 · C 1,75 → trộn thêm tối đa 3,5 */
  await call('POST', 'catalog/products', P({ id: M, code: 'TM-' + W + T, name: 'Món thử ' + W + ' ' + T, base: 85000, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ', buyUnit: 'bộ',
    cb: { pack: false, items: [{ pid: H, vid: '', unit: 'kg', q: 1 }, { pid: B, vid: '', unit: 'kg', q: 0.2 }] } }));
  let ctx, pg, kb;
  const open = async () => {
    if (ctx) await ctx.close();
    ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
    pg = await ctx.newPage(); kb = pg.keyboard;
    pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  };
  await open();
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay = (s) => pg.evaluate((s) => {
    const bad = [], R = innerWidth;
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const z of document.querySelectorAll(s)) {
      for (const e of z.querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right > R + 1 && !e.closest('.overflow-x-auto,[class*=overflow-auto]')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
      for (const e of z.querySelectorAll('button, label')) if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow !== 'ellipsis') bad.push('tràn: ' + e.innerText.slice(0, 30));
      if (z.scrollWidth > z.clientWidth + 1) bad.push('cuộn ngang ' + z.scrollWidth + '>' + z.clientWidth);
    }
    return [...new Set(bad)].slice(0, 5);
  }, s);
  const login = async (who) => {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
  };
  let s = '';
  try {
    s = 'W2 hộp combo';
    await login('Chủ');
    if (!ph) {
      await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1500); await esc();
      await pg.fill('#q', HN); await w(800);
      await pg.locator('tr', { has: pg.locator(`[aria-label="Chọn ${HN}"]`) }).first().getByTestId('cb-ed-btn').click(); await pg.waitForSelector('#cb-min'); await w();
      await pg.fill('#cb-min', '3'); await pg.fill('#cb-mb', '5'); await w(200);
      ok(/Đang có 2,5 < 3 → gợi ý trộn 5 kg/.test(await pg.getByTestId('cb-mix-ex').innerText()), `${W}: hộp combo: Tối thiểu 3 + Mỗi mẻ 5 → "Đang có 2,5 < 3 → gợi ý trộn 5 kg"`);
      ok(!(await lay('[data-testid=cb-ed]')).length, `${W}: khung thành phần combo không tràn ${(await lay('[data-testid=cb-ed]')).join(' | ')}`);
      await kb.press('Control+Enter'); await w(1800); /* CBX-1: LƯU của hộp Hàng hoá */
      const h = await st(H);
      ok(h.min === 3 && h.cb.mb === 5, `${W}: máy chủ lưu tối thiểu 3, mỗi mẻ 5 (${h.min} / ${h.cb.mb})`);
    } else {
      const h = await st(H); await call('PUT', `catalog/products/${H}`, { ...h, min: 3, cb: { ...h.cb, mb: 5 } }); /* hộp combo kiểm ở 1280 */
      await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    }
    s = 'W3 Hàng hoá';
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1500); await esc();
    if (ph) { await pg.click('#b-lo'); await w(400); await pg.locator('[data-st=tron]').click(); await w(300); await esc(); }
    else { await pg.fill('#q', ''); await pg.getByTestId('tk-tron').click(); } /* HH-10 H2: chip việc cần làm trên đầu danh sách */
    await w(800);
    const row = pg.locator(`[data-mix-row="${H}"]`);
    const rt = await row.innerText().catch(() => '');
    ok(/2,5 \/ 3 kg/.test(rt) && /3,5 kg/.test(rt) && new RegExp('thiếu ' + CN).test(rt), `${W}: Cần trộn: 2,5 / 3 kg · gợi ý 3,5 kg (thiếu C, mẻ 5) · tối đa 3,5 + "thiếu ${CN}"`);
    ok(await row.locator(`[data-need="${H}"]`).count() === 1, `${W}: nút "${CN} vào Cần mua"`);
    ok(!(await lay('[data-mix-t]')).length, `${W}: danh sách Cần trộn không tràn / cuộn ngang ${(await lay('[data-mix-t]')).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/sx3-list-${W}.png`, fullPage: true }).catch(() => {});
    await row.locator(`[data-need="${H}"]`).click(); await w(400);
    ok(/vào Cần mua/.test(await pg.locator('body').innerText()), `${W}: bấm → toast đã đưa vào Cần mua`);
    s = 'W1 ô món POS';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await pg.fill('[aria-label="Tìm hàng"]', 'Món thử ' + W + ' ' + T); await w(800);
    const tm = await pg.locator(`[data-pid="${M}"] [data-testid=t-mix]`).first().innerText().catch(() => '');
    ok(/sẵn 2 bộ/.test(tm) && /trộn thêm được 4/.test(tm) && /cần trộn/.test(tm), `${W}: ô Món: "sẵn 2 bộ · trộn thêm được 4" + nhãn cần trộn (${tm.replace(/\n/g, ' ')})`);
    ok(await pg.evaluate((id) => { const t = document.querySelector(`[data-pid="${id}"]`)?.getBoundingClientRect(), m = document.querySelector(`[data-pid="${id}"] [data-testid=t-mix]`)?.getBoundingClientRect();
      return !!t && !!m && m.right <= t.right + 0.5 && m.left >= t.left - 0.5 && document.documentElement.scrollWidth <= innerWidth + 1; }, M), `${W}: dòng "sẵn · trộn thêm được" nằm gọn trong ô (xuống dòng khi hẹp), trang không cuộn ngang`);
    s = 'W4 nhãn POS';
    ok(await pg.getByTestId('b-tron').isVisible(), `${W}: Chủ thấy nhãn Cần trộn trên thanh trên`);
    await pg.getByTestId('b-tron').click(); await pg.waitForSelector('[data-testid=mix-pop]'); await w(300);
    ok(!(await lay('[data-modal]')).length, `${W}: hộp Cần trộn gọn không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    await pg.locator(`[data-testid=mix-pop] [data-mix="${H}"]`).focus(); await kb.press('Enter'); await pg.waitForSelector('#pk-n'); await w(300);
    ok(await pg.inputValue('#pk-n') === '3,5', `${W}: Trộn… mở hộp Trộn điền sẵn gợi ý 3,5 (${await pg.inputValue('#pk-n')})`);
    await kb.press('Enter'); await w(1500);
    ok(Math.abs((await st(H)).stock - 6) < 1e-6, `${W}: trộn 3,5 → hỗn hợp 6 kg (${(await st(H)).stock})`);
    ok(!(await pg.locator(`[data-pid="${M}"] [data-testid=t-tron]`).count()), `${W}: đủ tối thiểu → ô Món hết nhãn cần trộn`);
    s = 'Nhân viên';
    await open(); await login('Lan');
    ok(!(await pg.getByTestId('b-tron').count()), `${W}: nhân viên không quyền Trộn không thấy nhãn Cần trộn`);
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/sx3-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `SX3: ${fail} FAIL` : 'SX3: tất cả PASS');
process.exit(fail ? 1 : 0);
