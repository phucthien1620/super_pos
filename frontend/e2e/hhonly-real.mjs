/* người dùng 2026-11-23: Hàng hoá › tick chọn rồi "Chỉ xem đã chọn" — hiện đúng các hàng đã tick (tick ở 2 lượt tìm khác nhau), bỏ tick vẫn giữ dòng,
   "Xem tất cả" về danh sách thường · 1280 / 390 / 320 không tràn. */
import { chromium } from 'playwright';
import { BASE, selAct } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await pg.keyboard.type('204816', { delay: 20 });
    await pg.waitForSelector('#q'); await w(800);
    const phone = await pg.locator('#b-pick').isVisible().catch(() => false);
    const R = phone ? 'button[data-id]' : '#sp-t tbody tr[data-id]';
    const ids = () => pg.locator(R).evaluateAll((l) => l.map((e) => e.dataset.id));
    const tick = async (id) => { if (phone) await pg.locator(`${R}[data-id="${id}"]`).click(); else await pg.locator(`${R}[data-id="${id}"] input[type=checkbox]`).first().click(); await w(200); };
    const all = (await ids()).length;
    if (phone) { await pg.locator('#b-pick').click(); await w(200); }
    await pg.fill('#q', 'keo'); await w(600); const a = (await ids())[0]; await tick(a);
    await pg.fill('#q', 'ong'); await w(600); const [b, c] = (await ids()).filter((x) => x !== a); await tick(b); await tick(c); await tick(c); /* 2026-12-09: bỏ tick trước khi lọc → không hiện */
    await pg.fill('#q', ''); await w(600);
    await selAct(pg, 'sel-only'); await w(400);
    let s = await ids();
    ok(s.length === 2 && s.includes(a) && s.includes(b) && !s.includes(c) && await pg.locator('#sel-only').getAttribute('aria-pressed') === 'true', `${W}: Chỉ xem đã chọn → đúng 2 hàng tick ở 2 lượt tìm, hàng bỏ tick trước khi lọc không hiện (${s.join(',')})`);
    await tick(b); s = await ids();
    ok(s.length === 2 && (await pg.locator('[data-testid=sel-n]').textContent()).startsWith('1 '), `${W}: bỏ tick 1 hàng vẫn giữ dòng, đếm 1 hàng đã chọn`);
    const ov = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('#selbar *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }));
    ok(!ov, `${W}: thanh chọn không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hhonly-${W}.png` }).catch(() => {});
    await pg.locator('#sel-only').focus(); await pg.keyboard.press('Enter'); await w(400);
    ok((await ids()).length === all, `${W}: Xem tất cả (phím Enter) → về danh sách thường (${all} dòng)`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `hhonly-real: ${fail} FAIL` : 'hhonly-real: ALL PASS'); process.exit(fail ? 1 : 0);
