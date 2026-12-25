/* TGC-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-24, wireframe tgc-1.html) · 1280 / 390 / 320:
   POS hộp thông tin: vốn đổi (hôm nay · Sửa tay) · NCC báo mới nhất + nhãn "cao hơn vốn 4%" · giá lẻ đổi ·
   POS ô hàng khi bật Xem vốn: dòng Nhập + NCC (▲) · Hàng hoá: ngày dưới Giá lẻ / Vốn, Cột › "Ngày đổi dưới giá" tắt / bật,
   chip "Vốn cũ hơn giá báo NCC" có keo · nhân viên (Lan) không thấy ngày · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';
import { OLDCOLS } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const T = Date.now() % 100000, { call } = await asUser('Chủ');
const k0 = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
await call('PUT', 'catalog/products/keo', { ...k0, base: 24000, costMode: 'cd', costFix: 20000 });
const sup = await call('POST', 'purchase/suppliers', { name: `NCC TGC ${T}`, phone: '0284' + String(T).padStart(6, '0'), bank: '', term: 0 });
await call('POST', 'purchase/quote', { sid: sup.id, pid: 'keo', vid: null, unit: 'thùng', price: 499200, exp: 30 }); /* 20.800 / lon = vốn + 4% */
const br = await chromium.launch(), errs = [];
const login = async (pg, who, hash) => { await pg.goto(BASE + hash); await pg.waitForSelector('[data-testid=login]'); await pg.locator('[role=option]', { hasText: who }).first().click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForTimeout(1200); };
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(); await pg.addInitScript(OLDCOLS); const kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const tx = async (s) => ((await pg.locator(s).first().innerText().catch(() => '')) || '').replace(/ /g, ' ');
  let st = '';
  try {
    st = 'POS hộp thông tin';
    await login(pg, 'Chủ', '#/'); await pg.waitForSelector('[data-pid]');
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.fill('#q', 'keo dan'); await w(600);
    await pg.locator('[data-pid="keo"]').first().click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w(700);
    ok(/vốn đổi .*hôm nay.*Sửa tay/.test(await tx('[data-testid=if-cat]')), `${W}: hộp thông tin: "vốn đổi … hôm nay · Sửa tay"`);
    const q = await tx('[data-testid=if-q]');
    ok(q.includes('NCC báo mới nhất') && q.includes(`NCC TGC ${T}`) && /còn \d+ ngày/.test(q), `${W}: NCC báo mới nhất · tên NCC · còn hạn`);
    ok(/cao hơn vốn 4%/.test(await tx('#gp-gap')), `${W}: nhãn "NCC báo cao hơn vốn 4%"`);
    ok(/giá lẻ đổi/.test(await tx('[data-testid=if-pat]')), `${W}: dòng giá lẻ đổi`);
    ok(!(await over()), `${W}: hộp thông tin không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tgc-info-${W}.png` }).catch(() => {});
    await kb.press('Escape'); await w(300); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    st = 'POS ô hàng';
    const eye = pg.getByRole('button', { name: 'Xem vốn lãi' });
    if (await eye.isVisible().catch(() => false)) { await eye.click(); await w(400);
      const ca = await tx('[data-pid="keo"] [data-testid=cost-age]');
      ok(/Nhập|[Cc]hưa nhập/.test(ca) && /NCC/.test(ca) && /▲/.test(ca), `${W}: ô hàng (Xem vốn): dòng Nhập + NCC ▲ (${ca.replace(/\n/g, ' / ')})`);
      ok(await pg.locator('[data-pid="keo"] [data-testid=cost-age]').first().evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && /▲/.test(e.querySelector('[data-cb=q]')?.textContent ?? '')), `${W}: hộp vốn trên ô không tràn, ▲% không bị cắt (POS-17: ngày được cắt …)`);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tgc-tile-${W}.png` }).catch(() => {});
      await eye.click(); await w(300);
    }
    st = 'Hàng hoá';
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('#q'); await w(800);
    await pg.fill('#q', 'keo dan'); await w(700);
    if (!ph) {
      ok(/hôm nay/.test(await tx('tr[data-id="keo"] [data-dt="Vốn"]')) && (await pg.locator('tr[data-id="keo"] [data-dt="Giá lẻ"]').count()) === 1, `${W}: Hàng hoá: ngày dưới Giá lẻ + Vốn ("hôm nay")`);
      await pg.click('#b-cols'); await pg.uncheck('#col-tg'); await w(300);
      ok(await pg.locator('[data-dt]').count() === 0, `${W}: Cột › tắt "Ngày đổi dưới giá" → bảng gọn như cũ`);
      await pg.check('#col-tg'); await kb.press('Escape'); await w(300);
    } else ok(await pg.locator('button[data-id="keo"] [data-dt="Giá lẻ"]').count() === 1, `${W}: điện thoại: ngày dưới giá lẻ`);
    ok(!(await over()), `${W}: Hàng hoá không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tgc-hh-${W}.png` }).catch(() => {});
    if (!ph) {
      st = 'chip';
      await pg.fill('#q', ''); await w(400);
      await pg.getByTestId('tk-ncc').click(); await w(600);
      ok(await pg.locator('tr[data-id="keo"]').count() === 1, `${W}: chip "Vốn cũ hơn giá báo NCC" có keo`);
      st = 'nhân viên';
      const c2 = await br.newContext({ viewport: { width: W, height: 900 } }), p2 = await c2.newPage(); await p2.addInitScript(OLDCOLS);
      await login(p2, 'Lan', '#/'); await p2.waitForSelector('[data-pid]'); for (let i = 0; i < 4 && await p2.locator('[data-modal]').count(); i++) { await p2.keyboard.press('Escape'); await p2.waitForTimeout(250); }
      await p2.fill('#q', 'keo dan'); await p2.waitForTimeout(700);
      ok(await p2.locator('[data-testid=cost-age], [data-testid=t-pd], #gp-gap, [data-testid=if-q]').count() === 0, `${W}: nhân viên Lan (POS) không thấy ngày đổi vốn / NCC báo`);
      await p2.goto(BASE + '#/hang-hoa'); await p2.waitForTimeout(800);
      ok(await p2.locator('[data-dt]').count() === 0, `${W}: nhân viên Lan không thấy ngày dưới giá ở Hàng hoá`);
      await c2.close();
    }
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) { await pg.screenshot({ path: `${process.env.SHOT}/tgc-err-${W}.png` }).catch(() => {}); } }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `tgc-real: ${fail} FAIL` : 'tgc-real: ALL PASS'); process.exit(fail ? 1 : 0);
