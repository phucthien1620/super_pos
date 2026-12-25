/* CM-2 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-22, wireframe cm-2.html), 1280 / 390 / 320. Hàng, số là ví dụ.
   Danh sách chờ: thêm 2 món, quét lại món đã có → không thêm dòng, nhảy tới ô SL · lý do chung + lý do riêng ("riêng") · đóng hộp → mở lại còn nháp
   · Lấy hàng trong giỏ (bỏ món đã có) · gửi khi thiếu SL → chặn, không ghi gì · gửi cả lượt → 3 món trong Cần mua đúng lý do · Hoàn tác cả lượt · nháp xoá · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van', base: 30000, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...o });
const need = async () => (await call('GET', 'purchase')).need;
const br = await chromium.launch(), errs = [];
for (const W of (process.env.CM_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, id = (c) => 'cm2' + c + W + T, N = (c) => `Lô cần mua ${c} ${W} ${T}`;
  for (const c of ['a', 'b', 'c']) await call('POST', 'catalog/products', P({ id: id(c), code: id(c).toUpperCase(), name: N(c), ...(c === 'c' ? {} : { min: 10 }) }));
  await call('POST', 'inventory/adjust', { why: 'e2e cm2', lines: ['a', 'b', 'c'].map((c) => ({ pid: id(c), v: 50 })) });
  await call('POST', 'inventory/adjust', { why: 'e2e cm2', lines: [{ pid: id('a'), v: 4 }, { pid: id('b'), v: 2 }] });
  const ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const pick = async (name) => { const q = pg.locator('#cm-q'); await q.click(); await q.fill(name); await w(500); await kb.press('Enter'); await w(600); };
  const R = (c) => pg.locator('[data-testid=cm-row]').filter({ hasText: N(c) }).first();
  const rows = () => pg.getByTestId('cm-row').count();
  const openCm = async () => { if (ph) { await pg.getByTestId('p-more').click(); await pg.getByTestId('p-cm').click(); } else { await pg.locator('#q').blur(); await kb.press('Alt+Shift+M'); } await pg.waitForSelector('#cm-q'); await w(500); };
  const lay = () => pg.evaluate(() => { const bad = []; if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang'); for (const e of document.querySelectorAll('[data-modal] *')) { const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1) bad.push(e.tagName + ':' + (e.innerText || '').slice(0, 20)); } return bad.slice(0, 4); });
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    await pg.evaluate(() => localStorage.removeItem('spos.cm2.draft'));
    s = 'giỏ';
    for (const c of ['a', 'c']) { await pg.fill('#q', N(c)); await w(600); await kb.press('Enter'); await w(600); }
    s = 'danh sách chờ';
    await openCm();
    await pick(N('a')); await pick(N('b'));
    ok(await rows() === 2 && (await need()).every((x) => !x.pid.startsWith('cm2')), `${W}: 2 món vào danh sách chờ, chưa gửi`);
    ok(/gợi ý 6 cái/.test(await R('a').getByTestId('cm-ref').innerText()) && await R('a').getByTestId('cm-n').inputValue() === '6', `${W}: gợi ý tối thiểu 10 − tồn 4 = 6`);
    await pick(N('a'));
    ok(await rows() === 2 && await pg.evaluate(() => document.activeElement?.getAttribute('data-testid')) === 'cm-n'
      && await R('a').getByTestId('cm-n').evaluate((e) => e === document.activeElement), `${W}: chọn lại món đã có → không thêm dòng, con trỏ ở ô SL dòng đó`);
    await pg.locator('[data-why=ct]').click(); await R('b').getByTestId('cm-why').selectOption('hoi'); await w(200);
    ok(await R('b').getByTestId('cm-own').count() === 1 && await R('a').getByTestId('cm-own').count() === 0 && await R('a').getByTestId('cm-why').inputValue() === 'ct', `${W}: lý do chung "Cho công trình", dòng b sửa riêng có nhãn "riêng"`);
    s = 'nháp';
    await esc(); await openCm();
    ok(await rows() === 2 && /nháp · 2 món/.test(await pg.getByTestId('cm-cnt').innerText()) && await R('b').getByTestId('cm-why').inputValue() === 'hoi', `${W}: đóng hộp, mở lại còn nháp 2 món, giữ lý do riêng`);
    s = 'lấy từ giỏ';
    ok(/\(1\)/.test(await pg.getByTestId('cm-cart').innerText()), `${W}: "${await pg.getByTestId('cm-cart').innerText()}" (giỏ a, c; a đã có)`);
    await pg.getByTestId('cm-cart').click(); await w(800);
    ok(await rows() === 3 && await R('c').getByTestId('cm-n').inputValue() === '', `${W}: lấy c từ giỏ, chưa đủ dữ liệu gợi ý → ô SL trống`);
    s = 'thiếu SL';
    await pg.getByTestId('cm-add').click(); await w(900);
    ok(await rows() === 3 && (await need()).every((x) => !x.pid.startsWith('cm2' )) && await R('c').getByTestId('cm-n').evaluate((e) => e === document.activeElement), `${W}: thiếu SL → không gửi, con trỏ vào ô SL thiếu`);
    await R('c').getByTestId('cm-n').fill('7'); await R('c').getByRole('button', { name: N('c'), exact: true }).click(); await R('c').getByTestId('cm-rnote').fill('lấy loại dày');
    const L = await lay(); ok(!L.length, `${W}: hộp không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/cm2-${W}.png` }).catch(() => {});
    s = 'gửi';
    await R('c').getByTestId('cm-rnote').focus(); await kb.press('Control+Enter'); await w(1200);
    const nd = await need(), g = (c) => nd.find((x) => x.pid === id(c));
    ok(g('a')?.qty === 6 && /Cho công trình/.test(g('a').src) && /Khách hỏi/.test(g('b')?.src) && g('b').qty === 8 && g('c')?.qty === 7 && g('c').note === 'lấy loại dày',
      `${W}: gửi cả lượt → a 6 (công trình), b 8 (khách hỏi), c 7 + ghi chú riêng`);
    ok(await rows() === 0 && await pg.getByTestId('cm-done').first().locator('[data-testid=cm-undo]').count() === 3 && await pg.evaluate(() => localStorage.getItem('spos.cm2.draft')) === null, `${W}: danh sách trống, "Vừa thêm (3)", nháp xoá`);
    s = 'hoàn tác cả lượt';
    await pg.getByTestId('cm-undoall').first().click(); await w(1000);
    ok((await need()).every((x) => !x.pid.startsWith('cm2' + 'a' + W) && !x.pid.startsWith('cm2b' + W) && !x.pid.startsWith('cm2c' + W)) && await pg.getByTestId('cm-done').count() === 0, `${W}: Hoàn tác cả lượt → 3 món khỏi Cần mua`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/cm2-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `CM2: ${fail} FAIL` : 'CM2: tất cả PASS');
process.exit(fail ? 1 : 0);
