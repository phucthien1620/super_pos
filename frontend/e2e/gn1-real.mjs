/* GN-1 hai giá nhập trên MÁY CHỦ THẬT ("duyệt và code thẳng" 2026-12-19), 1280 / 390 / 320, Chủ + nhân viên. Hàng, NCC, số là ví dụ.
   Nhập lần 1 60.000 (một giá) · lần 2 qua hộp Nhập hàng: 100.000 CK 5% + phí 10.000 / 5 cái = NCC 95.000 · có chi phí 97.000 →
   hộp Đã nhập kho · chi tiết phiếu · Thông tin hàng · khung vốn ô hàng + dòng giỏ · hồ sơ hàng · Tra nguồn (▲) · Alt+V che · nhân viên không thấy. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = `gn${W}${T}`, N = `Kẹp thử hai giá ${W} ${T}`, ph = W < 500;
  await call('POST', 'catalog/products', { id, code: id.toUpperCase(), name: N, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 150000, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
  const s1 = await call('POST', 'purchase/suppliers', { name: `NCC Giá ${W} ${T}` });
  const rc = (uid, price, o = {}, l = {}) => call('POST', 'purchase/receipts', { uid, sid: s1.id, lines: [{ pid: id, vid: null, unit: 'cái', qty: 5, price, dT: '%', dV: 0, upd: true, ...l }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt', ...o });
  await rc('a' + id, 60000);
  const ctx = await br.newContext({ viewport: { width: W, height: 860 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-modal] *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.overflow-auto, .overflow-x-auto'); }));
  const shot = (n) => pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/gn1-${W}-${n}.png` }).catch(() => {});
  const login = async (who) => { await ctx.clearCookies(); await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-testid=login]'); await w(400); await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1000); await esc(); };
  const so = async () => { if (!(await pg.evaluate(() => window.__so))) { await kb.press('Alt+v'); await pg.evaluate(() => { window.__so = 1; setTimeout(() => { window.__so = 0; }, 25000); }); await w(300); } };
  const info = async () => { await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await pg.fill('#q', N); await w(800); await pg.locator(`[data-pid="${id}"]`).first().click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w(800); };
  let s = '';
  try {
    s = 'nhập hàng'; await login('Chủ');
    await pg.evaluate(() => { location.hash = '#/?pur=1'; }); await pg.waitForSelector('#pn-f'); await w(600);
    await pg.locator('#pn-sup').click(); await pg.locator('#pn-sup').fill(s1.name); await w(600); await kb.press('Enter'); await w(400);
    await pg.locator('#pn-f').fill(N); await w(600); await kb.press('Enter'); await w(500);
    await pg.locator('#pn-q-0').fill('5'); await kb.press('Tab'); await pg.locator('#pn-p-0').fill('100000'); await kb.press('Tab'); await pg.locator('#pn-d-0').fill('5'); await kb.press('Tab'); await w(300);
    const fee = pg.locator('#pn-fee'); await fee.fill('10000'); await kb.press('Tab'); await w(400);
    await pg.locator('[data-modal]').last().getByRole('button', { name: /NHẬP KHO/ }).last().click(); await w(2000);
    const g = (await pg.getByTestId('pn-done-gia').innerText()).replace(/\s+/g, ' ');
    ok(/95\.000/.test(g) && /97\.000/.test(g) && /\+2\.000/.test(g), `${W}: hộp Đã nhập kho có hai giá (${g})`);
    ok(!(await lay()), `${W}: hộp Đã nhập kho không tràn`); await shot('done');
    const no = (await pg.locator('[data-modal]').last().innerText()).match(/PN\d+/)[0];
    await esc();
    s = 'chi tiết phiếu'; await pg.evaluate((n) => { location.hash = '#/mua-hang?no=' + n; }, no); await w(1800);
    const d = await pg.getByTestId('pur-detail').first().innerText();
    ok(/có chi phí/i.test(d) && /97\.000/.test(d) && /95\.000/.test(d), `${W}: chi tiết phiếu có giá sau CK + có chi phí`); await shot('phieu');
    s = 'thông tin hàng'; await info();
    const c0 = await pg.getByTestId('if-buy').innerText();
    ok(/Giá NCC/.test(c0) && /Có chi phí/.test(c0) && !/9[57]\.000/.test(c0), `${W}: Thông tin: hai giá, đang che bằng mã chữ (${c0})`);
    await so(); const c1 = await pg.getByTestId('if-buy').innerText();
    ok(c1 === 'Giá NCC 95.000 (100.000 − CK 5%) · Có chi phí 97.000 (+2.000 phí vận chuyển)', `${W}: Alt+V: ${c1}`);
    ok(!(await lay()), `${W}: Thông tin không tràn`); await shot('info');
    s = 'tra nguồn'; await pg.getByTestId('if-ng').click(); await w(1200);
    const r = (await pg.getByTestId(ph ? 'ng-cards' : 'ng-rows').innerText()).replace(/\s+/g, ' ');
    ok(/95\.000/.test(r) && /97\.000/.test(r) && /60\.000/.test(r) && /▲58,3%/.test(r), `${W}: Tra nguồn mọi lần nhập đủ hai giá, ▲ so lần trước (${r})`);
    ok(!(await lay()), `${W}: Tra nguồn không tràn`); await shot('nguon');
    await esc();
    s = 'khung vốn'; if (!(await pg.getByTestId('cost-age').count())) { if (ph) { await pg.getByTestId('p-more').click(); await w(200); await pg.getByTestId('p-cost').click(); } else await pg.getByLabel('Xem vốn lãi').first().click(); await w(500); }
    const cb = pg.locator(`[data-pid="${id}"] [data-testid=cost-age]`).first(), ct = (await cb.innerText()).replace(/\s+/g, ' ');
    ok(/Nhập/.test(ct) && /Có CP/.test(ct), `${W}: khung vốn ô hàng: Nhập + Có CP (${ct})`);
    ok(await cb.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && new Set([...e.querySelectorAll('.grid > b')].map((b) => Math.round(b.getBoundingClientRect().left))).size === 1), `${W}: khung vốn không tràn, thẳng cột`); await shot('o');
    await pg.locator(`[data-pid="${id}"]`).first().click(); await w(600);
    if (ph) { await pg.getByLabel('Xem giỏ').click(); await w(500); }
    ok(/Nhập gần nhất: Giá NCC .* Có chi phí /.test((await pg.getByTestId('line').first().innerText()).replace(/\s+/g, ' ')) && !(await lay()), `${W}: dòng giỏ xem vốn có hai giá, không tràn`); await shot('gio');
    s = 'hồ sơ hàng'; await pg.evaluate((i) => { location.hash = '#/hang-hoa?ed=' + i; }, id); await w(1800);
    const ed = await pg.getByTestId('ed').innerText().catch(() => '');
    ok(/Giá NCC .* · Có chi phí /.test(ed), `${W}: hồ sơ hàng có hai giá`); await shot('hoso');
    s = 'nhân viên'; await login('Lan'); await info();
    const t = await pg.locator('[data-modal]').last().innerText();
    ok(!/Giá NCC|Có chi phí|Giá nhập/.test(t), `${W}: nhân viên không thấy hai giá ở Thông tin`);
    await pg.getByTestId('if-ng').click(); await w(1200);
    ok(!/Giá NCC|Có chi phí|Giá nhập/.test(await pg.getByTestId('ng').innerText()), `${W}: nhân viên Tra nguồn không có giá`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); await shot('err'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
