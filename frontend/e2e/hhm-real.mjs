/* HHM-1 trên MÁY CHỦ THẬT ("đồng ý HHM-1" 2026-11-24, wireframe hhm-1.html) · 1280 / 390 / 320:
   A lưu hàng mới: mặc định xếp Mới tạo, hàng vừa lưu dòng đầu + viền vàng · B đơn vị phụ chưa có giá: POS ghi "chưa có giá", dòng giỏ trống giá + nhãn,
   Thanh toán bị chặn + nhảy tới ô giá, Tạm tính, Lưu làm giá thùng (máy chủ ghi) · C hộp Hàng hoá: 6 khung, khung đóng có tóm tắt, Alt+3 mở khung,
   mục lục (máy tính), Lưu ▾, nút LƯU dính đáy (điện thoại), không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const keoOf = async () => (await call('GET', 'catalog/products?ids=keo'))[0];
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 860], [390, 844], [320, 640]]) {
  const k0 = await keoOf();
  await call('PUT', 'catalog/products/keo', { ...k0, units: [{ n: 'lon', f: 1 }, { n: 'thùng', f: 24 }] }); /* thùng chưa có giá */
  const ctx = await br.newContext({ viewport: { width: W, height: H }, ...(W < 1000 ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  let st = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    st = 'B · POS';
    await pg.fill('#q', 'Keo dán'); await w(900);
    const tile = pg.locator('[data-pid=keo]').first();
    ok(/chưa có giá/.test(await tile.locator('[data-testid=t-unit] option[value="thùng"]').innerText()), `${W}: B2 danh sách đơn vị ô hàng: "thùng · chưa có giá"`);
    await tile.getByTestId('t-unit').selectOption('thùng'); await w(300);
    ok(/chưa có giá/.test(await tile.getByTestId('t-pw').innerText()), `${W}: B2 ô hàng chọn thùng → "chưa có giá" (không ghi giá tự tính)`);
    await tile.click({ position: { x: 12, y: 12 } }); await w(600);
    const ln = pg.locator('[data-testid=line]').last();
    ok(/Chưa có giá thùng/.test(await ln.getByTestId('ln-nop').innerText()) && await ln.locator('input[aria-label="Đơn giá"]').inputValue() === '', `${W}: B2 dòng giỏ trống giá + nhãn "Chưa có giá thùng · gõ giá"`);
    await kb.press('F9'); await w(500);
    ok(!(await pg.locator('#py-ok').count()) && await pg.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Đơn giá'), `${W}: B2 Thanh toán bị chặn, con trỏ nhảy tới ô giá dòng chưa có giá`);
    await ln.getByTestId('ln-tam').click(); await w(400);
    ok(/576\.000/.test(await ln.locator('input[aria-label="Đơn giá"]').inputValue()), `${W}: B2 Tạm tính 24 × 24.000 = 576.000`);
    await ln.getByTestId('ln-keepu').click(); await w(2500);
    const k1 = await keoOf();
    ok(k1.units.find((u) => u.n === 'thùng')?.fixed === 576000, `${W}: B3 Lưu làm giá thùng → máy chủ ghi giá thùng 576.000`);
    /* người dùng 2026-11-25: thùng đã có giá riêng → menu dòng "Lưu làm giá thùng" phải áp giá mới cho thùng, không đổi giá lon */
    const pin = ln.locator('input[aria-label="Đơn giá"]'); await pin.fill('600000'); await pin.press('Enter'); await w(400);
    await ln.getByTestId('ln-acts').locator('button').first().click(); await w(200);
    const it = ln.getByRole('menuitem', { name: /Lưu làm giá thùng/ }).or(ln.locator('[data-testid=ln-more] button', { hasText: 'Lưu làm giá thùng' })).first();
    ok(await it.count() > 0, `${W}: menu dòng đơn vị phụ ghi "Lưu làm giá thùng" (không phải "giá lẻ")`);
    await it.click(); await w(2500);
    const k2 = await keoOf();
    ok(k2.units.find((u) => u.n === 'thùng')?.fixed === 600000 && k2.base === k1.base, `${W}: thùng có giá riêng → lưu áp giá mới 600.000, giá lon giữ ${k1.base}`);
    ok(await noX(), `${W}: POS không tràn ngang`);
    st = 'A · C hộp Hàng hoá';
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1500); await esc();
    await kb.press('Alt+a'); await pg.waitForSelector('#e-name'); await w(500);
    const vis = (s) => pg.locator(s).first().isVisible();
    ok(await vis('[data-card="1"] #e-name') && await vis('[data-card="2"] #e-base') && await vis('[data-card="4"] #e-stk') /* HHD-1: tồn đầu ở khung 4 Kho (mở sẵn khi tạo hàng) */ && await vis('[data-testid=card-sum-3]') && !(await pg.locator('#e-brand').count()),
      `${W}: C hàng mới: mở Cơ bản (tên, nhóm) + Đơn vị · giá · vốn + Kho (tồn đầu) · khung 3 đóng có tóm tắt`);
    await kb.press('Alt+3'); await w(400);
    ok(await vis('#e-brand'), `${W}: C Alt+3 mở khung Mã & nhận diện`);
    ok(W < 768 ? !(await vis('[data-testid=e-toc]')) && await pg.getByTestId('e-savebar').evaluate((e) => getComputedStyle(e).position === 'fixed')
      : await vis('[data-testid=e-toc]'), `${W}: C ${W < 768 ? 'điện thoại: không mục lục, nút LƯU dính đáy' : 'mục lục trái'}`);
    await pg.getByTestId('e-savemore').click(); await w(200);
    ok(await vis('[data-testid=e-new]') && await vis('[data-testid=e-copy]'), `${W}: C1 Lưu ▾ có Lưu & thêm mới, Lưu & bản sao`);
    await kb.press('Escape'); await w(200);
    ok(await noX(), `${W}: hộp Hàng hoá không tràn ngang`);
    const nm = `HHM ${W} ${Date.now() % 10000}`;
    await pg.fill('#e-name', nm); await pg.fill('#e-base', '15000'); await w(200);
    await kb.press('Control+Enter'); await pg.waitForSelector('[data-testid=hh-main]:not(.hidden)'); await w(400);
    const first = W < 768 ? pg.locator('[data-id]').first() : pg.locator('#sp-t tbody tr[data-id]').first();
    const ft = await first.evaluate((r) => r.textContent + ' ' + [...r.querySelectorAll('input')].map((e) => e.value).join(' ') + (r.hasAttribute('data-flash') ? ' [flash]' : ''));
    ok(ft.includes(nm) && ft.includes('[flash]'), `${W}: A lưu hàng mới: dòng đầu (xếp Mới tạo) + viền vàng`);
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hhm-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
const k9 = await keoOf(); await call('PUT', 'catalog/products/keo', { ...k9, units: [{ n: 'lon', f: 1 }, { n: 'thùng', f: 24, mul: true }] });
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'hhm-real: ALL PASS');
process.exit(fail ? 1 : 0);
