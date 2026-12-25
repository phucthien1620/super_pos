/* POS-21 ("duyệt POS-21 code thẳng" 2026-12-17; đề xuất "POS-4"): dải Nhắc đầu giỏ · 1280 / 390 / 320. Hàng, tiền là ví dụ.
   tiền khách đưa → dòng cam (không chặn) · in soạn → "Chưa đối chiếu soạn" đỏ lên đầu · 2 hàng chưa giá → "Tới dòng 1/2 → 2/2" đặt con trỏ ô giá đúng dòng
   · > 3 nhắc gập "+ n nhắc khác" · chân giỏ "còn n việc ↑" → con trỏ vào nút dòng đỏ đầu · gõ giá → dòng nhắc mất · Ctrl+K có lệnh · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (id, name, base) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const A = `qa${W}${T}`, B = `qb${W}${T}`, N1 = `qn${W}${T}`, N2 = `qm${W}${T}`;
  await P(A, `Co P21 ${W} ${T}`, 50000); await P(B, `Keo P21 ${W} ${T}`, 20000); await P(N1, `Ốc chưa giá P21 ${W} ${T}`, 0); await P(N2, `Vít chưa giá P21 ${W} ${T}`, 0);
  await call('POST', 'inventory/adjust', { why: 'e2e POS-21', lines: [A, B, N1, N2].map((pid) => ({ pid, vid: '', v: 50 })) });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 844 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-testid=nhac] *')].some((e) => e.offsetWidth && e.getBoundingClientRect().right > innerWidth + 1));
  const cart = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').evaluate((e) => e.click()); await w(); } };
  const add = async (q) => { await esc(); if (ph && await pg.getByLabel('Thu giỏ').count() && await pg.getByLabel('Thu giỏ').first().isVisible()) { await pg.getByLabel('Thu giỏ').first().click(); await w(300); } await pg.fill('#q', q); await kb.press('Enter'); await w(700); await esc(); };
  const ks = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=nhac] [data-nk]')].map((e) => e.getAttribute('data-nk')).join(','));
  const nk = (k) => pg.locator(`[data-testid=nhac] [data-nk=${k}]`);
  const lineOfFocus = () => pg.evaluate(() => document.activeElement?.closest('[data-testid=line]')?.textContent ?? '');
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/pos21-${W}-${n}.png` }) : null);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();

    s = 'giỏ thường không có dải';
    await add('2*' + A.toUpperCase()); await add('3*' + B.toUpperCase()); await cart();
    ok(await pg.getByTestId('nhac').count() === 0 && await pg.getByTestId('c-block').count() === 0, `${W}: bill không có gì cần nhắc → không có dải Nhắc`);

    s = 'tiền khách đưa → cam';
    await pg.click('#c-give'); await pg.waitForSelector('#gv-in'); await w(200);
    await pg.getByRole('button', { name: '200k' }).click(); await pg.click('#gv-ok'); await w(400);
    ok(await ks() === 'cash' && await nk('cash').getAttribute('data-lv') === 'warn' && /Đã đưa 200\.000.*chưa thối 40\.000/.test((await pg.getByTestId('c-cash').innerText()).replace(/\s+/g, ' ')), `${W}: giữ tiền → 1 dòng cam "Đã đưa 200.000 · chưa thối 40.000"`);
    ok(await pg.getByTestId('c-block').count() === 0 && await pg.getByTestId('b-pay').isEnabled(), `${W}: dòng cam không chặn THANH TOÁN`);

    s = 'in soạn → đỏ lên đầu';
    await pg.click('[data-testid=b-print]'); await w(200); await pg.click('[data-testid=b-pick]'); await pg.waitForSelector('#pk-ok'); await pg.click('#pk-ok'); await w(1200); await esc(); await cart();
    ok(await ks() === 'chk,cash' && /Chưa đối chiếu soạn/.test(await nk('chk').innerText()), `${W}: in soạn → "Chưa đối chiếu soạn" (đỏ) đứng trước dòng cam (${await ks()})`);
    ok(/còn 1 việc/.test(await pg.getByTestId('c-block').innerText()), `${W}: chân giỏ "Chưa thanh toán được · còn 1 việc ở dải Nhắc ↑"`);

    s = 'thêm 2 hàng chưa giá → 4 nhắc, gập';
    await add(N1.toUpperCase()); await add(N2.toUpperCase()); await cart();
    ok(await ks() === (ph ? 'chk,nop' : 'chk,nop,pick') && new RegExp(`\\+ ${ph ? 2 : 1} nhắc khác`).test(await pg.getByTestId('nhac-more').innerText()), `${W}: 4 nhắc → hiện ${ph ? 2 : 3} (${await ks()}) + "+ ${ph ? 2 : 1} nhắc khác"`);
    await pg.getByTestId('nhac-more').click(); await w(200);
    ok(/2 dòng chưa có giá/.test(await nk('nop').innerText()) && /Đã đổi sau khi in soạn/.test(await nk('pick').innerText()), `${W}: "2 dòng chưa có giá" · "Đã đổi sau khi in soạn"`);
    ok(await ks() === 'chk,nop,pick,cash' && await pg.getByTestId('nhac-more').getAttribute('aria-expanded') === 'true', `${W}: bấm "+ 1 nhắc khác" → đủ 4 dòng, nút Thu gọn`);
    ok(!(await lay()), `${W}: dải Nhắc không tràn`); await shot('dai');
    const small = ph ? await pg.evaluate(() => [...document.querySelectorAll('[data-testid=nhac] button')].filter((e) => e.getBoundingClientRect().height < 43.5).length) : 0;
    ok(small === 0, `${W}: nút trong dải cao ≥ 44px trên điện thoại`);

    s = 'Tới dòng 1/2 → 2/2';
    const go = nk('nop').getByTestId('nhac-go');
    ok(/Tới dòng 1\/2/.test(await go.innerText()), `${W}: nút "Tới dòng 1/2"`);
    await go.click(); await w(400);
    const f1 = await lineOfFocus(), lab1 = await pg.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    ok(f1.includes(`Ốc chưa giá P21 ${W}`) && lab1 === 'Đơn giá', `${W}: bấm → con trỏ vào ô Đơn giá dòng Ốc chưa giá`);
    ok(/Tới dòng 2\/2/.test(await go.innerText()), `${W}: nút chuyển "Tới dòng 2/2"`);
    await go.click(); await w(400);
    ok((await lineOfFocus()).includes(`Vít chưa giá P21 ${W}`), `${W}: bấm lần nữa → dòng Vít chưa giá`);

    s = 'chân giỏ → nút đỏ đầu';
    await pg.getByTestId('c-block').click(); await w(400);
    ok(await pg.evaluate(() => document.activeElement?.closest('[data-nk]')?.getAttribute('data-nk')) === 'chk', `${W}: bấm "còn n việc ↑" → con trỏ vào nút "Đối chiếu soạn"`);

    s = 'gõ giá → nhắc mất';
    for (const nm of ['Ốc', 'Vít']) { const ln = pg.locator('[data-testid=line]', { hasText: `${nm} chưa giá P21 ${W}` }); const pi = ln.getByLabel('Đơn giá'); await pi.click(); await pi.fill('7000'); await kb.press('Enter'); await w(500); await esc(); await cart(); }
    ok(await pg.locator('[data-testid=line]').count() === 4, `${W}: còn đủ 4 dòng`);
    ok(!(await ks()).includes('nop') && (ph ? await pg.getByTestId('nhac-more').count() === 1 : await pg.getByTestId('nhac-more').count() === 0), `${W}: gõ giá 2 dòng → hết dòng "chưa có giá", còn 3 nhắc ${ph ? 'điện thoại vẫn có nút gập' : 'không gập'} (${await ks()})`);

    s = 'Ctrl+K';
    ok(await pg.evaluate(() => (window.__sposCmds?.() ?? []).some((c) => /Tới nhắc đầu tiên/.test(c[0]))), `${W}: Ctrl+K có lệnh "Tới nhắc đầu tiên trong giỏ"`);
  } catch (e) { ok(false, `${W} [${s}]: ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/pos21-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
await br.close();
console.log(fail ? `POS21 FAILS: ${fail}` : 'POS21 ALL PASS');
process.exit(fail ? 1 : 0);
