/* POS-15 màn POS gọn, đẹp, rõ (máy tính + điện thoại) trên MÁY CHỦ THẬT ("đồng ý" 2026-12-06, wireframe pos-15.html W1–W4) · 1280 / 390 / 320. Hàng, số là ví dụ.
   máy tính: Giỏ mẫu / Cần mua trong Thêm ▾ (Alt+K vẫn chạy), 1280 lưới 4 cột · ô hàng: ×SL góc, không "·" thừa, giá + tồn neo đáy thẳng hàng, sắp hết có chữ, ⋯ mở menu ·
   hết hàng: máy tính nút Báo hết, điện thoại Báo hết trong ⋯ · dòng giỏ không "×" "=", ô đơn giá không cắt số, thành tiền cùng hàng · điện thoại thanh dưới 1 hàng ·
   ≥ 44px, không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, ids = { a: `p5a${T}`, b: `p5b${T}`, o: `p5o${T}`, l: `p5l${T}` };
const P = (id, name, o) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 42000, floor: 0,
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, ...o });
await P(ids.a, `Ống nhựa PVC phi 21 dày 1,6mm Năm ${T}`, { spec: 'Quy cách ví dụ khá dài để cắt một dòng trên ô hàng', base: 18000 });
await P(ids.b, `Co nối Năm ${T}`, { base: 3500 });
await P(ids.o, `Xăng pha Năm ${T}`, { base: 27000 });
await P(ids.l, `Keo dán Năm ${T}`, { base: 424000, min: 10 });
await call('POST', 'inventory/adjust', { why: 'e2e pos15', lines: [{ pid: ids.a, v: 50 }, { pid: ids.b, v: 50 }, { pid: ids.l, v: 3 }] });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: ph ? 760 : 820 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const tile = (id) => pg.locator(`[data-pid="${id}"]:not([data-testid=kid])`).first();
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const box = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), h: Math.round(r.height), l: Math.round(r.left), r: Math.round(r.right) }; });
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); await esc();

    s = 'W1 thanh công cụ';
    if (!ph) {
      ok(!(await pg.getByRole('button', { name: 'Giỏ mẫu' }).count()) && (await box(pg.locator('#q'))).r - (await box(pg.locator('#q'))).l >= 250, `${W}: Giỏ mẫu / Cần mua không còn ngoài thanh, ô tìm rộng ${(await box(pg.locator('#q'))).r - (await box(pg.locator('#q'))).l}px`);
      await pg.getByTestId('p-more').click(); await w(250);
      ok(await pg.getByTestId('p-tpl').isVisible() && await pg.getByTestId('p-cm').isVisible(), `${W}: Thêm ▾ có Giỏ mẫu · Cần mua`);
      await kb.press('Escape'); await w(200); await pg.locator('#q').blur(); await kb.press('Alt+K'); await w(600);
      ok(await pg.locator('[data-modal]').count() > 0, `${W}: Alt+K vẫn mở Giỏ mẫu`); await esc();
    } else {
      const bs = await pg.evaluate(() => [...document.querySelectorAll('section .btn')].filter((b) => b.offsetParent && b.getBoundingClientRect().top < 160).map((b) => Math.round(b.getBoundingClientRect().height)));
      ok(bs.length >= 3 && bs.every((h) => h >= 44), `${W}: nút công cụ ${bs.join('/')}px ≥ 44`);
      const t = await pg.locator('section').first().innerText();
      ok(/Mới|Hàng mới/.test(t) && /Nhóm/.test(t) && /Thêm/.test(t), `${W}: nút công cụ có chữ (Hàng mới · Nhóm · Thêm)`);
    }

    s = 'W2 ô hàng';
    await pg.fill('#q', `Năm ${T}`); await w(700);
    for (const id of [ids.a, ids.b]) { await tile(id).click({ position: { x: 20, y: 20 } }); await w(300); }
    await tile(ids.a).click({ position: { x: 20, y: 20 } }); await w(300);
    if (!ph) {
      const cols = await pg.getByTestId('grid').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
      ok(W < 1280 || cols >= 4, `${W}: lưới ${cols} cột`);
    }
    ok(await tile(ids.a).getByTestId('t-qty').innerText() === '×2' && await tile(ids.b).getByTestId('t-qty').innerText() === '×1', `${W}: nhãn ×SL góc ô (×2, ×1)`);
    const qb = (await tile(ids.b).getByTestId('t-qc').innerText()).trim();
    ok(!/·\s*$/.test(qb), `${W}: không quy cách → không "·" thừa ("${qb}")`);
    const fa = await box(tile(ids.a).getByTestId('t-ft')), fb = await box(tile(ids.b).getByTestId('t-ft')), ta = await box(tile(ids.a)), tb = await box(tile(ids.b));
    ok(ta.t !== tb.t || Math.abs(fa.b - fb.b) <= 2, `${W}: giá + tồn neo đáy, thẳng hàng giữa hai ô cùng hàng (${fa.b}/${fb.b})`);
    ok(ta.h >= 90 && tb.h >= 90 && (ta.t !== tb.t || ta.h === tb.h), `${W}: ô cao đều (${ta.h}/${tb.h}px)`);
    const lo = await tile(ids.l).getByTestId('t-ft').innerText();
    ok(/Sắp hết|Còn/.test(lo) && await tile(ids.l).locator('[data-low]').count() === 1, `${W}: dưới mức tối thiểu → "${lo.replace(/\s+/g, ' ')}" (có chữ)`);
    await tile(ids.a).getByTestId('t-more').click(); await w(300);
    ok(await pg.getByTestId('tmenu').isVisible() && /Thông tin · ảnh/.test(await pg.getByTestId('tmenu').innerText()) && /Thương lượng giá/.test(await pg.getByTestId('tmenu').innerText()), `${W}: ⋯ → menu Thông tin · ảnh, Thương lượng giá`);
    await kb.press('Escape'); await w(200);
    { /* POS-17: mọi cỡ Báo hết nằm trong ⋯ (đứng đầu menu) */
      await tile(ids.o).getByTestId('t-more').click(); await w(300);
      const mt = await pg.getByTestId('tmenu').innerText();
      ok(/Hết/.test(await tile(ids.o).getByTestId('oh').innerText()) && /^.*\n?Báo hết hàng/m.test(mt) && mt.indexOf('Báo hết') < mt.indexOf('Thông tin'), `${W}: hết hàng → "Hết", Báo hết đứng đầu menu ⋯`);
      await kb.press('Escape'); await w(200);
    }
    if (ph) {
      const mh = await tile(ids.a).getByTestId('t-more').evaluate((e) => { const a = getComputedStyle(e, '::after'); return Math.min(parseFloat(a.width), parseFloat(a.height)); });
      ok(mh >= 44, `${W}: nút ⋯ vùng chạm ${mh}px`);
    }
    await pg.fill('#q', ''); await w(400);

    s = 'W3 thanh dưới';
    if (ph) {
      /* POS-18: thanh dưới mới = Giỏ n · Khách · Giao · Thêm · THANH TOÁN + tổng (tổng ở nút thanh toán) */
      const bar = await box(pg.getByTestId('m-bot')), vh = await pg.evaluate(() => innerHeight), bt = await pg.getByTestId('m-pay').innerText();
      const tot = pg.getByTestId('m-pay').locator('b'), cut = await tot.evaluate((e) => e.scrollWidth > e.clientWidth + 1), gio = await pg.getByTestId('m-bar').innerText();
      ok(bar.h >= 44 && bar.h <= 60 && bar.b <= vh && !cut && /[\d.]+đ$/.test(bt.trim()) && /^Giỏ \d+$/.test(gio.replace(/\s+/g, ' ').trim()), `${W}: thanh dưới 1 hàng "${gio.replace(/\s+/g, ' ')} … ${bt.replace(/\s+/g, ' ')}" (${bar.h}px), tổng không bị cắt`);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos15-grid-${W}.png` });
      await pg.getByLabel('Xem giỏ').click(); await w(500);
    } else if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos15-${W}.png` });

    s = 'W4 dòng giỏ';
    const ln = pg.getByTestId('line').first(), lt = await ln.innerText();
    ok(!/[×=]/.test(lt), `${W}: dòng giỏ không còn "×" "="`);
    const pin = await ln.getByLabel('Đơn giá').evaluate((e) => e.scrollWidth <= e.clientWidth + 1);
    const sameRow = Math.abs((await box(ln.getByTestId('ln-tot'))).t - (await box(ln.getByTestId('qbox'))).t) < 14;
    ok(pin && sameRow, `${W}: ô đơn giá không cắt số, thành tiền cùng hàng với − SL +`);
    const tt = await pg.getByTestId('c-chips').innerText();
    ok(!/…/.test(tt), `${W}: chip chân giỏ đủ chữ (${tt.replace(/\s+/g, ' · ')})`);
    if (ph) {
      const pk = await pg.locator('#c-pick').innerText();
      ok(/Khách/.test(pk), `${W}: nút chọn khách có chữ "${pk.trim()}"`);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos15-cart-${W}.png` });
    }
    ok(!(await lay()), `${W}: không tràn ngang`);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos15-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `POS-15: ${fail} FAIL` : 'POS-15: tất cả đạt'); process.exit(fail ? 1 : 0);
