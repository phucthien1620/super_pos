/* GM-1 ("đồng ý GM-1" 2026-11-18) + lỗi "Không có hàng p…": giỏ mẫu cũ ở localStorage còn hàng đã xoá → lần đầu mở Giỏ mẫu tự chuyển lên máy chủ
   (bỏ dòng hàng đã xoá), xoá bản ở máy · máy khác thấy mẫu · dòng còn hàng Thêm vào giỏ được · Xoá + Hoàn tác · 1440 / 320 không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
const TPL = (id) => [{ id, name: 'Mẫu cũ ' + id, note: '', scope: 'chung', by: 'Chủ', used: 0,
  lines: [{ pid: 'p1794194237201', vid: null, unit: 'cái', qty: 2, as: null }, { pid: 'p-mat', vid: null, unit: 'kg', qty: 0.3, as: '300 g' }, { pid: 'keo', vid: null, unit: 'lon', qty: 1, as: null }] }];
async function open(W, H, init) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  if (init) await pg.addInitScript((t) => { if (!sessionStorage.getItem('gm1')) { sessionStorage.setItem('gm1', '1'); localStorage.setItem('spos.tpl.v1', t); } }, JSON.stringify(init));
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1000);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  return { ctx, pg, kb, w };
}
for (const [W, H] of [[1440, 900], [320, 640]]) {
  const id = 'gm1-' + W, nm = 'Mẫu cũ ' + id;
  const { ctx, pg, kb, w } = await open(W, H, TPL(id));
  try {
    await kb.press('Alt+k'); await pg.waitForSelector('[data-testid=t-list] button', { timeout: 8000 }).catch(() => {});
    await pg.locator('[data-testid=t-list] button', { hasText: nm }).click(); await w();
    const tx = await pg.getByTestId('t-prev').innerText().catch(() => '');
    ok(/Keo dán ống/.test(tx) && !/Hàng đã xoá/.test(tx) && !(await pg.getByText('Màn hình này gặp lỗi').count()), `${W}: mẫu cũ ở máy mở được, dòng hàng đã xoá đã bỏ`);
    ok(await pg.evaluate(() => localStorage.getItem('spos.tpl.v1')) === null, `${W}: bản giỏ mẫu ở máy đã xoá (đã chuyển lên máy chủ)`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    await pg.getByTestId('t-add').click(); await w(600);
    ok(/Đã thêm 1 dòng/.test(await pg.getByTestId('toast').innerText().catch(() => '')), `${W}: Thêm vào giỏ 1 dòng còn hàng`);
    /* máy khác (không có localStorage) thấy mẫu, xoá rồi hoàn tác */
    const b = await open(W, H);
    await b.kb.press('Alt+k'); await b.pg.waitForSelector('[data-testid=t-list] button', { timeout: 8000 }).catch(() => {});
    const it = b.pg.locator('[data-testid=t-list] button', { hasText: nm });
    ok(await it.count() === 1 && /dùng 1 lần/.test(await it.innerText()), `${W}: máy khác thấy mẫu (dùng 1 lần)`);
    await it.click(); await b.w(); await b.pg.getByRole('button', { name: 'Xoá', exact: true }).click(); await b.w(800);
    ok(!(await it.count()), `${W}: Xoá mẫu`);
    await b.pg.getByTestId('toast-act').click(); await b.w(1000);
    ok(await it.count() === 1, `${W}: Hoàn tác xoá → mẫu trở lại`);
    await b.ctx.close();
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/tpl-del-${W}.png` }).catch(() => {});
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
