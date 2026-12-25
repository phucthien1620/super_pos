/* BG-1 trên MÁY CHỦ THẬT ("đồng ý", wireframe bg-1.html W1–W3), 1280 / 390 / 320 (điện thoại: di động thật):
   mục không hiện (ngừng bán) + Dọn · ô thêm tìm như POS → hàng nhiều loại mở hộp chọn loại · chip lọc + Chọn cả loại đang lọc + Enter lưu → "2/6 loại", máy chủ lưu 'v:'
   · lịch gõ sai báo, ngoài lịch → POS không có tab · bỏ lịch → POS có tab, mỗi loại đã ghim một ô, bấm vào giỏ luôn. Tên, thuộc tính là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van',
  units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', ...o });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.BG_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, A = 'ga' + W + T, B = 'gb' + W + T, C = 'gc' + W + T, NA = 'Ống ghim thử ' + W + ' ' + T, SN = 'Ghim thử ' + W;
  const at = [{ key: 'phi', label: 'Ø', pre: 'Ø', values: ['21', '27', '34'] }, { key: 'day', label: 'Dày', values: ['1.6', '1.8'] }];
  const ks = ['21', '27', '34'].flatMap((a) => ['1.6', '1.8'].map((b) => a + '-' + b));
  await call('POST', 'catalog/products', P({ id: A, code: 'GA' + W + T, name: NA, base: 30000, variants: { attrs: at, price: Object.fromEntries(ks.map((k, i) => [k, 30000 + i * 1000])), stock: Object.fromEntries(ks.map((k) => [k, 0])) } }));
  await call('POST', 'catalog/products', P({ id: B, code: 'GB' + W + T, name: 'Keo ghim thử ' + W + ' ' + T, base: 18000 }));
  await call('POST', 'catalog/products', P({ id: C, code: 'GC' + W + T, name: 'Bóng ghim ngừng ' + W + ' ' + T, base: 9000, st: 'ngung' }));
  await call('POST', 'inventory/adjust', { why: 'e2e bg1', lines: [{ pid: A, vid: '27-1.6', v: 5 }, { pid: A, vid: '27-1.8', v: 4 }, { pid: B, v: 9 }] });
  await call('PUT', 'catalog/settings/pinned', [{ id: 'g' + W, name: SN, enabled: true, items: ['p:' + B, 'p:' + C], from: '', to: '', lunar: false }]);
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay = (s) => pg.evaluate((s) => {
    const bad = [], R = innerWidth;
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const z of document.querySelectorAll(s)) {
      for (const e of z.querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right > R + 1) bad.push('lòi: ' + (e.innerText || e.getAttribute('aria-label') || e.tagName).slice(0, 30)); }
      for (const e of z.querySelectorAll('button, label')) if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow !== 'ellipsis' && !e.querySelector('.truncate')) bad.push('tràn: ' + e.innerText.slice(0, 30));
      if (z.scrollWidth > z.clientWidth + 1) bad.push('cuộn ngang ' + z.scrollWidth + '>' + z.clientWidth);
    }
    return [...new Set(bad)].slice(0, 5);
  }, s);
  const pin = async () => (await call('GET', 'catalog')).pinned.find((s) => s.id === 'g' + W);
  const openTab = async () => {
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1200); await esc();
    await (await pg.getByTestId('tab-dm').isVisible() ? pg.getByTestId('tab-dm') : pg.getByTestId('tab-ph')).click(); await pg.getByTestId('tab-ghim').click(); await w(500); /* Bộ ghim nằm trong Danh mục ▾ */
    await pg.locator('[data-testid=g-sets] button[aria-pressed]', { hasText: SN }).first().click(); await w(300);
  };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'mục không hiện';
    await openTab();
    ok(/1 mục không hiện trên POS/.test(await pg.getByTestId('g-off').innerText()) && /ngừng bán/.test(await pg.getByTestId('g-offtag').innerText()), `${W}: hàng ngừng bán → ô nét đứt "không hiện: ngừng bán" + báo 1 mục`);
    await pg.click('#g-clean'); await w(300);
    ok(!(await pg.getByTestId('g-off').count()) && await pg.locator('[data-testid=g-items] .pvt').count() === 1, `${W}: Dọn → còn 1 ô`);
    s = 'thêm hàng nhiều loại';
    await pg.locator('#g-add').click(); await pg.fill('#g-add', NA); await w(500); await kb.press('Enter');
    await pg.waitForSelector('[data-testid=vp]'); await w(300);
    ok(await pg.evaluate(() => document.activeElement?.id) === 'vp-pick', `${W}: Enter ở ô thêm → hộp chọn loại, con trỏ ở "Chọn loại"`);
    await pg.locator('[data-testid=vp] [data-fa="0"][data-fv="27"]').click(); await w(150);
    ok(await pg.locator('[data-testid=vp] [data-v]').count() === 2, `${W}: chip Ø27 lọc còn 2 loại`);
    await pg.click('#vp-on'); await w(150);
    ok(/2/.test(await pg.getByTestId('vp-n').innerText()), `${W}: Chọn cả loại đang lọc → đã chọn 2 / 6`);
    ok(!(await lay('[data-modal]')).length, `${W}: hộp chọn loại không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bg1-vp-${W}.png` }).catch(() => {});
    await pg.locator('[data-testid=vp] [data-v]').first().focus(); await kb.press('Enter'); await w(400);
    const cv = await pg.locator(`[data-testid=g-items] [data-pg="${A}"] [data-testid=g-v]`).innerText().catch(() => '');
    ok(!(await pg.locator('[data-testid=vp]').count()) && /2\/6 loại/.test(cv), `${W}: Enter lưu → ô "${cv}"`);
    ok(!(await lay('[data-testid=g-items], [data-testid=g-sets]')).length, `${W}: màn Bộ ghim không tràn ${(await lay('[data-testid=g-items], [data-testid=g-sets]')).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bg1-tab-${W}.png`, fullPage: true }).catch(() => {});
    await w(2000);
    ok(JSON.stringify((await pin())?.items) === JSON.stringify(['p:' + B, `v:${A}|27-1.6`, `v:${A}|27-1.8`]), `${W}: máy chủ lưu ${JSON.stringify((await pin())?.items)}`);
    s = 'lịch';
    await pg.fill('#g-from', '32/1'); await pg.fill('#g-to', '5/2'); await kb.press('Tab'); await w(300);
    ok(/chưa đúng/.test(await pg.getByTestId('g-sch').innerText()) && await pg.getAttribute('#g-from', 'aria-invalid') === 'true', `${W}: gõ 32/1 → báo sai, ô đỏ`);
    await pg.fill('#g-from', '1/1'); await pg.fill('#g-to', '2/1'); await kb.press('Tab'); await w(300);
    const now = new Date(), inR = now.getMonth() === 0 && now.getDate() <= 2;
    ok(/1\/1\/\d{4}/.test(await pg.getByTestId('g-sch').innerText()) && (inR || /ngoài lịch/.test(await pg.getByTestId('g-sch').innerText())), `${W}: lịch 1/1 → 2/1: ${await pg.getByTestId('g-sch').innerText()}`);
    await w(1800);
    ok((await pin())?.from === '1/1', `${W}: máy chủ lưu lịch`);
    if (!inR) {
      await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
      ok(!(await pg.getByRole('tab', { name: SN }).count()), `${W}: ngoài lịch → POS không có tab "${SN}" dù nút Bật`);
      await openTab();
      ok(/Tự: ngoài lịch/.test(await pg.locator('[data-testid=pin-on]').first().innerText()), `${W}: nút trạng thái "Tự: ngoài lịch"`);
    }
    await pg.fill('#g-from', ''); await pg.fill('#g-to', ''); await kb.press('Tab'); await w(300);
    ok(/Không lịch/.test(await pg.getByTestId('g-sch').innerText()), `${W}: xoá lịch → bật tay`);
    s = 'POS';
    await w(1500);
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await pg.getByRole('tab', { name: SN }).click(); await w(800);
    const kids = await pg.locator(`[data-testid=kid][data-pid="${A}"]`).evaluateAll((l) => l.map((x) => x.dataset.vid));
    ok(kids.join() === '27-1.6,27-1.8' && !(await pg.locator(`[data-pid="${A}"]:not([data-testid=kid])`).count()), `${W}: POS tab bộ ghim: đúng 2 ô loại đã ghim, không ô hàng cha (${kids.join()})`);
    ok(await pg.locator(`[data-pid="${B}"]`).count() === 1 && !(await pg.locator(`[data-pid="${C}"]`).count()), `${W}: hàng thường có ô, hàng ngừng bán đã dọn`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: POS không cuộn ngang`);
    await pg.locator(`[data-testid=kid][data-vid="27-1.8"]`).click(); await w(600);
    const kd = pg.locator(`[data-testid=kid][data-vid="27-1.8"]`);
    ok(await kd.getByTestId('t-qty').innerText() === '×1' && !(await pg.locator('[data-modal]').count()), `${W}: bấm ô loại → vào giỏ luôn (nhãn ×1 góc ô), không mở hộp chọn loại`);
    { /* POS-15 ô loại: giá trái · tồn phải neo đáy, hai ô cùng hàng thẳng đáy, cao đều */
      const bx = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), h: Math.round(r.height) }; });
      const k1 = pg.locator(`[data-testid=kid][data-vid="27-1.6"]`), a1 = await bx(k1), a2 = await bx(kd), f1 = await bx(k1.getByTestId('t-ft')), f2 = await bx(kd.getByTestId('t-ft'));
      ok(/Tồn|Hết|\bT \d/.test(await kd.getByTestId('t-ft').innerText()) /* ô ≤150px ghi tắt "T 4" */ && a1.h >= 90 && (a1.t !== a2.t || (a1.h === a2.h && Math.abs(f1.b - f2.b) <= 2)), `${W}: ô loại 4 vùng: giá + tồn neo đáy (${a1.h}/${a2.h}px, đáy ${f1.b}/${f2.b})`); }
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bg1-pos-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bg1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `BG1: ${fail} FAIL` : 'BG1: tất cả PASS');
process.exit(fail ? 1 : 0);
