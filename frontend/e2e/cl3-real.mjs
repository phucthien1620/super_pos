/* CL-3 trên MÁY CHỦ THẬT ("đồng ý CL-3C1…C5", wireframe cat-le-3.html · t126): khung cắt "Lấy từ nhiều đoạn" — điền sẵn đoạn dài trước,
   gõ số mét mỗi đoạn, thiếu / thừa → báo đỏ + khoá, còn ngắn → chỉ cảnh báo · ↑↓ / Space / Enter · mở được cả khi có đoạn đủ dài ·
   bán xong mỗi đoạn trừ đúng số đã chọn, giữ mã cũ. Hàng / đoạn là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const cutOf = async (pid) => (await call('GET', 'catalog')).products.find((p) => p.id === pid).cut;

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const A = `c3${W}${T}`, NA = `Dây nhiều đoạn CL3 ${W} ${T}`;
  await call('POST', 'catalog/products', { id: A, code: 'C3' + W + T, name: NA, alias: '', spec: '', brand: '', cat: 'dn-ong', floor: 0, costFix: 5000, gp: {}, warranty: 'Không',
    base: 10000, units: [{ n: 'm', f: 1 }], saleUnit: 'm', buyUnit: 'm', cut: { roll: 50, keep: 1, init: [25, 22, 8] } });
  await call('POST', 'inventory/adjust', { why: 'Tồn khi tạo hàng', lines: [{ pid: A, v: 105 }] });
  const [ra, rb, rc] = (await cutOf(A)).rem.map((x) => x.id);
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const M = () => pg.locator('[data-modal]').last(), row = (id) => M().locator(`[data-r="${id}"]`), cutIn = (id) => row(id).locator('[data-t]');
  const add = () => M().getByRole('button', { name: /THÊM VÀO GIỎ/ }), err = async () => (await M().getByTestId('cut-err').count()) ? M().getByTestId('cut-err').innerText() : '';
  const typeT = async (id, v) => { await cutIn(id).fill(v); await w(); };
  const open = async (q) => {
    if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); }
    await pg.fill('#q', NA); await w(700); await pg.locator(`[data-pid="${A}"]`).first().click({ position: { x: 20, y: 20 } }); await pg.waitForSelector('[data-how]'); await w();
    await M().getByLabel('Số mét khách cần').fill(q); await M().getByLabel('Số mét khách cần').press('Enter'); await w();
  };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await open('5');
    await M().locator('[data-how=many]').click(); await w();
    ok(/Đã chọn 5 \/ 5 m/.test(await M().getByTestId('cut-tot').innerText()), `${W}: có đoạn đủ dài vẫn mở "Lấy từ nhiều đoạn" (5 / 5 m)`);
    await kb.press('Escape'); await w();
    await open('40');
    ok(/Không có đoạn dở dài liền 40 m/.test(await M().getByTestId('cut-plan').innerText()) && await add().isDisabled(), `${W}: một đoạn: không có đoạn 40 m liền → báo, khoá`);
    await M().locator('[data-how=many]').click(); await w();
    ok(/Đã chọn 40 \/ 40 m/.test(await M().getByTestId('cut-tot').innerText()) && await cutIn(ra).inputValue() === '25' && await cutIn(rb).inputValue() === '15' && await add().isEnabled(), `${W}: điền sẵn đoạn dài trước: 25 + 15 = 40 / 40`);
    await typeT(ra, '20');
    ok(/Còn thiếu 5 m/.test(await err()) && await add().isDisabled(), `${W}: sửa 25 → 20: thiếu 5 m, khoá nút`);
    await typeT(rb, '20');
    ok(!(await err()) && /còn 5 m/.test(await row(ra).locator('[data-left]').innerText()) && /còn 2 m/.test(await row(rb).locator('[data-left]').innerText()) && await add().isEnabled(), `${W}: 20 + 20: còn 5 m và 2 m, mở nút`);
    await row(rc).focus(); await kb.press('Space'); await w();
    ok(/Thừa 8 m/.test(await err()) && await add().isDisabled() && await row(rc).getAttribute('aria-checked') === 'true', `${W}: Space chọn thêm đoạn 8 m → thừa, khoá`);
    await kb.press('Space'); await w(); await kb.press('ArrowUp'); await w();
    ok(!(await err()) && await pg.evaluate(() => document.activeElement?.getAttribute('data-r')) === rb, `${W}: Space bỏ chọn · ↑ sang đoạn trên`);
    await typeT(rb, '21,5'); await typeT(ra, '18,5');
    ok(/Cảnh báo/.test(await err()) && /còn 0,5 m/.test(await err()) && await add().isEnabled(), `${W}: còn 0,5 m < dư tối thiểu: cảnh báo, vẫn cho`);
    await typeT(ra, '20'); await typeT(rb, '20');
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.scrollWidth <= m.clientWidth + 1)) &&
      await M().locator('[data-r]').evaluateAll((rs) => rs.every((r) => r.getBoundingClientRect().height < 60)), `${W}: khung không tràn, dòng đoạn không xuống hàng`);
    await row(ra).focus(); await kb.press('Enter'); await w(600);
    if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); }
    const ln = pg.locator('[data-testid=line]').filter({ hasText: NA });
    ok(!(await pg.locator('[data-modal]').count()) && new RegExp(`Lấy 2 đoạn: ${ra.replace('#', '\\#')} 20 m \\+ ${rb.replace('#', '\\#')} 20 m`).test(await ln.innerText()), `${W}: Enter xác nhận · giỏ "Lấy 2 đoạn: ${ra} 20 m + ${rb} 20 m"`);
    /* mở lại dòng giỏ: giữ chế độ nhiều đoạn + số mét từng đoạn; sửa 25 + 15 → giỏ cập nhật */
    await ln.locator('button.tag').filter({ hasText: 'Lấy 2 đoạn' }).click(); await pg.waitForSelector('[data-testid=cut-many]'); await w();
    ok(await M().locator('[data-how=many]').getAttribute('aria-pressed') === 'true' && await cutIn(ra).inputValue() === '20' && await cutIn(rb).inputValue() === '20' &&
      /Đã chọn 40 \/ 40 m/.test(await M().getByTestId('cut-tot').innerText()), `${W}: mở lại dòng giỏ: vẫn "nhiều đoạn" 20 + 20`);
    await typeT(ra, '25'); await typeT(rb, '15');
    ok(!(await err()) && /còn 0 m/.test(await row(ra).locator('[data-left]').innerText()), `${W}: sửa 25 + 15: lấy hết đoạn 25 m, không cảnh báo`);
    await row(ra).focus(); await kb.press('Enter'); await w(600); /* mở lại từ trong giỏ → đóng khung vẫn ở giỏ */
    ok(await ln.count() === 1 && new RegExp(`Lấy 2 đoạn: ${ra.replace('#', '\\#')} 25 m \\+ ${rb.replace('#', '\\#')} 15 m`).test(await ln.innerText()), `${W}: sửa xong vẫn 1 dòng, giỏ "25 m + 15 m"`);
    if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); }
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(600);
    const c = await cutOf(A);
    ok(JSON.stringify(c.rem.map((x) => [x.id, +x.len])) === JSON.stringify([[rb, 7], [rc, 8]]) && c.rolls === 1, `${W}: máy chủ trừ từng đoạn, giữ mã cũ: ${JSON.stringify(c.rem)}`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w();
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/cl3-' + W + '.png' }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
