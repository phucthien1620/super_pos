/* GHX-1 Gộp hàng trên MÁY CHỦ THẬT ("đồng ý GHX-1" 2026-11-25, wireframe ghx-1.html), 1280 / 390 / 320. Hàng, số là ví dụ.
   B hai thuộc tính (chip Đường kính × Độ dày) → bước 2 hai cột + dòng tổng "4 hàng → 3 loại" → bước 3 bảng loại (điện thoại: thẻ), cùng loại 2 giá → chọn giá,
   đối soát Khớp, Nhìn kỹ → GỘP PIN → máy chủ: 2 thuộc tính, tồn từng loại, giá đã chọn, giá Thợ riêng của hàng nguồn giữ đúng
   · C gộp trùng: bảng so sánh, ô khác tô · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE, selAct } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const L = (n) => String(n).split('').map((d) => 'abcdefghij'[+d]).join(''), TG = L(Date.now() % 1000000);
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-ong', units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', warranty: 'Không', gp: {}, floor: 0, ...o });
const prods = async () => (await call('GET', 'catalog')).products;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const tg = TG + L(W), id = (i) => `gx${i}${tg}`, N = (s) => `Ống Ghx ${tg} ${s}`;
  const D = [['Ø21 dày 1.6', 18500, 14000, 40, { 'Thợ': { p: 17500 } }], ['Ø21 dày 1.8', 21000, 16000, 25, {}], ['Ø27 dày 1.6', 26000, 20000, 30, {}], ['Ø27 day 1,6', 25000, 18000, 5, {}]];
  for (const [i, [n, b, c, , gp]] of D.entries()) await call('POST', 'catalog/products', P({ id: id(i), code: `GX${i}${tg}`.toUpperCase(), name: N(n), base: b, costFix: c, gp }));
  await call('POST', 'inventory/adjust', { why: 'Tồn đầu (e2e ghx)', lines: D.map((d, i) => ({ pid: id(i), v: d[3] })) });
  for (const i of [5, 6]) await call('POST', 'catalog/products', P({ id: id(i), code: `GX${i}${tg}`.toUpperCase(), name: `Dây Ghx ${tg} ${i === 5 ? 'đỏ' : 'xanh'}`, base: 5000, costFix: 3000 })); /* lỗi 2026-12-11: thuộc tính tạo lúc gộp */
  for (const i of [8, 9]) await call('POST', 'catalog/products', P({ id: id(i), code: `GX${i}${tg}`.toUpperCase(), name: `Keo Ghx ${tg} ${i === 8 ? 'chính' : 'trùng'}`, base: i === 8 ? 32000 : 30000, costFix: 24000 }));
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t), txt = (s) => pg.locator(s).first().innerText();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => { const b = []; if (document.documentElement.scrollWidth > innerWidth + 1) b.push('trang'); for (const e of document.querySelectorAll('[data-modal] *')) { const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1 && !e.closest('.overflow-auto')) b.push(e.tagName + ':' + (e.innerText || '').slice(0, 20)); } return b.slice(0, 3); });
  const pickRows = async (ids) => {
    await pg.fill('#q', tg); await w(800);
    if (ph) { if (await pg.locator('#b-pick[aria-pressed=false]').count()) await pg.click('#b-pick'); await w(300); for (const x of ids) await pg.locator(`button[data-id="${x}"]`).first().click(); await w(300); await selAct(pg, 'sel-gop'); }
    else { for (const x of ids) await pg.locator(`#sp-t tr[data-id="${x}"]:not([data-vid]) input[type=checkbox]`).first().check(); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+g'); }
    await w(800); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    s = 'B bước 1';
    await pickRows([0, 1, 2, 3].map(id));
    ok(await pg.locator('[data-kind=B][aria-checked=true]').count() === 1, `${W}: mở Gộp hàng kiểu B`);
    await pg.fill('#g-name', `Ống Ghx ${tg}`);
    await pg.locator('#g-attr').fill('Đường kính'); await w(300); await kb.press('Enter'); await w(300);
    await pg.click('#g-attr-add'); await w(300);
    ok(await pg.evaluate(() => document.activeElement?.id) === 'g-attr-1', `${W}: ＋ Thuộc tính → con trỏ ở chip 2`);
    await kb.type('Độ dày'); await w(300); await kb.press('Enter'); await w(300);
    ok(/tổ hợp Đường kính.* × Độ dày/.test(await txt('[data-testid=g-attr-st]')), `${W}: 2 chip → tổ hợp · ${await txt('[data-testid=g-attr-st]')}`);
    ok(!(await lay()).length, `${W}: bước 1 không tràn ${await lay()}`);
    s = 'B bước 2';
    await pg.click('#g-next'); await w(1500);
    const vals = [['21', '1.6'], ['21', '1.8'], ['27', '1.6'], ['27', '1.6']]; /* Đường kính dùng chung: giá trị không kèm Ø (Ø là tiền tố hiển thị) */
    for (const [i, [a, b]] of vals.entries()) { const r = pg.locator(`[data-testid=g-match] tr[data-row="${id(i)}"]`); await r.locator('[data-f=b]').fill(a); await r.locator('[data-f=b1]').fill(b); await r.locator('[data-f=b1]').press('Enter'); await w(150); }
    await w(400);
    ok(await pg.locator('[data-testid=g-match] [data-f=b1]').count() === 4, `${W}: bước 2 có cột Độ dày (4 ô)`);
    ok(/4 hàng → 3 loại \(3 loại mới/.test(await txt('[data-testid=g-sum]')) && /\+100/.test(await txt('[data-testid=g-sum]')), `${W}: dòng tổng "${(await txt('[data-testid=g-sum]')).replace(/\s+/g, ' ')}"`);
    ok(/cùng loại với/.test(await txt(`tr[data-row="${id(3)}"]`)), `${W}: hàng thứ 4 cùng loại Ø27/1.6 → cộng tồn`);
    s = 'B bước 3';
    await pg.click('#g-next'); await w(1500);
    const box = ph ? '[data-testid=g-pvc]' : '[data-testid=g-pvt]';
    ok(await pg.locator(box).isVisible() && await pg.locator(`${box} [data-pv]`).count() === 3, `${W}: xem trước ${ph ? 'thẻ' : 'bảng'} 3 loại`);
    const pk = pg.locator(`${box} [data-pick]`);
    ok(await pk.count() === 1 && await pk.inputValue() === id(2), `${W}: Ø27/1.6 hai giá → ô chọn, mặc định hàng nhiều tồn (26.000)`);
    await pk.selectOption(id(3)); await w(300);
    ok(/0\s*→\s*\+30\s*\+5\s*→\s*35|0 → \+35 → 35/.test(await txt(`${box} [data-pv="27-1.6"]`)), `${W}: tồn 0 → +30 +5 → 35`);
    ok(await pg.locator('[data-testid=g-rec] [data-rec=lech]').count() === 0 && await pg.locator('[data-testid=g-rec] [data-rec=ok]').count() >= 3, `${W}: đối soát Khớp (tồn, máy chủ, vốn, mã vạch)`);
    ok(/2 hàng giá khác nhau/.test(await txt('[data-testid=g-look]')), `${W}: Nhìn kỹ báo 2 hàng khác giá`);
    ok(/1 dòng chưa có vốn|Giá trị vốn trước/.test(await txt('[data-testid=g-rec]')), `${W}: đối soát có dòng vốn (Chủ)`);
    ok(await pg.locator('#g-ok').isEnabled(), `${W}: nút GỘP bật`);
    if (process.env.SHOT) await pg.locator('[data-modal]').last().screenshot({ path: `${process.env.SHOT}/ghx3-${W}.png` });
    ok(!(await lay()).length, `${W}: bước 3 không tràn ${await lay()}`);
    s = 'gộp';
    await pg.click('#g-ok'); await w(800); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(3000);
    const d = (await prods()).find((p) => p.name === `Ống Ghx ${tg}`);
    ok(d && d.variants.attrs.length === 2 && JSON.stringify(d.variants.stock) === JSON.stringify({ '21-1.6': 40, '21-1.8': 25, '27-1.6': 35 }), `${W}: máy chủ: 2 thuộc tính, tồn ${JSON.stringify(d?.variants.stock)}`);
    ok(d?.variants.price['27-1.6'] === 25000, `${W}: giá Ø27/1.6 = giá đã chọn 25.000`);
    ok(d?.variants.ov?.['21-1.6']?.gp?.['Thợ'] === 17500, `${W}: giá Thợ riêng 17.500 của hàng nguồn giữ ở loại Ø21/1.6 · ${JSON.stringify(d?.variants.ov?.['21-1.6'])}`);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    s = 'thuộc tính mới lúc gộp';
    const NA = `Màu ${tg}`;
    await pg.fill('#q', ''); await w(300);
    await pickRows([id(5), id(6)]);
    await pg.fill('#g-name', `Dây Ghx ${tg}`); await pg.locator('#g-attr').fill(NA); await w(300); await kb.press('Enter'); await w(300);
    ok(/Thuộc tính mới/.test(await txt('[data-testid=g-attr-st]')), `${W}: gõ "${NA}" → thuộc tính mới`);
    await pg.click('#g-next'); await w(1500);
    for (const [i, v] of [[5, 'đỏ'], [6, 'xanh']]) { const r = pg.locator(`[data-testid=g-match] tr[data-row="${id(i)}"]`); await r.locator('[data-f=b]').fill(v); await r.locator('[data-f=b]').press('Enter'); await w(150); }
    await pg.click('#g-next'); await w(1500); await pg.click('#g-ok'); await w(800); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(3000);
    ok((await prods()).find((p) => p.name === `Dây Ghx ${tg}`)?.variants?.attrs[0]?.label === NA, `${W}: máy chủ: hàng gộp có thuộc tính "${NA}"`);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    s = 'C';
    await pg.fill('#q', ''); await w(300);
    await pickRows([id(8), id(9)]);
    await pg.locator('#g-attr').fill(NA); await w(300); await kb.press('Enter'); await w(300);
    ok(/Dùng chung có sẵn/.test(await txt('[data-testid=g-attr-st]')), `${W}: không tải lại trang, gộp lần sau đã có "${NA}" (dùng chung có sẵn) · ${await txt('[data-testid=g-attr-st]')}`);
    await pg.click('[data-kind=C]'); await w(300); await pg.click('#g-next'); await w(1500); await pg.click('#g-next'); await w(1500);
    const gl = pg.locator('[data-testid=g-cmp] tr[data-cmp="Giá lẻ"]');
    ok(await gl.isVisible() && await gl.locator('.gx-chg').count() === 1 && /32\.000/.test(await gl.innerText()), `${W}: C bảng so sánh, ô giá khác tô`);
    ok(!(await lay()).length, `${W}: C không tràn ${await lay()}`);
    if (process.env.SHOT) await pg.locator('[data-modal]').last().screenshot({ path: `${process.env.SHOT}/ghxc-${W}.png` });
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
