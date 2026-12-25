/* PRL-Q1 trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME và code" 2026-12-11, wireframes/prl-q1.html): hộp Bảng giá mỗi ô hãng có
   −/+ bên ô SL, ô Giá (SL > 0, Tab từ ô SL, dưới sàn báo), Quy cách, Lần trước của khách (bấm = điền giá), Hôm nay (SL · HĐ · giá, nhiều giá → hộp chi tiết),
   Vốn · lãi ghi đủ chữ. Hàng là ví dụ (ống × 2 hãng); cách làm dùng cho mọi dòng hàng. 1280 / 390 / 320. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, LINE = `Ống Q1 ${T}`;
const defs = (await call('GET', 'catalog')).attrDefs;
if (!defs.some((d) => d.key === 'phi')) await call('PUT', 'catalog/settings/attrDefs', [...defs, { key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: [] }]);
const P = (id, brand, base, spec) => ({ id, code: id.toUpperCase(), name: `${LINE} ${brand}`, alias: '', spec, units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', warranty: 'Không', gp: {}, floor: 0, base: 0, cat: 'dn-van',
  line: LINE, brand, variants: { attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: ['21', '27'] }], price: { 21: base, 27: base + 1000 } } });
const A = 'q1a' + T, B = 'q1b' + T;
for (const p of [P(A, 'Hãng A', 3000, 'cây 4m · đầu nong'), P(B, 'Hãng B', 3200, '')]) await call('POST', 'catalog/products', p);
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [A, B].flatMap((pid) => ['21', '27'].map((v) => ({ pid, vid: v, v: 20 }))) });
const K = await call('POST', 'sales/customers', { name: 'Khách Q1 ' + T, type: 'than', phone: '09' + String(T).padStart(5, '0') + '731', limit: 0 });
/* hôm nay: khách Q1 mua 2 × 3.500 (giá sửa), khách lẻ mua 1 × 3.000 → 2 mức giá */
await call('POST', 'sales/invoices', { uid: `q1-${T}-0`, cid: K.id, group: 'Lẻ', lines: [{ pid: A, vid: '21', unit: 'cây', qty: 2, total: 7000 }], need: 7000, pay: { cash: 7000 }, discount: { type: 'vnd', val: 0 } });
await call('POST', 'sales/invoices', { uid: `q1-${T}-1`, cid: 'walk', group: 'Lẻ', lines: [{ pid: A, vid: '21', unit: 'cây', qty: 1, total: 3000 }], need: 3000, pay: { cash: 3000 }, discount: { type: 'vnd', val: 0 } });

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 900], [390, 844], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-pid]'); await w(600); await esc();
    await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(K.name); await w(400);
    await pg.locator('[data-testid=cust-list] button', { hasText: K.name }).first().click(); await w(500); await esc();
    await pg.locator('#q').click(); await kb.press('Escape'); await pg.locator('body').click({ position: { x: 2, y: H - 20 } }); await kb.press('Alt+b'); await w(500);
    await pg.click('#pr-more'); await w(); await kb.type(LINE); await w(); await kb.press('Enter'); await w(500);
    const cell = pg.locator(`td[data-it="${A}|21"]`);
    const hsp = await pg.getByTestId('pr-hsp').allInnerTexts();
    ok(hsp.includes('cây 4m · đầu nong') && !(await cell.getByTestId('pr-spec').count()), `${W}: PRL-Q2 quy cách chung ghi ở đầu cột hãng, ô không lặp (${hsp})`);
    ok((await pg.locator('[data-testid=pr-table] thead th.pp').count()) === (W < 641 ? 1 : 1), `${W}: cột thuộc tính đầu bảng`);
    if (W < 641) ok(/Ø21/.test(await pg.locator('[data-testid=pr-table] tbody tr').first().locator('th.pp').innerText()), `${W}: điện thoại gộp thuộc tính một cột`);
    else ok(await pg.locator(`td[data-it="${B}|27"] .pm`).first().evaluate((e) => getComputedStyle(e).visibility) === 'hidden', `${W}: máy tính: −/+ ẩn ở ô chưa đứng`);
    ok(/^Lần trước 3\.500 · /.test(await cell.getByTestId('pr-last').innerText().catch(() => '')), `${W}: khách có tên → Lần trước 3.500`);
    const td = await cell.getByTestId('pr-today').innerText().catch(() => '');
    ok(/^Hôm nay 3 cây · 2 HĐ · 2 giá 3\.000–3\.500 ▾$/.test(td), `${W}: Hôm nay 3 cây · 2 HĐ · 2 giá 3.000–3.500 (${td})`);
    ok(!(await pg.locator(`td[data-it="${B}|21"] [data-testid=pr-today]`).count()), `${W}: ô chưa bán hôm nay không có dòng Hôm nay`);
    await pg.getByTestId('pr-shw').locator('summary').click(); await pg.locator('[data-shw=hn]').uncheck(); await w();
    ok(!(await cell.getByTestId('pr-today').count()) && /"hn":false/.test(await pg.evaluate(() => localStorage.getItem('spos.prl.shw'))), `${W}: Hiển thị ▾ tắt Hôm nay (máy nhớ)`);
    await pg.locator('[data-shw=hn]').check(); await pg.getByTestId('pr-shw').locator('summary').click(); await w();
    await cell.getByTestId('pr-lv').click(); await w();
    ok(await pg.getByTestId('lv-box').isVisible(), `${W}: bấm "2 giá" → hộp giá hôm nay`);
    await kb.press('Escape'); await w();
    ok(await pg.getByTestId('pr-table').isVisible(), `${W}: Esc đóng hộp giá hôm nay, bảng giá còn mở`);
    ok(!(await cell.getByTestId('pr-price').count()), `${W}: SL 0 → chưa có ô Giá`);
    await cell.getByRole('button', { name: /^Tăng 1/ }).click(); await cell.getByRole('button', { name: /^Tăng 1/ }).click(); await w();
    const qid = await cell.locator('input.pq').getAttribute('id');
    ok((await cell.locator('input.pq').inputValue()) === '2' && (await cell.getByTestId('pr-price').inputValue()) === '3.000', `${W}: + hai lần → SL 2, ô Giá 3.000`);
    await cell.getByRole('button', { name: /^Giảm 1/ }).click(); await w();
    ok((await cell.locator('input.pq').inputValue()) === '1', `${W}: − → SL 1`);
    await pg.locator('#' + qid).focus(); await kb.press('+'); await w();
    ok((await cell.locator('input.pq').inputValue()) === '2', `${W}: phím + vẫn tăng SL`);
    await kb.press('Tab'); await w(100);
    ok((await pg.evaluate(() => document.activeElement?.dataset.testid)) === 'pr-price', `${W}: Tab từ ô SL sang ô Giá`);
    await kb.type('1000'); await w();
    ok(await cell.getByTestId('pr-low').isVisible(), `${W}: giá dưới sàn → "dưới sàn"`);
    await kb.press('Control+a'); await kb.type('3200'); await kb.press('Enter'); await w();
    ok(!(await cell.getByTestId('pr-low').count()) && (await pg.evaluate(() => document.activeElement?.classList.contains('pq'))), `${W}: giá 3.200 hết báo sàn, Enter về ô SL`);
    ok(/6\.400đ/.test(await pg.getByTestId('pr-sum').innerText()), `${W}: tổng chân hộp theo giá sửa (6.400đ)`);
    await cell.getByTestId('pr-last').click(); await w();
    ok((await cell.getByTestId('pr-price').inputValue()) === '3.500', `${W}: bấm Lần trước → ô Giá 3.500`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    const cb = pg.locator(`td[data-it="${A}|27"]`); await cb.locator('input.pq').focus(); await kb.press('+'); await w();
    ok((await pg.locator('[data-chip]').count()) === 2 && /Hãng A Ø21 × 2 = 7\.000/.test((await pg.getByTestId('pr-chips').textContent()).replace(/\s+/g, ' ')), `${W}: chân hộp có chip từng hàng đã chọn (${(await pg.getByTestId('pr-chips').textContent()).replace(/\s+/g, ' ')})`);
    await pg.locator(`[data-chip="${A}|27"] button`).click(); await w();
    ok((await pg.locator('[data-chip]').count()) === 1 && !(await cb.locator('input.pq').inputValue()), `${W}: ✕ trên chip bỏ hàng đó`);
    await pg.click('#pr-keys'); await w(100);
    ok(/Tab: sang ô Giá/.test(await pg.getByTestId('pr-klist').innerText().catch(() => '')), `${W}: nút Phím tắt mở danh sách phím`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang (sau chip)`);
    await pg.locator('[data-modal] button', { hasText: /^THÊM 1 DÒNG VÀO GIỎ$/ }).click(); await w(500);
    const cart = await pg.locator('#cart-lines').innerText().catch(() => '');
    ok(cart.includes('3.500') && /Niêm yết 3\.000|3\.500 ✔/.test(cart), `${W}: thêm vào giỏ đúng giá sửa 3.500 (dòng giá riêng)`);
    if (W === 1280) {
      await pg.locator('#q').click(); await kb.press('Escape'); await pg.locator('body').click({ position: { x: 2, y: H - 20 } });
      await kb.press('Alt+b'); await w(500); await pg.locator('#pr-f').focus(); await kb.down('F3'); await w();
      const c = await pg.locator(`td[data-it="${A}|27"]`).innerText().catch(() => '');
      await kb.up('F3');
      ok(/Vốn .* · lãi \d+%/.test(c) && !/\bV \d/.test(c), `${W}: giữ F3 → "Vốn … · lãi …%" đủ chữ`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
