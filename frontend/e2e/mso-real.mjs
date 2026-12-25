/* Lỗi người dùng 2026-12-05: POS gõ Mã số có loại (VD HH00012-03) không ra. 1280 / 390 / 320: gõ → ô đúng loại hiện · Enter → giỏ có đúng loại. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const p = (await call('GET', 'catalog')).products.find((x) => x.no && x.variants && Object.keys(x.variants.no ?? {}).length >= 2 && (x.st ?? 'ban') === 'ban' && !x.nopos);
const k = Object.entries(p.variants.no).find(([, n]) => n === 2)?.[0] ?? Object.keys(p.variants.no)[1], no = `${p.no}-${String(p.variants.no[k]).padStart(2, '0')}`;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(300);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.fill('#q', no); await w(800);
    ok(await pg.locator(`[data-testid=kid][data-pid="${p.id}"][data-vid="${k}"]`).first().isVisible(), `${W}: gõ ${no} → ô loại ${k} của ${p.name}`);
    await kb.press('Enter'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(400); }
    ok((await pg.locator('[data-testid=line]').first().innerText()).includes(p.name), `${W}: Enter → giỏ có ${p.name}`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `MSO: ${fail} lỗi` : 'MSO: tất cả đạt');
process.exit(fail ? 1 : 0);
