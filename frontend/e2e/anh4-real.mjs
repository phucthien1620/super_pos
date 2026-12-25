/* ANH-4 trên MÁY CHỦ THẬT ("duyệt ANH-4 code thẳng" 2026-12-17) · 1280 / 390 / 320. Tên, số là ví dụ.
   hộp Căn ảnh: Xoay phải / trái (nút + phím [ ]) xem trước, R bỏ xoay · Lưu → máy chủ xoay thật file (mã ảnh mới, ở lại ảnh đó để căn)
   · ảnh dọc thành ngang ở hộp, xem lớn, ô POS · tải lại vẫn đúng · nút điện thoại ≥ 44px · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', warranty: 'Không', gp: {}, floor: 0, cat: 'dn-van', ...o });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const H = W < 640 ? 760 : 860, D = `x${T}${W}`, DN = `Xà beng ANH4 ${T}-${W}`;
  await call('POST', 'catalog/products', P({ id: D, code: `XB-${T}-${W}`, name: DN, base: 150000 }));
  const ctx = await br.newContext({ viewport: { width: W, height: H }, ...(W < 640 ? { isMobile: true, hasTouch: true } : {}) }), pg = await edPg(ctx), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const wide = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/anh4-${W}-${n}.png` }).catch(() => {}) : null);
  const png = (a, b) => pg.evaluate(([x, y]) => { const cv = document.createElement('canvas'); cv.width = x; cv.height = y; const c = cv.getContext('2d'); c.fillStyle = '#c03030'; c.fillRect(0, 0, x, y); c.fillStyle = '#fff'; c.fillRect(x * 0.2, y * 0.1, x * 0.6, y * 0.2); return cv.toDataURL('image/png').split(',')[1]; }, [a, b]);
  const imgsOf = async () => (await call('GET', 'catalog')).products.find((p) => p.id === D).imgs;
  const nat = (sel) => pg.locator(sel).first().evaluate(async (i) => { if (!i.complete) await new Promise((r) => { i.onload = r; }); return [i.naturalWidth, i.naturalHeight]; });
  let s = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();

    s = 'thêm ảnh dọc';
    await pg.evaluate((d) => { location.hash = '#/hang-hoa?ed=' + d; }, D); await pg.waitForSelector('[data-testid=gal]'); await w(500);
    await pg.setInputFiles('[data-testid=img-file]', [{ name: 'doc.png', mimeType: 'image/png', buffer: Buffer.from(await png(400, 1600), 'base64') }]); await w(2000);
    ok(await pg.getByTestId('fit-box').isVisible(), `${W}: thêm ảnh → hộp Căn ảnh mở`);
    const k0 = (await imgsOf())[0].k, [a0, b0] = await nat('#fit-stage img');
    ok(b0 > a0, `${W}: ảnh gốc dọc (${a0}×${b0})`);
    ok(await pg.locator('#fit-rl').isVisible() && await pg.locator('#fit-rr').isVisible(), `${W}: có nút Xoay trái / Xoay phải`);
    if (W < 640) { const hs = await pg.locator('#fit-rl, #fit-rr, #fit-ok').evaluateAll((a) => a.map((b) => b.getBoundingClientRect().height)); ok(hs.every((h) => h >= 44), `${W}: nút xoay cao ≥ 44px (${hs.map(Math.round).join(', ')})`); }
    ok(!(await wide()) && await pg.evaluate(() => [...document.querySelectorAll('[data-modal] button')].filter((b) => b.offsetParent).every((b) => b.scrollWidth <= b.clientWidth + 1)), `${W}: hộp không tràn, nút không cắt chữ`);

    s = 'xem trước';
    await pg.click('#fit-rr'); await w(300);
    ok(await pg.getByTestId('fit-rot').getAttribute('data-r') === '90' && /Lưu xoay phải/.test(await pg.locator('#fit-ok').innerText()) && await pg.locator('#fit-z').isDisabled(), `${W}: Xoay phải → xem trước 90°, nút "Lưu xoay phải", thanh phóng khoá`);
    await pg.focus('#fit-stage'); await kb.press('['); await kb.press('['); await w(200);
    ok(await pg.getByTestId('fit-rot').getAttribute('data-r') === '270', `${W}: phím [ [ → 270° (xoay trái)`);
    await kb.press('r'); await w(200);
    ok(await pg.getByTestId('fit-rot').getAttribute('data-r') === '0' && /Lưu căn ảnh/.test(await pg.locator('#fit-ok').innerText()), `${W}: R → bỏ xoay`);
    await kb.press(']'); await w(200); await shot('xem');

    s = 'lưu xoay';
    await kb.press('Enter'); await w(1800);
    const im = await imgsOf();
    ok(im.length === 1 && im[0].k !== k0, `${W}: Lưu → máy chủ ghi ảnh mã mới`);
    ok(await pg.getByTestId('fit-box').isVisible() && await pg.getByTestId('fit-rot').getAttribute('data-r') === '0', `${W}: sau khi xoay vẫn ở hộp Căn ảnh để căn tiếp`);
    const [a1, b1] = await nat('#fit-stage img');
    ok(a1 > b1, `${W}: ảnh trong hộp đã thành ngang (${a1}×${b1})`);
    await pg.click('#fit-skip'); await w(500); await esc();

    s = 'tải lại · POS';
    await pg.reload(); await w(1500); await esc();
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1500); await esc();
    await pg.locator('input[aria-label="Tìm hàng"]').first().fill(DN); await w(1200);
    const [a2, b2] = await nat(`[data-pid="${D}"] img`);
    ok(a2 > b2, `${W}: tải lại, ô hàng POS ảnh ngang (${a2}×${b2})`);
    await shot('pos');
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); await shot('err'); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `ANH-4: ${fail} FAIL` : 'ANH-4: tất cả đạt'); process.exit(fail ? 1 : 0);
