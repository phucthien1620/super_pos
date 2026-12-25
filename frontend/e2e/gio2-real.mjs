/* GIO-2 POS giỏ hàng: khối khách đầu giỏ một hàng trên điện thoại, MÁY CHỦ THẬT ("đồng ý" 2026-12-06, wireframe gio-2.html W1–W3) · 1280 / 390 / 320. Tên, số là ví dụ.
   điện thoại: khách mua nhanh Tên · SĐT gập trong khung (chạm mở, con trỏ ở Tên, Tên + SĐT cùng hàng, Esc / Xong gập, focus về khung, hiện tên đã gõ) ·
   khách có hồ sơ: tên ≤ 2 dòng (KHG-1 thêm tên gợi nhớ), "Nợ …" đứng đầu dòng nhỏ, × bỏ khách + Chi tiết nợ trong +▾ · máy tính giữ nguyên · không tràn, ≥ 44px, focus nhìn thấy, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PID = `g2x${T}`, NM = `Công ty Xây dựng Phước Thịnh Gio Hai ${T}`;
await call('POST', 'catalog/products', { id: PID, code: PID.toUpperCase(), name: `Hàng giỏ G2 ${T}`, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 12000, floor: 0,
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
await call('POST', 'inventory/adjust', { why: 'e2e gio2', lines: [{ pid: PID, v: 20 }] });
await call('POST', 'sales/customers', { name: NM, type: 'than', group: 'Lẻ', member: false, phone: '07' + String(T).padStart(5, '0') + '123', limit: 5000000, d0: 2000000 });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: ph ? 760 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const cart = async () => { if (ph && !(await pg.locator('#c-name').isVisible()) && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const head = () => pg.locator('#c-name').evaluate((e) => { let x = e; while (x && !x.classList.contains('border-b')) x = x.parentElement; return Math.round(x.getBoundingClientRect().height); });
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); await esc();
    await pg.fill('#q', `${T}`); await w(500); await pg.locator(`[data-pid="${PID}"]`).first().click({ position: { x: 20, y: 20 } }); await w(300); await pg.fill('#q', ''); await cart();

    s = 'khách mua nhanh';
    if (ph) {
      const h0 = await head(), ex = await pg.locator('#c-name').getAttribute('aria-expanded');
      ok(ex === 'false' && !(await pg.locator('#w-name').count()) && h0 <= 70, `${W}: khách mua nhanh gập: khối khách cao ${h0}px, chưa có ô Tên / SĐT`);
      await pg.click('#c-name'); await w(300);
      const same = await pg.evaluate(() => Math.abs(document.getElementById('w-name').getBoundingClientRect().top - document.getElementById('w-phone').getBoundingClientRect().top) < 2);
      ok(await pg.evaluate(() => document.activeElement?.id) === 'w-name' && same && await pg.locator('#c-name').getAttribute('aria-expanded') === 'true', `${W}: chạm khung → mở, con trỏ ở Tên, Tên + SĐT cùng một hàng`);
      await kb.type('Anh Ba'); await pg.fill('#w-phone', '0903 111 222'); await w(200); await pg.focus('#w-name'); await kb.press('Escape'); await w(300);
      const t1 = await pg.locator('#c-name').innerText();
      ok(!(await pg.locator('#w-name').count()) && await pg.evaluate(() => document.activeElement?.id) === 'c-name' && /Anh Ba · 0903 111 222/.test(t1), `${W}: Esc → gập, focus về khung, khung hiện "${t1.split('\n')[0]}"`);
      await pg.click('#c-name'); await w(300); await pg.fill('#w-name', ''); await pg.fill('#w-phone', ''); await pg.click('#w-done'); await w(300);
      ok(!(await pg.locator('#w-name').count()) && /\+ Tên · SĐT/.test(await pg.locator('#c-name').innerText()), `${W}: Xong → gập; xoá hết → khung về "+ Tên · SĐT"`);
      await pg.focus('#c-pick'); await kb.press('Shift+Tab'); await w(150);
      const fo = await pg.evaluate(() => { const c = getComputedStyle(document.activeElement); return document.activeElement.id + ' ' + c.outlineStyle + '/' + c.boxShadow.slice(0, 20); });
      ok(/^c-name /.test(fo) && !/none\/none$/.test(fo), `${W}: khung khách có viền focus (${fo})`);
    } else ok(!(await pg.getByTestId('c-who').count()) && await pg.locator('#w-name').isVisible() && await pg.locator('#w-phone').isVisible(), `${W}: máy tính giữ nguyên: ô Tên · SĐT luôn hiện`);

    s = 'khách có hồ sơ';
    await pg.click('#c-pick'); await pg.waitForSelector('[aria-label="Tìm khách"]'); await pg.fill('[aria-label="Tìm khách"]', NM); await w(500); await kb.press('Enter'); await w(600); await esc(); await cart();
    const nm = await pg.locator('#c-name').innerText();
    ok(nm.includes(String(T)) || nm.includes('Phước Thịnh'), `${W}: chọn khách ${NM}`);
    if (ph) {
      const h1 = await head(), one = await pg.locator('#c-name > b').first().evaluate((e) => e.getBoundingClientRect().height < 40), sub = await pg.locator('#c-name > span').first().innerText(); /* KHG-1: tên · tên gợi nhớ tối đa 2 dòng */
      ok(h1 <= 86 && one && /^Nợ 2\/5tr/.test(sub) && !(await pg.locator('#c-drop').count()), `${W}: khách có hồ sơ: khối ${h1}px, tên ≤ 2 dòng, dòng nhỏ "${sub}" (Nợ đầu), không có nút × riêng`);
      await pg.getByTestId('c-more').click(); await w(300);
      ok(await pg.getByTestId('c-debt-m').isVisible() && await pg.getByTestId('c-drop-m').isVisible(), `${W}: +▾ có "Chi tiết nợ · thu nợ" và "Bỏ khách"`);
      await pg.getByTestId('c-debt-m').click(); await w(600);
      ok(await pg.locator('[data-modal]').count() > 0 && /Phước Thịnh/.test(await pg.locator('[data-modal]').last().innerText()), `${W}: Chi tiết nợ → mở hộp nợ đúng khách`);
      await esc(); await cart();
      await pg.getByTestId('c-more').click(); await w(300); await pg.getByTestId('c-drop-m').click(); await w(400);
      ok(await pg.locator('#c-pick').count() === 1 && /Đã bỏ khách/.test(await pg.locator('body').innerText()), `${W}: +▾ Bỏ khách → về khách mua nhanh`);
      const small = await pg.evaluate(() => ['c-name', 'c-pick'].map((i) => document.getElementById(i)).concat([document.querySelector('[data-testid=c-more]')]).filter((e) => e && e.getBoundingClientRect().height < 43.5).map((e) => e.id || e.dataset.testid));
      ok(!small.length, `${W}: khung khách / Chọn khách / +▾ cao ≥ 44px ${small.join(', ')}`);
    } else {
      ok(await pg.getByTestId('c-debt').isVisible() && await pg.locator('#c-drop').isVisible(), `${W}: máy tính giữ nguyên: tag Nợ + nút × bỏ khách`);
      await pg.click('#c-drop'); await w(400);
    }
    ok(!(await lay()), `${W}: không tràn ngang`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gio2-${W}.png` });
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gio2-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `GIO-2: ${fail} FAIL` : 'GIO-2: tất cả đạt'); process.exit(fail ? 1 : 0);
