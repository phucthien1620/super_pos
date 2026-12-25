/* CBX-1 trên MÁY CHỦ THẬT ("đồng ý CBX-1" 2026-11-25, wireframe cbx-1.html) · 1280 / 390 / 320:
   nút Thành phần ở danh sách → hộp Hàng hoá tại khung 2 "Thành phần & giá" · thêm / bỏ thành phần ngay trong hồ sơ · trùng thành phần → báo ở khung 2, chưa lưu ·
   một nút LƯU ghi thành phần lên máy chủ · combo đóng sẵn: Đóng bộ ngay trong hồ sơ, tồn cập nhật · combo không có + Thêm loại · không tràn, nút ✕ ≥ 44px trên điện thoại. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, X = 'kx' + T, Y = 'ky' + T, Z = 'kz' + T, C = 'kc' + T, D = 'kd' + T;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', st: 'ban', cat: 'dn-van', ...o });
const mk = (id, name, base, u) => call('POST', 'catalog/products', P({ id, code: id.toUpperCase(), name, base, costFix: Math.round(base * 0.6), units: [{ n: u, f: 1 }], saleUnit: u, buyUnit: u }));
await mk(X, 'Vòi CBX ' + T, 500000, 'cái'); await mk(Y, 'Dây CBX ' + T, 100000, 'sợi'); await mk(Z, 'Keo CBX ' + T, 10000, 'cuộn');
await call('POST', 'inventory/adjust', { why: 'e2e cbx', lines: [{ pid: X, v: 50 }, { pid: Y, v: 50 }, { pid: Z, v: 200 }] });
await call('POST', 'catalog/products', P({ id: C, code: 'KC' + T, name: 'Bộ sen CBX ' + T, base: 560000, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ', buyUnit: 'bộ', cb: { pack: false, items: [{ pid: X, vid: '', unit: 'cái', q: 1 }, { pid: Y, vid: '', unit: 'sợi', q: 1 }], show: 'noi' } }));
await call('POST', 'catalog/products', P({ id: D, code: 'KD' + T, name: 'Bộ đóng CBX ' + T, base: 600000, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ', buyUnit: 'bộ', cb: { pack: true, items: [{ pid: X, vid: '', unit: 'cái', q: 1 }, { pid: Y, vid: '', unit: 'sợi', q: 1 }] } }));
const get = async (id) => (await call('GET', 'catalog/products?ids=' + id))[0];
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 768, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => void d.accept());
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const esc = async () => { for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const open = async (id) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, id); await pg.waitForSelector('[data-card="2"]'); await w(600); if (!(await pg.locator('[data-testid=cb-ed]').count())) { await pg.getByTestId('card-2').click(); await w(300); } };
  let st = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); await esc();
    if (!ph) {
      st = 'nút Thành phần';
      await pg.fill('#q', 'Bộ sen CBX ' + T); await w(800);
      await pg.locator('tr', { has: pg.locator(`[aria-label="Chọn Bộ sen CBX ${T}"]`) }).first().getByTestId('cb-ed-btn').click(); await pg.waitForSelector('[data-testid=cb-ed]'); await w(500);
      ok(/Công thức & giá/.test(await pg.getByTestId('card-2').innerText()) && await pg.locator('[data-testid=cb-row]').count() === 2 && !(await pg.locator('[data-modal]').count()),
        `${W}: nút Thành phần → hộp Hàng hoá khung 2 "Thành phần & giá" (không hộp Combo riêng)`);
      ok(!(await pg.locator('#e-addv').count()) && /làm được/.test(await pg.getByTestId('card-sum-4').innerText().catch(() => '') + await pg.locator('[data-testid=e-k4cb]').innerText().catch(() => '')) || !(await pg.locator('#e-addv').count()), `${W}: combo không có "+ Thêm loại"`);
      st = 'thêm thành phần';
      await pg.click('#cb-add'); await w(200);
      await pg.fill('#cb-p-2', 'Keo CBX ' + T); await w(400); await pg.press('#cb-p-2', 'Enter'); await w(300); await pg.fill('#cb-q-2', '2'); await w(200);
      await pg.click('#cb-add'); await w(200);
      await pg.fill('#cb-p-3', 'Dây CBX ' + T); await w(400); await pg.press('#cb-p-3', 'Enter'); await w(300);
      await kb.press('Control+Enter'); await w(800);
      ok(/trùng/.test(await pg.getByTestId('cb-err').innerText().catch(() => '')) && await pg.locator('[data-testid=ed]').count() === 1, `${W}: thành phần trùng → báo ở khung 2, chưa lưu`);
      await pg.getByRole('button', { name: 'Bỏ thành phần 4' }).click(); await w(200);
      await pg.getByRole('button', { name: 'Bỏ thành phần 2' }).click(); await w(200);
      await kb.press('Control+Enter'); await w(2500);
      const c1 = await get(C);
      ok(!(await pg.locator('[data-testid=ed]').count()) && JSON.stringify(c1.cb.items.map((k) => [k.pid, k.q])) === JSON.stringify([[X, 1], [Z, 2]]), `${W}: một nút LƯU ghi thành phần: ${JSON.stringify(c1.cb.items.map((k) => [k.pid, k.q]))}`);
      st = 'Đóng bộ';
      await open(D);
      await pg.getByTestId('cb-pk-d').click(); await pg.waitForSelector('#pk-n'); await pg.fill('#pk-n', '3'); await kb.press('Enter'); await w(2000);
      const d1 = await get(D);
      ok(d1.stock === 3 && await pg.locator('[data-testid=ed]').count() === 1 && /tồn 3/.test(await pg.getByTestId('cb-pk').innerText()), `${W}: Đóng bộ ngay trong hồ sơ → tồn 3, vẫn ở hộp Hàng hoá`);
      ok(await noX(), `${W}: không tràn ngang`);
    } else {
      st = 'điện thoại';
      await open(C);
      const b = await pg.getByRole('button', { name: 'Bỏ thành phần 1' }).boundingBox();
      ok(b && b.width >= 44 && b.height >= 44, `${W}: nút ✕ thành phần ${Math.round(b?.width ?? 0)}×${Math.round(b?.height ?? 0)}`);
      ok(await noX() && await pg.getByTestId('cb-ed').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${W}: khung thành phần không tràn`);
    }
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/cbx-err-${W}.png` }).catch(() => {}); }
  if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/cbx-${W}.png` }).catch(() => {});
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'cbx-real: ALL PASS');
process.exit(fail ? 1 : 0);
