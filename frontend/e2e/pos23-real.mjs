/* POS-23 trên MÁY CHỦ THẬT ("duyệt POS-23 code thẳng" 2026-12-21), 1280 / 390 / 320: sửa giá bán ngay trong hộp chọn loại ở POS.
   Ô Giá gõ được (F2 / → từ ô SL) · bằng niêm yết = bỏ giá sửa · dưới giá sàn → PIN · loại chưa có SL gõ giá → SL mặc định · viền vàng + "niêm yết …" + ↺ ·
   Esc bỏ chữ vừa gõ · Ctrl+Enter ngay từ ô Giá · mở lại hộp còn giá · đổi đơn vị → về niêm yết · thanh toán: máy chủ nhận đúng giá + mã duyệt. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, id = 'p23' + T, nm = `Ống thử giá ${T}`;
await call('POST', 'catalog/products', { id, code: 'P23' + T, name: nm, alias: '', spec: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '',
  st: 'ban', cat: 'dn-ong', base: 0, units: [{ n: 'cây', f: 1 }, { n: 'bó', f: 10 }], saleUnit: 'cây', buyUnit: 'cây',
  variants: { attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: ['21', '27'] }], price: { 21: 40000, 27: 52000 }, stock: { 21: 0, 27: 0 }, cost: { 21: 30000, 27: 36000 } } });
await call('POST', 'inventory/adjust', { why: 'e2e pos23', lines: [{ pid: id, vid: '21', v: 300 }, { pid: id, vid: '27', v: 300 }] });
const n = (s) => +String(s).replace(/\D/g, '');

const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const U = W === 390 ? 'Lan' : 'Chủ'; /* 390: nhân viên (hỏi PIN) · 1280 / 320: Chủ (hộp Duyệt, không PIN — RS-3) */
  const pin = async () => { await pg.waitForSelector('#pin-in, [data-testid=self-ok]'); if (await pg.getByTestId('self-ok').count()) { await pg.getByTestId('self-ok').click(); await w(700); return; } await pg.getByRole('radio', { name: 'Chủ' }).click().catch(() => {}); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(700); };
  const lay = () => pg.evaluate(() => {
    const bad = [], m = [...document.querySelectorAll('[data-modal]')].pop(), R = innerWidth;
    if (document.documentElement.scrollWidth > R + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of (m ?? document).querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right > R + 1 && !e.closest('[class*=overflow-x-auto],[class*=overflow-auto]')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
    return bad;
  });
  const open = async () => { await pg.locator(`[data-pid="${id}"] [data-testid=t-name]`).first().click(); await pg.waitForSelector('[data-testid=v-list] tr[data-vid], [data-testid=v-grid]'); if (!(await pg.getByTestId('v-list').count())) { await pg.getByTestId('v-view').click(); await pg.waitForSelector('[data-testid=v-list] tr[data-vid]'); } await w(); };
  const pv = (i) => pg.locator('#vp-' + i);
  const lineP = async () => { const r = {}; for (const l of await pg.getByTestId('line').all()) { const t = await l.innerText(); r[/Ø21/.test(t) ? '21' : /Ø27/.test(t) ? '27' : '?'] = n(await l.getByLabel('Đơn giá', { exact: false }).inputValue()); } return r; };
  const cart = async () => { if (ph && await pg.getByTestId('m-bar').count()) { await pg.getByTestId('m-bar').click(); await w(); } };
  const cartClose = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };

  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: U }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900);
  for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(200); }
  await pg.fill('#q', nm); await w(700);
  await open();
  /* mốc: bảng như trước POS-23 (ô Giá chỉ là chữ ~ bề ngang số) → POS-23 không được làm bảng rộng thêm quá 24px */
  const tw = () => pg.evaluate(() => document.querySelector('[data-testid=v-list]').getBoundingClientRect().width);
  await pg.addStyleTag({ content: '[id^=vp-]{width:52px!important;border:0!important}', }).then((h) => h.evaluate((e) => { e.id = 'p23-old'; }));
  const w0 = await tw(); await pg.evaluate(() => document.getElementById('p23-old')?.remove()); const w1 = await tw();
  console.log(`  ${W}: bề ngang bảng loại kiểu cũ ${Math.round(w0)} → có ô Giá ${Math.round(w1)} (khung ${await pg.evaluate(() => document.querySelector('[data-testid=v-list]').parentElement.clientWidth)})`);
  const i21 = await pg.locator('[data-testid=v-list] tr[data-vid="21"] input[id^=vp-]').getAttribute('id').then((x) => x.slice(3)), i27 = i21 === '0' ? '1' : '0';

  /* 1 · SL 3 rồi sang ô Giá: máy tính F2, điện thoại chạm */
  await pg.locator('#vr-' + i21).click(); await kb.type('3');
  if (ph) await pv(i21).click(); else await kb.press('F2');
  ok(await pg.evaluate((s) => document.activeElement?.id === s, 'vp-' + i21), `${W}: ${ph ? 'chạm' : 'F2 từ ô SL'} → con trỏ ở ô Giá cùng dòng`);
  await kb.type('38000'); await kb.press('Enter'); await w();
  ok(ph || await pg.evaluate((s) => document.activeElement?.id === s, 'vr-' + i21), `${W}: Enter ở ô Giá → về ô SL`);
  ok(n(await pv(i21).inputValue()) === 38000 && /niêm yết 40\.000/.test(await pg.locator('tr[data-vid="21"] [data-testid=v-list-price]').innerText()), `${W}: giá 38.000, dưới ô ghi "niêm yết 40.000"`);
  ok(/1 loại sửa giá/.test(await pg.getByTestId('v-npr').innerText()) && /114\.000/.test(await pg.getByTestId('v-sum').innerText()), `${W}: chân hộp "1 loại sửa giá", tổng 3 × 38.000 = 114.000`);
  ok(await pv(i21).evaluate((e) => getComputedStyle(e).borderColor) !== await pv(i27).evaluate((e) => getComputedStyle(e).borderColor), `${W}: ô đã sửa viền khác (vàng)`);

  /* 2 · Esc bỏ chữ đang gõ, hộp vẫn mở */
  await pv(i21).click(); await kb.type('1'); await kb.press('Escape'); await w();
  ok(n(await pv(i21).inputValue()) === 38000 && await pg.getByTestId('v-list').count() === 1, `${W}: Esc ở ô Giá → bỏ chữ vừa gõ, hộp vẫn mở`);

  /* 3 · ↺ về niêm yết, rồi gõ lại; gõ đúng niêm yết = bỏ giá sửa */
  await pg.locator('tr[data-vid="21"] [data-testid=v-pr-back]').click(); await w();
  ok(n(await pv(i21).inputValue()) === 40000 && !(await pg.locator('tr[data-vid="21"] [data-testid=v-list-price]').count()) && !(await pg.getByTestId('v-npr').count()), `${W}: ↺ → về 40.000, bỏ dòng "niêm yết"`);
  await pv(i21).fill('38000'); await kb.press('Enter'); await w();

  /* 4 · loại chưa có SL, giá dưới sàn (52.000 × 85% = 44.200) → PIN → chọn luôn SL 1 */
  await pv(i27).fill('30000'); await kb.press('Enter');
  const ask = await pg.waitForSelector(U === 'Lan' ? '#pin-in' : '[data-testid=self-ok]', { timeout: 4000 }).then(() => true, () => false);
  ok(ask && (U === 'Lan' || !(await pg.locator('#pin-in').count())), `${W}: gõ 30.000 < giá sàn → ${U === 'Lan' ? 'nhân viên: hỏi PIN' : 'Chủ: hộp Duyệt, không PIN'}`);
  await pin();
  ok(n(await pv(i27).inputValue()) === 30000 && (await pg.locator('#vr-' + i27).inputValue()) === '1', `${W}: duyệt → Ø27 giá 30.000, tự chọn SL 1`);

  /* 5 · thêm vào giỏ: máy tính Ctrl+Enter ngay ở ô Giá (vừa gõ 37.000) · điện thoại bấm nút */
  if (!ph) { await pv(i21).click(); await kb.type('37000'); await kb.press('Control+Enter'); }
  else { await pv(i21).fill('37000'); await kb.press('Enter'); await w(); await pg.locator('[data-modal] .btn.pri.xl').click(); }
  await pg.waitForSelector('[data-testid=v-list]', { state: 'detached' }); await w(500);
  await cart();
  const lp = await lineP();
  ok(lp['21'] === 37000 && lp['27'] === 30000, `${W}: giỏ nhận đúng giá: Ø21 37.000 · Ø27 30.000 ${JSON.stringify(lp)}`);
  ok(await pg.getByTestId('ln-apv').count() === 1, `${W}: dòng Ø27 có "✔ Duyệt từ 30.000" (mức đã duyệt đi theo dòng)`);
  await cartClose();

  /* 6 · mở lại hộp: còn giá · đổi đơn vị → về niêm yết · CẬP NHẬT GIỎ giữ Ø27 */
  await open();
  ok(n(await pv(i21).inputValue()) === 37000 && n(await pv(i27).inputValue()) === 30000, `${W}: mở lại hộp → ô Giá hiện đúng giá đã sửa`);
  await pg.locator('tr[data-vid="21"] select[aria-label^="Đơn vị"]').filter({ visible: true }).selectOption('bó'); await w();
  ok((await pv(i21).inputValue()) === '' && await pv(i21).getAttribute('placeholder') === 'gõ giá' && !(await pg.locator('tr[data-vid="21"] [data-testid=v-list-price]').count()), `${W}: đổi đơn vị sang bó (chưa có giá bó) → bỏ giá sửa, ô trống "gõ giá" như giỏ`);
  await pg.locator('tr[data-vid="21"] select[aria-label^="Đơn vị"]').filter({ visible: true }).selectOption('cây'); await w();
  await pv(i21).fill('36000'); await kb.press('Enter'); await w();
  const bad = await lay(), w2 = await tw();
  { const [sw, cw] = await pg.evaluate(() => { const b = document.querySelector('[data-testid=v-list]').parentElement; return [b.scrollWidth, b.clientWidth]; }); if (sw > cw + 1) bad.push(`bảng loại cuộn ngang ${sw}/${cw}`); }
  if (W === 320) ok(await pg.getByTestId('v-ton2').first().isVisible() && await pg.getByTestId('v-dv2').first().isVisible() && !(await pg.locator('[data-testid=v-list] th', { hasText: 'Tồn' }).isVisible()), `${W}: màn hẹp: Tồn dưới ô Giá, ĐV dưới ô SL`);
  if (W >= 390) ok(!(await pg.getByTestId('v-ton2').first().isVisible()) && await pg.locator('[data-testid=v-list] th', { hasText: 'Tồn' }).isVisible(), `${W}: cột Tồn, ĐV giữ như cũ`); if (w2 > Math.max(w0 + 24, await pg.evaluate(() => document.querySelector('[data-testid=v-list]').parentElement.clientWidth))) bad.push(`ô Giá làm bảng rộng thêm ${Math.round(w2 - w0)}px`);
  const lap = await pg.evaluate(() => { document.querySelector('[data-testid=v-list]').parentElement.scrollLeft = 0; const r = [...document.querySelectorAll('[data-testid=v-list] tr.vtr')].flatMap((tr) => { const c = [...tr.children].map((td) => td.getBoundingClientRect()); const p = tr.querySelector('[id^=vp-]')?.getBoundingClientRect(), l = tr.querySelector('[data-testid=v-list-price]')?.getBoundingClientRect(); return [p, l].filter(Boolean).filter((x) => c.some((y, i) => i !== [...tr.children].findIndex((td) => td.contains(tr.querySelector('[id^=vp-]'))) && x.left < y.right - 1 && x.right > y.left + 1)).map(() => tr.dataset.vid); }); return r; });
  if (lap.length) bad.push('ô Giá / dòng niêm yết đè cột bên cạnh: ' + lap.join(',')); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/p23-${W}.png` });
  ok(!bad.length, `${W}: không tràn ${bad.slice(0, 3).join(' | ')}`);
  const cut = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=v-list] input[id^=vp-]')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.value));
  const dv = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=v-list] select')].filter((e) => e.offsetWidth).map((e) => { const c = document.createElement('span'); c.style.cssText = `position:absolute;visibility:hidden;font:${getComputedStyle(e).font}`; c.textContent = e.selectedOptions[0]?.text ?? ''; document.body.append(c); const r = c.offsetWidth + 22 <= e.clientWidth ? '' : e.selectedOptions[0]?.text; c.remove(); return r; }).filter(Boolean));
  ok(!dv.length, `${W}: ô ĐV đủ chỗ cho tên đơn vị ${dv.join(',')}`);
  ok(!cut.length, `${W}: ô Giá đủ chỗ, không cắt chữ số ${cut.join(',')}`);
  if (ph) { const hs = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=v-list] input[id^=vp-], [data-testid=v-pr-back], [data-testid=v-list] input[id^=vr-], [data-testid=v-dv2] select')].map((e) => Math.round(e.getBoundingClientRect().height)).filter((h) => h > 0)); ok(hs.every((h) => h >= 44), `${W}: ô Giá, nút ↺, ô SL, ĐV (màn hẹp) cao ≥ 44px ${hs.join(',')}`); }
  await pg.locator('[data-modal] .btn.pri.xl').click(); await pg.waitForSelector('[data-testid=v-list]', { state: 'detached' }); await w(500);
  await cart();
  const lp2 = await lineP();
  ok(lp2['21'] === 36000 && lp2['27'] === 30000, `${W}: CẬP NHẬT GIỎ → Ø21 36.000, Ø27 giữ 30.000 ${JSON.stringify(lp2)}`);

  /* 7 · thanh toán: máy chủ nhận đúng giá (Ø27 dưới sàn có mã duyệt) */
  await cartClose(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
  await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]', { timeout: 10000 }).catch(async () => { console.log('  KẸT thanh toán: ' + (await pg.locator('[data-modal]').last().innerText()).replace(/\s+/g, ' ').slice(0, 400) + ' · toast: ' + (await pg.locator('[role=status], [data-testid=toast-err]').allInnerTexts()).join(' | ')); await pg.screenshot({ path: process.env.SHOT ? process.env.SHOT + '/p23-pay.png' : '/dev/null' }); }); await w(700);
  const hd = /HD\d{6}/.exec(await pg.locator('[data-modal]').last().innerText())?.[0];
  const h = hd && (await call('GET', 'sales/invoices?no=' + hd)).invoices[0], L = (v) => h?.lines.find((l) => l.pid === id && l.vid === v);
  ok(L('21')?.total === 108000 && L('27')?.total === 30000, `${W}: máy chủ lưu ${hd}: Ø21 3 × 36.000 = ${L('21')?.total} · Ø27 30.000 = ${L('27')?.total}`);
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'POS23: tất cả PASS');
process.exit(fail ? 1 : 0);
