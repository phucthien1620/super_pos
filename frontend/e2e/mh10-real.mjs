/* MH-10 trên MÁY CHỦ THẬT ("đồng ý MH-10", wireframe mh-10.html · t150): Mua hàng › Cần mua · C1 Bỏ từng dòng: hỏi lý do (←→, Enter / Esc) ·
   C2 Bỏ dòng đã chọn · C3 nhân viên chỉ bỏ dòng mình thêm ("nhờ Chủ") · C4 Hoàn tác + nhật ký. 1440 + 390. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const br = await chromium.launch(), errs = [];
const need = async () => (await call('GET', 'purchase')).need;
for (const [W, H] of [[1440, 900], [390, 844]]) {
  await call('PUT', 'purchase/board/need', [{ pid: 'keo', vid: null, qty: 24, src: 'Sắp hết (dưới tối thiểu)', asks: 0, by: 'Lan' }, { pid: 'bang', vid: null, qty: 10, src: 'Hết hàng', asks: 0, by: 'Chủ' },
    { pid: 'xang', vid: null, qty: 5, src: 'Khách hỏi 2 lần', asks: 2, by: 'Lan' }]);
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const row = (pid) => pg.locator('[data-testid=need-t] tr[data-i]').filter({ hasText: { keo: 'Keo dán ống', bang: 'Băng keo non', xang: 'Xăng thơm' }[pid] });
  const login = async (who) => {
    await ctx.clearCookies(); await pg.goto(BASE + '#/mua-hang'); await pg.reload(); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[role=tab]'); await w(1200); await esc();
    await pg.getByRole('tab', { name: /^Cần mua/ }).first().click(); await w(600);
  };
  try {
    /* C3 + C1 nhân viên */
    await login('Lan');
    ok(await row('bang').locator('[data-bo]').isDisabled() && /nhờ Chủ/.test(await row('bang').innerText()) && !(await row('keo').locator('[data-bo]').isDisabled()), `${W}: C3 nhân viên: dòng người khác nút Bỏ mờ "nhờ Chủ", dòng mình bỏ được`);
    await row('keo').locator('[data-bo]').click(); await w(300);
    ok(await pg.getByTestId('need-drop').isVisible() && await pg.evaluate(() => document.activeElement.name === 'nb-why' && document.activeElement.value === '1'), `${W}: C1 hỏi lý do, chọn sẵn "Không cần nữa"`);
    await kb.press('Escape'); await w(300);
    ok((await need()).length === 3 && await pg.evaluate(() => document.activeElement.dataset.bo !== undefined), `${W}: C1 Esc không bỏ, focus về nút Bỏ`);
    await kb.press('Enter'); await w(300); await kb.press('ArrowUp'); await kb.press('Enter'); await w(1500);
    const n1 = await need();
    ok(n1.length === 2 && !n1.some((x) => x.pid === 'keo'), `${W}: C1 ↑ "Đã mua ngoài" Enter → bỏ keo (máy chủ)`);
    await pg.getByRole('button', { name: 'Hoàn tác' }).click(); await w(1500);
    ok((await need()).length === 3, `${W}: C4 Hoàn tác → keo trở lại`);
    await pg.click('#n-all'); await w();
    const nd = await pg.locator('#n-drop').innerText();
    ok(nd === 'Bỏ dòng đã chọn (2)', `${W}: C2 nhân viên Chọn tất cả chỉ chọn dòng của mình (2) · ${nd}`);
    await esc();
    /* C2 Chủ */
    await login('Chủ');
    await pg.click('#n-all'); await w(); await pg.click('#n-drop'); await w(300);
    await pg.locator('[name=nb-why][value="3"]').check(); await pg.click('#nb-ok'); await w(200);
    ok(/Gõ lý do khác/.test(await pg.getByTestId('need-drop').innerText()) && await pg.evaluate(() => document.activeElement.id === 'nb-x'), `${W}: C2 lý do Khác trống → báo, focus ô`);
    await kb.type('NCC ngừng giao'); await kb.press('Enter'); await w(1500);
    ok((await need()).length === 0, `${W}: C2 Chủ bỏ 3 dòng một lần`);
    await pg.getByTestId('need-log').locator('summary').click(); await w();
    const lg = await pg.getByTestId('need-log').innerText();
    ok(/Chủ bỏ .* · NCC ngừng giao/.test(lg) && /Lan hoàn tác/.test(lg) && /Lan bỏ Keo dán ống · Đã mua ngoài/.test(lg), `${W}: C4 nhật ký: ai, lý do, hàng`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/mh10-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, W + ': lỗi ' + e.message.split('\n')[0]); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/mh10-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
process.exit(fail ? 1 : 0);
