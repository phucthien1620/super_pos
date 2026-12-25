/* HH-5a hàng combo trên MÁY CHỦ THẬT ("đồng ý HH-C5a", wireframe combo.html): Hàng hoá › ＋ Combo mới (gõ tìm thành phần, Enter thêm dòng,
   chặn combo trong combo, khách được lợi, Ctrl+Enter lưu) · lọc Combo · tồn ghép được · Đóng bộ · POS: ô Combo + "Còn n bộ", giỏ dòng con,
   hỏi Đóng thêm (Enter), lập HĐ trừ đúng kho · trả lẻ thành phần (gợi ý hoàn) · Thuộc combo · chống tràn / cụm số không ngắt dòng ở 1440 + 390. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, X = 'cx' + T, Y = 'cy' + T, B2 = 'cb' + T;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van', ...o });
await call('POST', 'catalog/products', P({ id: X, code: 'CX-' + T, name: 'Keo thử combo ' + T, base: 20000, costFix: 12000, units: [{ n: 'lon', f: 1 }], saleUnit: 'lon', buyUnit: 'lon' }));
await call('POST', 'catalog/products', P({ id: Y, code: 'CY-' + T, name: 'Co thử combo ' + T, base: 3000, costFix: 1500, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' }));
await call('POST', 'inventory/adjust', { why: 'e2e hh5', lines: [{ pid: X, v: 10 }, { pid: Y, v: 100 }] });
await call('POST', 'catalog/products', P({ id: B2, code: 'CB-' + T, name: 'Bộ đóng sẵn thử ' + T, base: 25000, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ', buyUnit: 'bộ',
  cb: { pack: true, items: [{ pid: X, vid: '', unit: 'lon', q: 1 }, { pid: Y, vid: '', unit: 'cái', q: 2 }] } }));
await call('POST', `catalog/products/${B2}/pack`, { mode: 'd', n: 2 }); /* X 8 · Y 96 · bộ 2 */
const st = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = bang(await chromium.launch()), errs = [];
let vid = '';
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (sel) => pg.evaluate((s) => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(s)].every((e) => e.scrollWidth <= e.clientWidth + 1), sel);
  const row = (n) => pg.locator('tr', { has: pg.locator(`[aria-label="Chọn ${n}"]`) }).first(); /* tên là ô sửa tại chỗ (input) */
  const oneLine = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent).every((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1), sel);
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    if (W === 1440) {
      /* 1 · Combo mới (bán kèm) */
      await pg.getByTestId('b-new-more').click(); await pg.getByTestId('b-cb').click(); await pg.waitForSelector('#cb-p-0'); await w();
      ok(await pg.evaluate(() => document.activeElement?.id === 'cb-p-0') && await pg.locator('[data-testid=cb-row]').count() === 2 && /Công thức & giá/.test(await pg.getByTestId('card-2').innerText()),
        'CBX-1: Combo mới mở hộp Hàng hoá, khung 2 Thành phần & giá có 2 dòng trống, con trỏ ở ô thành phần đầu');
      await pg.fill('#e-name', 'Bộ thử bán kèm ' + T);
      await pg.fill('#cb-p-0', 'Bộ đóng sẵn thử ' + T); await w(); await pg.press('#cb-p-0', 'Enter'); await w(300);
      ok(await pg.getByTestId('cb-err-row').count() === 0, 'SX-1: thành phần là combo đóng sẵn trong combo bán kèm → không chặn (hàng trộn sẵn)');
      await pg.click('#cb-pack'); await w();
      ok(await pg.getByTestId('cb-err-row').count() === 1, 'bật Có tồn riêng → chặn "combo không chứa combo khác"');
      await pg.click('#cb-virt'); await w();
      await pg.fill('#cb-p-0', 'cx ' + T); await w(); /* người dùng 2026-11-21: tìm thành phần như POS — gõ Mã SP (không dấu, tách chữ) */
      ok(/Keo thử combo/.test(await pg.locator('#cb-p-0-l [role=option]').first().innerText().catch(() => '')), 'ô thành phần: gõ Mã SP "cx …" → gợi ý Keo thử combo đứng đầu');
      await pg.press('#cb-p-0', 'Enter'); await w(300);
      ok(await pg.inputValue('#cb-p-0') === 'Keo thử combo ' + T && await pg.evaluate(() => document.activeElement?.id === 'cb-q-0'), 'Enter chọn → ô hiện tên hàng, con trỏ sang ô SL');
      await pg.fill('#cb-q-0', '2'); await pg.press('#cb-q-0', 'Enter'); await w();
      ok(await pg.locator('[data-testid=cb-row]').count() === 2 && await pg.evaluate(() => document.activeElement?.id === 'cb-p-1'), 'Enter ở ô SL → thêm dòng, con trỏ ở ô hàng mới');
      await pg.fill('#cb-p-1', 'Co thử combo ' + T); await w(); await pg.press('#cb-p-1', 'Enter'); await w(300); await pg.fill('#cb-q-1', '10');
      await pg.fill('[data-card="2"] #e-base', '75000'); await kb.press('Tab'); await w();
      ok(!(await pg.getByTestId('cb-low').count()) && /\+5\.000/.test(await pg.getByTestId('cb-vs').innerText()) && /70\.000/.test(await pg.getByTestId('cb-sum').innerText()), 'CB-2: tổng lẻ 70.000 < giá 75.000 → "So với mua lẻ +5.000", không ⚠ (chỉ báo khi dưới vốn)');
      await pg.fill('[data-card="2"] #e-base', '60000'); await kb.press('Tab'); await w();
      ok(!(await pg.locator('#e-addv').count()) && !(await pg.locator('#u-add').count()), 'CBX-1: combo không có "+ Thêm loại", không thêm đơn vị phụ');
      await kb.press('Control+Enter'); await w(2000);
      ok(!(await pg.locator('[data-testid=ed]').count()), 'Ctrl+Enter lưu combo (một nút LƯU của hộp Hàng hoá)');
      const b1 = (await call('GET', 'catalog')).products.find((p) => p.name === 'Bộ thử bán kèm ' + T);
      vid = b1?.id ?? '';
      ok(b1 && b1.cb && !b1.cb.pack && b1.cb.items.length === 2 && b1.cb.items[1].q === 10, 'máy chủ có combo bán kèm 2 thành phần');
    }
    await pg.fill('#q', 'thử'); await w(800);
    const r1 = await row('Bộ thử bán kèm ' + T).innerText(), kx = (await st(X)).stock, ky = (await st(Y)).stock, nb = Math.min(Math.floor(kx / 2), Math.floor(ky / 10));
    ok(/Công thức · làm khi bán/.test(r1) && r1.includes(nb + ' bộ') && /ít nhất: Keo thử combo/.test(r1), `${W}: dòng combo bán kèm: nhãn + "${nb} bộ · ít nhất: Keo" (keo ${kx} ÷ 2)`);
    ok((await row('Bộ đóng sẵn thử ' + T).innerText()).includes('ghép thêm được ' + Math.min(kx, Math.floor(ky / 2))), `${W}: bộ đóng sẵn: tồn + "ghép thêm được ${Math.min(kx, Math.floor(ky / 2))}"`);
    ok(await noX('main, table') && await oneLine('[data-testid=cb-st] b, td .whitespace-nowrap'), `${W}: bảng Hàng hoá có combo không tràn, số không ngắt dòng`);
    if (W === 1440) {
      await row('Bộ đóng sẵn thử ' + T).getByTestId('cb-db').click(); await w();
      await pg.fill('#pk-n', '20'); await w();
      ok(await pg.getByTestId('pk-bad').count() === 1 && await pg.getByTestId('pk-ok').isDisabled(), 'Đóng 20 bộ khi chỉ ghép được 8 → chặn');
      await pg.fill('#pk-n', '1'); await kb.press('Enter'); await w(1500);
      const b = await st(B2), x = await st(X);
      ok(b.stock === 3 && x.stock === 7, `Đóng 1 bộ: bộ 2 → ${b.stock}, keo 8 → ${x.stock}`);
      await pg.evaluate((id) => document.getElementById(id)?.click(), 'qv_' + X); await w();
      ok(/Có trong công thức/.test(await pg.getByTestId('qv-body').innerText()) && /Bộ thử bán kèm/.test(await pg.getByTestId('cb-in').innerText()), 'xem nhanh hàng lẻ: Thuộc combo liệt kê 2 combo');
    } else {
      await row('Bộ thử bán kèm ' + T).getByTestId('cb-ed-btn').click(); await pg.waitForSelector('[data-testid=cb-ed]'); await w();
      ok(await noX('[data-testid=cb-ed]') && await oneLine('[data-testid=cb-sum] b'), '390: khung thành phần combo trong hộp Hàng hoá không tràn, số không ngắt dòng');
      await kb.press('Escape'); await w(400);
    }
    /* 2 · POS */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await pg.fill('[aria-label="Tìm hàng"]', 'thử ' + T); await w(600);
    const t2 = await pg.locator(`[data-pid="${B2}"]`).first().innerText();
    const sb = (await st(B2)).stock;
    ok(/Công thức/.test(t2) && t2.includes(`Còn ${sb} bộ`), `${W}: ô bộ đóng sẵn: nhãn Combo + "Còn ${sb} bộ"`);
    if (W === 1440) {
      for (let i = 0; i < 4; i++) { await pg.locator(`[data-pid="${B2}"]`).first().click(); await w(250); }
      await pg.waitForSelector('[data-testid=cb-ask]', { timeout: 3000 }).catch(() => {});
      ok(/Đóng thêm 1 bộ/.test(await pg.getByTestId('cb-yes').innerText().catch(() => '')), 'bán bộ thứ 4 khi kệ còn 3 → hỏi "Đóng thêm 1 bộ"');
      await kb.press('Enter'); await w();
      ok(/đóng thêm 1 bộ/.test(await pg.getByTestId('ln-cb').innerText()), 'Enter = đồng ý → dòng giỏ ghi "+ đóng thêm 1 bộ"');
      await pg.locator(`[data-pid="${vid}"]`).first().click(); await w();
      const lk0 = pg.locator('[data-testid=ln-kids]').last();
      ok(await lk0.locator('[data-kq="0"]').inputValue() === '2' && /lon Keo thử combo/.test(await lk0.innerText()), 'giỏ: combo bán kèm có dòng con "2 | lon Keo…" (SX-1: SL sửa được)');
      const x0 = (await st(X)).stock, y0 = (await st(Y)).stock;
      await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]');
      const b = await st(B2), x = await st(X), y = await st(Y);
      ok(b.stock === 0 && x.stock === x0 - 1 - 2 && y.stock === y0 - 2 - 10, `lập HĐ: đóng thêm 1 (keo −1, co −2) · bán 4 bộ (kệ 3 → 0) · bán kèm (keo −2, co −10) → keo ${x.stock}, co ${y.stock}`);
      const inv = (await call('GET', 'sales/invoices')).invoices.at(-1);
      ok(inv.lines.find((l) => l.pid === vid)?.kids?.length === 2, `HĐ ${inv.no} lưu bản chụp thành phần`);
      await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();
      /* 3 · trả lẻ 1 cái co của dòng bán kèm */
      await pg.evaluate((no) => { location.hash = '#/?hd=' + no; }, inv.no); await w(800); /* Sổ chứng từ → Hoá đơn lọc đúng số */
      await pg.getByTestId('h-list').getByText('HĐ ' + inv.no).first().click(); await w();
      await pg.getByRole('button', { name: /^Đổi \/ Trả/ }).first().click(); await w();
      const lk = pg.locator('[data-testid=rt-kids] [data-rk="1:1"]');
      await lk.locator('input').first().fill('1'); await w();
      const sug = Math.round(60000 * 30000 / 70000 / 10);
      ok((await lk.innerText()).includes('gợi ý ' + sug.toLocaleString('vi-VN')), `trả lẻ 1 cái co: gợi ý hoàn ${sug} (= 60.000 × 30.000 ÷ 70.000 ÷ 10)`);
      ok(await noX('[data-modal] [data-testid=rt-rows]') && await oneLine('[data-testid=rt-kids] .whitespace-nowrap'), 'hộp trả: dòng trả lẻ không tràn, số không ngắt dòng');
      const yb = (await st(Y)).stock;
      await pg.getByRole('button', { name: /CHỈ TRẢ/ }).click(); await w(1500);
      ok((await st(Y)).stock === yb + 1, 'CHỈ TRẢ: 1 cái co về kho lẻ');
      await esc();
    } else {
      await pg.locator(`[data-pid="${vid}"]`).first().click(); await w();
      if (await pg.locator('[data-testid=cart-open]').count()) await pg.getByTestId('cart-open').click().catch(() => {});
      ok(await noX('[data-testid=ln-kids]') && await noX('main'), '390: POS có combo không tràn ngang');
    }
  } catch (e) { ok(false, W + ' lỗi: ' + e.message); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
