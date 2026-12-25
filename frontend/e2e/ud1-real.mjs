/* UD-1 đợt 1 trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME và code theo đề xuất" 2026-12-09, ud-1.html mục 4). Hàng là dữ liệu mẫu (keo 24.000, vốn 17.300).
   1280: Hệ thống › Khuyến mãi › Ưu đãi theo đơn — tạo chương trình 100% lãi, mốc 200.000 → giao 20.000, mốc 500.000 → 50.000, Thử nhanh, lưu.
   POS: 10 keo (240.000, lãi 67.000 → quỹ 67.000 (100%)) · F8 phí giao 60.000 → hộp Giao "Cửa hàng hỗ trợ −20.000 · thu khách 40.000" · giỏ dòng Hỗ trợ giao + "Mua thêm 260.000"
   · chip Ưu đãi sửa 10.000 · bán → HĐ ghi ud 10.000, phí 50.000 · in lại có dòng. Hàng riêng UDK. 390 / 320: trang cài đặt, hộp Giao, chip không tràn, nút ≥44px. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), T = Date.now() % 100000;
const ud0 = (await call('GET', 'catalog')).ud;
/* hàng riêng (các bộ trước đổi giá / KM của keo): bán 24.000, vốn 17.300 → 10 cái lãi 67.000 */
const PID = 'udk' + T;
await call('POST', 'catalog/products', { id: PID, code: 'UDK-' + T, name: 'Keo UD ' + T, cat: 'dn-van', alias: '', spec: '', brand: '', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, base: 24000, costFix: 17300 });
await call('POST', 'inventory/adjust', { why: 'e2e UD-1', lines: [{ pid: PID, v: 50 }] });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const txt = async (sel) => ((await pg.locator(sel).first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ');
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();

    s = 'cài đặt';
    await pg.evaluate(() => { location.hash = '#/cai-dat?m=ud'; }); await pg.waitForSelector('[data-testid=ud-set]'); await w(500);
    ok(await pg.locator('[data-sys=ud]').count() > 0 || ph, `${W}: menu Hệ thống có nhóm Khuyến mãi › Ưu đãi theo đơn`);
    if (W === 1280) {
      await pg.click('#ud-add'); await w(200);
      const P = pg.locator('[data-testid=ud-prog]').last(), i = (await pg.locator('[data-testid=ud-prog]').count()) - 1;
      await pg.fill(`#ud-n${i}`, 'Ưu đãi E2E ' + T); await pg.check(`#ud-on${i}`);
      await pg.fill(`#ud-y${i}`, '100'); await kb.press('Tab');
      const at = P.getByLabel('Mốc 1: tiền đơn từ'), gv = P.getByLabel('Mốc 1: hỗ trợ giao tới');
      await at.fill('200000'); await kb.press('Tab'); await gv.fill('20000'); await kb.press('Tab');
      await P.getByRole('button', { name: /Mốc \(tối đa 3\)/ }).click(); await w(100);
      await P.getByLabel('Mốc 2: tiền đơn từ').fill('500000'); await kb.press('Tab'); await P.getByLabel('Mốc 2: hỗ trợ giao tới').fill('50000'); await kb.press('Tab'); await w(200);
      ok(/quỹ 150\.000 → Giao −50\.000/.test(await P.getByTestId('ud-try').innerText()), `${W}: Thử nhanh (đơn 3tr, lãi 150k, xe 60k) → "${(await P.getByTestId('ud-try').innerText()).replace(/\s+/g, ' ')}"`);
      await pg.click('#ud-save'); await w(1200);
      ok(/Đã lưu/.test(await txt('[data-testid=sys-save]')), `${W}: lưu chương trình`);
    }
    ok(!(await lay()), `${W}: trang Ưu đãi theo đơn không tràn`);
    if (ph) { const h = (await pg.locator('#ud-add').boundingBox())?.height ?? 0; ok(h >= 43, `${W}: nút + Chương trình cao ${Math.round(h)}px`); }

    s = 'POS';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1000); await esc();
    if (ph && await pg.getByLabel('Thu giỏ').count() && await pg.getByLabel('Thu giỏ').first().isVisible()) { await pg.getByLabel('Thu giỏ').first().click(); await w(300); }
    await pg.fill('#q', 'UDK-' + T); await kb.press('Enter'); await w(800);
    if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').evaluate((e) => e.click()); await w(); }
    const q = pg.locator('[data-testid=line] input[aria-label^="SL"], [data-testid=line] input[aria-label*="Số lượng"]').first();
    await q.click(); await kb.press('Control+a'); await kb.type('10', { delay: 30 }); await kb.press('Tab'); await w(1200);
    await pg.evaluate(() => document.activeElement?.blur()); await kb.press('F8'); await pg.waitForSelector('#sh-f');
    await pg.fill('#sh-n', 'Khách UD ' + T); await pg.fill('#sh-p', '0907 ' + String(T).padStart(6, '0')); await pg.fill('#sh-a', 'UD' + T + ' Lê Lợi');
    await pg.locator('#sh-f').fill('60000'); await kb.press('Tab'); await w(300);
    ok(/Cửa hàng hỗ trợ \(Ưu đãi E2E \d+\) −20\.000/.test(await txt('[data-testid=sh-ud]')) && /40\.000/.test(await txt('[data-testid=sh-net]')), `${W}: hộp Giao → "${await txt('[data-testid=sh-ud]')}"`);
    ok(!(await lay()), `${W}: hộp Giao có dòng hỗ trợ không tràn`);
    await pg.click('#sh-ok'); await w(600); await esc();
    if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').evaluate((e) => e.click()); await w(); }
    ok(/Hỗ trợ giao −20\.000/.test(await txt('[data-testid=c-sum]')), `${W}: giỏ tóm tắt "${await txt('[data-testid=c-sum]')}"`);
    ok(/Mua thêm [\d.]+ để được hỗ trợ giao tới 50\.000/.test(await txt('[data-testid=c-udnext]')), `${W}: gợi ý "${await txt('[data-testid=c-udnext]')}"`);
    const chip = pg.getByTestId('c-udb');
    ok(/Ưu đãi −20\.000/.test(await chip.textContent()), `${W}: chip "${(await chip.textContent()).trim()}"`);
    if (ph) { const h = (await chip.boundingBox())?.height ?? 0; ok(h >= 43, `${W}: chip Ưu đãi cao ${Math.round(h)}px`); }
    ok(!(await lay()), `${W}: giỏ có Ưu đãi không tràn`);

    if (W === 1280) {
      s = 'sửa ưu đãi';
      await chip.click(); await pg.waitForSelector('#c-udv'); await pg.fill('#c-udv', '10000'); await kb.press('Enter'); await w(500);
      ok(/Hỗ trợ giao −10\.000/.test(await txt('[data-testid=c-sum]')) && /Phí giao \+60\.000/.test(await txt('[data-testid=c-sum]')), `${W}: sửa 10.000 → "${await txt('[data-testid=c-sum]')}"`);
      s = 'bán';
      await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300); await kb.press('Control+Enter'); await w(1800); await esc();
      const inv = (await call('GET', 'sales/invoices')).invoices.filter((x) => x.t?.ud).at(-1);
      ok(inv?.t?.ud?.giao === 10000 && inv?.t?.fee === 50000, `${W}: HĐ ${inv?.no} ghi hỗ trợ ${inv?.t?.ud?.giao}, phí khách trả ${inv?.t?.fee}`);
    }
    await esc();
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); }
  await ctx.close();
}
/* trả lại: tồn keo, cài đặt ưu đãi (các bộ sau không bị hỗ trợ giao) */
await call('PUT', 'catalog/settings/ud', ud0 ?? []);
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'UD-1 đợt 1: tất cả đạt');
process.exit(fail ? 1 : 0);
