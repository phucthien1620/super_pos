/* Dòng giỏ v3 (DUYỆT WIREFRAME POS · Dòng giỏ v3, "đồng ý T-1…T-5"), dữ liệu giả, 1440 · 1024 · 390:
   hàng 3 ghi đủ chữ (luật giá từ dữ liệu hàng · "2 bó = 20 cây" · ≈ giá đơn vị chính) · giá cũ ↺ cạnh ô đơn giá (giỏ hẹp: hàng riêng + ngày)
   · mỗi ghi chú một dòng, cảnh báo có nút Đã đọc · một nút ⋯: rê dòng hiện, rê ⋯ mở menu, rê ra tự ẩn ~0,5 giây, chuột phải / phím M / chạm mở,
   ↑↓ Esc, Alt+I theo dòng đang chọn, Xoá dòng cuối menu. Chạy: npm run build:mock && npx vite preview --port 4173 & node e2e/cart3.mjs */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [1024, 768], [390, 844]]) {
  const phone = W < 640, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const ctx = await br.newContext({ viewport: { width: W, height: H }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const lines = () => pg.locator('[data-testid=line]'), ln = (t) => lines().filter({ hasText: t });
  const vis = (s) => ev((s) => [...document.querySelectorAll(s)].filter((x) => getComputedStyle(x).visibility === 'visible').length, s);
  const cartOpen = async () => { if (phone && !(await pg.locator('#cart-lines').isVisible())) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (phone && await pg.locator('#cart-lines').isVisible()) { await pg.mouse.click(W / 2, 20); await w(300); } };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* khách thợ có giá cũ + ghi chú cảnh báo; ống Ø21/1.6 × 2 cây; băng keo 12 cuộn (bậc ≥ 10 cuộn) */
  await kb.press('F4'); await pg.fill('[aria-label="Tìm khách"]', '412'); await pg.click('text=Anh Tùng – thợ điện'); await w();
  await pg.fill('#q', 'binh ong'); await kb.press('Enter'); await w();
  await pg.getByLabel('SL Ø21/1.6').fill('2'); await pg.click('text=THÊM 1 DÒNG VÀO GIỎ'); await w();
  await pg.fill('#q', '12*bang keo non'); await kb.press('Enter'); await w(300);
  await pg.fill('#q', ''); await cartOpen();
  ok(await lines().count() === 2, 'giỏ 2 dòng');

  /* ---- hàng 3 · luật đủ chữ ---- */
  ok(/^Bậc ≥ 10 cuộn/.test(await ln('Băng keo').getByTestId('ln-r3').textContent()), 'bậc thang: "Bậc ≥ 10 cuộn" (mốc + đơn vị từ dữ liệu hàng)');
  ok(!(await ln('Bình Minh').getByTestId('ln-r3').count()), 'giá thường của nhóm bill (Thợ, đơn vị chính): không có hàng 3');
  /* ---- giá cũ cạnh ô đơn giá ---- */
  const pm = ln('Bình Minh').getByTestId('ln-pm'), narrow = await ev(() => document.getElementById('cart-lines').clientWidth < 420);
  const g = await ln('Bình Minh').evaluate((l) => { const r = (s) => l.querySelector(s).getBoundingClientRect(); return { c: r('[data-testid=ln-pm]'), p: r('[aria-label="Đơn giá"]') }; });
  ok(/35\.000/.test(await pm.textContent()) && (narrow
    ? g.c.top >= g.p.bottom - 1 && /01\/10/.test(await pm.textContent())
    : Math.abs(g.c.top + g.c.height / 2 - (g.p.top + g.p.height / 2)) < 4 && g.c.right <= g.p.left + 1 && !/01\/10/.test(await pm.innerText())),
  (narrow ? 'giỏ hẹp: giá cũ ↺ 35.000 xuống hàng riêng, ghi kèm ngày' : 'giá cũ ↺ 35.000 cạnh ô đơn giá (cùng hàng, bên trái), không ghi ngày') + ` (giỏ ${await ev(() => document.getElementById('cart-lines').clientWidth)}px)`);
  /* ---- ghi chú: một dòng trọn, cảnh báo có Đã đọc ---- */
  const sn = ln('Bình Minh').getByTestId('ln-snote');
  ok(/Lấy loại 2, giao kèm co nối\..*Hùng · 12\/09/.test(await sn.textContent()) && await sn.getByTestId('ln-read').isVisible() && await ev(() => { const x = document.querySelector('[data-testid=ln-snote]'); return x.getBoundingClientRect().width >= x.parentElement.clientWidth - 20; }), 'ghi chú đặc thù: đủ chữ + người ghi, trọn một dòng, nút Đã đọc');
  await sn.getByTestId('ln-read').click(); await w();
  ok(/✔/.test(await sn.textContent()) && !(await sn.getByTestId('ln-read').count()), 'Đã đọc → ✔, hết nút');

  /* ---- đơn vị phụ: quy đổi + ≈ giá đơn vị chính ---- */
  await ln('Bình Minh').getByLabel('Đơn vị').selectOption('bó'); await w();
  const r3 = await ln('Bình Minh').getByTestId('ln-r3').textContent();
  ok(/2 bó = 20 cây/.test(r3) && /≈ [\d.]+đ\/cây/.test(r3), 'đổi sang bó: hàng 3 "2 bó = 20 cây · ≈ …đ/cây": ' + r3);

  if (!phone) {
    /* ---- nút ⋯ rê chuột ---- */
    await pg.mouse.move(5, H - 5); await w(700);
    ok(await vis('[data-testid=ln-acts]') === 0, 'chưa chọn dòng, chuột ngoài: nút ⋯ ẩn');
    const b0 = await ln('Băng keo').boundingBox();
    await pg.mouse.move(b0.x + 40, b0.y + 8); await w();
    ok(await vis('[data-testid=ln-acts]') === 1 && await vis('[data-testid=ln-more]') === 0, 'rê lên dòng: hiện ⋯, chưa mở menu');
    const m0 = await ln('Băng keo').getByRole('button', { name: /Thao tác dòng/ }).boundingBox();
    await pg.mouse.move(m0.x + m0.width / 2, m0.y + m0.height / 2); await w();
    ok(await vis('[data-testid=ln-more]') === 1, 'rê lên ⋯: mở menu');
    const items = await ln('Băng keo').getByRole('menuitem').allTextContents();
    ok(/Ghi chú · bảo hành/.test(items[0]) && /Thông tin.*Alt\+I/.test(items.join('|')) && /Hỗ trợ giá.*Alt\+S/.test(items.join('|')) && /^Xoá dòng.*Delete$/.test(items.at(-1)), 'menu: chữ + phím tắt, Xoá dòng (Delete) cuối: ' + items.join(' | '));
    await pg.mouse.move(5, H - 5); await w(150);
    const still = await vis('[data-testid=ln-more]'); await w(650);
    ok(still === 1 && await vis('[data-testid=ln-more]') === 0, 'rê ra: menu còn ~0,5 giây rồi tự ẩn');
    /* ---- chuột phải · phím ---- */
    await ln('Bình Minh').click({ button: 'right', position: { x: 40, y: 8 } }); await w();
    ok(await vis('[data-testid=ln-more]') === 1 && /Ghi chú/.test(await ev(() => document.activeElement.textContent)) && await ln('Bình Minh').getAttribute('aria-selected') === 'true', 'chuột phải dòng: chọn dòng, mở menu, con trỏ ở mục đầu');
    ok(/Đổi loại \/ đơn vị/.test((await ln('Bình Minh').getByRole('menuitem').allTextContents()).join('|')), 'hàng nhiều loại / đơn vị: có "Đổi loại / đơn vị"');
    await kb.press('ArrowUp');
    ok(/Xoá dòng/.test(await ev(() => document.activeElement.textContent)), '↑ ở mục đầu: vòng xuống Xoá dòng');
    await kb.press('Escape'); await w(650);
    ok(await vis('[data-testid=ln-more]') === 0 && await ev(() => document.activeElement.id) === 'cart-lines', 'Esc: đóng menu, con trỏ về giỏ');
    await kb.press('m'); await w();
    ok(await vis('[data-testid=ln-more]') === 1 && /Ghi chú/.test(await ev(() => document.activeElement.textContent)), 'phím M ở giỏ: mở menu dòng đang chọn');
    for (let k = 0; k < 6 && !/Thông tin/.test(await ev(() => document.activeElement.textContent)); k++) await kb.press('ArrowDown');
    await kb.press('Enter'); await w(300);
    ok(await pg.locator('[data-modal]').isVisible() && /Bình Minh/.test(await pg.locator('[data-modal]').last().innerText()), '↓ tới Thông tin + Enter: mở hộp thông tin đúng hàng');
    await kb.press('Escape'); await w(); await pg.locator('#cart-lines').focus(); await kb.press('ArrowDown'); await w();
    await kb.press('Alt+i'); await w(300);
    ok(await pg.locator('[data-modal]').isVisible() && /Băng keo/.test(await pg.locator('[data-modal]').last().innerText()), 'Alt+I ở giỏ: thông tin dòng đang chọn');
    await kb.press('Escape'); await w();
  } else {
    /* ---- điện thoại: chạm ---- */
    await ln('Băng keo').click({ position: { x: 30, y: 10 } }); await w();
    const mb = ln('Băng keo').getByRole('button', { name: /Thao tác dòng/ });
    ok(await mb.isVisible(), 'chạm dòng: hiện ⋯');
    await mb.click(); await w();
    const hs = await ln('Băng keo').getByRole('menuitem').evaluateAll((xs) => xs.map((x) => x.getBoundingClientRect().height));
    ok(await vis('[data-testid=ln-more]') === 1 && hs.every((h) => h >= 44), 'chạm ⋯: mở menu, mục cao ≥ 44px');
    ok(await ev(() => { const r = document.querySelector('[data-open] [role=menu]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), 'menu nằm trọn màn hình');
  }
  /* ---- Xoá dòng từ menu ---- */
  await cartOpen();
  await ln('Băng keo').getByRole('button', { name: /Thao tác dòng/ }).click(); await w();
  await ln('Băng keo').getByRole('menuitem', { name: /Xoá dòng/ }).click(); await w();
  ok(await lines().count() === 1 && !(await ln('Băng keo').count()), 'menu → Xoá dòng: xoá đúng dòng');
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không cuộn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await cartClose();
  await ctx.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
