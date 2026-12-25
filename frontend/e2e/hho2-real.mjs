/* HHO-2 ("duyệt và code thẳng" 2026-12-18) trên MÁY CHỦ THẬT · 1280 / 390 / 320:
   A thanh chọn nhiều 1 hàng, đủ việc trong menu, ↑↓, Alt+G · B hộp co theo nội dung, nói còn thiếu gì, Ctrl+Enter, hộp hỏi của app, tạo bộ KM từ chỗ gắn
   C ô Nhóm hàng thẳng ô Mã SP, bảng giá (máy tính nút › · điện thoại thẻ), điện thoại không chữ phím tắt · D Nhóm hàng vừa màn + Chi tiết, Thương hiệu có nút + */
import { chromium } from 'playwright';
import { asUser, BASE, selAct } from './seed.mjs';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), prod = async (id) => (await call('GET', 'catalog/products?ids=' + id))[0];
const until = async (f, t = 12000) => { const e = Date.now() + t; for (;;) { const v = await f(); if (v || Date.now() > e) return v; await new Promise((r) => setTimeout(r, 150)); } };
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 800 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 350) => pg.waitForTimeout(t), id = (x) => pg.getByTestId(x); pg.setDefaultTimeout(12000);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); let nat = 0; pg.on('dialog', (d) => { nat++; void d.accept(); });
  const shot = (n) => process.env.SHOT && pg.screenshot({ path: `${process.env.SHOT}/hho2-${W}-${n}.png` });
  const over = () => pg.evaluate(() => { const m = [...document.querySelectorAll('[data-modal]')].pop() ?? document.body, b = []; if (document.documentElement.scrollWidth > innerWidth + 1) b.push('trang'); for (const e of m.querySelectorAll('button,label,input')) { const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1 && !e.closest('.overflow-x-auto,.ttw,[class*=overflow-x]')) b.push((e.innerText || e.id).slice(0, 25)); } return b.join(' | '); });
  const esc = async () => { for (let i = 0; i < 4 && await pg.locator('[data-modal],[data-drop]').count(); i++) { await kb.press('Escape'); await w(200); } };
  const mh = () => pg.evaluate(() => { const m = [...document.querySelectorAll('[data-modal]')].pop().getBoundingClientRect(); return Math.round(m.height); });
  const list = async () => { await pg.goto(BASE + '#/hang-hoa'); await pg.reload(); await pg.waitForSelector('#sp-t tbody tr[data-id], #sp-l [data-id]'); await w(500); };
  const pick = async (xs) => { if (ph) { await pg.click('#b-pick'); for (const x of xs) await pg.locator(`#sp-l [data-id="${x}"]`).click(); } else for (const x of xs) await pg.locator(`#sp-t tr[data-id="${x}"] input[type=checkbox]`).first().check(); await w(); };
  let st = 'mở';
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('#sp-t tbody tr[data-id], #sp-l [data-id]'); await w(800);
    st = 'A'; await pick(['keo', 'bang']);
    const bar = await id('selbar').evaluate((e) => ({ h: e.offsetHeight, rows: new Set([...e.querySelectorAll('button,b')].filter((x) => x.getClientRects().length).map((x) => { const r = x.getBoundingClientRect(); return Math.round((r.top + r.bottom) / 2 / 12); })).size, n: [...e.querySelectorAll('button')].filter((x) => x.getClientRects().length).length }));
    ok(bar.rows === 1 && bar.h <= (ph ? 62 : 46), `${W}: A thanh chọn 1 hàng (${bar.n} nút, cao ${bar.h}px)`); ok(!(await over()), `${W}: A không tràn ${await over()}`); await shot('bar');
    const all = new Set(); for (const m of ph ? ['sel-act'] : ['selm-gia', 'selm-kho', 'selm-pl', 'selm-kh']) { await id(m).click(); await w(150); (await pg.locator('[data-drop] [role=menuitem]').evaluateAll((l) => l.map((e) => e.id))).forEach((x) => all.add(x));
      const fit = await pg.locator('[data-drop]').evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1; }); ok(fit, `${W}: A menu ${m} nằm trọn trong màn`); await shot(m); await kb.press('Escape'); await w(100); }
    const need = ['sel-gp', 'sel-ok', 'sel-km', 'sel-cm', 'sel-kk', 'sel-ke', 'sel-min', 'sel-mv', 'sel-gop', 'sel-ut', 'sel-war', 'sel-only', 'sel-cmp', 'sel-xl', 'sel-ngung', 'sel-luu'], mis = need.filter((x) => !all.has(x));
    ok(!mis.length, `${W}: A đủ ${need.length} việc trong menu ${mis}`);
    if (!ph) { await id('selm-kho').focus(); await kb.press('Enter'); await w(150); await kb.press('ArrowDown'); const a = await pg.evaluate(() => document.activeElement.id); await kb.press('ArrowDown'); const b = await pg.evaluate(() => document.activeElement.id); ok(a === 'sel-kk' && b === 'sel-ke', `${W}: A ↓ đi từng mục (${a} → ${b})`); await kb.press('Escape');
      ok(await pg.evaluate(() => document.activeElement.dataset.testid) === 'selm-kho', `${W}: A Esc trả con trỏ về nút menu`); await kb.press('Alt+g'); await w(); ok(/Gộp hàng/.test(await pg.locator('[data-modal]').innerText()), `${W}: A Alt+G vẫn mở Gộp hàng`); await esc(); }
    st = 'B'; await selAct(pg, 'sel-min'); await w();
    ok(await mh() < 360 && /Gõ mức tối thiểu/.test(await id('m-need').innerText()) && await pg.locator('#mn-go').isDisabled(), `${W}: B Tồn tối thiểu co theo nội dung (${await mh()}px), nói còn thiếu gì`); await shot('min');
    ok(/Ctrl\+Enter/.test(await pg.locator('#mn-go').innerText()) === !ph, `${W}: B chữ Ctrl+Enter chỉ ở máy tính`); ok(!(await over()), `${W}: B hộp không tràn ${await over()}`);
    const mv = String(3 + (W % 7)); await pg.fill('#mn-v', mv); await kb.press('Control+Enter'); ok(await until(async () => (await prod('keo')).min === +mv && (await prod('bang')).min === +mv), `${W}: B Ctrl+Enter → máy chủ lưu tối thiểu ${mv} cho cả 2 hàng`);
    if (await pg.locator('[data-modal]').count()) ok(false, `${W}: B hộp phải đóng`);
    await selAct(pg, 'sel-mv'); await w(); ok(/Chọn nhóm đích/.test(await id('m-need').innerText()) && /CHUYỂN 2 HÀNG/.test(await pg.locator('[data-foot]').innerText()), `${W}: B Chuyển nhóm: nút ghi số hàng + lời nhắc`); await shot('mv'); await esc();
    const ok0 = (await prod('keo')).okAt; await selAct(pg, 'sel-ok'); await w(); ok(await id('sure-y').isVisible() && await pg.evaluate(() => document.activeElement?.dataset.testid) === 'sure-y' && !(await over()), `${W}: B hỏi lại bằng hộp của app, con trỏ ở nút chính`); await shot('sure');
    await kb.press('Escape'); await w(500); ok(!(await id('sure-y').count()) && (await prod('keo')).okAt === ok0 && await id('sel-n').isVisible(), `${W}: B Esc = không làm gì, vẫn giữ hàng đã chọn`);
    await selAct(pg, 'sel-km'); await w(); await id('kms-new').click(); await w(); ok(/Bộ KM mới/.test(await pg.locator('[data-modal]').last().innerText()) && /2/.test(await pg.locator('[data-ksec="2"]').innerText()), `${W}: B Gắn bộ KM → Tạo bộ KM có sẵn 2 hàng`); ok(!(await over()), `${W}: B bộ KM không tràn ${await over()}`); await esc();
    st = 'E'; await list(); if (ph) { /* dòng nhớ lại vẫn phải đổi theo dữ liệu + theo tick */
      await pick(['keo']); const ck = () => pg.locator('#sp-l [data-id="keo"]').getAttribute('aria-pressed'), a = await ck(); await pg.locator('#sp-l [data-id="keo"]').click(); await w(150); ok(a === 'true' && await ck() === 'false', `${W}: E tick / bỏ tick dòng`);
      await pg.locator('#sp-l [data-id="keo"]').click(); await selAct(pg, 'sel-price'); await pg.fill('#bk-val', '10'); await kb.press('Control+Enter'); const p1 = await until(async () => { const x = (await prod('keo')).base; return x !== 24000 && x; });
      ok(p1 && await until(async () => (await pg.locator('#sp-l [data-id="keo"]').innerText()).includes(p1.toLocaleString('vi-VN')), 3000), `${W}: E đổi giá → dòng hiện giá mới ngay (${p1})`); await id('toast-act').click(); ok(await until(async () => /24\.000/.test(await pg.locator('#sp-l [data-id="keo"]').innerText()), 4000), `${W}: E Hoàn tác → dòng về 24.000`); await until(async () => (await prod('keo')).base === 24000); }
    st = 'C'; await pg.goto(BASE + '#/hang-hoa?ed=keo'); await pg.reload(); await pg.waitForSelector('#e-save'); await w(700);
    if (!ph) { const t = await pg.evaluate(() => ['e-cat', 'e-code'].map((x) => Math.round(document.getElementById(x).getBoundingClientRect().top))); ok(Math.abs(t[0] - t[1]) <= 1, `${W}: C ô Nhóm hàng thẳng ô Mã SP (${t})`); }
    const pt = pg.locator('table.pmc').first(); await pt.scrollIntoViewIfNeeded(); await w();
    if (ph) { const o = await pt.evaluate((t) => ({ w: t.scrollWidth <= t.parentElement.clientWidth + 1, c: getComputedStyle(t.querySelector('tbody tr')).display, r: [...t.querySelectorAll('input,button')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth).length })); ok(o.w && o.c === 'block' && !o.r, `${W}: C bảng giá thành thẻ, không cắt (${JSON.stringify(o)})`);
      const tx = await id('ed').innerText(); ok(!/Ctrl\+|Alt\+|· Esc/.test(tx), `${W}: C hồ sơ không còn chữ phím tắt (${tx.match(/.{0,20}(Ctrl\+|Alt\+|· Esc).{0,10}/)?.[0] ?? ''})`); }
    else { const m = await pt.evaluate((t) => t.parentElement.scrollWidth - t.parentElement.clientWidth); ok((m > 4) === !!(await id('pt-more').count()), `${W}: C bảng giá thừa ${m}px ↔ nút › ${await id('pt-more').count()}`); if (m > 4) { await id('pt-more').first().click(); await w(600); ok(await pt.evaluate((t) => t.parentElement.scrollLeft) > 0, `${W}: C nút › cuộn bảng`); } }
    ok(!(await over()), `${W}: C hồ sơ không tràn ${await over()}`); await shot('gia');
    st = 'D'; await list(); const tab = async (k) => { if (ph) { await id('tab-ph').click(); await w(150); } else if (!(await id('dm-sub').count())) { await id('tab-dm').click(); await w(150); } await id('tab-' + k).click(); await w(500); };
    await tab('nhom');
    if (!ph) { const o = await pg.locator('.ttw').first().evaluate((e) => e.scrollWidth - e.clientWidth); ok(o <= 1, `${W}: D bảng Nhóm hàng vừa màn (thừa ${o}px)`); await shot('nhom'); await id('c-ct').first().click(); } else await id('cat-open').first().click();
    await w(); const ct = await id('cat-sheet').innerText(); ok(/Phí xe gửi NCC/.test(ct) && /Kích thước/.test(ct) && /Bộ mẫu/.test(ct) && !(await over()), `${W}: D Chi tiết nhóm đủ cột ít dùng ${await over()}`); await shot('ct'); await esc();
    await tab('th'); const add = pg.locator('header button[data-k=a]'); ok(await add.isVisible(), `${W}: D Thương hiệu có nút + Hàng mới`); await add.click(); await w(800); ok(await pg.locator('#e-save').isVisible(), `${W}: D + mở hồ sơ hàng mới`);
    ok(!nat, `${W}: không còn hộp xám của trình duyệt (${nat})`);
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n').slice(0, 3).join(' | ')}`); await shot('loi'); }
  await ctx.close();
}
await br.close(); ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `hho2-real: ${fail} FAIL` : 'hho2-real: ALL PASS'); process.exit(fail ? 1 : 0);
