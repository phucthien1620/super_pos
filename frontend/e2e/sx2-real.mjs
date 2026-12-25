/* SX-1 đợt 2 trên MÁY CHỦ THẬT ("làm đợt 2 SX-1", wireframe sx-1.html W4 + W5 phần cắt), 1280 / 390 / 320 (điện thoại: di động thật):
   Món H = keo + đoạn dây M (hàng cắt lẻ, công thức 1,5 m) · giỏ: chip cắt trên dòng con, hộp "Chọn đoạn" (đoạn lẻ đủ dài ít dư nhất trước, rồi cuộn mới)
   · sửa độ dài 1,8 m để tận dụng đoạn lẻ → cắt vừa hết đoạn · lập HĐ: máy chủ áp đúng đoạn · Ẩn: nhân viên chỉ thấy phần cắt. Tên là ví dụ. */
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
  const ph = W < 500, D = 'sd' + W + T, H = 'sk' + W + T;
  await call('POST', 'catalog/products', P({ id: D, code: 'SD-' + W + T, name: 'Dây M thử ' + W + ' ' + T, base: 10000, costFix: 5000, units: [{ n: 'm', f: 1 }], saleUnit: 'm', buyUnit: 'm', cut: { roll: 100, keep: 1 } }));
  await call('POST', 'inventory/adjust', { why: 'e2e sx2', lines: [{ pid: D, v: 101.8 }] }); /* 1 cuộn + đoạn 1,8 m */
  await call('POST', 'catalog/products', P({ id: H, code: 'SK-' + W + T, name: 'Món H thử ' + W + ' ' + T, base: 150000, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ', buyUnit: 'bộ',
    cb: { pack: false, show: 'an', items: [{ pid: 'keo', vid: '', unit: 'lon', q: 1 }, { pid: D, vid: '', unit: 'm', q: 1.5 }] } }));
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
      for (const e of z.querySelectorAll('button:not(.tag), label')) if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow !== 'ellipsis') bad.push('tràn: ' + e.innerText.slice(0, 30));
      if (z.matches('[data-modal]') && z.scrollWidth > z.clientWidth + 1) bad.push('hộp tràn ngang');
    }
    return [...new Set(bad)].slice(0, 5);
  }, s);
  const login = async (who) => {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
  };
  const cart = async () => { if (W < 1024 && !(await pg.locator('#c-name').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); } };
  const addH = async () => { await pg.fill('[aria-label="Tìm hàng"]', 'Món H thử ' + W + ' ' + T); await w(700); await pg.locator(`[data-pid="${H}"]`).first().click(); await w(500); await esc(); await cart(); };
  let s = '';
  try {
    s = 'Chủ giỏ';
    await login('Chủ'); await addH();
    const kids = pg.locator('[data-testid=ln-kids]').first();
    ok(await kids.locator('[data-kcut]').count() === 1 && !/Keo/.test(await kids.innerText()) && await pg.getByTestId('ln-cong').count() === 1,
      `${W}: Ẩn: dòng giỏ chỉ hiện phần cắt Dây M + chip cắt, thành phần khác sau nút Công thức`);
    s = 'Chọn đoạn';
    await kids.locator('[data-kcut]').click(); await pg.waitForSelector('[data-testid=kcut]'); await w();
    const os = await pg.locator('[data-ko]').evaluateAll((es) => es.map((e) => e.dataset.ko));
    ok(os.join() === '#R-ĐK,roll', `${W}: hộp Chọn đoạn: đoạn lẻ 1,8 m trước, cuộn mới sau ${os.join()}`);
    ok(/dư ngắn/.test(await pg.locator('[data-ko="#R-ĐK"]').innerText()), `${W}: cắt 1,5 từ đoạn 1,8 → báo "dư ngắn" (0,3 m < 1 m)`);
    ok(!(await lay('[data-modal]')).length, `${W}: hộp Chọn đoạn không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/sx2-kcut-${W}.png` }).catch(() => {});
    await pg.fill('#kc-len', '1,8'); await kb.press('Enter'); await w(400);
    ok(/cắt vừa hết đoạn/.test(await pg.locator('[data-ko="#R-ĐK"]').innerText()), `${W}: gõ độ dài thật 1,8 m → đoạn 1,8 "cắt vừa hết"`);
    await pg.locator('[data-ko="#R-ĐK"]').focus(); await kb.press('Enter'); await w(400);
    ok(!(await pg.getByTestId('kcut').count()) && /#R-ĐK/.test(await kids.locator('[data-kcut]').innerText()), `${W}: Enter chọn → chip ghi đoạn #R-ĐK`);
    ok(await kids.locator('[data-kq="1"]').inputValue() === '1,8', `${W}: ô độ dài dòng con = 1,8`);
    ok(!(await lay('#cart-lines')).length, `${W}: giỏ không tràn ${(await lay('#cart-lines')).join(' | ')}`);
    ok(await pg.evaluate(() => { const m = document.querySelector('[data-testid=line][aria-selected=true] .lnmore')?.getBoundingClientRect(), q = document.querySelector('[data-testid=line][aria-selected=true] [data-testid=qbox]')?.getBoundingClientRect();
      return !m || !q || m.bottom <= q.top + 1 || m.right <= q.left || m.left >= q.right; }), `${W}: nút ⋯ dòng đang chọn không đè ô số lượng`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/sx2-cart-${W}.png` }).catch(() => {});
    s = 'Lập HĐ';
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(500);
    const d = await st(D);
    ok(d.cut.rem.length === 0 && d.cut.rolls === 1 && Math.abs(d.stock - 100) < 1e-6, `${W}: máy chủ cắt đúng đoạn #R-ĐK 1,8 m → còn 1 cuộn, không đoạn dở (tồn ${d.stock})`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();
    s = 'Nhân viên';
    await open(); await login('Lan'); await addH();
    const k2 = pg.locator('[data-testid=ln-kids]').first();
    ok(await k2.locator('[data-kcut]').count() === 1 && !/Keo/.test(await k2.innerText()) && await pg.getByTestId('ln-cong').count() === 0, `${W}: nhân viên + Ẩn: chỉ thấy phần cắt Dây M, không nút Công thức`);
    ok(/Không có đoạn dở/.test(await k2.locator('[data-kcut]').innerText()), `${W}: hết đoạn lẻ → chip đỏ "Không có đoạn dở … xử lý" (như dòng cắt lẻ)`);
    await k2.locator('[data-kcut]').click(); await pg.waitForSelector('[data-ko=roll]'); await w();
    await pg.locator('[data-ko=roll]').click(); await w(400);
    ok(/Khui cuộn mới → dư 98,5 m/.test(await k2.locator('[data-kcut]').innerText()), `${W}: chọn Cuộn mới → "Khui cuộn mới → dư 98,5 m"`);
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/sx2-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `SX2: ${fail} FAIL` : 'SX2: tất cả PASS');
process.exit(fail ? 1 : 0);
