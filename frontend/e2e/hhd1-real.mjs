/* HHD-1 đợt 1 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-02, wireframe hhd-1.html W1–W3) · 1280 / 390 / 320. Hàng, giá là ví dụ.
   Khung: Trạng thái + Không bán ở POS ở khung 1 · khung 2 "Đơn vị · giá · vốn" có Vốn, cột Vốn / đv + Lãi (lỗ ghi chữ), quy cách đóng gói · Kệ ở khung 4 Kho
   · chỉ cần một đơn vị có giá: đơn vị chính trống giá lưu được, đơn vị bán tự chuyển sang thùng, POS bán theo thùng · không đơn vị nào có giá → báo. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = `hd${W}${T}`, NM = `Bia HHD ${W} ${T}`;
  await call('POST', 'catalog/products', { id, code: id.toUpperCase(), name: NM, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 12000, floor: 0, costMode: 'cd', costFix: 9500, shelf: 'B2',
    units: [{ n: 'lon', f: 1 }, { n: 'thùng', f: 24, fixed: 226000 }], saleUnit: 'lon', buyUnit: 'thùng', warranty: 'Không', gp: {} });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const open = async () => { await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, id); await pg.waitForSelector('[data-card="2"]'); await w(800); };
  const card = async (n) => { if (!(await pg.locator(`[data-card="${n}"] [data-testid=card-${n}]`).getAttribute('aria-expanded').then((x) => x === 'true').catch(() => true))) { await pg.getByTestId('card-' + n).click(); await w(300); } };
  const inCard = (n, sel) => pg.locator(`[data-card="${n}"] ${sel}`).count();
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'W1 khung';
    await open();
    for (const n of [1, 2, 3, 4]) await card(n);
    ok(await inCard(1, '#e-st') === 1 && await inCard(1, '#e-nopos') === 1, `${W}: Trạng thái + Không bán ở POS ở khung 1`);
    ok(/Đơn vị · giá · vốn/.test(await pg.getByTestId('card-2').innerText()) && await inCard(2, '[data-testid=e-von]') === 1, `${W}: khung 2 "Đơn vị · giá · vốn" có hàng Vốn`);
    ok(await inCard(4, '[data-f=shelf]') === 1 && await inCard(3, '[data-f=shelf]') === 0 && /Kho/.test(await pg.getByTestId('card-4').innerText()) && !/vốn/i.test((await pg.getByTestId('card-4').innerText()).split('\n')[0]), `${W}: Kệ ở khung 4 Kho (không còn ở khung 3)`);
    s = 'W2 vốn / lãi';
    ok((await pg.getByTestId('von-1').innerText()).replace(/\D/g, '') === '228000' && /lỗ/.test(await pg.getByTestId('lai-1').innerText()) && /^2\d%$/.test((await pg.getByTestId('lai-0').innerText()).trim()),
      `${W}: thùng: vốn / đv 228.000, lãi "${await pg.getByTestId('lai-1').innerText()}" · lon "${await pg.getByTestId('lai-0').innerText()}"`);
    ok(!(await lay()), `${W}: hộp hàng hoá không tràn`);
    s = 'W2 chỉ cần một đơn vị có giá';
    await pg.fill('#e-base', ''); await kb.press('Tab'); await w(300);
    ok(await pg.getAttribute('#e-base', 'placeholder') === 'chưa có giá', `${W}: xoá giá lon (thùng còn giá) → ô ghi "chưa có giá", không "bắt buộc"`);
    await pg.click('#e-save'); await w(1800);
    const p1 = (await call('GET', 'catalog')).products.find((x) => x.id === id);
    ok(p1 && !p1.base && p1.saleUnit === 'thùng', `${W}: lưu được · máy chủ: giá lon trống, đơn vị bán = thùng`);
    s = 'POS bán thùng';
    await esc(); await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await pg.fill('#q', id.toUpperCase()); await kb.press('Enter'); await w(900); await esc();
    if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(400); }
    const lnL = pg.locator('[data-testid=line]').filter({ hasText: NM }).first(), ln = (await lnL.innerText().catch(() => '')) + ' ' + (await lnL.getByTestId('ln-tot').inputValue().catch(() => '')); /* thành tiền là ô số: đọc giá trị ô */
    ok(/thùng/.test(ln) && /226\.000/.test(ln), `${W}: POS quét → 1 thùng 226.000 (${ln.replace(/\s+/g, ' ').slice(0, 80)})`);
    await esc();
    s = 'không đơn vị nào có giá';
    await open(); await card(2);
    await pg.fill('#u-p-1', ''); await kb.press('Tab'); await w(300);
    await pg.click('#e-save'); await w(800);
    ok(/ít nhất một đơn vị có giá/.test(await pg.locator('#e-err').innerText().catch(() => '')), `${W}: không đơn vị nào có giá → báo "cần ít nhất một đơn vị có giá bán lẻ"`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.slice(0, 500).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `HHD1: ${fail} lỗi` : 'HHD1: tất cả đạt');
process.exit(fail ? 1 : 0);
