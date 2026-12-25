/* CM-1 trên MÁY CHỦ THẬT (hộp đã đổi thành danh sách chờ CM-2) ("đồng ý" 2026-11-22, wireframe cm-1.html), 1280 / 390 / 320. Hàng, số là ví dụ.
   Alt+Shift+M / nút Cần mua → hộp: hàng còn tồn 12, tối thiểu 20, đơn vị mua bó 30 → gợi ý 1 bó · lý do + ghi chú → Cần mua "POS · Chủ · Dự trữ / mùa"
   · thêm lại 10 cây → giữ số lớn hơn (30) · Cộng thêm 5 → 35 · Hoàn tác → 30 · tồn đếm lệch → chờ duyệt · từ menu dòng giỏ mở sẵn hàng · Cần mua chip "Thêm từ POS" · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van', base: 30000, ...o });
const need = async () => (await call('GET', 'purchase')).need;
const br = await chromium.launch(), errs = [];
for (const W of (process.env.CM_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, A = 'cma' + W + T, B = 'cmb' + W + T, NA = 'Ống cần mua ' + W + ' ' + T, NB = 'Keo cần mua ' + W + ' ' + T;
  await call('POST', 'catalog/products', P({ id: A, code: A.toUpperCase(), name: NA, min: 20, units: [{ n: 'cây', f: 1 }, { n: 'bó', f: 30 }], saleUnit: 'cây', buyUnit: 'bó' }));
  await call('POST', 'catalog/products', P({ id: B, code: B.toUpperCase(), name: NB, units: [{ n: 'lon', f: 1 }], saleUnit: 'lon', buyUnit: 'lon' }));
  await call('POST', 'inventory/adjust', { why: 'e2e cm1', lines: [{ pid: A, v: 12 }, { pid: B, v: 9 }] });
  const ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const pick = async (name) => { const q = pg.locator('#cm-q'); await q.click(); await q.fill(name); await w(500); await kb.press('Enter'); await w(700); };
  const row = async (pid) => (await need()).find((x) => x.pid === pid);
  const lay = () => pg.evaluate(() => { const bad = []; if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang'); for (const e of document.querySelectorAll('[data-modal] *')) { const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1) bad.push(e.tagName + ':' + (e.innerText || '').slice(0, 20)); } return bad.slice(0, 4); });
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'mở hộp';
    if (ph) { await pg.getByTestId('p-more').click(); await pg.getByTestId('p-cm').click(); } else { await pg.locator('body').click({ position: { x: 5, y: 300 } }).catch(() => {}); await pg.locator('#q').blur(); await kb.press('Alt+Shift+M'); }
    await pg.waitForSelector('#cm-q'); await w(300);
    ok(await pg.locator('[data-modal]').filter({ hasText: 'Thêm vào Cần mua' }).count() === 1, `${W}: ${ph ? 'nút Cần mua' : 'Alt+Shift+M'} mở hộp "Thêm vào Cần mua"`);
    s = 'chọn hàng còn tồn';
    const R = (n) => pg.locator('[data-testid=cm-row]').filter({ hasText: n }).first();
    const send = async () => { await pg.locator('#cm-nt').focus(); await kb.press('Control+Enter'); await w(1000); };
    await pick(NA);
    const info = await R(NA).getByTestId('cm-ref').innerText();
    ok(/tồn 12/.test(info) && /bán 30 ngày 0/.test(info) && /gợi ý 1 bó/.test(info), `${W}: tham khảo "${info.replace(/\n/g, ' ')}"`);
    ok(await R(NA).getByTestId('cm-n').inputValue() === '1', `${W}: gợi ý (tối thiểu 20 − 12 = 8 → làm tròn 1 bó 30), ô SL = 1`);
    await pg.locator('[data-why=du]').click(); await pg.fill('#cm-nt', 'mùa mưa'); await send();
    let r = await row(A);
    ok(r && r.qty === 30 && r.src === 'POS · Chủ · Dự trữ / mùa' && r.note === 'mùa mưa' && await pg.getByTestId('cm-done').locator('[data-testid=cm-undo]').count() === 1, `${W}: Ctrl+Enter gửi → Cần mua 30 cây, nguồn "${r?.src}", ghi chú`);
    ok(await pg.evaluate(() => document.activeElement?.id) === 'cm-q' && await pg.getByTestId('cm-row').count() === 0, `${W}: gửi xong danh sách trống, con trỏ về ô hàng`);
    s = 'đã có';
    await pick(NA);
    ok(/đã có 30 cây/.test(await R(NA).getByTestId('cm-ref').innerText()), `${W}: dòng hiện "đã có 30 cây"`);
    await R(NA).locator('[aria-label="Đơn vị mua"]').selectOption('cây'); await R(NA).getByTestId('cm-n').fill('10'); await pg.getByTestId('cm-add').click(); await w(1000);
    ok((await row(A)).qty === 30, `${W}: thêm 10 cây khi đã có 30 → giữ số lớn hơn 30`);
    await pick(NA); await R(NA).locator('[aria-label="Đơn vị mua"]').selectOption('cây'); await R(NA).getByTestId('cm-n').fill('5'); await R(NA).getByTestId('cm-plus').check(); await send();
    ok((await row(A)).qty === 35, `${W}: tích Cộng thêm → 35`);
    await pg.getByTestId('cm-undo').first().click(); await w(900);
    ok((await row(A)).qty === 30, `${W}: Hoàn tác → 30`);
    s = 'tồn đếm';
    await pick(NB); await R(NB).getByTestId('cm-n').fill('24'); await R(NB).getByTestId('cm-c').fill('3'); await R(NB).getByTestId('cm-why').selectOption('hoi'); await send();
    r = await row(B);
    const cnt = (await call('GET', 'purchase')).counts.filter((c) => c.pid === B);
    ok(r && r.qty === 24 && r.asks === 1 && cnt.length === 1 && cnt[0].cnt === 3 && cnt[0].st === 'cho', `${W}: tồn đếm 3 (máy 9) → chờ duyệt; Cần mua 24, khách hỏi 1`);
    const L = await lay(); ok(!L.length, `${W}: hộp không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/cm1-${W}.png` }).catch(() => {});
    await esc();
    s = 'menu dòng giỏ';
    await pg.fill('#q', NB); await w(600); await kb.press('Enter'); await w(600);
    if (await pg.getByLabel('Xem giỏ').first().isVisible().catch(() => false)) { await pg.getByLabel('Xem giỏ').first().click(); await w(500); }
    const ln = pg.locator('[data-testid=line]').filter({ hasText: NB }).first();
    await ln.click({ position: { x: 40, y: 8 } }); await ln.getByRole('button', { name: /Thao tác dòng/ }).click(); await w(300);
    await pg.getByRole('menuitem', { name: /Thêm vào Cần mua/ }).click(); await w(900);
    ok(await pg.getByTestId('cm-row').count() === 1 && /đã có 24 lon/.test(await pg.getByTestId('cm-ref').first().innerText().catch(() => '')), `${W}: menu dòng giỏ → hộp có sẵn dòng hàng, đã có 24 lon`);
    await pg.getByTestId('cm-clear').click(); await w(200);
    await esc();
    if (!ph) {
      s = 'trang Cần mua';
      await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await pg.waitForSelector('[role=tablist]'); await w(800); await esc(); await pg.getByRole('tab', { name: /Cần mua/ }).first().click(); await w(600);
      await pg.getByTestId('nf-src').click(); await w(200); /* MH-13: nguồn trong menu Nguồn ▾ */
      const chip = pg.getByRole('menuitemradio', { name: /^Thêm từ POS/ });
      ok(await chip.count() === 1 && +((await chip.innerText()).match(/\d+$/)?.[0] ?? 0) >= 2, `${W}: Cần mua có chip "${await chip.innerText().catch(() => '')}"`);
      await pg.evaluate(() => { location.hash = '#/'; }); await w(800);
    }
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/cm1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `CM1: ${fail} FAIL` : 'CM1: tất cả PASS');
process.exit(fail ? 1 : 0);
