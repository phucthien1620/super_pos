/* SX-1 đợt 1 trên MÁY CHỦ THẬT ("đồng ý", wireframe sx-1.html W1–W3, W5), 1280 / 390 / 320 (điện thoại: di động thật):
   W1 hộp combo có Đơn vị / Tên việc / Hồi về / Hiện thành phần · W2 Hàng hoá nút "Trộn" (không có Hồi về), trộn số lẻ 2,5 kg
   · W3 POS: Món A cần hỗn hợp hết → "Trộn thêm 1,5 kg" (Enter), sửa SL thành phần trên dòng, lập HĐ trừ đúng kho, HĐ lưu SL đã sửa
   · W5 Ẩn: nhân viên không thấy thành phần, Chủ bấm "Công thức ▸". Không tràn / chồng. Tên là ví dụ. */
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
  const ph = W < 500, B = 'sb' + W + T, H = 'sh' + W + T, M = 'sm' + W + T;
  await call('POST', 'catalog/products', P({ id: B, code: 'SB-' + W + T, name: 'Bột B thử ' + W + ' ' + T, base: 20000, costFix: 10000, units: [{ n: 'kg', f: 1 }], saleUnit: 'kg', buyUnit: 'kg' }));
  await call('POST', 'inventory/adjust', { why: 'e2e sx1', lines: [{ pid: B, v: 20 }] });
  await call('POST', 'catalog/products', P({ id: H, code: 'SH-' + W + T, name: 'Hỗn hợp BC thử ' + W + ' ' + T, base: 0 /* góp ý 2026-11-21: hàng trung gian không cần giá bán */, units: [{ n: 'kg', f: 1 }], saleUnit: 'kg', buyUnit: 'kg',
    nopos: true, cb: { pack: true, job: 'tron', back: false, items: [{ pid: B, vid: '', unit: 'kg', q: 0.5 }] } }));
  await call('POST', 'catalog/products', P({ id: M, code: 'SM-' + W + T, name: 'Món A thử ' + W + ' ' + T, base: 85000, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ', buyUnit: 'bộ',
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
      for (const e of z.querySelectorAll('button, .tag, label')) if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow !== 'ellipsis') bad.push('tràn: ' + e.innerText.slice(0, 30));
      if (z.matches('[data-modal]') && z.scrollWidth > z.clientWidth + 1) bad.push('hộp tràn ngang');
    }
    return [...new Set(bad)].slice(0, 5);
  }, s);
  const row = (n) => pg.locator('tr', { has: pg.locator(`[aria-label="Chọn ${n}"]`) }).first();
  const login = async (who) => {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
  };
  const cart = async () => { if (W < 1024 && !(await pg.locator('#c-name').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); } };
  const addM = async () => { await pg.fill('[aria-label="Tìm hàng"]', 'Món A thử ' + W + ' ' + T); await w(700); await pg.locator(`[data-pid="${M}"]`).first().click(); await w(500); };
  let s = '';
  try {
    s = 'W2 Hàng hoá';
    if (ph) { await call('POST', `catalog/products/${H}/pack`, { mode: 'd', n: 2.5 }); ok((await st(H)).stock === 2.5, `${W}: trộn 2,5 kg (máy chủ)`); }
    await login('Chủ');
    if (ph) { /* Hàng hoá điện thoại dạng thẻ: W1 / W2 kiểm ở 1280 */ }
    else {
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1500); await esc();
    await pg.fill('#q', 'Hỗn hợp BC thử ' + W); await w(800);
    const r = row('Hỗn hợp BC thử ' + W + ' ' + T);
    ok(await r.getByTestId('cb-db').innerText() === 'Trộn' && await r.getByTestId('cb-rb').count() === 0, `${W}: hàng trộn sẵn: nút "Trộn", không có Hồi về (tắt Hồi về được)`);
    await r.getByTestId('cb-db').click(); await pg.waitForSelector('#pk-n'); await w();
    ok(!(await lay('[data-modal]')).length, `${W}: hộp Trộn không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    await pg.fill('#pk-n', '50'); await w();
    ok(await pg.getByTestId('pk-bad').count() === 1 && await pg.getByTestId('pk-ok').isDisabled(), `${W}: trộn 50 kg khi chỉ đủ 40 → chặn`);
    await pg.fill('#pk-n', '2,5'); await w();
    ok((await pg.getByTestId('pk-ok').innerText()).includes('TRỘN 2,5 KG'), `${W}: nút "TRỘN 2,5 KG"`);
    await kb.press('Enter'); await w(1500);
    ok((await st(H)).stock === 2.5 && (await st(B)).stock === 18.75, `${W}: trộn 2,5 kg → hỗn hợp 2,5, bột 20 → 18,75`);
    s = 'W1 hộp combo';
    await pg.fill('#q', 'Món A thử ' + W); await w(800);
    await row('Món A thử ' + W + ' ' + T).getByTestId('cb-ed-btn').click(); await pg.waitForSelector('[data-testid=cb-show]'); await w();
    ok(await pg.locator('[name=cb-show][value=noi]').isChecked() && await pg.locator('[name=cb-show][value=an]').isEnabled() && await pg.getByTestId('cb-err-row').count() === 0,
      `${W}: hộp combo bán kèm chứa hàng trộn sẵn (không chặn), Hiện thành phần mặc định "Chỉ nội bộ", Chủ đổi được`);
    ok(!(await lay('[data-testid=cb-ed]')).length, `${W}: khung thành phần combo không tràn ${(await lay('[data-testid=cb-ed]')).join(' | ')}`);
    { const t = await pg.getByTestId('cb-ed').innerText(); /* góp ý 2026-11-21: hỗn hợp giá 0 → giá lẻ theo thành phần: 1 kg × (0,5 kg bột × 20.000) + 0,2 kg bột = 14.000 */
      ok(/Tổng giá lẻ thành phần\s*14\.000/.test(t), `${W}: combo (B+C) + D: tổng giá lẻ tính cả hàng trung gian (14.000, không chỉ 4.000 của D)`); }
    await pg.locator('#cb-q-1').click(); await kb.press('Control+a'); await kb.type('0,05', { delay: 40 }); await w(200);
    ok(await pg.inputValue('#cb-q-1') === '0,05', `${W}: gõ từng phím SL thành phần 0,05 (nhỏ hơn 1, pha chế) giữ đúng "0,05" (${await pg.inputValue('#cb-q-1')})`);
    await kb.press('Escape'); await w(250); if (await pg.locator('[data-testid=ed]').count()) { await kb.press('Escape'); await w(400); } /* CBX-1: hộp Hàng hoá — Esc lần 2 bỏ thay đổi */
    await pg.fill('#q', 'Hỗn hợp BC thử ' + W); await w(800);
    await row('Hỗn hợp BC thử ' + W + ' ' + T).getByTestId('cb-ed-btn').click(); await pg.waitForSelector('#cb-nopos'); await w();
    ok(await pg.locator('#cb-nopos').isChecked(), `${W}: hàng trộn sẵn (đã đánh dấu trung gian) — ô "Hàng trung gian (không bán riêng ở POS)" bật`);
    await kb.press('Escape'); await w(250); if (await pg.locator('[data-testid=ed]').count()) { await kb.press('Escape'); await w(400); } /* CBX-1: hộp Hàng hoá — Esc lần 2 bỏ thay đổi */
    }
    s = 'W3 POS';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await pg.fill('[aria-label="Tìm hàng"]', 'Hỗn hợp BC thử ' + W + ' ' + T); await w(700);
    ok(await pg.locator(`[data-pid="${H}"]`).count() === 0, `${W}: hàng trung gian không hiện ở ô tìm POS (chỉ bán qua Món A)`);
    await addM(); await addM(); await addM(); /* 3 bộ cần 3 kg, kệ 2,5 → hỏi 0,5; bộ thứ 4 → hỏi thêm tới 1,5 */
    await pg.waitForSelector('[data-testid=cb-ask]', { timeout: 4000 }).catch(() => {});
    ok(/Trộn thêm 0,5 kg/.test(await pg.getByTestId('cb-yes').innerText().catch(() => '')), `${W}: 3 Món A khi hỗn hợp còn 2,5 kg → hỏi "Trộn thêm 0,5 kg"`);
    await kb.press('Enter'); await w(500);
    await addM();
    await pg.waitForSelector('[data-testid=cb-ask]', { timeout: 4000 }).catch(() => {});
    ok(/Trộn thêm 1,5 kg/.test(await pg.getByTestId('cb-yes').innerText().catch(() => '')), `${W}: 4 Món A khi hỗn hợp còn 2,5 kg → hỏi tiếp "Trộn thêm 1,5 kg" (cộng dồn)`);
    ok(!(await lay('[data-modal]')).length, `${W}: hộp hỏi không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    await kb.press('Enter'); await w(500);
    await cart();
    ok(/trộn thêm 1,5 kg/.test(await pg.getByTestId('ln-cb').innerText()), `${W}: dòng giỏ "+ trộn thêm 1,5 kg …"`);
    const kq = pg.locator('[data-testid=ln-kids] [data-kq="0"]').first();
    await kq.fill('3,2'); await kq.press('Enter'); await w(400);
    ok(await pg.getByTestId('ln-kq').count() === 1 && await kq.inputValue() === '3,2', `${W}: sửa SL hỗn hợp trên dòng = 3,2 kg → "đã sửa SL thành phần"`);
    ok(!(await lay('#cart-lines')).length, `${W}: giỏ không tràn ${(await lay('#cart-lines')).join(' | ')}`);
    ok(await pg.locator('#cart-lines [data-testid=qbox] input').first().evaluate((e) => e.clientWidth >= 24), `${W}: ô số lượng đủ rộng để đọc (≥ 24px)`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/sx1-cart-${W}.png` }).catch(() => {});
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(500);
    const h = await st(H), b = await st(B);
    ok(Math.abs(h.stock - (2.5 + 1.5 - 3.2)) < 1e-6 && Math.abs(b.stock - (18.75 - 0.75 - 0.8)) < 1e-6, `${W}: lập HĐ: trộn thêm 1,5 (bột −0,75) · hỗn hợp −3,2 · bột −0,8 → ${h.stock} / ${b.stock}`);
    const inv = (await call('GET', 'sales/invoices')).invoices.at(-1), kd = inv.lines.find((l) => l.pid === M)?.kids;
    ok(kd?.[0]?.q === 0.8 && kd[0].ed === 1, `${W}: HĐ ${inv.no} lưu SL đã sửa (0,8 kg / bộ)`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();
    s = 'W5 Ẩn';
    const m = await st(M);
    await call('PUT', `catalog/products/${M}`, { ...m, cb: { ...m.cb, show: 'an' } });
    await open(); await login('Lan'); await addM();
    /* góp ý 2026-11-21: hỗn hợp còn 0,8 kg, khách mua 1 bộ → nhân viên (không quyền Trộn) được hỏi trộn ngay phần thiếu, kèm HĐ */
    await pg.waitForSelector('[data-testid=cb-ask]', { timeout: 4000 }).catch(() => {});
    ok(/Trộn thêm 0,2 kg/.test(await pg.getByTestId('cb-yes').innerText().catch(() => '')), `${W}: nhân viên + Ẩn: hỗn hợp còn 0,8 → hỏi "Trộn thêm 0,2 kg"`);
    await kb.press('Enter'); await w(500); await esc(); await cart();
    const lk = await pg.locator('[data-testid=ln-kids]').first().innerText().catch(() => '');
    ok(/Hỗn hợp BC thử/.test(lk) && !/Bột B thử/.test(lk) && await pg.getByTestId('ln-cong').count() === 0, `${W}: nhân viên + Ẩn: dòng giỏ chỉ hiện hỗn hợp (phần phải trộn), không nút Công thức`);
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(500);
    ok(Math.abs((await st(H)).stock) < 1e-6, `${W}: nhân viên lập HĐ: trộn 0,2 kèm HĐ, hỗn hợp về 0 (${(await st(H)).stock})`);
    await open(); await login('Chủ'); await addM(); await esc(); await cart();
    await pg.getByTestId('ln-cong').first().click(); await w(300);
    ok(/Hỗn hợp BC thử/.test(await pg.locator('[data-testid=ln-kids]').first().innerText()), `${W}: Chủ + Ẩn: bấm "Công thức ▸" mới hiện thành phần`);
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/sx1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `SX1: ${fail} FAIL` : 'SX1: tất cả PASS');
process.exit(fail ? 1 : 0);
