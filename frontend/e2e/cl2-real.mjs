/* CL-2 trên MÁY CHỦ THẬT ("đồng ý CL-2C1…C3", wireframe cat-le-2.html · t124): tạo hàng cắt lẻ khai 3 cuộn nguyên + đoạn dở (Enter · dán · Backspace),
   tồn tự tính (ô Tồn chỉ đọc) → máy chủ cấp mã đoạn, tồn 316,3 · Sửa đoạn dở: sửa / thêm / xoá, chênh tồn cần lý do → phiếu chỉnh tồn · 1440 + 390 không tràn. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ph = W < 800, pg = await edPg(br, { viewport: { width: W, height: H } }), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const NAME = 'Ống cắt CL2 ' + W + ' ' + (Date.now() % 100000), prod = async () => (await call('GET', 'catalog')).products.find((p) => p.name === NAME);
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=c-left], [data-testid=c-right]')].every((e) => e.scrollWidth <= e.clientWidth + 1));
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(800);
    await kb.press('Alt+a'); await w(400);
    await pg.fill('#e-name', NAME); await pg.click('#e-cat'); await w(80); await kb.type('ong'); await w(); await kb.press('Enter'); await w();
    if (ph) { if (await pg.locator('#tab-loai').count()) await pg.click('#tab-loai'); /* HHM-1: bỏ thẻ Hàng / Giá · kho */ await w(); } /* HH-8: Bán lẻ ở cột / tab Giá · kho */
    await pg.check('#e-cut'); await w();
    await pg.fill('#e-cut-rolls', '3');
    await pg.fill('#e-cut-seg', '12,5'); await pg.press('#e-cut-seg', 'Enter');
    await pg.fill('#e-cut-seg', '120'); await pg.press('#e-cut-seg', 'Enter'); await w();
    ok(/ghi là cuộn nguyên/.test(await pg.getByTestId('cut-err').innerText()), `${W}: đoạn 120 m ≥ cuộn → báo ghi là cuộn nguyên`);
    await pg.fill('#e-cut-seg', '');
    await pg.locator('#e-cut-seg').evaluate((i) => { const dt = new DataTransfer(); dt.setData('text', '3 · 0,8 · 9'); i.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }); await w();
    await pg.press('#e-cut-seg', 'Backspace'); await w();
    ok(await pg.locator('[data-testid=cut-chips] .tag').count() === 3 && /0,8 m \(ngắn\)/.test(await pg.getByTestId('cut-chips').innerText()), `${W}: dán "3 · 0,8 · 9" thêm 3 đoạn, Backspace bỏ đoạn cuối → 3 đoạn, 0,8 m ghi (ngắn)`);
    ok(/= 316,3 m/.test(await pg.getByTestId('cut-sum').innerText()), `${W}: tồn đầu = 3 × 100 + 16,3 = 316,3 m`);
    ok(await pg.inputValue('#e-stk') === '316,3' && await pg.locator('#e-stk').getAttribute('readonly') !== null, `${W}: ô Tồn tự điền 316,3, chỉ đọc`);
    await pg.fill('#e-base', '25000');
    ok(await noX(), `${W}: hồ sơ không tràn`);
    await kb.press('Control+Enter'); await w(3000);
    const p = await prod();
    ok(p && p.stock === 316.3 && p.cut.rolls === 3 && p.cut.rem.map((r) => r.len).join() === '12.5,3,0.8' && p.cut.rem.every((r) => /^#R-/.test(r.id)), `${W}: máy chủ: tồn 316,3 · 3 cuộn · đoạn ${p && p.cut.rem.map((r) => r.id + ' ' + r.len).join(', ')}`);
    /* Sửa đoạn dở */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await pg.evaluate((id) => { location.hash = '#/hang-hoa?ed=' + id; }, p.id); await pg.waitForSelector('[data-testid=cut-edit]', { state: 'attached' }); await w(600); if (ph) { if (await pg.locator('#tab-loai').count()) await pg.click('#tab-loai'); /* HHM-1: bỏ thẻ Hàng / Giá · kho */ await w(); }
    const seg0 = pg.locator('[data-testid=cut-edit] [data-seg]').first();
    await seg0.locator('input').fill('10'); await seg0.locator('input').press('Tab');
    await pg.fill('#e-cut-add', '2'); await pg.press('#e-cut-add', 'Enter');
    await pg.locator('[data-testid=cut-edit] [data-seg]').nth(1).getByRole('button', { name: 'Xoá' }).click(); await w();
    ok(/chênh\s*-3,5 m/.test(await pg.getByTestId('cut-sum2').innerText()), `${W}: sửa 12,5 → 10, thêm 2, xoá 3 → chênh −3,5 m · ${await pg.getByTestId('cut-sum2').innerText()}`);
    await pg.click('#e-cut-save'); await w(600);
    ok(/chọn lý do/.test(await pg.getByTestId('cut-err2').innerText()) && await pg.evaluate(() => document.activeElement?.id === 'e-cut-why'), `${W}: chưa lý do → chặn, nhảy tới ô lý do`);
    await pg.selectOption('#e-cut-why', 'Kiểm kê lệch'); await pg.click('#e-cut-save'); await w(1500);
    const p2 = await prod();
    ok(p2.stock === 312.8 && p2.cut.rem.map((r) => r.len).join() === '10,0.8,2' && p2.cut.rolls === 3 && /phiếu chỉnh tồn/.test((await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ')), `${W}: máy chủ: tồn 312,8, đoạn 10 · 0,8 · 2 (mã mới), báo phiếu chỉnh tồn`);
    ok(await noX(), `${W}: Sửa đoạn dở không tràn`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/cl2-' + W + '.png' }); }
  await pg.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
