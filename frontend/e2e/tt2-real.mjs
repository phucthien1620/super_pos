/* TT-2 trên MÁY CHỦ THẬT (DUYỆT WIREFRAME tt-2.html W1–W4), 1280 / 390 / 320:
   tick nhiều giá trị → thanh "Đã chọn n giá trị" → Gộp vào… · giá trị bị chặn → "chặn" + Bỏ giá trị này · gộp một lượt nhiều giá trị
   · KHÔNG tải lại trang (dấu trên window còn), bảng cập nhật ngay, gộp tiếp được · giỏ POS đang có loại vừa gộp đổi sang mã mới.
   Thuộc tính, giá trị là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van',
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...o });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.TT_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, K = 'tw' + W + T, L = 'Cỡ gộp ' + W + ' ' + T, A = 'wa' + W + T, B = 'wb' + W + T, C = 'wc' + W + T, NA = 'Hàng TW A ' + W + ' ' + T;
  const at = (vs) => [{ key: K, label: L, pre: 'C', values: vs }];
  await call('PUT', 'catalog/settings/attrDefs', [...(await call('GET', 'catalog')).attrDefs.filter((d) => d.key !== K), { key: K, label: L, pre: 'C', values: ['1', '1.0', 'D1', 'x1', '2', '3'] }]);
  await call('POST', 'catalog/products', P({ id: A, code: 'WA' + W + T, name: NA, base: 1000, variants: { attrs: at(['1.0', '2']), price: { '1.0': 1000, 2: 2000 }, stock: { '1.0': 0, 2: 0 } } }));
  await call('POST', 'catalog/products', P({ id: B, code: 'WB' + W + T, name: 'Hàng TW B ' + W + ' ' + T, base: 1000, variants: { attrs: at(['D1', '1']), price: { D1: 1500, 1: 1600 }, stock: { D1: 0, 1: 0 } } }));
  await call('POST', 'catalog/products', P({ id: C, code: 'WC' + W + T, name: 'Hàng TW C ' + W + ' ' + T, base: 1000, variants: { attrs: at(['x1', '3']), price: { x1: 1700, 3: 1800 }, stock: { x1: 0, 3: 0 } } }));
  await call('POST', 'inventory/adjust', { why: 'e2e tt2', lines: [{ pid: A, vid: '1.0', v: 5 }, { pid: C, vid: 'x1', v: 4 }] });
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay = (s) => pg.evaluate((s) => {
    const bad = [], R = innerWidth;
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const z of document.querySelectorAll(s)) {
      for (const e of z.querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right > R + 1) bad.push('lòi: ' + (e.innerText || e.getAttribute('aria-label') || e.tagName).slice(0, 30)); }
      for (const e of z.querySelectorAll('button, label')) if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow !== 'ellipsis') bad.push('tràn: ' + e.innerText.slice(0, 30));
    }
    return [...new Set(bad)].slice(0, 5);
  }, s);
  const pick = (v) => pg.locator(`[data-testid=a-vals] tr[data-v="${v}"] [data-testid=val-pick]`);
  const openTab = async () => {
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(900); await esc();
    await (await pg.getByTestId('tab-dm').isVisible() ? pg.getByTestId('tab-dm') : pg.getByTestId('tab-ph')).click(); await pg.getByTestId('tab-tt').click(); await w(500);
    await pg.fill('#q', L); await w(400); await pg.locator(`tr[data-tt="${K}"]`).click(); await pg.waitForSelector('[data-testid=a-vals]'); await w(300);
  };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'giỏ POS';
    await pg.fill('[aria-label="Tìm hàng"]', NA + ' 1.0'); await w(900);
    await pg.locator(`[data-testid=kid][data-pid="${A}"]`).first().click(); await w(600); await esc();
    const ln0 = await pg.locator('[data-testid=line]').first().evaluate((e) => e.textContent).catch(() => '');
    ok(/C1\.0/.test(ln0), `${W}: giỏ có loại C1.0 trước khi gộp (${ln0.slice(0, 60)})`);
    const cartVid = () => pg.evaluate(() => JSON.stringify(localStorage)).then((x) => x);
    await pg.evaluate(() => { window.__tt2 = 1; });
    s = 'tick';
    await openTab();
    await pick('1.0').check(); await pick('D1').check(); await pick('x1').check(); await w(300);
    ok(/Đã chọn 3 giá trị/.test(await pg.getByTestId('mv-bar').innerText()), `${W}: tick 3 giá trị → thanh "Đã chọn 3 giá trị"`);
    ok(!(await lay('[data-testid=mv-bar]')).length && !(await lay('[data-tt-vals]')).length, `${W}: thanh + bảng không tràn ${(await lay('[data-testid=mv-bar]')).join(' | ')} ${(await lay('[data-tt-vals]')).join(' | ')}`);
    const tb = await pg.locator('[data-testid=val-pick]').first().evaluate((e) => { const b = e.closest('label').getBoundingClientRect(); return [b.width, b.height]; });
    ok(tb[0] >= 44 && tb[1] >= 44, `${W}: vùng bấm ô tick ≥ 44px (${tb})`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tt2-bar-${W}.png` }).catch(() => {});
    s = 'hộp gộp';
    await pg.click('#mv-many'); await pg.waitForSelector('#mv-to'); await w(300);
    await pg.selectOption('#mv-to', '1'); await w(300);
    ok(await pg.locator('[data-testid=mv-src] li').count() === 3, `${W}: hộp liệt kê 3 giá trị sẽ gộp vào 1`);
    ok(await pg.locator('[data-testid=mv-src] li[data-v="D1"] [data-testid=mv-clash]').isVisible() && await pg.locator('#mv-ok').isDisabled(), `${W}: D1 (hàng B có cả D1 và 1) → "chặn", nút GỘP khoá`);
    ok(!(await lay('[data-modal]')).length, `${W}: hộp gộp không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tt2-clash-${W}.png` }).catch(() => {});
    await pg.locator('[data-testid=mv-src] li[data-v="D1"] [data-testid=mv-drop]').click(); await w(300);
    ok(await pg.locator('[data-testid=mv-src] li').count() === 2 && await pg.locator('#mv-ok').isEnabled() && /GỘP 2 GIÁ TRỊ/.test(await pg.locator('#mv-ok').innerText()), `${W}: Bỏ giá trị này → còn 2, nút "GỘP 2 GIÁ TRỊ" mở`);
    s = 'gộp';
    await pg.locator('#mv-to').focus(); await kb.press('Enter');
    await pg.waitForSelector('#mv-to', { state: 'detached', timeout: 20000 }); await w(800);
    ok(await pg.evaluate(() => window.__tt2 === 1), `${W}: trang KHÔNG tải lại sau khi gộp`);
    const t = await pg.locator('[role=status], .toast, [data-testid=toast]').allInnerTexts().then((x) => x.join(' '));
    ok(/Đã gộp 2 giá trị/.test(t), `${W}: thông báo "Đã gộp 2 giá trị…" (${t.slice(0, 120)})`);
    const vals = await pg.locator('[data-testid=a-vals] tbody tr').evaluateAll((r) => r.map((x) => x.dataset.v));
    ok(vals.join() === '1,2,3,D1', `${W}: bảng cập nhật ngay, còn 1, 2, 3, D1 (${vals})`);
    ok(!(await pg.getByTestId('mv-bar').count()), `${W}: bỏ hết tick sau khi gộp`);
    const c = await call('GET', 'catalog'), a = c.products.find((x) => x.id === A), cc = c.products.find((x) => x.id === C);
    ok(a?.variants.stock['1'] === 5 && cc?.variants.stock['1'] === 4, `${W}: máy chủ đổi loại, tồn giữ (${JSON.stringify([a?.variants.stock, cc?.variants.stock])})`);
    s = 'gộp tiếp';
    await pick('3').check(); await w(200); await pg.click('#mv-many'); await pg.waitForSelector('#mv-to'); await w(300);
    await pg.selectOption('#mv-to', '2'); await w(300);
    ok(await pg.locator('#mv-ok').isEnabled(), `${W}: gộp tiếp ngay (3 → 2) không cần tải lại`);
    await pg.click('#mv-ok'); await pg.waitForSelector('#mv-to', { state: 'detached', timeout: 20000 }); await w(800);
    const vals2 = await pg.locator('[data-testid=a-vals] tbody tr').evaluateAll((r) => r.map((x) => x.dataset.v));
    ok(vals2.join() === '1,2,D1' && await pg.evaluate(() => window.__tt2 === 1), `${W}: lần 2 xong, bảng còn 1, 2, D1, vẫn không tải lại (${vals2})`);
    s = 'giỏ đổi mã';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(900); await esc();
    const ln = await pg.locator('[data-testid=line]').first().evaluate((e) => e.textContent).catch(() => '');
    ok(/C1\b/.test(ln) && !/1\.0/.test(ln), `${W}: dòng giỏ POS đổi sang loại mới C1 (${ln.split('\n').slice(0, 2).join(' ')})`);
    void cartVid;
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tt2-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `TT2: ${fail} FAIL` : 'TT2: tất cả PASS');
process.exit(fail ? 1 : 0);
