/* LV Hàng gõ tay trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME LV-1" + "đồng ý" 2026-11-19, wireframes/lv-1.html):
   nhân viên: Alt+X / nút mở hộp (không thấy vốn) · ô tìm "tên SL*=giá" xem trước + Enter · cùng tên + giá gộp dòng · > 500.000đ cần PIN ·
   giỏ ghi "gõ tay" · bill tạm chỉ in tên gõ (không in nhãn) · Chủ: báo cáo Hàng gõ tay + Tạo thành hàng điền sẵn tên, giá. 1440 / 390 / 320. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
await call('GET', 'catalog'); /* tạo món hệ thống Hàng gõ tay nếu chưa có */
const br = await chromium.launch(), errs = [];
const login = async (pg, who) => {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).first().click(); await pg.keyboard.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(500);
};
for (const [W, H] of [[1440, 900], [390, 844], [320, 640]]) {
  const NM = `Dây rút LV${W}${T}`, KP = `kẹp LV${W}${T}`;
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const lines = () => pg.locator('[data-testid=line]');
  const cart = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const grid = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  const flat = async () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  try {
    await login(pg, 'Lan'); await pg.waitForSelector('[data-pid]');
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    /* hộp: Alt+X (máy tính) / nút (điện thoại) */
    if (ph) { await pg.getByTestId('p-more').click(); await pg.waitForTimeout(200); await pg.getByTestId('p-go').click(); } /* PSX-1: Hàng gõ tay trong Thêm ▾ */ else { await pg.locator('#q').focus(); await kb.press('Alt+X'); }
    await pg.waitForSelector('[data-testid=go]'); await w();
    ok(await pg.locator('#go-nm').evaluate((e) => e === document.activeElement), `${W}: hộp mở, con trỏ ở ô Tên`);
    ok(!await pg.getByTestId('go-cost').count(), `${W}: nhân viên không thấy vốn trong hộp`);
    ok(await flat(), `${W}: hộp không tràn ngang`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lv-${W}-hop.png` }).catch(() => {});
    await pg.fill('#go-nm', NM); await pg.locator('#go-pr').fill('2000'); await pg.locator('#go-q').fill('3'); await pg.locator('#go-q').press('Enter'); await w(500);
    ok(!await pg.locator('[data-testid=go]').count(), `${W}: Enter thêm, hộp đóng`);
    /* ô tìm "tên SL*=giá" → xem trước + Enter; lần hai cùng tên + giá → gộp */
    await pg.fill('#q', `${KP} 2*=1500`); await w(500);
    const pv = pg.getByTestId('go-pv');
    ok(await pv.isVisible() && /2 × 1\.500đ = 3\.000đ/.test(await pv.innerText()), `${W}: ô tìm xem trước "2 × 1.500đ = 3.000đ"`);
    await pg.press('#q', 'Enter'); await w(400);
    await pg.fill('#q', `${KP.toUpperCase()}=1500`); await w(300); await pg.press('#q', 'Enter'); await w(500);
    await cart();
    const a = lines().filter({ hasText: NM }), b = lines().filter({ hasText: KP });
    ok(await a.count() === 1 && /gõ tay/.test(await a.innerText()), `${W}: giỏ có dòng "${NM}" nhãn gõ tay`);
    ok(await b.count() === 1 && await b.locator('[aria-label="Số lượng"], input[aria-label*="SL"]').first().inputValue().catch(() => '') === '3', `${W}: cùng tên (khác hoa thường) + giá → gộp SL 3`);
    ok(await flat(), `${W}: giỏ không tràn ngang`);
    /* hàng gõ tay không có giá niêm yết: không ↺, menu ⋯ không có Về giá niêm yết / Lưu làm giá; phím Y không mất giá */
    await a.getByTestId('ln-name').click(); await w(200);
    ok(!await a.getByTestId('ln-back').count() && !await a.getByTestId('ln-ny').count() && !/niêm yết/.test(await a.innerText()), `${W}: dòng gõ tay không có ↺ về giá niêm yết`);
    if (!ph) { await pg.locator('#cart-lines').focus(); await kb.press('y'); await w(200); }
    ok((await a.getByLabel('Đơn giá').inputValue()).replace(/\D/g, '') === '2000', `${W}: giá gõ giữ nguyên 2.000`);
    await a.click({ button: 'right', position: { x: 5, y: 5 } }); await w(300);
    const mt = await a.getByTestId('ln-more').innerText().catch(() => '');
    ok(mt.length > 0 && !/niêm yết|Lưu làm giá/.test(mt), `${W}: menu dòng gõ tay không có Về giá niêm yết / Lưu làm giá`);
    await kb.press('Escape'); await w(200);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lv-${W}-gio.png` }).catch(() => {});
    await grid();
    /* > 500.000đ: nhân viên → hộp + xin PIN */
    await pg.fill('#q', `Máy bơm LV${W}=600000`); await w(300); await pg.press('#q', 'Enter'); await w(500);
    ok(await pg.locator('[data-testid=go]').count() === 1, `${W}: trên 500.000đ không thêm thẳng, mở hộp`);
    await pg.locator('#go-ok').click(); await w(500);
    ok(/cần Chủ \/ Người nhà duyệt/.test(await pg.locator('[data-modal]').last().innerText()), `${W}: bấm Thêm → hộp PIN Chủ / Người nhà`);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    if (W === 1440) { /* bill tạm: chỉ in tên gõ, không in nhãn */
      await pg.locator('#q').focus(); await kb.press('Alt+P'); await w(900);
      const prt = await pg.locator('.prt').first().innerText().catch(() => '');
      ok(prt.includes(NM) && !/Hàng gõ tay|gõ tay/i.test(prt), `${W}: bill tạm in "${NM}", không in nhãn Hàng gõ tay`);
      while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lv-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
/* Chủ: báo cáo (bill bán qua API) + Tạo thành hàng */
const RN = `Ốc lẻ LV${T}`;
await call('POST', 'sales/invoices', { uid: `lv-${T}`, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'hang-go', vid: null, unit: 'con', qty: 4, total: 2000, note: RN }], need: 2000, pay: { cash: 2000 }, discount: { type: 'vnd', val: 0 } });
for (const [W, H] of [[1440, 900], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push(e.message));
  try {
    await login(pg, 'Chủ'); await pg.goto(BASE + '#/bao-cao'); await pg.waitForSelector('[data-testid=rp-go]', { timeout: 15000 }); await pg.waitForTimeout(500); await pg.locator('[data-testid=rp-go] summary').click(); /* R3: mục thu gọn */
    const r = pg.locator(`[data-go="${RN}"]`);
    ok(await r.count() === 1 && /4/.test(await r.innerText()) && /2\.000/.test(await r.innerText()), `${W}: báo cáo có "${RN}" SL 4, 2.000đ`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: báo cáo không tràn ngang`);
    await pg.getByTestId('rp-go').scrollIntoViewIfNeeded(); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lv-${W}-bc.png` }).catch(() => {});
    if (W === 1440) {
      await r.getByTestId('go-mk').click(); await pg.waitForTimeout(1500);
      const v = await pg.evaluate(() => [...document.querySelectorAll('input')].map((x) => x.value).join(' | '));
      ok(v.includes(RN) && /\b500\b/.test(v), `${W}: Tạo thành hàng điền sẵn tên + giá 500`);
    }
  } catch (e) { ok(false, `${W} báo cáo: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lv-${W}-bc-err.png` }).catch(() => {}); }
  await ctx.close();
}
/* Chủ (thấy vốn): dòng gõ tay cũng không có ↺ / Lưu làm giá (trước: lưu nhầm giá vào món hệ thống) */
for (const [W, H] of [[1440, 900], [390, 844], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), w = (t = 300) => pg.waitForTimeout(t), NM = `Móc LVC${W}${T}`;
  pg.on('pageerror', (e) => errs.push(e.message));
  try {
    await login(pg, 'Chủ'); await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-pid]');
    while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await w(200); }
    await pg.fill('#q', `${NM}=7000`); await w(300); await pg.press('#q', 'Enter'); await w(500);
    if (W < 800) { await pg.getByLabel('Xem giỏ').click(); await w(); }
    const a = pg.getByTestId('line').filter({ hasText: NM });
    await a.getByTestId('ln-name').click(); await w(200);
    ok(await a.count() === 1 && !await a.getByTestId('ln-back').count(), `${W} Chủ: dòng gõ tay không có ↺`);
    await a.locator('[data-testid=ln-acts] > button').click(); await w(200);
    const mt = await a.getByTestId('ln-more').innerText();
    ok(/Hỗ trợ giá/.test(mt) && !/niêm yết|Lưu làm giá/.test(mt), `${W} Chủ: menu không có Về giá niêm yết / Lưu làm giá`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lv-${W}-chu.png` }).catch(() => {});
  } catch (e) { ok(false, `${W} Chủ: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
