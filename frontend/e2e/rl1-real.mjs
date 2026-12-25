/* RL-1 Ra lẻ đợt C1–C4 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-01, wireframe ra-le.html W1–W3) · 1280 / 390 / 320. Hàng, số là ví dụ.
   Chủ: hồ sơ nguồn (kg) › "Ra lẻ…" → + Thêm cỡ 600g (vỏ chai) / 1kg → máy chủ lưu cỡ chia gói gom nguồn · nguồn đơn vị "cái" không có nút Ra lẻ
   · Hàng hoá: cỡ gom dưới nguồn (▸ N cỡ ra lẻ) / điện thoại ghi "N cỡ ra lẻ" · đổi giá nguồn → hộp gợi ý giữ tỉ lệ → Áp → giá cỡ đổi
   · nguồn nhiều loại: + Thêm cỡ cho loại Đỏ → bảng loại × cỡ, tick Vàng → tạo cỡ loại Vàng. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => call('POST', 'catalog/products', { alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', cat: 'son', gp: {}, saleUnit: o.units[0].n, buyUnit: o.units[0].n, ...o });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const S = `rs${W}${T}`, V = `rv${W}${T}`, M = `rm${W}${T}`, C = `rc${W}${T}`, NS = `Bóng PU can ${W}${T}`, NM = `Bột màu bao ${W}${T}`, NC = `Ốc ra lẻ ${W}${T}`;
  await P({ id: S, code: S.toUpperCase(), name: NS, base: 80000, units: [{ n: 'kg', f: 1 }, { n: 'can', f: 30 }] });
  await P({ id: V, code: V.toUpperCase(), name: `Chai rỗng 1L ${W}${T}`, base: 3000, units: [{ n: 'cái', f: 1 }], nopos: true });
  await P({ id: C, code: C.toUpperCase(), name: NC, base: 1000, units: [{ n: 'cái', f: 1 }] });
  await P({ id: M, code: M.toUpperCase(), name: NM, base: 40000, units: [{ n: 'kg', f: 1 }, { n: 'bao', f: 25 }],
    variants: { attrs: [{ key: 'mau', label: 'Màu', values: ['Đỏ', 'Vàng'] }], price: { 'Đỏ': 40000, 'Vàng': 42000 }, stock: { 'Đỏ': 0, 'Vàng': 0 } } });
  await call('POST', 'inventory/adjust', { why: 'e2e RL', lines: [{ pid: S, v: 60 }, { pid: V, v: 40 }] });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 450) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const find = async (n) => { await pg.fill('#q', n); await w(900); };
  const open = async (id, n) => { await find(n); if (ph) await pg.locator(`#sp-l [data-id="${id}"]`).first().click(); else { await pg.locator(`#sp-t tr[data-id="${id}"]`).hover(); await pg.click(`[aria-label="Mở hồ sơ ${n}"]`); } await pg.waitForSelector('[data-testid=ed]'); await w(500); };
  const sizes = async (src) => (await call('GET', 'catalog')).products.filter((p) => p.cb?.rls === src);
  const addSz = async (dm, price, vo, ks) => {
    await pg.getByTestId('rl-new').click(); await w(300);
    await pg.fill('#rl-dm', dm); await pg.fill('#rl-u', ks ? 'bọc' : 'chai'); if (vo) await pg.selectOption('#rl-vo', vo);
    await pg.fill('#rl-p', String(price)); await kb.press('Tab');
    for (const k of ks ?? []) await pg.getByTestId('rl-add').getByRole('button', { name: k, exact: true }).click();
    await pg.click('#rl-ok'); await w(1800);
  };
  let s = '';
  try {
    s = 'đăng nhập Chủ';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400); await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(700); await esc();
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#q'); await w(1200);
    s = 'nguồn đơn vị cái'; await open(C, NC);
    ok(await pg.getByTestId('e-rl').count() === 0, `${W}: hàng đơn vị "cái" không có nút Ra lẻ`);
    await kb.press('Escape'); await w(500);
    s = 'W2 thêm cỡ'; await open(S, NS);
    if (!(await pg.getByTestId('e-rl').first().isVisible())) { await pg.getByTestId('e-more').click(); await w(200); } /* HH-10 H5: điện thoại · Ra lẻ trong ⋯ */
    await pg.getByTestId('e-rl').filter({ visible: true }).first().click(); await pg.waitForSelector('[data-testid=rl-box]'); await w(300);
    await addSz('600g', 58000, V); await addSz('1kg', 88000);
    let z = await sizes(S);
    const z6 = z.find((p) => p.cb.rln === 'chai 600g'), z1 = z.find((p) => p.cb.rln === 'chai 1kg');
    ok(z6 && z6.name === `Bóng PU chai 600g` && z6.cb.pack && z6.cb.job === 'chia' && z6.cb.back === false && z6.cb.items[0].q === 0.6 && z6.cb.items[1]?.pid === V && z6.base === 58000,
      `${W}: + Thêm cỡ 600g → máy chủ có "Bóng PU chai 600g" chia gói 0,6 kg + vỏ, giá 58.000`);
    ok(z1 && z1.cb.items[0].q === 1 && z1.cb.items.length === 1, `${W}: cỡ 1kg = đúng 1 kg nguồn (không vỏ)`);
    ok(await pg.locator('[data-testid=rl-t] tr[data-rl]').count() === 2, `${W}: bảng Ra lẻ có 2 cỡ`);
    ok(!(await lay()), `${W}: hộp Ra lẻ không tràn`);
    await esc();
    s = 'W3 đổi giá nguồn';
    await pg.fill('#e-base', '88000'); await kb.press('Tab'); await pg.click('#e-save'); await pg.waitForSelector('[data-testid=rlp]', { timeout: 8000 }); await w(400);
    ok(/58\.000/.test(await pg.getByTestId('rlp').innerText()) && await pg.getByLabel('Giá mới Bóng PU chai 600g').inputValue() === '64.000', `${W}: hộp gợi ý: chai 600g 58.000 → 64.000 (giữ tỉ lệ, tròn 1.000)`);
    await pg.click('#rlp-ok'); await w(1500);
    z = await sizes(S);
    ok(z.find((p) => p.cb.rln === 'chai 600g')?.base === 64000 && z.find((p) => p.cb.rln === 'chai 1kg')?.base === 97000, `${W}: Áp → máy chủ: 600g 64.000 · 1kg 97.000`);
    s = 'W1 danh sách'; await pg.fill('#q', ''); await w(1200);
    if (!ph) {
      ok(await pg.locator(`#sp-t tr[data-id="${z6.id}"]:not([data-rl])`).count() === 0 && await pg.locator(`#sp-t tr[data-id="${S}"]`).count() === 1, `${W}: không gõ tìm → cỡ không thành dòng riêng, nguồn có mặt`);
      await pg.locator(`#sp-t tr[data-id="${S}"] [data-testid=rl-x]`).click(); await w(500);
      ok(await pg.locator(`#sp-t tr[data-rl="${S}"]`).count() === 2, `${W}: bấm "▸ 2 cỡ ra lẻ" → 2 dòng cỡ ngay dưới nguồn`);
      await find('Bóng PU chai 600g');
      ok(/Ra lẻ · chai 600g · từ /.test(await pg.locator(`#sp-t tr[data-id="${z6.id}"]`).first().innerText().catch(() => '')), `${W}: gõ tìm → cỡ hiện thẳng, ghi "Ra lẻ · chai 600g · từ …"`);
    } else ok(/2 cỡ ra lẻ/.test(await pg.locator(`#sp-l [data-id="${S}"]`).first().innerText().catch(() => '')), `${W}: điện thoại ghi "2 cỡ ra lẻ" ở dòng nguồn`);
    s = 'nguồn nhiều loại'; await open(M, NM);
    if (!(await pg.getByTestId('e-rl').first().isVisible())) { await pg.getByTestId('e-more').click(); await w(200); } /* HH-10 H5: điện thoại · Ra lẻ trong ⋯ */
    await pg.getByTestId('e-rl').filter({ visible: true }).first().click(); await pg.waitForSelector('[data-testid=rl-box]'); await w(300);
    await addSz('1kg', 48000, '', ['Đỏ']);
    ok(await pg.locator('[data-testid=rl-m] [data-rlc="Đỏ|bọc 1kg"]').isChecked(), `${W}: bảng loại × cỡ: Đỏ · bọc 1kg đã tick`);
    await pg.click('[data-testid=rl-m] [data-rlc="Vàng|bọc 1kg"]'); await w(1800);
    const zm = await sizes(M);
    ok(zm.length === 2 && zm.some((p) => p.cb.rlv === 'Vàng' && p.name === 'Bột màu bọc 1kg Vàng'), `${W}: tick Vàng → tạo "Bột màu bọc 1kg Vàng" (thành phần đúng loại Vàng)`);
    ok(!(await lay()), `${W}: bảng loại × cỡ không tràn`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/rl1-${W}.png`, fullPage: true }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
