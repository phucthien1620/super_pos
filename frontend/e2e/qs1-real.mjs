/* QS-1 trên MÁY CHỦ THẬT (người dùng 2026-12-14, code thẳng), 1280 / 390 / 320:
   C1 Hàng hoá: bật "Quét để chọn" → quét (súng = gõ mã + Enter) tick hàng, xoá ô tìm, quét lại không bỏ tick ·
   C2 POS › Hoá đơn: quét mã hãng → ra HĐ có món đó, dòng tô đậm → Đổi / Trả tick sẵn SL 1 → quét trong hộp Trả hàng cộng 1, không quá SL mua. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van',
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...o });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, id = (n) => 'qs' + n + W + T, bc = (n) => '89' + String(n) + String(W).padStart(4, '0') + String(T).padStart(6, '0');
  for (const n of [1, 2]) {
    await call('POST', 'catalog/products', P({ id: id(n), code: 'QS' + n + W + T, name: `Van quét ${n} ${W} ${T}`, base: 30000, costFix: 20000, barcode: bc(n) }));
    await call('POST', 'inventory/adjust', { why: 'e2e qs1', lines: [{ pid: id(n), v: 10 }] });
  }
  const inv = await call('POST', 'sales/invoices', { uid: 'qs1-' + W + T, cid: '', group: 'Lẻ', lines: [{ pid: id(1), vid: '', unit: 'cái', qty: 3, total: 90000 }, { pid: id(2), vid: '', unit: 'cái', qty: 2, total: 60000 }],
    need: 150000, pay: { cash: 150000 }, discount: { type: 'vnd', val: 0 } });
  const ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { for (let i = 0; i < 5 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(200); } };
  const lay = () => pg.evaluate(() => {
    const bad = [], m = [...document.querySelectorAll('[data-modal]')].pop(), R = innerWidth;
    if (document.documentElement.scrollWidth > R + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of (m ?? document).querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right > R + 1 && !e.closest('[class*=overflow-x-auto],[class*=overflow-auto]')) bad.push('lòi: ' + (e.innerText || e.getAttribute('aria-label') || e.tagName).slice(0, 30)); }
    return [...new Set(bad)].slice(0, 5);
  });
  const scanQ = async (c) => { await pg.fill('#q', c); await pg.press('#q', 'Enter'); await w(500); };
  let s = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    s = 'C1 Hàng hoá';
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#q'); await w(1200);
    await pg.click('#b-scp'); await w(300);
    ok(await pg.locator('#b-scp').getAttribute('aria-pressed') === 'true' && await pg.evaluate(() => document.activeElement?.id) === 'q', `${W}: bật Quét để chọn → con trỏ về ô tìm`);
    await scanQ(bc(1));
    ok(/^1 hàng/.test(await pg.getByTestId('sel-n').innerText()) && await pg.inputValue('#q') === '', `${W}: quét mã 1 → tick 1 hàng, ô tìm xoá (${await pg.getByTestId('sel-n').innerText()})`);
    // người dùng 2026-12-14: con trỏ không ở ô tìm (bấm vùng trống) → súng quét vẫn tick, không thành phím tắt mở hàng
    await pg.evaluate(() => (document.activeElement)?.blur?.()); await w(150);
    await kb.type(bc(2), { delay: 5 }); await kb.press('Enter'); await w(500);
    ok(/^2 hàng/.test(await pg.getByTestId('sel-n').innerText()) && !(await pg.locator('[data-modal]').count()) && await pg.inputValue('#q') === '',
      `${W}: con trỏ ngoài ô tìm, quét mã 2 → vẫn tick, không mở hàng (${await pg.getByTestId('sel-n').innerText()})`);
    await scanQ(bc(1));
    ok(/^2 hàng/.test(await pg.getByTestId('sel-n').innerText()), `${W}: quét mã 2 → 2 hàng; quét lại mã 1 không bỏ tick (${await pg.getByTestId('sel-n').innerText()})`);
    ok(!(await pg.locator('[data-modal]').count()), `${W}: quét không mở hồ sơ hàng`);
    // QS-1b: khối Vừa quét ở đầu, mới nhất trên cùng (quét 1 → 2 → 1 ⇒ 1, 2)
    const R = ph ? '#sp-l [data-id]' : '#sp-t tbody tr[data-id]', top = () => pg.locator(R).evaluateAll((es) => es.slice(0, 3).map((e) => e.getAttribute('data-id') + (e.hasAttribute('data-scn') ? '*' : '')));
    let tp = await top();
    ok(tp[0] === id(1) + '*' && tp[1] === id(2) + '*' && !tp[2]?.endsWith('*') && /Vừa quét \(2\)/.test(await pg.getByTestId('scn-bar').innerText()), `${W}: Vừa quét ở đầu, mới nhất trên cùng (${tp.join(', ')})`);
    ok(await pg.locator(`${R}.cl-new`).count() === 1 && await pg.locator(`${R}.cl-new`).getAttribute('data-id') === id(1), `${W}: dòng vừa quét nháy nền`);
    ok(!(await lay()).length, `${W}: Hàng hoá không tràn ${(await lay()).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/qs1-hh-${W}.png` }).catch(() => {});
    // người dùng 2026-12-15: gõ chữ không phải mã + Enter → lọc; xoá chữ → về tất cả
    const n0 = await pg.locator(R).count();
    await pg.fill('#q', 'khongcohang'); await pg.press('#q', 'Enter'); await w(600);
    const n1 = await pg.locator(R).count();
    await pg.fill('#q', ''); await w(800);
    const n2 = await pg.locator(R).count();
    ok(n1 < n0 && n2 === n0, `${W}: Quét để chọn: Enter chữ không khớp mã → lọc (${n0}→${n1}), xoá chữ → về tất cả (${n2})`);
    // bỏ tick hàng 2 → rời khối (điện thoại: bấm dòng = tick / bỏ tick)
    if (ph) await pg.locator(`#sp-l [data-id="${id(2)}"]`).click(); else await pg.locator(`#sp-t tr[data-id="${id(2)}"] input[type=checkbox]`).first().click();
    await w(300); tp = await top();
    ok(tp[0] === id(1) + '*' && !tp[1]?.endsWith('*') && /Vừa quét \(1\)/.test(await pg.getByTestId('scn-bar').innerText()), `${W}: bỏ tick → rời khối Vừa quét (${tp.join(', ')})`);
    await pg.click('#b-scp'); await w(200);
    ok(!(await pg.getByTestId('scn-bar').count()) && !(await pg.locator(`${R}[data-scn]`).count()) && /^1 hàng/.test(await pg.getByTestId('sel-n').innerText()), `${W}: tắt Quét để chọn → bỏ khối, giữ tick`);
    await pg.fill('#q', bc(2)); await w(800);
    ok(await pg.locator('#b-scp').getAttribute('aria-pressed') === 'false' && await pg.inputValue('#q') === bc(2), `${W}: tắt Quét để chọn → quét lại là tìm như cũ`);
    s = 'C2 Hoá đơn';
    await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForSelector('[data-pid]'); await w(800);
    await kb.press('Alt+o'); await pg.waitForSelector('#h-q'); await w(400);
    await pg.fill('#h-q', bc(2)); await w(600);
    const li = pg.getByTestId('h-list').locator('button', { hasText: inv.no });
    ok(await li.count() === 1, `${W}: quét mã hãng → ra ${inv.no}`);
    if (ph) { await li.click(); await w(500); }
    ok(await pg.locator('[data-hl]').count() === 1 && (await pg.locator('[data-hl]').first().innerText()).includes('Van quét 2'), `${W}: chi tiết tô đậm đúng dòng khớp mã`);
    ok(!(await lay()).length, `${W}: Hoá đơn không tràn ${(await lay()).join(' | ')}`);
    await pg.getByRole('button', { name: /Đổi \/ Trả/ }).first().click(); await pg.waitForSelector('#rt-scan'); await w(500);
    ok(await pg.inputValue('#rq-1') === '1' && await pg.inputValue('#rq-0') === '', `${W}: Đổi / Trả tick sẵn dòng khớp SL 1`);
    s = 'C2 quét trong hộp Trả hàng';
    for (let i = 0; i < 2; i++) { await pg.fill('#rt-scan', bc(2)); await pg.press('#rt-scan', 'Enter'); await w(300); }
    ok(await pg.inputValue('#rq-1') === '2', `${W}: quét thêm → 2, không quá SL đã mua (2)`);
    await pg.fill('#rt-scan', bc(1)); await pg.press('#rt-scan', 'Enter'); await w(300);
    ok(await pg.inputValue('#rq-0') === '1' && await pg.inputValue('#rt-scan') === '', `${W}: quét mã 1 trong hộp → tick dòng 1 SL 1, ô quét xoá`);
    ok(!(await lay()).length, `${W}: hộp Trả hàng không tràn ${(await lay()).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/qs1-ret-${W}.png` }).catch(() => {});
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/qs1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `QS1: ${fail} FAIL` : 'QS1: tất cả PASS');
process.exit(fail ? 1 : 0);
