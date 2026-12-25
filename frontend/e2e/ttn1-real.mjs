/* TTN-1 đợt 1 trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME và đồng ý code" 2026-12-09, wireframe ttn-1.html): POS gõ thành tiền → chốt đúng số,
   đơn giá ≈ · đổi SL giữ đơn giá · ↺ Về giá niêm yết (nút + phím Y khi chọn dòng; Alt+Y đã là Sổ chứng từ) · ô tiền hiểu 70k / 1,2tr · máy chủ lưu đúng thành tiền;
   phiếu nhập gõ thành tiền 190.000 cho 7 → nợ NCC đúng 190.000 · ↺ Về giá lần trước. Hàng / số là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PID = 'tt' + T, NM = 'Ống thử TT ' + T, CODE = 'TT' + T;
await call('POST', 'catalog/products', { id: PID, code: CODE, name: NM, alias: '', spec: '', brand: '', cat: 'dn-ong', base: 36000, floor: 0, costFix: 20000, gp: {}, warranty: 'Không',
  units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây' });
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: PID, v: 100 }] });

const br = await chromium.launch(), errs = [], seen = new Set();
for (const [W, H] of [[1280, 900], [390, 844], [320, 700]]) {
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H }, ...(ph ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const ln = () => pg.locator('[data-testid=line]').first(), tot = () => ln().getByTestId('ln-tot'), up = () => ln().getByLabel(/^Đơn giá/);
  const cartOpen = async () => { if (ph && !(await ln().isVisible())) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  const setTot = async (s) => { await tot().fill(s); await tot().press('Enter'); await w(); };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
    await pg.waitForSelector('[data-pid]'); await w(500); await esc();
    await pg.fill('#q', NM); await w(600); await pg.locator(`[data-pid="${PID}"]`).first().click({ position: { x: 20, y: 20 } }); await w();
    await cartOpen();
    const q = ln().getByLabel('Số lượng'); await q.fill('3'); await q.press('Enter'); await w();
    ok(await tot().inputValue() === '108.000' && !(await ln().getByTestId('ln-back').count()), `${W}: 3 cây × 36.000 = 108.000, chưa có ↺`);
    await setTot('100000');
    ok(await tot().inputValue() === '100.000' && await up().inputValue() === '33.333' && await ln().getByTestId('ln-apx').isVisible(), `${W}: gõ thành tiền 100.000 → đơn giá ≈ 33.333`);
    ok(/Về giá niêm yết .*36\.000/.test(await ln().getByTestId('ln-back').getAttribute('aria-label')) && !(await ln().getByTestId('ln-ny').count()), `${W}: GG-1 ↺ trong ô giá (Về giá niêm yết 36.000), dòng chưa chọn không ghi giá niêm yết`);
    if (ph) ok(parseFloat(await ln().getByTestId('ln-back').evaluate((e) => getComputedStyle(e, '::after').height)) >= 43, `${W}: vùng chạm ↺ ≥ 44px`);
    else { await ln().getByTestId('ln-back').hover(); await w(150); ok(/Niêm yết 36\.000/.test(await ln().getByTestId('ln-backtip').innerText().catch(() => '')), `${W}: rê ↺ hiện "Niêm yết 36.000"`); }
    await q.fill('4'); await q.press('Enter'); await w();
    ok(await tot().inputValue() === '133.333', `${W}: đổi SL 4 → giữ đơn giá, thành tiền 133.333 · ${await tot().inputValue()}`);
    await ln().getByTestId('ln-name').click(); await w();
    ok(/niêm yết 36\.000/.test(await ln().getByTestId('ln-ny').innerText().catch(() => '')), `${W}: GG-1 dòng đang chọn ghi "niêm yết 36.000"`);
    await pg.locator('#cart-lines').focus(); await kb.press('y'); await w();
    ok(await tot().inputValue() === '144.000' && !(await ln().getByTestId('ln-back').count()), `${W}: chọn dòng, phím Y → về giá niêm yết 4 × 36.000 = 144.000`);
    await setTot('1,2tr');
    ok(await tot().inputValue() === '1.200.000', `${W}: gõ "1,2tr" → 1.200.000 · ${await tot().inputValue()}`);
    await ln().getByTestId('ln-back').click(); await w();
    await q.fill('3'); await q.press('Enter'); await w();
    await setTot('100k');
    ok(await tot().inputValue() === '100.000', `${W}: gõ "100k" → 100.000`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ttn-pos-${W}.png` });
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=line]')].every((l) => l.scrollWidth <= l.clientWidth + 1)), `${W}: không tràn`);
    await cartClose();
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(600);
    const inv = (await call('GET', 'sales/invoices')).invoices.find((x) => x.lines.some((l) => l.pid === PID) && !seen.has(x.no)); seen.add(inv?.no);
    ok(inv && +inv.lines.find((l) => l.pid === PID).total === 100000, `${W}: máy chủ lưu HĐ ${inv?.no}: 3 cây = 100.000 đúng số gõ`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split("\n").slice(0, 3).join(" ")}`); await pg.screenshot({ path: `/tmp/claude-1001/s/752695087451/scratchpad/tt-${W}.png` }); }
  await ctx.close();
}

/* phiếu nhập: 7 cây, đơn giá NCC 28.000, gõ thành tiền 190.000 → nợ NCC đúng 190.000 */
{
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  try {
    await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(500);
    await pg.waitForSelector('[role=tab]');
    await kb.press('n'); await pg.waitForSelector('#pn-sup');
    await kb.type('NCC TT ' + T); await kb.press('Enter'); await pg.waitForSelector('#ns-name'); await w(); await kb.press('Enter'); await pg.waitForSelector('[data-testid=pn-sup-on]');
    await kb.type('7*' + CODE); await w(); await kb.press('Enter'); await w();
    await pg.fill('#pn-p-0', '28000'); await kb.press('Tab'); await w();
    ok(await pg.locator('#pn-t-0').inputValue() === '196.000', 'phiếu nhập: 7 × 28.000 = 196.000');
    await pg.fill('#pn-t-0', '190000'); await pg.locator('#pn-t-0').press('Tab'); await w();
    ok(await pg.locator('#pn-t-0').inputValue() === '190.000' && /857/.test(await pg.locator('#pn-d-0').inputValue()), `gõ thành tiền 190.000 → CK dòng ${await pg.locator('#pn-d-0').inputValue()} đ, thành tiền giữ 190.000`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ttn-pn.png` });
    ok(+(await pg.getByTestId('pn-payable').innerText()).replace(/\D/g, '') === 190000, 'phải trả 190.000 (không ra 190.001)');
    ok(await pg.getByTestId('pn-back-0').count() === 0 || /Về giá lần trước/.test(await pg.getByTestId('pn-back-0').innerText()), 'nút ↺ Về giá lần trước (khi có giá lần trước)');
    await pg.getByTestId('pn-ok').click(); await pg.waitForSelector('[data-testid=pn-done], [data-testid=pn-err]');
    const rc = (await call('GET', 'purchase')).rc.find((r) => r.lines.some((l) => l.pid === PID));
    ok(rc && rc.payable === 190000 && rc.lines[0].tt === 190000, `máy chủ: phiếu ${rc?.no} phải trả ${rc?.payable}, thành tiền chốt ${rc?.lines[0].tt}`);
  } catch (e) { ok(false, `phiếu nhập: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
