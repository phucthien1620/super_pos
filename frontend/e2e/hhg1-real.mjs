/* HHG-1 + đợt 1 sửa lỗi trên MÁY CHỦ THẬT ("đồng ý" 2026-12-05, wireframe hhg-1.html W1–W4) · 1280 / 390 / 320. Hàng, giá là ví dụ.
   A1: sửa cân nặng (không phải giá) rồi lưu → mốc đổi giá không đổi · "Đã duyệt giá" (hồ sơ, từng loại, chọn nhiều) → máy chủ ghi ngày duyệt
   A3: gõ "0.500" = 0,5 kg, hiện "500 g" · W2: chọn nhiều → Nhập hàng (n) mở phiếu nhập điền sẵn · Tạo đợt kiểm (n) → Kho, đợt đúng món
   W3: loại Ngừng bán ẩn ở POS · loại Chưa bán (NCC có) ô xám → ghi khách hỏi theo loại · W4: Duyệt tồn lọc nhóm · Yêu cầu đếm lại → đợt kiểm. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE, selAct } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const lan = await asUser('Lan');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, units: [{ n: 'cái', f: 1 }], ...o });
const get = async (id) => (await call('GET', 'catalog')).products.find((x) => x.id === id);
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const A = `ga${W}${T}`, V = `gv${W}${T}`, NA = `Van góc HHG ${W} ${T}`, NV = `Sơn lót HHG ${W} ${T}`;
  await call('POST', 'catalog/products', P({ id: A, code: A.toUpperCase(), name: NA, base: 30000, costMode: 'cd', costFix: 20000 }));
  await call('POST', 'catalog/products', P({ id: V, code: V.toUpperCase(), name: NV, base: 0, costMode: 'cd',
    variants: { attrs: [{ key: 'mau', label: 'Màu', values: ['Trắng', 'Đen', 'Xám', 'Rêu'] }], price: { 'Trắng': 45000, 'Đen': 47000, 'Xám': 49000, 'Rêu': 0 },
      ov: { 'Xám': { st: 'ngung' }, 'Rêu': { st: 'ncc' } } } }));
  await call('POST', 'inventory/adjust', { why: 'e2e', lines: [{ pid: A, vid: '', v: 10 }, { pid: V, vid: 'Trắng', v: 5 }, { pid: V, vid: 'Đen', v: 5 }, { pid: V, vid: 'Xám', v: 4 }] });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const at = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await pg.evaluate((x) => { location.hash = x; }, h); await w(1600); };
  const toast = () => pg.locator('[role=status]').allInnerTexts().then((a) => a.join(' | ')).catch(() => '');
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();

    s = 'A1 sửa cân nặng không đổi mốc giá';
    const p0 = await get(A);
    await at('#/hang-hoa?ed=' + A); await pg.waitForSelector('[data-card="2"]'); await w(600);
    await pg.fill('#u-kg-0', '0.500'); await kb.press('Tab'); await w(300);
    ok(await pg.inputValue('#u-kg-0') === '500 g', `${W}: A3 gõ "0.500" → hiện "500 g" (${await pg.inputValue('#u-kg-0')})`);
    await pg.click('#e-save'); await w(2000);
    const p1 = await get(A);
    ok(p1.units[0].kg === 0.5 && p1.pAt === p0.pAt, `${W}: A1/A3 lưu cân nặng 0,5 kg → mốc đổi giá giữ nguyên (${p0.pAt?.slice(0, 16)} → ${p1.pAt?.slice(0, 16)})`);

    s = 'W1 Đã duyệt giá (hồ sơ)';
    await at('#/hang-hoa?ed=' + A); await pg.waitForSelector('#e-gd-ok'); await w(500);
    await pg.click('#e-gd-ok'); await w(1500);
    const p2 = await get(A);
    ok(!!p2.tA?.['']?.[2] && p2.base === 30000 && /duyệt \d\d\/\d\d/.test(await pg.getByTestId('e-gd').innerText()), `${W}: hồ sơ "Đã duyệt giá" → máy chủ ghi ngày duyệt, giá giữ 30.000, dòng ghi "duyệt dd/mm"`);
    ok(!(await lay()), `${W}: hồ sơ có nút Đã duyệt giá không tràn`);
    await esc();
    s = 'W1 từng loại + W3 cột trạng thái';
    await at('#/hang-hoa?ed=' + V); await pg.waitForSelector('#e-gd-vl'); await w(500);
    await pg.click('#e-gd-vl'); await w(300);
    ok(await pg.locator('[data-gdv]').count() === 4, `${W}: "Từng loại" liệt kê 4 loại`);
    await pg.locator('[data-gdv="Đen"] button').click(); await w(1500);
    const v1 = await get(V);
    ok(!!v1.tA?.['Đen']?.[2] && !v1.tA?.['Trắng']?.[2], `${W}: duyệt riêng loại Đen → chỉ Đen có ngày duyệt`);
    if (W === 1280) {
      await pg.click('#vt-k'); await w(300);
      const sts = await pg.locator('select[data-col=st]').evaluateAll((es) => es.map((e) => e.getAttribute('aria-label').replace(/^Trạng thái /, '') + '=' + e.value));
      ok(sts.length === 4 && sts.some((x) => /Xám=ngung$/.test(x)) && sts.some((x) => /Rêu=ncc$/.test(x)), `${W}: bảng loại có cột Trạng thái (Xám Ngừng bán, Rêu Chưa bán): ${sts.join(' · ')}`);
    }
    await esc();

    s = 'W3 POS';
    await at('#/'); await esc();
    await pg.fill('#q', `HHG ${W} ${T}`); await w(900);
    await pg.fill('#q', `${NV} trắng`); await w(900);
    const tr = await pg.locator(`[data-testid=kid][data-pid="${V}"][data-vid="Trắng"]`).count();
    const vids = await pg.locator(`[data-testid=kid][data-pid="${V}"]`).evaluateAll((es) => es.map((e) => e.getAttribute('data-vid')));
    await pg.fill('#q', `${NV} xám`); await w(900);
    const xam = await pg.locator(`[data-testid=kid][data-pid="${V}"][data-vid="Xám"]`).count();
    await pg.fill('#q', `${NV} rêu`); await w(900);
    const rh = pg.locator(`[data-ncc="${V}"][data-vid="Rêu"]`);
    ok(tr === 1 && xam === 0 && !vids.includes('Xám') && !vids.includes('Rêu'), `${W}: POS không có ô loại Ngừng bán / Chưa bán (gõ "trắng" có ô Trắng · gõ "xám": ${xam} ô)`);
    ok(await rh.isVisible(), `${W}: gõ "rêu" → ô xám "Chưa bán" của loại Rêu`);
    await rh.click(); await pg.waitForSelector('#ak-ok'); await w(300); await pg.click('#ak-ok'); await w(1000);
    const ak = (await call('GET', 'purchase/asks')).find((x) => x.kind === 'n' && x.pid === V && x.vk === 'Rêu');
    ok(ak?.n === 1, `${W}: bấm → Ghi khách hỏi theo loại Rêu (máy chủ 1 lần)`);
    ok(!(await lay()), `${W}: POS không tràn`);
    await pg.fill('#q', ''); await esc();

    s = 'W1 chọn nhiều + W2';
    await at('#/hang-hoa'); await esc();
    await pg.fill('#q', `HHG ${W} ${T}`); await w(900);
    if (ph) { await pg.click('#b-pick'); await w(300); for (const n of [NA, NV]) await pg.locator('#sp-l > button', { hasText: n }).first().click(); }
    else for (const n of [NA, NV]) await pg.getByLabel('Chọn ' + n, { exact: true }).check();
    await w(300);
    ok(/^2 hàng/.test(await pg.getByTestId('sel-n').innerText()) && (ph || await pg.locator('#sel-pn').isVisible()), `${W}: thanh chọn: 2 hàng, Nhập hàng để thẳng (HHO-2)`);
    await selAct(pg, 'sel-ok'); await pg.getByTestId('sure-y').click(); await w(1800);
    const [a3, v3] = [await get(A), await get(V)];
    ok(['Trắng', 'Đen', 'Xám', 'Rêu'].every((k) => v3.tA?.[k]?.[2]) && a3.tA?.['']?.[2], `${W}: Đã duyệt giá (2) → mọi loại có ngày duyệt`);
    await selAct(pg, 'sel-pn'); await w(1500);
    if (await pg.getByTestId('pn-pick').count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(1200); }
    const nl = await pg.locator('[id^=pn-q-]').count();
    ok(nl === 5, `${W}: Nhập hàng (2) → phiếu nhập 5 dòng (1 hàng + 4 loại): ${nl}`);
    ok(!(await lay()), `${W}: phiếu nhập điền sẵn không tràn`);
    await esc();
    if (await pg.locator('[data-modal]').count()) { await pg.getByRole('button', { name: /Bỏ|Không lưu|Đóng/ }).first().click().catch(() => {}); await w(300); }
    if (W === 1280) {
      if (!(await pg.getByTestId('sel-n').isVisible().catch(() => false))) { await pg.fill('#q', `HHG ${W} ${T}`); await w(700); for (const n of [NA, NV]) await pg.getByLabel('Chọn ' + n, { exact: true }).check(); }
      await selAct(pg, 'sel-kk'); await pg.waitForSelector('[data-modal]'); await w(1500);
      const kn = await pg.locator('#nw-ok').innerText();
      ok(/#\/kho/.test(await pg.evaluate(() => location.hash)) && /TẠO ĐỢT · 4 món/.test(kn), `${W}: Tạo đợt kiểm (2) → Kho, hộp tạo đợt "${kn}" (A + 3 loại, bỏ loại Chưa bán)`);
      await esc();
    }

    if (W === 1280) {
      s = 'W4 Duyệt tồn';
      await lan.call('POST', 'purchase/counts', { items: [{ pid: A, vid: null, cnt: 7, src: 'sap', note: '' }] });
      await at('#/mua-hang'); await pg.locator('button, [role=tab]', { hasText: 'Cần mua' }).first().click(); await w(500);
      await pg.click('#nv-ton'); await w(900);
      const cn = (await call('GET', 'catalog')).cats.find((c) => c.id === 'dn-van')?.name ?? 'Van';
      await pg.fill('#tf-cat', cn); await w(500); await kb.press('Enter'); await w(500);
      const tn = await pg.getByTestId('tf-n').innerText().catch(() => '');
      ok(/\d+ \/ \d+ món/.test(tn) && await pg.locator('[data-testid=ton-t] tr[data-ti]', { hasText: NA }).count() === 1, `${W}: Duyệt tồn lọc nhóm: "${tn}", còn món ${NA}`);
      await pg.locator('[data-testid=ton-t] tr[data-ti]', { hasText: NA }).last().locator('input[type=checkbox]').check();
      await pg.click('#t-lai'); await pg.waitForSelector('[data-testid=kk-ask]'); await w(400);
      ok(!(await lay()), `${W}: hộp tạo đợt đếm lại không tràn`);
      await pg.click('#kk-only'); await w(1800);
      const c = (await call('GET', 'purchase')).counts.filter((x) => x.pid === A).pop();
      ok(c?.st === 'lai' && /^KK/.test(c.adj ?? '') && !(await call('GET', 'purchase')).recount.some((x) => x.pid === A), `${W}: Yêu cầu đếm lại → đợt ${c?.adj}, không vào Báo kho`);
    }
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.slice(0, 500).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `HHG1: ${fail} lỗi` : 'HHG1: tất cả đạt');
process.exit(fail ? 1 : 0);
