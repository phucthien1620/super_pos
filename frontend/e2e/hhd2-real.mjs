/* HHD-1 đợt 2 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-02, wireframe hhd-1.html W4–W5) · 1280 / 390 / 320 (Khách hỏi 1280). Hàng, NCC là ví dụ.
   Hàng "Chưa bán (NCC có)": POS lưới không có, gõ tìm thấy ô xám "Chưa bán · NCC: …" → bấm = Ghi khách hỏi (kind n) · hồ sơ: trạng thái, NCC + giá báo, không có khung Kho
   · Hàng hoá lọc "Chưa bán (NCC có)" · Mua hàng › Cần mua › Khách hỏi: tag Chưa bán + NCC · giá, "Bắt đầu bán…" → hồ sơ Đang bán, lưu → món khách hỏi đã thêm. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const sid = (await call('POST', 'purchase/suppliers', { name: `NCC chưa bán ${T}` })).id;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = `nb${W}${T}`, NM = `Ống PVC Ø60 chưa bán ${W} ${T}`;
  await call('POST', 'catalog/products', { id, code: id.toUpperCase(), name: NM, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 0, floor: 0, st: 'ncc',
    units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', warranty: 'Không', gp: {} });
  await call('POST', 'purchase/quote', { sid, pid: id, vid: null, unit: 'cây', price: 52000, exp: 365 });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const at = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await pg.evaluate((x) => { location.hash = x; }, h); await w(1600); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'W4 POS';
    ok(await pg.locator(`[data-pid="${id}"]`).count() === 0, `${W}: POS lưới không có hàng Chưa bán`);
    await pg.fill('#q', `chưa bán ${W} ${T}`); await w(700);
    const hit = pg.locator(`[data-ncc="${id}"]`);
    ok(await hit.isVisible() && /Chưa bán · NCC: NCC chưa bán/.test(await hit.innerText()), `${W}: gõ tìm → ô xám "Chưa bán · NCC: …"`);
    ok(!(await lay()), `${W}: POS có ô Chưa bán không tràn`);
    await hit.click(); await pg.waitForSelector('#ak-ok'); await w(300);
    await pg.click('#ak-ok'); await w(1000);
    const a = (await call('GET', 'purchase/asks')).find((x) => x.kind === 'n' && x.pid === id);
    ok(a?.n === 1, `${W}: bấm → Ghi khách hỏi: máy chủ có món kind n, 1 lần`);
    await pg.fill('#q', ''); await esc();
    s = 'W4 hồ sơ';
    await at('#/hang-hoa?ed=' + id); await pg.waitForSelector('[data-card="2"]'); await w(600);
    ok(await pg.inputValue('#e-st') === 'ncc' && await pg.locator('[data-card="4"]').count() === 0 && (await pg.inputValue('#e-ncc-p')).replace(/\D/g, '') === '52000', `${W}: hồ sơ: Chưa bán (NCC có), giá NCC báo 52.000, không có khung Kho`);
    ok(!(await lay()), `${W}: hồ sơ hàng Chưa bán không tràn`);
    await esc();
    if (W === 1280) {
      s = 'W5 Khách hỏi';
      await at('#/mua-hang');
      await pg.locator('button, [role=tab]', { hasText: 'Cần mua' }).first().click(); await w(500);
      await pg.click('#nv-ask'); await w(900);
      const row = pg.locator('[data-testid=ak-list] tbody tr', { hasText: NM });
      ok(/Chưa bán/.test(await row.innerText()) && /52\.000 \/ cây/.test(await row.innerText()), `${W}: Khách hỏi: tag Chưa bán + "NCC chưa bán · 52.000 / cây"`);
      await row.locator('[data-act=add]').click(); await pg.waitForSelector('[data-card="2"]'); await w(800);
      ok(await pg.inputValue('#e-st') === 'ban', `${W}: "Bắt đầu bán…" → hồ sơ trạng thái Đang bán`);
      await pg.fill('#e-base', '65000'); await kb.press('Tab'); await w(300);
      await pg.click('#e-save'); await w(1800);
      const a2 = (await call('GET', 'purchase/asks')).find((x) => x.id === a.id);
      const p2 = (await call('GET', 'catalog')).products.find((x) => x.id === id);
      ok(p2?.st === 'ban' && p2.base === 65000 && a2?.st === 'them', `${W}: lưu → máy chủ Đang bán 65.000, món khách hỏi "đã thêm"`);
    }
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.slice(0, 500).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `HHD2: ${fail} lỗi` : 'HHD2: tất cả đạt');
process.exit(fail ? 1 : 0);
