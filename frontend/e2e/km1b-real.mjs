/* K1 (TKM-1 "đồng ý" 2026-11-30, wireframe tem-km.html W6) trên MÁY CHỦ THẬT · 1280 / 390 / 320. Hàng, số là ví dụ.
   Bộ "Mỗi 2 cái tặng 1 quà" · dòng giỏ đổi đơn vị sang thùng (12 cái) → quà tự thành 6 (quy đơn vị chính) · thu tiền không hỏi PIN (máy chủ quy cùng cách)
   · nhãn KM ghi "Mỗi 2 cái" · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, D = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const lan = (await call('GET', 'auth/staff')).find((u) => u.name === 'Lan');
await call('PATCH', 'auth/staff/' + lan.id, { perms: [] });
const P = (id, name, base, units) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base, floor: 0, units, saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const A = `kb${W}${T}`, G = `kg${W}${T}`, NA = `Keo K1 ${W} ${T}`, NG = `Cọ K1 ${W} ${T}`, SID = `k1${W}${T}`;
  await P(A, NA, 20000, [{ n: 'cái', f: 1 }, { n: 'thùng', f: 12, fixed: 228000 }]); await P(G, NG, 5000, [{ n: 'cái', f: 1 }]);
  await call('POST', 'inventory/adjust', { why: 'e2e K1', lines: [{ pid: A, v: 48 }, { pid: G, v: 48 }] });
  const old = (await call('GET', 'catalog')).kmSets ?? [];
  await call('PUT', 'catalog/settings/kmSets', [...old, { id: SID, n: `Keo tặng cọ ${W}`, on: true, auto: true, from: D, to: '', min: 2, per: 'moi', giam: null, pids: [A],
    gifts: [{ opts: [{ pid: G, vid: null, unit: 'cái', q: 1 }] }] }]);
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 450) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const L = (n) => pg.locator('[data-testid=line]').filter({ hasText: n });
  const cartOpen = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  let s = '';
  try {
    s = 'đăng nhập Lan';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(700); await esc();
    s = 'nhãn KM';
    await pg.fill('#q', NA); await w(800);
    const tip = await pg.locator(`[data-pid="${A}"]`).first().getByTestId('t-km').getAttribute('title').catch(() => '');
    ok(/• Mỗi 2 cái: tặng /.test(tip ?? ''), `${W}: nhãn KM ghi "Mỗi 2 cái" (${(tip ?? '').split('\n')[1]})`);
    s = 'thêm hàng + đổi thùng';
    await pg.locator(`[data-pid="${A}"]`).first().click({ position: { x: 20, y: 20 } }); await w(); await cartOpen();
    await L(NA).locator('select[aria-label="Đơn vị"]').first().selectOption('thùng'); await w(700);
    const gq = await L(NG).getByLabel('Số lượng').inputValue().catch(() => '');
    ok(gq === '6', `${W}: 1 thùng (12 cái) → quà tự thành 6 (${gq})`);
    ok(!(await lay()), `${W}: giỏ không tràn`);
    s = 'thu tiền';
    await cartClose(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.locator('#py-ok').click(); await w(1200);
    ok(await pg.locator('#pin-in').count() === 0, `${W}: thu tiền không hỏi PIN (máy chủ quy cùng đơn vị)`);
    await pg.waitForSelector('[data-testid=rcp-saved]', { timeout: 5000 });
    const inv = (await call('GET', 'sales/invoices')).invoices.filter((x) => x.lines.some((l) => l.pid === A)).pop(), g = inv?.lines.find((l) => l.pid === G);
    ok(g && +g.qty === 6 && g.km?.set === SID, `${W}: máy chủ ghi ${inv?.no}: 6 quà đúng bộ`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w(); await esc();
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/km1b-${W}.png`, fullPage: true }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
