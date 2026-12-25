/* ĐÃ THAY bằng hhm-real (HHM-1 2026-11-24: hộp một cột 6 khung, bỏ hai cột / thẻ Giá · kho) — không còn trong real.sh.
   HH-8 (DUYỆT WIREFRAME HH-8, "đồng ý HH-8C1…C6", 2026-11-09): hồ sơ hàng chia lại hai cột.
   Trái = thông tin hàng (ảnh một hàng, cặp ô thẳng đáy, nhãn một dòng) · phải thêm Bán lẻ + Đi kèm (lưu ngay) · bỏ ô "Hàng có nhiều loại" (Alt+A / + Thêm loại, nút Bỏ nhiều loại).
   Điện thoại: Bán lẻ, Đi kèm cuối tab Giá · kho. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, A = 'h8a' + T, B = 'h8b' + T, BN = 'Lưỡi thử HH8 ' + T;
const P = (x) => ({ alias: '', spec: '', brand: '', cat: 'dn-ong', floor: 0, gp: {}, warranty: 'Không', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...x });
await call('POST', 'catalog/products', P({ id: A, code: 'H8A' + T, name: 'Dao thử HH8 ' + T, base: 30000, costFix: 15000 }));
await call('POST', 'catalog/products', P({ id: B, code: 'H8B' + T, name: BN, base: 5000, costFix: 2000 }));
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ph = W < 760, pg = await edPg(br, { viewport: { width: W, height: H } }), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=c-left], [data-testid=c-right]')].every((e) => e.scrollWidth <= e.clientWidth + 1));
  const bot = (s) => pg.evaluate((x) => Math.round(document.querySelector(x).getBoundingClientRect().bottom), s);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
    await pg.evaluate((id) => { location.hash = '#/hang-hoa?ed=' + id; }, A); await pg.waitForSelector('[data-testid=c-right]', { state: 'attached' }); await w(800);
    const L = pg.locator('[data-testid=c-left]'), R = pg.locator('[data-testid=c-right]');
    ok(!(await L.locator('#e-cut, #lk-q, #e-var, [data-testid=e-small-box]').count()) && await R.locator('[data-testid=r-ban] #e-cut').count() === 1 && await R.locator('[data-testid=r-kem] #lk-q').count() === 1,
      `${W}: trái không còn cắt lẻ / lượng nhỏ / đi kèm / ô nhiều loại · phải có Bán lẻ + Đi kèm`);
    ok(await pg.evaluate(() => { const r = [...document.querySelectorAll('[data-testid=c-right] [data-row]')].map((e) => e.dataset.row); return r.indexOf('Bảng giá') < r.indexOf('Kho') && r.indexOf('Kho') < r.indexOf('Bán lẻ') && r.indexOf('Bán lẻ') < r.indexOf('Đi kèm'); }),
      `${W}: thứ tự cột phải Bảng giá → Mã / Kho → Bán lẻ → Đi kèm`);
    ok(await pg.evaluate(() => [...document.querySelectorAll('[data-testid=c-left] label.lbl')].every((e) => e.getBoundingClientRect().height <= 22)), `${W}: nhãn cột trái một dòng`);
    if (!ph) {
      ok(await bot('#e-code') === await bot('#e-cat') && await bot('#e-brand') === await bot('#e-line'), `${W}: Mã SP / Nhóm hàng · Thương hiệu / Dòng hàng thẳng đáy`);
      ok(await pg.evaluate(() => { const m = document.querySelector('[data-testid=gal]'); return m && m.getBoundingClientRect().height <= 110; }), `${W}: ảnh một hàng (khung ảnh thấp ≤ 110 px)`);
    }
    ok(await noX(), `${W}: hồ sơ không tràn`);
    /* Đi kèm: ô tìm ở đầu, ↓ Enter / Enter thêm, lưu ngay */
    if (ph) { if (await pg.locator('#tab-loai').count()) await pg.click('#tab-loai'); /* HHM-1: bỏ thẻ Hàng / Giá · kho */ await w(); }
    ok(await pg.evaluate(() => { const k = document.querySelector('[data-testid=kem]'); return k.firstElementChild.contains(document.getElementById('lk-q')); }), `${W}: ô tìm Đi kèm ở đầu mục`);
    await pg.fill('#lk-q', BN); await w(); await kb.press('Enter'); await w(1500);
    const lk = (await call('GET', 'catalog')).links.filter((x) => (x.a === A && x.b === B) || (x.a === B && x.b === A));
    ok(lk.length === 1 && await R.locator(`[data-testid=kem] [data-lk="${B}"]`).count() === 1, `${W}: Enter thêm hàng đi kèm → lưu ngay (máy chủ)`);
    ok(await noX(), `${W}: Đi kèm không tràn`);
    await pg.locator(`[data-un="${B}"]`).click(); await w(1500);
    /* nhiều loại: Alt+A bật, nút Bỏ nhiều loại tắt (hàng mới) */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
    await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+a'); await w(600);
    await pg.fill('#e-name', 'Hàng thử HH8 ' + T); await kb.press('Alt+a'); await w(600);
    ok(await pg.locator('#e-unvar').isVisible() && /Bỏ nhiều loại/.test(await pg.locator('#e-unvar').innerText()) && !(await pg.locator('#e-addv').count()), `${W}: Alt+A bật nhiều loại · có nút "Bỏ nhiều loại"`);
    await pg.click('#e-unvar'); await w();
    ok(await pg.locator('#e-addv').count() === 1 && !(await pg.locator('#e-unvar').count()), `${W}: Bỏ nhiều loại → về hàng thường`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/hh8-' + W + '.png' }); }
  await pg.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
