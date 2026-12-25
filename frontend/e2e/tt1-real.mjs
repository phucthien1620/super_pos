/* TT-1 trên MÁY CHỦ THẬT ("đồng ý", wireframe tt-1.html W1–W3), 1280 / 390 / 320 (điện thoại: di động thật):
   bảng giá trị 4 ô (thẻ dọc trên điện thoại) · Enter xuống dòng dưới, Esc trả như cũ · tên khác trùng → ô đỏ + dòng báo, không lưu
   · máy chủ lưu tên hiển thị / tên khác · POS gõ tên khác → "tên khác = tên chính" · hộp Gộp: hàng có cả hai loại → chặn; gộp → máy chủ đổi mã loại.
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
  const ph = W < 500, K = 'tt' + W + T, L = 'Cỡ thử ' + W + ' ' + T, A = 'ta' + W + T, B = 'tb' + W + T, NA = 'Hàng TT A ' + W + ' ' + T;
  const at = (vs) => [{ key: K, label: L, pre: 'C', values: vs }];
  await call('PUT', 'catalog/settings/attrDefs', [...(await call('GET', 'catalog')).attrDefs.filter((d) => d.key !== K), { key: K, label: L, pre: 'C', values: ['1', '1.0', '2'] }]);
  await call('POST', 'catalog/products', P({ id: A, code: 'TA' + W + T, name: NA, base: 1000, variants: { attrs: at(['1', '2']), price: { 1: 1000, 2: 2000 }, stock: { 1: 0, 2: 0 } } }));
  await call('POST', 'catalog/products', P({ id: B, code: 'TB' + W + T, name: 'Hàng TT B ' + W + ' ' + T, base: 1000, variants: { attrs: at(['1.0']), price: { '1.0': 1500 }, stock: { '1.0': 0 } } }));
  await call('POST', 'inventory/adjust', { why: 'e2e tt1', lines: [{ pid: B, vid: '1.0', v: 7 }, { pid: A, vid: '2', v: 3 }] });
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
      if (z.scrollWidth > z.clientWidth + 1) bad.push('cuộn ngang ' + z.scrollWidth + '>' + z.clientWidth);
    }
    return [...new Set(bad)].slice(0, 5);
  }, s);
  const defs = async () => (await call('GET', 'catalog')).attrDefs.find((d) => d.key === K);
  const openTab = async () => {
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(900); await esc();
    await (await pg.getByTestId('tab-dm').isVisible() ? pg.getByTestId('tab-dm') : pg.getByTestId('tab-ph')).click(); await pg.getByTestId('tab-tt').click(); await w(500);
    await pg.fill('#q', L); await w(400); await pg.locator(`tr[data-tt="${K}"]`).click(); await pg.waitForSelector('[data-testid=a-vals]'); await w(300);
  };
  const inp = (lb, v) => pg.getByLabel(lb + ' ' + v, { exact: true });
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'bảng 4 ô';
    await openTab();
    const rows = await pg.locator('[data-testid=a-vals] tbody tr').count();
    ok(rows === 3 && await inp('Tên hiển thị', '1').getAttribute('placeholder') === 'C1', `${W}: bảng 3 giá trị, ô Tên hiển thị gợi ý tên mặc định C1`);
    ok(ph ? !(await pg.locator('[data-tt-vals] thead').isVisible()) : await pg.locator('[data-tt-vals] thead').isVisible(), `${W}: ${ph ? 'điện thoại: thẻ dọc (ẩn đầu bảng)' : 'máy tính: bảng có đầu cột'}`);
    ok(!(await lay('[data-tt-vals]')).length, `${W}: bảng giá trị không tràn / cuộn ngang ${(await lay('[data-tt-vals]')).join(' | ')}`);
    if (process.env.SHOT) await pg.locator('[data-tt-vals]').screenshot({ path: `${process.env.SHOT}/tt1-vals-${W}.png` }).catch(() => {});
    ok(await pg.evaluate(() => { const t = document.querySelector('[data-testid=tt-t]'), b = t?.parentElement; return !!t && !!b && b.scrollWidth <= b.clientWidth + 1; }), `${W}: bảng thuộc tính ngoài không cuộn ngang`);
    s = 'sửa tên';
    await inp('Tên hiển thị', '1').fill('Cỡ một'); await kb.press('Enter'); await w(400);
    ok(await pg.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Tên hiển thị 1.0', `${W}: Enter → ô Tên hiển thị dòng dưới`);
    await inp('Tên gọi khác', '2').fill('hai, II'); await kb.press('Tab'); await w(400);
    await inp('Tên gọi khác', '1.0').fill('Hai'); await kb.press('Tab'); await w(400);
    ok(/trùng tên của giá trị 2/.test(await pg.getByTestId('a-bad').innerText().catch(() => '')) && await inp('Tên gọi khác', '1.0').getAttribute('aria-invalid') === 'true',
      `${W}: tên khác "Hai" trùng tên khác của 2 → ô đỏ + dòng báo`);
    await inp('Tên gọi khác', '1.0').focus(); await kb.press('Escape'); await w(300);
    ok(await inp('Tên gọi khác', '1.0').inputValue() === '' && !(await pg.getByTestId('a-bad').count()), `${W}: Esc trả như cũ, hết báo`);
    await w(1800);
    const d = await defs();
    ok(d?.names?.['1'] === 'Cỡ một' && d?.alias?.['2'] === 'hai, II' && !d?.alias?.['1.0'], `${W}: máy chủ lưu tên hiển thị + tên khác ${JSON.stringify([d?.names, d?.alias])}`);
    s = 'hộp Gộp';
    await pg.locator('[data-testid=a-vals] tr[data-v="1"] [data-testid=val-merge]').click(); await pg.waitForSelector('#mv-to'); await w(300);
    await pg.selectOption('#mv-to', '2'); await w(300);
    ok(await pg.getByTestId('mv-clash').isVisible() && await pg.locator('#mv-ok').isDisabled(), `${W}: gộp 1 → 2: hàng có cả hai loại → chặn, nút GỘP mờ`);
    ok(!(await lay('[data-modal]')).length, `${W}: hộp Gộp không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tt1-gop-${W}.png` }).catch(() => {});
    await esc();
    s = 'POS tìm tên khác';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(900); await esc();
    await pg.fill('[aria-label="Tìm hàng"]', NA + ' ii'); await w(900);
    const kt = await pg.locator(`[data-testid=kid][data-pid="${A}"]`).first().innerText().catch(() => '');
    ok(/II = C2/.test(kt), `${W}: POS gõ tên khác "ii" → ô loại ghi "II = C2" (${kt.split('\n')[0]})`);
    await pg.fill('[aria-label="Tìm hàng"]', NA + ' 1'); await w(900);
    ok(/Cỡ một/.test(await pg.locator(`[data-testid=kid][data-pid="${A}"]`).first().innerText().catch(() => '')), `${W}: tên hiển thị "Cỡ một" hiện trên ô loại POS`);
    if (W === 1280) {
      s = 'gộp thật';
      await openTab();
      await pg.locator('[data-testid=a-vals] tr[data-v="1.0"] [data-testid=val-merge]').click(); await pg.waitForSelector('#mv-to'); await w(300);
      ok(await pg.locator('#mv-to').inputValue() === '1' && !(await pg.getByTestId('mv-clash').count()), `${W}: gộp 1.0 → 1: không hàng vướng`);
      await pg.locator('#mv-to').focus(); await kb.press('Enter'); await w(3500); await pg.waitForSelector('[data-pid]', { timeout: 15000 }).catch(() => {});
      const c = await call('GET', 'catalog'), b = c.products.find((x) => x.id === B), d2 = c.attrDefs.find((x) => x.key === K);
      ok(b && b.variants.stock['1'] === 7 && !('1.0' in b.variants.stock), `${W}: máy chủ đổi loại 1.0 → 1, tồn giữ 7 (${JSON.stringify(b?.variants.stock)})`);
      ok(d2 && d2.values.join() === '1,2' && /1\.0/.test(d2.alias?.['1'] ?? ''), `${W}: thuộc tính còn 1, 2; "1.0" thành tên khác của 1 (${d2?.alias?.['1']})`);
      ok(b && b.bars.some((x) => x.src === 'cu' && x.k === '1'), `${W}: Mã SP cũ của loại 1.0 thành mã cũ (${b?.bars.map((x) => x.c + ':' + x.src).join(', ')})`);
    }
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tt1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `TT1: ${fail} FAIL` : 'TT1: tất cả PASS');
process.exit(fail ? 1 : 0);
