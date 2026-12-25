/* PH-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-22, wireframe ph-1.html), 1280 / 390 / 320. Hàng, giá là ví dụ.
   C giỏ mẫu (xăng 3 xị · bột 300 g · dầu 1 xị × 2 phần): nhân 3 → "2 lít 1 xị", 900 g, 6 phần · nhân 3,5 → "2 lít 3 xị" + nút "lấy 2 lít 2 xị", "1 kg 50 g", 7 phần
   · D cách tính "2,75 lít × 40.000/lít" · sửa lượng bột "1kg" + ↺ · sửa giá dầu 9.000/phần · đổi số phần → lượng về gợi ý, giá giữ
   · A giỏ: dầu "1 xị × 6 phần · đong riêng", ô Số phần, ＋ → 7 phần · gõ "2 xị" → gộp 1 phần · B bill "1 xị × 7 phần × 9.000", "2 lít 1 xị (2,25 lít × 40.000)" · phiếu soạn "đong riêng từng phần" */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van', ...o });
const X = 'hx' + T, B = 'hb' + T, D = 'hd' + T;
const SM = [{ at: 0.25, pct: 0 }, { at: 0.5, pct: 0 }];
await call('POST', 'catalog/products', P({ id: X, code: X.toUpperCase(), name: 'Xăng PH ' + T, base: 40000, units: [{ n: 'lít', f: 1 }], saleUnit: 'lít', buyUnit: 'lít', small: SM }));
await call('POST', 'catalog/products', P({ id: B, code: B.toUpperCase(), name: 'Bột PH ' + T, base: 80000, units: [{ n: 'kg', f: 1 }], saleUnit: 'kg', buyUnit: 'kg', small: [{ at: 0.1, pct: 0 }] }));
await call('POST', 'catalog/products', P({ id: D, code: D.toUpperCase(), name: 'Dầu lau PH ' + T, base: 40000, units: [{ n: 'lít', f: 1 }], saleUnit: 'lít', buyUnit: 'lít', small: SM }));
await call('POST', 'inventory/adjust', { why: 'e2e ph1', lines: [X, B, D].map((pid) => ({ pid, v: 200 })) });
const TID = 'ph1-' + T, NM = 'Mẫu PH ' + T;
await call('PUT', 'pos/tpls/' + TID, { id: TID, name: NM, note: '', scope: 'chung', by: 'Chủ', used: 0, lines: [
  { pid: X, vid: null, unit: 'lít', qty: 0.75, as: '3 xị' }, { pid: B, vid: null, unit: 'kg', qty: 0.3, as: '300 g' }, { pid: D, vid: null, unit: 'lít', qty: 0.5, as: '1 xị × 2 phần' }] });
const br = await chromium.launch(), errs = [], seen = new Set();
for (const W of (process.env.PH_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500;
  const ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const row = (i) => pg.locator('[data-testid=t-row]').nth(i);
  const q = async () => pg.locator('[data-testid=t-prev] [data-testid=t-q]').evaluateAll((l) => l.map((x) => x.value));
  const mul = async (v) => { const f = pg.getByLabel('Nhân số lần'); await f.fill(v); await f.press('Tab'); await w(300); };
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const lines = () => pg.locator('[data-testid=line]');
  const ln = (name) => lines().filter({ hasText: name }).first();
  const lay = () => pg.evaluate(() => { const bad = []; if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang ' + document.documentElement.scrollWidth); for (const e of document.querySelectorAll('[data-modal] *, [data-testid=line] *')) { const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1) bad.push(e.tagName + ':' + (e.innerText || '').slice(0, 20)); } return bad.slice(0, 4); });
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'giỏ mẫu nhân 3';
    if (await pg.getByRole('button', { name: 'Giỏ mẫu' }).first().isVisible().catch(() => false)) await pg.getByRole('button', { name: 'Giỏ mẫu' }).first().click(); else { await pg.getByTestId('p-more').click(); await pg.getByTestId('p-tpl').click(); } await pg.waitForSelector('[data-testid=t-list] button');
    await pg.locator('[data-testid=t-list] button', { hasText: NM }).click(); await w(300);
    await mul('3');
    ok((await q()).join('|') === '2 lít 1 xị|900 g|1 xị × 6 phần' && !(await row(0).getByTestId('t-rd').count()), `${W}: nhân 3 → ${(await q()).join(' | ')}`);
    s = 'nhân 3,5';
    await mul('3,5');
    ok((await q()).join('|') === '2 lít 3 xị|1 kg 50 g|1 xị × 7 phần', `${W}: nhân 3,5 → ${(await q()).join(' | ')}`);
    ok(/làm tròn từ 10,5 xị · lấy 2 lít 2 xị/.test(await row(0).getByTestId('t-rd').innerText().catch(() => '')), `${W}: nút "${await row(0).getByTestId('t-rd').innerText().catch(() => '')}"`);
    ok(/2,75 lít × 40\.000\/lít/.test(await row(0).getByTestId('t-how').innerText()) && /7 phần × 10\.000\/phần/.test(await row(2).getByTestId('t-how').innerText()), `${W}: cách tính "${await row(0).getByTestId('t-how').innerText()}" · "${await row(2).getByTestId('t-how').innerText()}"`);
    s = 'sửa lượng / giá';
    const bq = row(1).getByTestId('t-q'); await bq.fill('1kg'); await bq.press('Enter'); await w(300);
    ok(await row(1).getByTestId('t-qed').count() === 1 && /1 kg × 80\.000\/kg/.test(await row(1).getByTestId('t-how').innerText()) && await row(1).getByTestId('t-tot').innerText() === '80.000' && await row(1).getByTestId('t-q0').count() === 1, `${W}: bột gõ "1kg" → đã sửa lượng, 80.000, có ↺`);
    const dp = row(2).getByTestId('t-p'); await dp.fill('9000'); await dp.press('Enter'); await w(300);
    ok(await row(2).getByTestId('t-ped').count() === 1 && await row(2).getByTestId('t-tot').innerText() === '63.000' && /7 phần × 9\.000\/phần/.test(await row(2).getByTestId('t-how').innerText()), `${W}: dầu giá 9.000/phần → 63.000`);
    const L1 = await lay(); ok(!L1.length, `${W}: hộp giỏ mẫu không tràn ${L1.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ph1-tpl-${W}.png` }).catch(() => {});
    await row(1).getByTestId('t-q0').click(); await w(200);
    ok((await q())[1] === '1 kg 50 g' && !(await row(1).getByTestId('t-qed').count()), `${W}: ↺ → bột về gợi ý 1 kg 50 g`);
    await bq.fill('1kg'); await bq.press('Enter'); await w(200);
    await mul('3');
    ok(/đặt lại lượng 1 dòng/.test(await toast()) && (await q())[1] === '900 g' && await row(2).getByTestId('t-ped').count() === 1 && await row(2).getByTestId('t-tot').innerText() === '54.000', `${W}: đổi số phần → lượng bột về 900 g, giá dầu 9.000 giữ (6 × 9.000 = 54.000)`);
    s = 'thêm vào giỏ';
    await pg.getByTestId('t-add').click(); await w(800);
    if (await pg.getByLabel('Xem giỏ').first().isVisible().catch(() => false)) { await pg.getByLabel('Xem giỏ').first().click(); await w(500); }
    const dl = ln('Dầu lau PH');
    ok(await dl.getByLabel('Số phần').inputValue() === '6' && /1 xị × 6 phần · đong riêng/.test(await dl.innerText()) && await dl.getByTestId('ln-tot').inputValue() === '54.000', `${W}: giỏ dầu: Số phần 6, "1 xị × 6 phần · đong riêng", 54.000 (giá sửa mang vào)`);
    ok(/cho 2 lít 1 xị/.test(await ln('Xăng PH').getByTestId('ln-per').innerText()), `${W}: giỏ xăng "cho 2 lít 1 xị"`);
    await dl.getByLabel('Tăng').click(); await w(300);
    ok(await dl.getByLabel('Số phần').inputValue() === '7' && await dl.getByTestId('ln-tot').inputValue() === '63.000', `${W}: ＋ → 7 phần, 63.000`);
    const xb = ln('Xăng PH').getByLabel('Số phần'); await xb.fill('2 xị'); await xb.press('Enter'); await w(300);
    ok(await ln('Xăng PH').getByLabel('Số phần').inputValue() === '1' && /cho 2 xị/.test(await ln('Xăng PH').getByTestId('ln-per').innerText()), `${W}: gõ "2 xị" → gộp 1 phần "cho 2 xị"`);
    await xb.fill('2 lít 1 xị'); await xb.press('Enter'); await w(300);
    ok(/cho 2 lít 1 xị/.test(await ln('Xăng PH').getByTestId('ln-per').innerText()) && await ln('Xăng PH').getByTestId('ln-tot').inputValue() === '90.000', `${W}: gõ "2 lít 1 xị" → 90.000`);
    const L2 = await lay(); ok(!L2.length, `${W}: giỏ không tràn ${L2.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ph1-cart-${W}.png` }).catch(() => {});
    if (!ph) {
      s = 'phiếu soạn';
      await pg.getByTestId('b-print').click(); await w(200); await pg.getByTestId('b-pick').click(); await w(600); /* PSX-1: In ▾ */
      const pk = await pg.locator('[data-modal]').innerText();
      ok(/1 xị × 7 phần/.test(pk) && /đong riêng từng phần/.test(pk) && /2 lít 1 xị/.test(pk), `${W}: phiếu soạn "1 xị × 7 phần" + "đong riêng từng phần" + "2 lít 1 xị"`);
      await esc();
    }
    s = 'thu tiền';
    if (await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).first().click(); await w(); }
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w();
    const rc = await pg.getByTestId('receipt').innerText();
    ok(/1 xị × 7 phần × 9\.000/.test(rc) && /2 lít 1 xị \(2,25 lít × 40\.000\)/.test(rc), `${W}: bill "1 xị × 7 phần × 9.000" + "2 lít 1 xị (2,25 lít × 40.000)"`);
    const inv = (await call('GET', 'sales/invoices')).invoices.find((x) => !seen.has(x.no) && x.lines.some((l) => l.pid === D)); seen.add(inv?.no);
    const il = inv?.lines.find((l) => l.pid === D);
    ok(il && +il.qty === 1.75 && +il.total === 63000, `${W}: máy chủ lưu dầu 1,75 lít (kho trừ tổng lượng), 63.000`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ph1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await call('DELETE', 'pos/tpls/' + TID).catch(() => {});
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `PH1: ${fail} FAIL` : 'PH1: tất cả PASS');
process.exit(fail ? 1 : 0);
