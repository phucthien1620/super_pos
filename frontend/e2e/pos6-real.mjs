/* POS-6 trên MÁY CHỦ THẬT ("đồng ý POS-6C1…C3", wireframe pos-6.html · t122): hàng cắt lẻ có mốc 1…5 tấc (ví dụ; dùng cho mọi hàng có mốc lượng nhỏ)
   chọn mốc = dòng riêng / khúc riêng · mốc 3 tấc = giá mốc 3 tấc (trước: 3 × 1 tấc, cộng dồn) · ＋ trên dòng = cắt liền, giá mốc trùng lượng ·
   thu tiền: máy chủ lưu đúng tổng, trừ đoạn dở theo từng khúc. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PID = 'p6' + T, NM = 'Ống dẻo mốc ' + T;
/* % mốc → giá 1 tấc 5.000 · 2 tấc 9.000 · 3 tấc 12.000 · 4 tấc 15.000 · 5 tấc 17.000 (giá 30.000/m, làm tròn lên 1.000đ) */
await call('POST', 'catalog/products', { id: PID, code: 'P6' + T, name: NM, alias: '', spec: '', brand: '', cat: 'dn-ong', base: 30000, floor: 0, costFix: 15000, gp: {}, warranty: 'Không',
  units: [{ n: 'm', f: 1 }], saleUnit: 'm', buyUnit: 'm', cut: { roll: 50, keep: 1 },
  small: [[0.1, 66.666666], [0.2, 50], [0.3, 33.333333], [0.4, 25], [0.5, 13.333333]].map(([at, pct]) => ({ at, pct })) });
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: PID, v: 120 }] });
const prod = async () => (await call('GET', 'catalog')).products.find((p) => p.id === PID);

const br = await chromium.launch(), errs = [], seen = new Set();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const tile = () => pg.locator(`[data-pid="${PID}"]`).first(), lines = () => pg.locator('[data-testid=line]');
  const tot = (i) => lines().nth(i).getByTestId('ln-tot').inputValue(), chip = (i) => lines().nth(i).locator('[data-testid=ln-tags] button.tag').first().innerText().catch(() => '');
  const pick = async (q) => { await tile().locator('[data-amt]').click(); await w(); await pg.locator(`[data-q="${q}"]`).click(); await w(); };
  const cartOpen = async () => { if (ph && !(await lines().first().isVisible())) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  try {
    const p0 = await prod();
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
    await pg.waitForSelector('[data-pid]'); await w(500); await esc();
    await pg.fill('#q', NM); await w(600);
    await pick('1 tấc'); await pick('1 tấc');
    ok(/dòng riêng \(khúc riêng\)/.test(await toast()), `${W}: chọn lại 1 tấc → dòng riêng (khúc riêng)`);
    await pick('3 tấc'); await cartOpen();
    ok(await lines().count() === 3 && await tot(0) === '5.000' && await tot(1) === '5.000' && await tot(2) === '12.000', `${W}: 3 dòng: 1 tấc 5.000 · 1 tấc 5.000 · 3 tấc = giá mốc 12.000 (trước: 15.000) · ${await tot(0)} | ${await tot(1)} | ${await tot(2)}`);
    const c0 = await chip(0), c1 = await chip(1);
    const dư = (c) => (/dư ([\d,]+) m/.exec(c) || [])[1], từ = (c) => (/\(([\d,]+) m\)/.exec(c) || [])[1];
    ok(/#R-ĐK/.test(c0) && !!dư(c0) && từ(c1) === dư(c0), `${W}: mỗi dòng một khúc cắt riêng: ${c0} | ${c1}`);
    await lines().nth(0).getByLabel('Tăng').click(); await w();
    ok(await tot(0) === '9.000' && /2 tấc · cắt liền một khúc/.test(await toast()), `${W}: ＋ dòng 1 tấc → 2 tấc cắt liền = giá mốc 2 tấc 9.000 · ${await tot(0)}`);
    for (let i = 0; i < 5; i++) await lines().nth(0).getByLabel('Tăng').click();
    await w();
    ok(await tot(0) === '30.000' && /bằng 1 m/.test(await lines().nth(0).innerText()), `${W}: 7 tấc (không có mốc): 7 × 5.000 > giá 1 m → 30.000 "bằng 1 m" · ${await tot(0)}`);
    for (let i = 0; i < 5; i++) await lines().nth(0).getByLabel('Giảm').click();
    await w();
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=line]')].every((l) => l.scrollWidth <= l.clientWidth + 1)), `${W}: dòng giỏ không tràn`);
    await cartClose();
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(600);
    const p1 = await prod(), inv = (await call('GET', 'sales/invoices')).invoices.find((x) => x.lines.some((l) => l.pid === PID) && !seen.has(x.no)); seen.add(inv?.no);
    ok(inv && inv.lines.filter((l) => l.pid === PID).reduce((a, l) => a + +l.total, 0) === 26000, `${W}: máy chủ lưu HĐ ${inv?.no}: 9.000 + 5.000 + 12.000 = 26.000`);
    ok(Math.abs(p1.stock - (p0.stock - 0.6)) < 1e-6 && p1.cut.rem.length === p0.cut.rem.length, `${W}: tồn −0,6 m, cắt từ đoạn dở (${JSON.stringify(p1.cut.rem)})`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w();
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
