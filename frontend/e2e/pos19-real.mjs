/* POS-19 ("duyệt POS-19 code thẳng" 2026-12-17): ô lệnh Ctrl+K đủ việc màn bán + từ khoá + lệnh mờ có lý do · bảng phím chia nhóm (Phím F đầu) + In bảng phím A4
   · mọi phím F / Alt của màn bán đều có lệnh trong Ctrl+K (trừ phím theo ngữ cảnh) · không tràn 1280 / 390 / 320. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
const CTX = ['F1', 'Alt+1..9', 'Alt+X', 'Alt+I', 'Alt+Shift+S']; /* phím theo ngữ cảnh (ô đang viền, popup loại) hoặc trợ giúp: không cần lệnh */
for (const [W, H] of [[1280, 860], [390, 844], [320, 640]]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: H }, ...(ph ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(200); } };
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-modal] *')].some((e) => e.offsetWidth && e.getBoundingClientRect().right > innerWidth + 1));
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/pos19-${W}-${n}.png` }) : null);
  const cmd = async (q) => { await esc(); await pg.locator('body').click({ position: { x: 5, y: H - 5 } }).catch(() => {}); await kb.press('Control+k'); await pg.waitForSelector('[data-testid=cmd-q]'); await kb.type(q); await w(250); };
  const opt0 = () => pg.locator('[data-testid=cmd-list] [role=option]').first();
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();

    if (!ph) {
      /* A: mọi phím F / Alt trong bảng phím của màn bán có lệnh Ctrl+K */
      const { page } = await pg.evaluate(() => window.__sposKeys()), cmds = await pg.evaluate(() => window.__sposCmds());
      const ck = new Set(cmds.flatMap((c) => c[1].split(' · ').map((x) => x.replace(/^giữ /, ''))));
      const need = page.flatMap((k) => k.split(' · ')).map((t) => t.split(' ')[0]).filter((t) => /^(Shift\+)?F\d+$|^Alt\+/.test(t) && !CTX.includes(t));
      const miss = need.filter((t) => !ck.has(t));
      ok(need.length >= 20 && !miss.length, `${W} A: ${need.length} phím F / Alt đều có lệnh Ctrl+K${miss.length ? ' · thiếu ' + miss.join(', ') : ''}`);
      ok(cmds.length >= 40, `${W} A: ô lệnh màn bán có ${cmds.length} lệnh`);
    }
    /* A: giỏ trống → Thanh toán mờ + lý do, Enter không mở hộp thanh toán */
    await cmd('thanh toan');
    ok(/Thanh toán/.test(await opt0().innerText()) && (await opt0().getAttribute('aria-disabled')) === 'true' && /giỏ trống/.test(await opt0().innerText()), `${W} A: giỏ trống → lệnh Thanh toán mờ "giỏ trống"`);
    await kb.press('Enter'); await w(300);
    ok(await pg.locator('[data-testid=cmd-q]').count() === 1 && !(await pg.locator('#py-ok').count()), `${W} A: Enter vào lệnh mờ không làm gì`);
    ok(!(await over()), `${W}: ô lệnh không tràn`); await shot('cmd');
    /* A: từ khoá */
    await cmd('tra hang');
    ok(/Hoá đơn · đổi \/ trả/.test(await opt0().innerText()), `${W} A: "tra hang" → Hoá đơn · đổi / trả`);
    await cmd('chiet khau');
    ok(/Giảm giá cả bill/.test(await opt0().innerText()), `${W} A: "chiet khau" → Giảm giá cả bill`);
    await cmd('in lai');
    ok(/Hoá đơn/.test(await opt0().innerText()), `${W} A: "in lai" → Hoá đơn`);
    await esc();
    /* thêm 1 món rồi chạy lệnh thật */
    await pg.fill('#q', 'keo'); await w(700); await pg.locator('[data-testid=grid] [data-pid="keo"]').first().click(); await w(500); await esc();
    if (ph && await pg.locator('.lg\\:hidden.fixed.inset-0.z-30').count()) { await pg.mouse.click(W / 2, 20); await w(300); }
    await cmd('lay sau'); await kb.press('Enter'); await w(600);
    ok(await pg.locator('#lt-wnm, #lt-go').count() > 0, `${W} A: "lay sau" + Enter → hộp Lấy sau / Giao sau`);
    await cmd('chiet khau'); await kb.press('Enter'); await w(700);
    ok(await pg.getByLabel('Giảm giá', { exact: true }).isVisible(), `${W} A: "chiet khau" + Enter → ô Giảm giá cả bill`);
    await kb.press('Escape'); await w(200); await esc();
    if (ph && await pg.locator('.lg\\:hidden.fixed.inset-0.z-30').count()) { await pg.mouse.click(W / 2, 20); await w(300); }
    /* B: bảng phím chia nhóm, Phím F đầu, In bảng phím A4 */
    if (!ph) await pg.click('#keys-btn'); else { await pg.locator('[aria-label="Mở menu chức năng"]').first().click(); await w(300); await pg.click('#dr-keys'); }
    await pg.waitForSelector('[data-testid=keys]'); await w(300);
    const hs = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=keys] h3')].map((h) => h.textContent));
    ok(hs[0] === 'Phím F' && ['Bán và giỏ', 'Khách', 'In', 'Tra cứu · sổ'].every((g) => hs.includes(g)), `${W} B: bảng phím chia nhóm ${hs.join(' | ')}`);
    ok(!(await over()) && await pg.getByTestId('keys-print').isVisible(), `${W} B: bảng phím không tràn, có nút In bảng phím`); await shot('keys');
    await pg.getByTestId('keys-print').click(); await w(800);
    const pt = await pg.locator('[data-modal]').last().innerText();
    ok(/In · Bảng phím tắt/.test(pt) && /BẢNG PHÍM TẮT/.test(pt) && /Phím F/.test(pt) && /F9/.test(pt) && /Thanh toán/.test(pt), `${W} B: khung in bảng phím A4 có nhóm + phím`);
    const fr = await pg.evaluate(() => { const m = [...document.querySelectorAll('[data-modal]')].at(-1), r = (m.querySelector('[role=dialog]') ?? m.firstElementChild ?? m).getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth + 1 && r.right <= innerWidth + 1; });
    ok(fr, `${W} B: khung in không tràn (giấy A4 cuộn trong khung xem trước như mọi phiếu)`); await shot('print');
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ${String(e.message).split('\n')[0]}`); await shot('err'); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs[0] : ''));
console.log(fail ? `POS19 FAIL ${fail}` : 'POS19 ALL PASS');
process.exit(fail ? 1 : 0);
