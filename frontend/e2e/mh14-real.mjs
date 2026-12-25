/* MH-14 nhập hàng: thêm hàng mới vào thẳng phiếu trên MÁY CHỦ THẬT ("đồng ý" 2026-12-07, wireframe mh-14.html W1–W3) · 1280 / 390 / 320. Tên, số là ví dụ.
   nút "+ Hàng mới" luôn thấy (Alt+N) · dòng "+ Tạo «…» và nhập" cuối kết quả (không khớp → chọn sẵn, Enter) · hộp theo ngữ cảnh nhập: không Tồn / Vốn / vào giỏ,
   Nhập theo + SL nhập + Giá nhập, giá lẻ tuỳ chọn · lưu → dòng phiếu đúng đơn vị / SL / giá + tag "mới" · LƯU & THÊM MỚI · nhập kho → vốn = giá nhập ·
   giá lẻ trống → POS "Chưa có giá" · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const br = await chromium.launch(), errs = [];
const login = async (pg, who) => {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).first().click(); await pg.keyboard.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1500);
  for (let i = 0; i < 5 && await pg.locator('[data-modal]').count(); i++) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(250); }
};
const open = async (pg, sid) => {
  await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForTimeout(400);
  await pg.evaluate((x) => { location.hash = x; }, '#/mua-hang?ncc=' + sid + '&do=pn'); await pg.waitForTimeout(1500);
  if (await pg.getByTestId('pn-pick').count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await pg.waitForTimeout(800); }
  await pg.waitForSelector('#pn-f');
};
const noX = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal] *')].every((e) => !e.getClientRects().length || e.getBoundingClientRect().right <= innerWidth + 1 || e.closest('.overflow-auto,.overflow-x-auto')));
const made = [];

for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ph = W < 640, sid = (await call('POST', 'purchase/suppliers', { name: `NCC MH14 ${W} ${T}` })).id;
  const ctx = await br.newContext({ viewport: { width: W, height: ph ? 760 : 860 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  let s = '';
  try {
    s = 'đăng nhập'; await login(pg, 'Chủ'); await open(pg, sid);

    s = 'W1 nút + dòng tạo';
    const nb = pg.locator('#pn-nw');
    ok(await nb.isVisible() && (!ph || (await nb.boundingBox()).height >= 44), `${W}: nút "+ Hàng mới" luôn thấy${ph ? ', cao ≥ 44px' : ''}`);
    const nm = `Van MH14 ${W} ${T}`;
    await pg.fill('#pn-f', nm); await w(600);
    ok(await pg.getByTestId('pn-new').getAttribute('aria-selected') === 'true' && (await pg.getByTestId('pn-new').innerText()).includes(`«${nm}»`), `${W}: không khớp → dòng "+ Tạo hàng mới «…»" chọn sẵn`);
    await kb.press('Enter'); await pg.waitForSelector('#np-name'); await w(400);

    s = 'W2 hộp theo ngữ cảnh nhập';
    ok(await pg.inputValue('#np-name') === nm && /vào phiếu/.test(await pg.locator('[data-modal]').last().innerText()), `${W}: Enter → hộp "Hàng mới · vào phiếu", tên điền sẵn`);
    ok(!(await pg.locator('#np-stock').count()) && !(await pg.locator('#np-cost').count()) && !(await pg.getByText('Thêm 1 vào giỏ').count()), `${W}: không có Tồn / Giá vốn / vào giỏ`);
    ok(await pg.locator('#np-qty').isVisible() && await pg.locator('#np-buy').isVisible() && await pg.getByTestId('np-nop').isVisible(), `${W}: có SL nhập, Giá nhập; giá lẻ trống → dòng nhắc "chưa có giá"`);
    await pg.fill('#np-unit2', 'hộp'); await pg.fill('[aria-label="Hệ số đơn vị phụ"]', '10'); await w(200);
    ok(await pg.locator('[data-bu="2"]').getAttribute('aria-checked') === 'true', `${W}: có đơn vị phụ → "Nhập theo" mặc định hộp`);
    if (!ph) { await pg.focus('[data-bu="2"]'); await kb.press('ArrowLeft'); await w(150); await kb.press('ArrowRight'); await w(150); ok(await pg.locator('[data-bu="2"]').getAttribute('aria-checked') === 'true', `${W}: ←/→ đổi Nhập theo`); }
    ok(/Giá nhập \/ hộp/.test(await pg.locator('label[for=np-buy]').innerText()), `${W}: nhãn "Giá nhập / hộp"`);
    await pg.fill('#np-qty', '3'); await pg.fill('#np-buy', '95000');
    ok(await noX(pg), `${W}: hộp không tràn ngang`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mh14-${W}-dlg.png` });
    if (ph) await pg.getByTestId('np-save').click(); else { await pg.focus('#np-buy'); await kb.press('Control+Enter'); }
    await pg.waitForSelector('#np-name', { state: 'detached' }); await w(600);
    const toast = (await pg.locator('[role=status]').allTextContents()).join(' ');
    ok(/đã vào phiếu, SL 3/.test(toast), `${W}: toast "đã vào phiếu, SL 3"`);
    ok(await pg.getByTestId('pn-mnew').first().isVisible() && await pg.inputValue('#pn-q-0') === '3' && /95\.000/.test(await pg.inputValue('#pn-p-0'))
      && await pg.locator('[aria-label^="Đơn vị Van MH14"]').first().inputValue() === 'hộp', `${W}: dòng phiếu tag "mới", hộp, SL 3, giá 95.000`);

    if (!ph) {
      s = 'Alt+N + LƯU & THÊM MỚI';
      await pg.fill('#pn-f', ''); await pg.focus('#pn-f'); await kb.press('Alt+n'); await pg.waitForSelector('#np-name'); await w(300);
      ok(true, `${W}: Alt+N mở Hàng mới`);
      for (const i of [1, 2]) { await pg.fill('#np-name', `Co MH14 ${i} ${T}`); await pg.fill('#np-qty', String(i * 5)); await pg.fill('#np-buy', String(i * 1000)); await pg.getByTestId('np-new').click(); await w(700); }
      ok(/2 hàng vào phiếu/.test(await pg.getByTestId('np-batch').innerText()), `${W}: LƯU & THÊM MỚI 2 lần → "Lượt này đã thêm 2 hàng vào phiếu"`);
      await kb.press('Escape'); await w(400);
      ok(await pg.locator('[id^=pn-q-]').count() === 3 && await pg.inputValue('#pn-q-2') === '10', `${W}: phiếu có 3 dòng, dòng 3 SL 10`);
    }
    ok(await noX(pg), `${W}: phiếu không tràn ngang`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mh14-${W}-pn.png` });

    s = 'nhập kho';
    await pg.getByTestId('pn-ok').click(); await pg.waitForSelector('[data-testid=pn-done], [data-testid=pn-err]'); await w(800);
    ok(await pg.getByTestId('pn-done').count() > 0, `${W}: nhập kho được`);
    made.push(nm);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mh14-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}

/* máy chủ: hàng mới giá lẻ 0, tồn = 3 hộp × 10, vốn = 95.000 / 10 */
const C = await call('GET', 'catalog');
for (const nm of made) {
  const p = C.products.find((x) => x.name === nm);
  ok(p && +p.base === 0 && +p.stock === 30 && Math.round(+(p.cost ?? p.costFix)) === 9500 && p.buyUnit === 'hộp', `máy chủ ${nm}: giá lẻ 0, tồn 30, vốn 9.500/cái, mua theo hộp (${p && [p.base, p.stock, p.cost ?? p.costFix, p.buyUnit].join(' / ')})`);
}

/* POS: hàng chưa có giá lẻ → "Chưa có giá" + gõ giá */
if (made.length) {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 860 } }), pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push('pos: ' + e.message));
  try {
    await login(pg, 'Chủ');
    await pg.fill('#q', made[0]); await pg.waitForTimeout(700); await pg.keyboard.press('Enter'); await pg.waitForTimeout(600);
    ok(await pg.getByTestId('ln-nop').first().isVisible(), 'POS: hàng chưa có giá lẻ → dòng giỏ "Chưa có giá … · gõ giá"');
  } catch (e) { ok(false, 'POS: lỗi ' + String(e.message).split('\n')[0]); }
  await ctx.close();
}

/* nhân viên: không thấy ô Giá nhập */
{
  const sid = (await call('POST', 'purchase/suppliers', { name: `NCC MH14 nv ${T}` })).id;
  const ctx = await br.newContext({ viewport: { width: 1280, height: 860 } }), pg = await ctx.newPage();
  try {
    await login(pg, 'Lan'); await open(pg, sid);
    await pg.click('#pn-nw'); await pg.waitForSelector('#np-name'); await pg.waitForTimeout(300);
    ok(await pg.locator('#np-qty').isVisible() && !(await pg.locator('#np-buy').count()), 'nhân viên: có SL nhập, không có Giá nhập');
  } catch (e) { ok(false, 'nhân viên: lỗi ' + String(e.message).split('\n')[0]); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `MH-14: ${fail} FAIL` : 'MH-14: tất cả đạt'); process.exit(fail ? 1 : 0);
