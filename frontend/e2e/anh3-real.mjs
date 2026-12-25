/* ANH-3 trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME ANH-3 và đồng ý code" 2026-12-08, anh-3.html W1–W4) · 1280 / 390 / 320. Tên, số là ví dụ.
   W1 chọn 2 ảnh → hộp Căn ảnh tự mở, lần lượt 1/2 → 2/2; mũi tên dịch, + phóng, kéo chuột, Enter lưu · W2 Hiện trọn ảnh · POS ô hàng theo cách căn ·
   W4 xem lớn: "đã căn" + nút Căn ảnh, R đặt lại → bỏ căn · không tràn, nút điện thoại ≥ 44px, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', warranty: 'Không', gp: {}, floor: 0, cat: 'dn-van', ...o });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const H = W < 640 ? 760 : 860, D = `o${T}${W}`, DN = `Ống nhựa ANH3 ${T}-${W}`;
  await call('POST', 'catalog/products', P({ id: D, code: `ONG-${T}-${W}`, name: DN, base: 45000, costFix: 30000 }));
  const ctx = await br.newContext({ viewport: { width: W, height: H }, ...(W < 640 ? { isMobile: true, hasTouch: true } : {}) }), pg = await edPg(ctx), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const wide = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/anh3-${W}-${n}.png` }).catch(() => {}) : null);
  const png = (c, cw, ch) => pg.evaluate(([col, a, b]) => { const cv = document.createElement('canvas'); cv.width = a; cv.height = b; const x = cv.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, a, b); x.fillStyle = '#fff'; x.fillRect(a * 0.1, b * 0.3, a * 0.2, b * 0.4); return cv.toDataURL('image/png').split(',')[1]; }, [c, cw, ch]);
  const file = async (n, c, a, b) => ({ name: n, mimeType: 'image/png', buffer: Buffer.from(await png(c, a, b), 'base64') });
  const imgsOf = async () => (await call('GET', 'catalog')).products.find((p) => p.id === D).imgs;
  let s = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();

    s = 'W1';
    await pg.evaluate((d) => { location.hash = '#/hang-hoa?ed=' + d; }, D); await pg.waitForSelector('[data-testid=gal]'); await w(500);
    await pg.setInputFiles('[data-testid=img-file]', [await file('ong.png', '#c03030', 1600, 400), await file('b.png', '#3050c0', 900, 600)]); await w(2000);
    ok(await pg.getByTestId('fit-box').isVisible() && /ảnh 1\/2/.test(await pg.getByTestId('fit-t').innerText()), `${W}: W1 chọn 2 ảnh → hộp Căn ảnh tự mở "ảnh 1/2"`);
    ok(!(await wide()) && await pg.evaluate(() => [...document.querySelectorAll('[data-modal] button')].filter((b) => b.offsetParent).every((b) => b.scrollWidth <= b.clientWidth + 1)), `${W}: hộp Căn ảnh không tràn, nút không cắt chữ`);
    if (W < 640) { const hs = await pg.locator('#fit-ok, #fit-skip, #fit-t, #fit-r').evaluateAll((a) => a.map((b) => b.getBoundingClientRect().height)); ok(hs.every((h) => h >= 44), `${W}: W3 nút cao ≥ 44px (${hs.map(Math.round).join(', ')})`); }
    await shot('w1');
    await pg.focus('#fit-stage');
    for (let i = 0; i < 5; i++) await kb.press('ArrowRight');
    for (let i = 0; i < 5; i++) await kb.press('+');
    ok(/150%/.test(await pg.getByTestId('fit-zv').innerText()), `${W}: W1 phím + phóng 150%`);
    if (W >= 640) {
      const b = await pg.locator('#fit-stage').boundingBox();
      await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await pg.mouse.down(); await pg.mouse.move(b.x + b.width / 2 - 60, b.y + b.height / 2, { steps: 5 }); await pg.mouse.up();
      ok(await pg.locator('#fit-stage img').evaluate((i) => parseFloat(i.style.objectPosition) > 60), `${W}: W1 kéo chuột sang trái → nhìn phần bên phải`);
      await pg.focus('#fit-stage');
    }
    await kb.press('Enter'); await w(1200);
    ok(/ảnh 2\/2/.test(await pg.getByTestId('fit-t').innerText()), `${W}: W1 Enter lưu → sang ảnh 2/2`);

    s = 'W2';
    await pg.click('#fit-t'); await w(200);
    ok(await pg.locator('#fit-t').getAttribute('aria-pressed') === 'true' && await pg.locator('#fit-z').isDisabled(), `${W}: W2 Hiện trọn ảnh bật, thanh phóng khoá`);
    await pg.click('#fit-ok'); await w(1200);
    ok(!(await pg.getByTestId('fit-box').count()), `${W}: hết ảnh → hộp đóng`);
    let im = await imgsOf();
    ok(im[0].c && im[0].c.z === 1.5 && im[0].c.x > 50 && im[0].c.y === 50 && im[1].c?.t === 1, `${W}: máy chủ lưu cách căn ${JSON.stringify(im.map((x) => x.c))}`);

    s = 'POS';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1500); await esc();
    await pg.locator('input[aria-label="Tìm hàng"]').first().fill(DN); await w(900);
    const st = await pg.locator(`[data-pid="${D}"] img`).first().evaluate((i) => i.style.transform + ' ' + i.style.objectPosition).catch(() => '');
    ok(/scale\(1\.5\)/.test(st), `${W}: POS ô hàng hiện theo cách căn (${st})`);
    await shot('pos');

    s = 'W4';
    await pg.evaluate((d) => { location.hash = '#/hang-hoa?ed=' + d; }, D); await pg.waitForSelector('#g-main'); await w(500);
    await pg.click('#g-main'); await w(700);
    ok(/đã căn/.test(await pg.getByTestId('vw-t').innerText()) && await pg.locator('#vw-fit').isVisible(), `${W}: W4 xem lớn ghi "đã căn", có nút Căn ảnh`);
    await pg.click('#vw-fit'); await w(600);
    ok(/150%/.test(await pg.getByTestId('fit-zv').innerText()), `${W}: W4 mở lại đúng cách căn đã lưu`);
    await pg.focus('#fit-stage'); await kb.press('r'); await kb.press('Enter'); await w(1200);
    im = await imgsOf();
    ok(!im[0].c && im[1].c?.t === 1, `${W}: W4 R đặt lại + lưu → bỏ căn ảnh 1`);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); await shot('err'); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `ANH-3: ${fail} FAIL` : 'ANH-3: tất cả đạt'); process.exit(fail ? 1 : 0);
