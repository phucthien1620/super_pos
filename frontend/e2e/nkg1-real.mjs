/* NKG-1 trên MÁY CHỦ THẬT ("duyệt cả 2 và code thẳng" 2026-12-17): hàng NCC tính tiền theo kg · 1280 / 390 / 320. Hàng, số là ví dụ.
   Hồ sơ hàng: nút "NCC theo kg" (1280) · phiếu nhập: 10 cây, cân 51 kg × 30.000 → 1.530.000 · 5,1 kg/cây · 153.000đ/cây, ô đơn giá / thành tiền khoá
   · máy chủ lưu kg / giá kg / thành tiền · lần 2 cùng NCC: gõ kg → giá/kg tự điền lần trước, "lần trước …", lệch > 15% kg/cây → nhắc
   · POS xem vốn: dòng Nhập có "/kg" (1280). Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const prod = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 900], [390, 844], [320, 700]]) {
  const PID = `nk${W}${T}`, CODE = `NK${W}${T}`, NM = `Xà beng NKG ${W} ${T}`, NCC = `NCC sắt ${W} ${T}`;
  await call('POST', 'catalog/products', { id: PID, code: CODE, name: NM, alias: '', spec: '', brand: '', barcode: '', cat: 'son', base: 220000, floor: 0, gp: {}, warranty: 'Không',
    units: [{ n: 'cây', f: 1, ...(W === 1280 ? {} : { nkg: true }) }], saleUnit: 'cây', buyUnit: 'cây' });
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H }, ...(ph ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(200); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-testid^=pn-kg-]')].some((e) => e.getBoundingClientRect().right > innerWidth + 1));
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/nkg1-${W}-${n}.png` }) : null);
  const pn = async (q, first) => {
    await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await pg.waitForSelector('[role=tab]'); await w(600); await esc();
    await kb.press('n'); await pg.waitForSelector('#pn-sup, [data-modal] button:text-is("LẬP MỚI")'); if (!(await pg.locator('#pn-sup').count())) { await pg.locator('[data-modal] button:text-is("LẬP MỚI")').click(); await pg.waitForSelector('#pn-sup'); } /* nháp phiếu khổ trước */
    await kb.type(NCC); await w(500); await kb.press('Enter');
    if (first) { await pg.waitForSelector('#ns-name'); await w(); await kb.press('Enter'); }
    await pg.waitForSelector('[data-testid=pn-sup-on]'); await w();
    await kb.type(`${q}*${CODE}`); await w(); await kb.press('Enter'); await w(600);
  };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(700); await esc();
    if (W === 1280) {
      s = 'hồ sơ: NCC theo kg';
      await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#q'); await w(1200);
      await pg.fill('#q', NM); await w(900); await pg.locator(`#sp-t tr[data-id="${PID}"]`).hover(); await pg.click(`[aria-label="Mở hồ sơ ${NM}"]`); await pg.waitForSelector('#e-save'); await w(500);
      await pg.locator('#u-nkg').scrollIntoViewIfNeeded(); await pg.locator('#u-nkg').click(); await w(200);
      ok(await pg.locator('#u-nkg').getAttribute('aria-pressed') === 'true', `${W}: hồ sơ bật "NCC theo kg"`);
      await pg.click('#e-save'); await w(1800); await esc();
      ok((await prod(PID)).units[0].nkg === true, `${W}: máy chủ lưu cờ ở đơn vị chính`);
    }
    s = 'phiếu nhập 1';
    await pn(10, true);
    ok(await pg.locator('#pn-kg-0').isVisible(), `${W}: dòng hàng NCC theo kg có ô Cân`);
    await pg.locator('#pn-kg-0').fill('51'); await kb.press('Enter'); await w(300);
    ok(await pg.evaluate(() => document.activeElement?.id) === 'pn-pk-0', `${W}: Enter ở ô kg → sang ô giá/kg`);
    await pg.locator('#pn-pk-0').fill('30000'); await kb.press('Tab'); await w(400);
    const t1 = (await pg.getByTestId('pn-kgt-0').innerText()).replace(/\s+/g, ' ');
    ok(/= 1\.530\.000 · 5,1 kg\/cây · 153\.000đ\/cây/.test(t1), `${W}: 51 kg × 30.000 → "${t1}"`);
    ok(await pg.locator('#pn-p-0').isDisabled() && await pg.locator('#pn-t-0').isDisabled(), `${W}: ô đơn giá / thành tiền khoá (tính từ cân)`);
    ok(+(await pg.getByTestId('pn-payable').innerText()).replace(/\D/g, '') === 1530000, `${W}: phải trả 1.530.000`);
    ok(!(await lay()), `${W}: phiếu nhập không tràn`); await shot('pn1');
    await pg.getByTestId('pn-ok').click(); await pg.waitForSelector('[data-testid=pn-done], [data-testid=pn-err]'); await w(800);
    const rc = (await call('GET', 'purchase')).rc.find((r) => r.lines.some((l) => l.pid === PID));
    const l0 = rc?.lines.find((l) => l.pid === PID);
    ok(l0 && l0.kg === 51 && l0.pk === 30000 && l0.tt === 1530000 && l0.price === 153000 && rc.payable === 1530000, `${W}: máy chủ ${rc?.no}: kg ${l0?.kg} × ${l0?.pk} = ${l0?.tt}, đơn giá ${l0?.price}`);
    await esc();
    s = 'phiếu nhập 2';
    await pn(10, false);
    await pg.locator('#pn-kg-0').fill('60'); await kb.press('Tab'); await w(400);
    ok(await pg.locator('#pn-pk-0').inputValue() === '30.000', `${W}: lần 2 gõ kg → giá/kg tự điền lần trước 30.000`);
    ok(/lần trước 30\.000đ\/kg · 5,1 kg\/cây/.test(await pg.getByTestId('pn-kgl-0').innerText()), `${W}: hiện "lần trước 30.000đ/kg · 5,1 kg/cây"`);
    ok(/6 kg\/cây: lệch 18%/.test(await pg.getByTestId('pn-kgw-0').innerText().catch(() => '')), `${W}: 6 kg/cây lệch 18% → nhắc kiểm lại`);
    ok(!(await lay()), `${W}: không tràn (có nhắc)`); await shot('pn2');
    await esc();
    if (!ph) {
      s = 'POS xem vốn';
      await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForSelector('#q'); await w(1200); await esc();
      await pg.fill('#q', NM); await w(900);
      if (!(await pg.locator('[data-testid=cost-age]').count())) { await pg.getByLabel('Xem vốn lãi').click(); await w(500); }
      ok(/\/kg/.test(await pg.locator(`[data-pid="${PID}"] [data-testid=cb-pk]`).first().innerText().catch(() => '')), `${W}: POS xem vốn: dòng Nhập có giá/kg`);
    }
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n')[0]}`); await shot('err'); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs[0] : ''));
console.log(fail ? `NKG1 FAIL ${fail}` : 'NKG1 ALL PASS');
process.exit(fail ? 1 : 0);
