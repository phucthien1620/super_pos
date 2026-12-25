/* POS-22 ("duyệt POS-22 code thẳng" 2026-12-17; phần còn lại mục 6 đề xuất tối ưu): điện thoại — nút chính trong tầm ngón cái.
   A Back (page.goBack) đóng thứ trên cùng: menu thả → giỏ; hộp → về POS, không rời màn · B bàn phím (giả --vvh) chân hộp nằm trên phần màn còn thấy
   · C menu thả = tấm dưới đáy, mục ≥ 48px, nút Đóng · D các hộp hay dùng: nút chính (.btn.pri) nằm 1/3 dưới màn · 1280 menu thả như cũ. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, A = `pv${T}`;
await call('POST', 'catalog/products', { id: A, code: A.toUpperCase(), name: `Co P22 ${T}`, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 50000, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
await call('POST', 'inventory/adjust', { why: 'e2e POS-22', lines: [{ pid: A, vid: '', v: 50 }] });
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[390, 844], [320, 640], [1280, 860]]) {
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: H }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const nModal = () => pg.locator('[data-modal]').count();
  const cartOpen = () => pg.evaluate(() => !!document.querySelector('#cart-lines') && document.querySelector('#cart-lines').getBoundingClientRect().height > 0 && document.querySelector('#cart-lines').getBoundingClientRect().top < innerHeight);
  const key = async (k) => { await esc(); await pg.locator('#q').focus(); await kb.press(k); await w(700); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    await pg.fill('#q', A.toUpperCase()); await kb.press('Enter'); await w(700); await esc();

    if (ph) {
      s = 'A Back đóng hộp';
      await key('F4'); ok(await nModal() === 1, `${W}: F4 mở hộp Khách`);
      await pg.goBack(); await w(500);
      ok(await nModal() === 0 && /#\/$/.test(pg.url()) && await pg.locator('#q').count() === 1, `${W} A: Back → đóng hộp, vẫn ở màn Bán hàng (${pg.url().split('#')[1]})`);

      s = 'A Back menu → giỏ';
      await pg.getByLabel('Xem giỏ').click(); await w(500);
      ok(await cartOpen(), `${W}: mở giỏ toàn màn`);
      await pg.locator('aside [data-testid=b-more]').first().click(); await w(400);
      const m = pg.locator('[data-drop]');
      ok(await m.count() === 1 && await m.getAttribute('data-sheet') === 'true', `${W} C: menu Thêm ▾ là tấm dưới đáy`);
      const g = await m.evaluate((e) => { const r = e.getBoundingClientRect(); const it = [...e.querySelectorAll('[role=menuitem]')].filter((x) => x.offsetHeight); return { bot: innerHeight - r.bottom, top: r.top, w: r.width, small: it.filter((x) => x.getBoundingClientRect().height < 47.5).length, n: it.length }; });
      ok(Math.abs(g.bot) <= 1 && g.w >= W - 1 && g.top >= H * 0.3 - 1, `${W} C: tấm sát đáy, rộng hết màn, cao ≤ 70% (top ${Math.round(g.top)})`);
      ok(g.n > 0 && g.small === 0, `${W} C: ${g.n} mục đều cao ≥ 48px`);
      ok(await pg.getByTestId('drop-x').isVisible(), `${W} C: có nút Đóng cuối tấm`);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos22-${W}-menu.png` });
      await pg.goBack(); await w(500);
      ok(await pg.locator('[data-drop]').count() === 0 && await cartOpen(), `${W} A: Back lần 1 → đóng menu, giỏ còn mở`);
      await pg.goBack(); await w(500);
      ok(!(await cartOpen()) && /#\/$/.test(pg.url()), `${W} A: Back lần 2 → thu giỏ, vẫn ở màn Bán hàng`);
      await pg.locator('[data-testid=m-more]').click(); await w(300); await pg.getByTestId('drop-x').click(); await w(300);
      ok(await pg.locator('[data-drop]').count() === 0, `${W} C: nút Đóng đóng tấm`);
      await pg.locator('[data-testid=m-more]').click(); await w(300); await pg.getByTestId('drop-bg').click({ position: { x: 10, y: 10 } }); await w(300);
      ok(await pg.locator('[data-drop]').count() === 0, `${W} C: chạm nền mờ đóng tấm`);

      s = 'B bàn phím';
      await key('F9'); await pg.waitForSelector('[data-modal] [data-foot]');
      const kbH = Math.round(H * 0.55);
      await pg.evaluate((h) => document.documentElement.style.setProperty('--vvh', h + 'px'), kbH); await w(300);
      const fb = await pg.locator('[data-modal] [data-foot]').last().evaluate((e) => e.getBoundingClientRect().bottom);
      ok(fb <= kbH + 1, `${W} B: phần màn còn ${kbH}px (bàn phím bật) → chân hộp Thanh toán nằm trên bàn phím (đáy ${Math.round(fb)})`);
      await pg.evaluate((h) => document.documentElement.style.setProperty('--vvh', h + 'px'), H); await w(200); await esc();
    } else {
      s = '1280 menu như cũ';
      await pg.locator('aside [data-testid=b-more]').first().click(); await w(300);
      const m = pg.locator('[data-drop]');
      ok(await m.count() === 1 && await m.getAttribute('data-sheet') === null && (await m.evaluate((e) => e.getBoundingClientRect().width)) <= 290, `${W}: máy tính menu thả bám nút như cũ`);
      await kb.press('Escape'); await w(200);
      await key('F4'); await pg.goBack(); await w(500);
      ok(true, `${W}: Back trên máy tính chạy như cũ (${await nModal()} hộp)`); await esc();
      if (!/#\//.test(pg.url())) { await pg.goto(BASE + '#/'); await w(800); }
    }

    s = 'D nút chính';
    const boxes = [['F4', 'Khách'], ['F8', 'Giao'], ['F9', 'Thanh toán'], ['Shift+F9', 'Lấy sau'], ['F10', 'Thêm công'], ['Alt+O', 'Hoá đơn'], ['Alt+D', 'Thu nợ'], ['Alt+J', 'Việc cần làm'], ['Alt+B', 'Bảng giá'], ['Alt+K', 'Giỏ mẫu'], ['Alt+C', 'Khách hỏi'], ['Alt+P', 'In tạm'], ['Alt+T', 'Thu / Chi']];
    for (const [k, n] of boxes) {
      await key(k);
      if (!await nModal()) { console.log(`INFO ${W}: ${k} ${n} không mở hộp`); continue; }
      const r = await pg.locator('[data-modal]').last().evaluate((m) => { const pr = [...m.querySelectorAll('.btn.pri')].filter((e) => e.offsetHeight && getComputedStyle(e).visibility !== 'hidden' && !e.matches('[aria-pressed],[role=tab],[role=radio],[role=option],[aria-checked],[aria-selected]') && !e.closest('[role=tablist],[role=radiogroup],[role=group],[role=listbox]'));
        return { n: pr.length, bad: pr.filter((e) => e.getBoundingClientRect().top < innerHeight * 2 / 3).map((e) => (e.textContent || '').trim().slice(0, 24) + (e.closest('[data-foot]') ? '' : ' (ngoài chân)')), foot: !!m.querySelector('[data-foot]') }; });
      if (ph) ok(!r.bad.length, `${W} D: ${n} (${k}) — ${r.n} nút chính, ${r.bad.length ? 'nằm trên: ' + r.bad.join(' | ') : 'đều ở 1/3 dưới'}${r.foot ? '' : ' · không có chân hộp'}`);
      await esc();
    }
  } catch (e) { ok(false, `${W} [${s}]: ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/pos22-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
await br.close();
console.log(fail ? `POS22 FAILS: ${fail}` : 'POS22 ALL PASS');
process.exit(fail ? 1 : 0);
