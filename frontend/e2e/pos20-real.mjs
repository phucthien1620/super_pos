/* POS-20 ("duyệt cả 2 và code thẳng" 2026-12-17): kiểu ô hàng Thu ngân / Chủ / Kiểm hàng ở đầu menu Hiển thị · sửa lẻ → "Tuỳ chỉnh"
   · nhớ theo người dùng (Chủ mặc định Chủ, nhân viên mặc định Thu ngân; người đầu tiên nhận tuỳ chỉnh cũ theo máy) · Ctrl+K · không tràn 1280 / 390 / 320. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, NM = `Xà beng P20 ${T}`, AL = `beng đào ${T}`;
await call('POST', 'catalog/products', { id: `p20${T}`, code: `P20${T}`, name: NM, alias: AL, spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', cat: 'son', gp: {}, base: 150000, units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây' });
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 860], [390, 844], [320, 640]]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: H }, ...(ph ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(200); } };
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[role=menu] *')].some((e) => e.offsetWidth && e.getBoundingClientRect().right > innerWidth + 1));
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/pos20-${W}-${n}.png` }) : null);
  const login = async (who) => { await pg.waitForSelector('[data-testid=login]'); await w(400); await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('#q'); await w(1200); await esc(); };
  const kv = () => pg.evaluate(() => document.querySelector('[data-testid=dsp-kv] [aria-checked=true]')?.getAttribute('data-v') ?? 'tc');
  const menu = async () => { if (!(await pg.locator('[data-testid=dsp-kv]').count())) { await pg.getByTestId('dsp').click(); await w(300); } };
  const shut = async () => { if (await pg.locator('[data-testid=dsp-kv]').count()) { await kb.press('Escape'); await w(200); } };
  const al = async () => { await shut(); await pg.fill('#q', NM); await w(800); return pg.locator(`[data-testid=grid] [data-pid="p20${T}"] [data-testid=t-al]`).count(); };
  const swap = async (who) => { await shut(); await esc(); await pg.locator('[aria-label="Mở menu chức năng"]').first().click(); await w(300); await pg.locator('#d-switch').click(); await login(who); };
  try {
    /* máy đã có tuỳ chỉnh cũ (theo máy): người đầu tiên nhận lại */
    await pg.addInitScript(() => { if (!sessionStorage.getItem('p20')) { sessionStorage.setItem('p20', '1'); localStorage.setItem('spos.grid.shw.v1', JSON.stringify({ al: true, nt: false, ts: false, hn: false })); } });
    await pg.goto(BASE + '#/'); await login('Chủ');
    await menu();
    ok(await kv() === 'tc' && await pg.getByTestId('dsp-kv-tc').count() === 1, `${W} B: Chủ (người đầu) nhận tuỳ chỉnh cũ của máy → "Tuỳ chỉnh"`);
    ok(await al() === 1, `${W} B: tuỳ chỉnh cũ (tên phụ bật) giữ nguyên`);
    /* A: chọn kiểu */
    await menu(); await pg.locator('[data-testid=dsp-kv] [data-v=tn]').click(); await w(300);
    ok(await kv() === 'tn' && await pg.getByTestId('dsp-al').isChecked() === false && await pg.getByTestId('dsp-nt').isChecked(), `${W} A: Thu ngân → tắt tên phụ, bật ghi chú khách`);
    ok(!(await over()), `${W}: menu Hiển thị không tràn`); await shot('menu');
    ok(await al() === 0, `${W} A: Thu ngân → ô hàng không có tên phụ`);
    await menu(); await pg.locator('[data-testid=dsp-kv] [data-v=kh]').click(); await w(300);
    ok(await kv() === 'kh' && await pg.getByTestId('dsp-fa').isChecked() && await pg.getByTestId('dsp-al').isChecked(), `${W} A: Kiểm hàng → toàn bộ thông số + tên phụ`);
    ok(await al() === 1, `${W} A: Kiểm hàng → ô hàng có tên phụ`);
    await menu(); await pg.getByTestId('dsp-hn').click(); await w(300);
    ok(await kv() === 'tc' && await pg.getByTestId('dsp-kv-tc').count() === 1, `${W} A: sửa lẻ một ô → "Tuỳ chỉnh"`);
    await menu(); await pg.locator('[data-testid=dsp-kv] [data-v=chu]').click(); await w(300);
    ok(await kv() === 'chu', `${W} A: chọn lại Chủ → đúng bộ Chủ`);
    if (!ph) { await shut(); await kb.press('Control+k'); await pg.waitForSelector('[data-testid=cmd-q]'); await kb.type('kieu o hang kiem'); await w(250); await kb.press('Enter'); await w(400); await menu();
      ok(await kv() === 'kh', `${W} A: Ctrl+K "kieu o hang kiem" → Kiểm hàng`); await menu(); await pg.locator('[data-testid=dsp-kv] [data-v=chu]').click(); await w(300); }
    /* B: người khác trên cùng máy */
    await swap('Lan'); await menu();
    ok(await kv() === 'tn', `${W} B: nhân viên mới trên máy → Thu ngân (không theo Chủ)`);
    await swap('Chủ'); await menu();
    ok(await kv() === 'chu', `${W} B: Chủ đăng nhập lại → giữ kiểu Chủ`);
    await shut();
  } catch (e) { ok(false, `${W}: lỗi ${String(e.message).split('\n')[0]}`); await shot('err'); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs[0] : ''));
console.log(fail ? `POS20 FAIL ${fail}` : 'POS20 ALL PASS');
process.exit(fail ? 1 : 0);
