/* KHG-1 trên MÁY CHỦ THẬT (2026-12-24, "duyệt code thẳng", wireframes/khg-1.html): tên gợi nhớ hiện sau tên thật (POS chọn khách, ô khách,
   Đối tác), tìm được theo tên gợi nhớ / MST · khách Tổ chức: biểu tượng, lọc, khung Thông tin đơn vị · khách mới có Cá nhân / Tổ chức + tên gợi nhớ.
   Tên / số là ví dụ. Phần in (Đơn vị · MST · không tên gợi nhớ): src/pos/khg1.test.ts. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const WS = process.env.WS ? [+process.env.WS] : [1280, 390, 320];
const br = await chromium.launch(), errs = [];
for (const W of WS) {
  const NM = `Cty KHG ${W} ${T}`, NK = `anh Hùng xebenkg${W}${T}`, MST = `03${W}${T}`.slice(0, 10);
  const c = await call('POST', 'sales/customers', { name: NM, nick: NK, kind: 'tc', mst: MST, orgName: 'CÔNG TY TNHH KHG ' + T, orgAddr: '45 Lê Văn Lương',
    phones: [{ n: ('090' + W + T).slice(0, 10).padEnd(10, '7'), lb: 'Chính' }] });
  const ctx = await br.newContext({ viewport: { width: W, height: 844 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-modal] *, main *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }));
  let st = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); }
    st = 'chọn khách POS';
    await kb.press('F4'); await w(600);
    await pg.getByLabel('Tìm khách').fill('xebenkg' + W + T); await w(500);
    const row = pg.locator('[data-testid=cust-list] button').first();
    const rt = (await row.innerText()).replace(/\s+/g, ' ');
    ok(await pg.locator('[data-testid=cust-list] button').count() === 1 && rt.includes(NM + ' · ' + NK) && await row.getByTestId('c-org').count() === 1, `${W}: gõ tên gợi nhớ → ra khách, hiện "tên thật · tên gợi nhớ" + biểu tượng tổ chức: ${rt.slice(0, 80)}`);
    ok(!(await over()), `${W}: khung chọn khách không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/khg-pick-${W}.png` });
    await kb.press('Enter'); await w(700);
    for (let i = 0; i < 3 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); }
    if (W < 800 && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); }
    const cn = (await pg.locator('#c-name').innerText()).replace(/\s+/g, ' ');
    ok(cn.includes(NM) && cn.includes(NK) && cn.indexOf(NM) < cn.indexOf(NK), `${W}: ô khách giỏ: tên thật trước, tên gợi nhớ sau: ${cn}`);
    ok(!(await over()), `${W}: ô khách không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/khg-cart-${W}.png` });
    st = 'Đối tác';
    await pg.evaluate(() => { location.hash = '#/doi-tac'; }); await pg.waitForSelector('#dt-q'); await w(800);
    await pg.fill('#dt-q', MST); await w(500);
    const it = pg.locator('[data-testid=dt-list] [data-cid]');
    ok(await it.count() === 1 && /xebenkg/.test(await it.innerText()), `${W}: Đối tác tìm theo MST → 1 khách, có tên gợi nhớ`);
    await pg.fill('#dt-q', ''); await pg.locator('[data-f=tc]').click(); await w(400);
    const all = await pg.locator('[data-testid=dt-list] [data-cid]').count(), orgs = await pg.locator('[data-testid=dt-list] [data-cid] [data-testid=c-org]').count();
    ok(all > 0 && all === orgs, `${W}: lọc Tổ chức → chỉ khách tổ chức (${all})`);
    await pg.locator('[data-f=tc]').click(); await pg.fill('#dt-q', MST); await w(400); await it.first().click(); await w(900);
    ok(await pg.locator('[data-testid=dt-kind] [data-v=tc]').getAttribute('aria-pressed') === 'true' && await pg.locator('#dt-mst').inputValue() === MST && await pg.locator('#dt-nick').inputValue() === NK,
      `${W}: hồ sơ: Tổ chức, MST, tên gợi nhớ đúng`);
    await pg.fill('#dt-nick', NK + ' mới'); await pg.getByTestId('dt-save').click(); await w(1000);
    const back = (await call('GET', 'sales/customers')).find((x) => x.id === c.id);
    ok(back?.nick === NK + ' mới' && back.kind === 'tc', `${W}: lưu tên gợi nhớ mới lên máy chủ`);
    ok(!(await over()), `${W}: hồ sơ không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/khg-ho-${W}.png`, fullPage: true });
    st = 'khách mới';
    if (W < 1024 && await pg.getByTestId('dt-back').isVisible()) { await pg.getByTestId('dt-back').click(); await w(400); }
    await pg.getByTestId('dt-new').click(); await w(500);
    ok(await pg.getByTestId('nc-kind').count() === 1 && await pg.locator('#nc-nick').count() === 1 && !(await over()), `${W}: khách mới có Cá nhân / Tổ chức + Tên gợi nhớ, không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/khg-new-${W}.png` });
    await kb.press('Escape'); await w(300);
  } catch (e) { ok(false, `${W}: lỗi ở ${st}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/khg-err-${W}.png` }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
