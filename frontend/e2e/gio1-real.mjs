/* GIO-1 POS giỏ hàng thu gọn phần tổng trên MÁY CHỦ THẬT ("đồng ý" 2026-12-06, wireframe gio-1.html W1–W3) · 1280 / 390 / 320. Hàng, giá là ví dụ.
   tóm tắt 1 dòng (chạm = chi tiết, Esc thu) · chip Giảm giá… (ô số tự focus, Enter lưu, Bớt nhanh, Bỏ giảm) · Khách đưa… · Hỗ trợ giá
   · Giao · In ▾ · Thêm ▾ (có Lấy sau / Giao sau) + THANH TOÁN kèm số (không cắt chữ) · điện thoại: phần tổng thấp, thấy nhiều dòng hàng
   · không tràn, nút ≥ 44px trên điện thoại, focus nhìn thấy, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, N = 10, ids = [...Array(N)].map((_, i) => `g1${i}x${T}`);
for (const [i, id] of ids.entries()) await call('POST', 'catalog/products', { id, code: id.toUpperCase(), name: `Hàng giỏ G${i} ${T}`, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 10300 + i * 1000, floor: 0,
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
await call('POST', 'inventory/adjust', { why: 'e2e gio1', lines: ids.map((pid) => ({ pid, v: 50 })) });
const num = (s) => +String(s).replace(/\D/g, '');
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 760 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const cartOpen = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const grand = async () => num(await pg.getByTestId('grand').innerText());
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); await esc();
    s = 'thêm hàng';
    for (const id of ids) { await pg.fill('#q', `${T}`); await w(500); await pg.locator(`[data-pid="${id}"]`).first().click({ position: { x: 20, y: 20 } }); await w(200); }
    await pg.fill('#q', ''); await cartOpen(); await w(500);

    s = 'tóm tắt';
    const sum = await pg.getByTestId('c-sum').innerText();
    ok(/10 dòng/.test(sum) && /Tạm tính/.test(sum) && !(await pg.getByText('CẦN THU', { exact: true }).count()), `${W}: tóm tắt "${sum.replace(/\n/g, ' ')}", không còn dòng CẦN THU riêng`);
    const m = await pg.evaluate(() => { const tot = document.querySelector('[data-testid=c-tot]').getBoundingClientRect(), a = document.querySelector('[data-testid=acts4]').getBoundingClientRect(), cl = document.getElementById('cart-lines'), r = cl.getBoundingClientRect();
      return { h: Math.round(a.bottom - tot.top), list: Math.round(r.height), rows: [...cl.querySelectorAll('[data-testid=line]')].filter((x) => { const b = x.getBoundingClientRect(); return b.top >= r.top - 1 && b.bottom <= r.bottom + 1; }).length }; });
    ok(!ph || m.h <= 200, `${W}: phần tổng + nút cao ${m.h}px (trước ước tính ~330px, không đo), thân giỏ ${m.list}px thấy trọn ${m.rows} dòng hàng`);
    const g0 = await grand();
    ok(g0 > 0 && (await pg.getByTestId('grand-lbl').innerText()) === 'THANH TOÁN', `${W}: nút THANH TOÁN kèm ${g0.toLocaleString('vi-VN')}đ`);
    const clip = await pg.getByTestId('b-pay').evaluate((b) => { const r = b.getBoundingClientRect(); return [...b.querySelectorAll('span')].filter((x) => { const q = x.getBoundingClientRect(); return q.right > r.right + 1 || q.left < r.left - 1 || q.bottom > r.bottom + 1; }).map((x) => x.textContent); });
    ok(!clip.length, `${W}: chữ / số trên nút THANH TOÁN không bị cắt ${clip.join(',')}`);
    await pg.getByTestId('c-sum').click(); await w(300);
    const det = await pg.getByTestId('c-det').innerText();
    ok(/Tạm tính/.test(det) && /Cần thu/.test(det) && num(det.split('Cần thu')[1]) === g0, `${W}: chạm tóm tắt → chi tiết có Cần thu ${g0.toLocaleString('vi-VN')}`);
    await kb.press('Escape'); await w(250);
    ok(!(await pg.getByTestId('c-det').count()) && await pg.evaluate(() => document.activeElement?.dataset.testid) === 'c-sum', `${W}: Esc thu chi tiết, focus về dòng tóm tắt`);

    s = 'giảm giá';
    await pg.getByTestId('c-disc').click(); await w(300);
    ok(await pg.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Giảm giá', `${W}: chip Giảm giá… → ô số đã focus`);
    await kb.type('5000'); await kb.press('Enter'); await w(500);
    const dc = await pg.getByTestId('c-disc').innerText(), g1 = await grand();
    ok(/Giảm −5\.000/.test(dc) && /Giảm −5\.000/.test(await pg.getByTestId('c-sum').innerText()) && !(await pg.locator('[aria-label="Giảm giá"]').count()) && g0 - g1 >= 5000 && g0 - g1 < 6000,
      `${W}: gõ 5000 Enter → chip "${dc}", tóm tắt có Giảm, ô đóng, cần thu ${g1.toLocaleString('vi-VN')}`);
    await pg.getByTestId('c-disc').click(); await w(300);
    const bt = await pg.locator('[data-testid=c-bot] [data-bot]').first();
    if (await bt.count()) { const x = +(await bt.getAttribute('data-bot')); await bt.click(); await w(500); ok(await grand() === x, `${W}: Bớt nhanh → ${x.toLocaleString('vi-VN')} (cần thu ${(await grand()).toLocaleString('vi-VN')})`); }
    await pg.getByRole('button', { name: 'Bỏ giảm' }).click(); await w(400);
    ok((await pg.getByTestId('c-disc').innerText()) === 'Giảm giá' && Math.abs(await grand() - g0) < 1000, `${W}: Bỏ giảm → chip "Giảm giá", cần thu về ${(await grand()).toLocaleString('vi-VN')}`);

    s = 'chip khác · nút';
    await pg.click('#c-give'); await pg.waitForSelector('#gv-in'); await w(200); await esc();
    ok(true, `${W}: chip Khách đưa… mở hộp khách đưa trước`);
    await pg.getByTestId('b-more').click(); await w(300);
    ok(await pg.locator('#b-lay2').isVisible() && /Shift\+F9/.test(await pg.locator('#b-lay2').innerText()) === (W >= 640), `${W}: Thêm ▾ có "Lấy sau / Giao sau" (Shift+F9; điện thoại ẩn chữ phím)`);
    await kb.press('Escape'); await w(250);
    await pg.getByTestId('c-sum').focus(); await kb.press('Tab'); await w(150);
    const fo = await pg.evaluate(() => { const e = document.activeElement, c = getComputedStyle(e); return e.dataset.testid + ' ' + c.outlineStyle + '/' + c.boxShadow.slice(0, 30); });
    ok(/^c-disc /.test(fo) && !/none\/none$/.test(fo), `${W}: Tab từ tóm tắt → chip Giảm giá, viền focus (${fo})`);

    s = 'giao diện';
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    if (ph) {
      const small = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=c-sum], [data-testid=c-chips] button, [data-testid=acts4] button')].filter((e) => e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5).map((e) => e.dataset.testid || e.id || e.textContent.slice(0, 15)));
      ok(!small.length, `${W}: tóm tắt / chip / nút cuối ≥ 44px ${small.join(', ')}`);
    }
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gio1-${W}.png` });
    await pg.getByTestId('c-sum').click(); await w(200); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gio1-det-${W}.png` }); await kb.press('Escape');
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gio1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `GIO-1: ${fail} FAIL` : 'GIO-1: tất cả đạt'); process.exit(fail ? 1 : 0);
