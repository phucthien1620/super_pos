/* POS-3 trên MÁY CHỦ THẬT ("đồng ý POS-3C1…C4", wireframe pos-3.html · t119):
   C1 ô hàng nhiều đơn vị: "27.000đ /lít ▾" một dòng, đổi đơn vị giá đổi theo · C2 lượng nhỏ là một đơn vị (POS-6: chọn mốc = dòng riêng; PH-1: ＋ trên dòng = thêm phần đong riêng, giá = số phần × giá một phần),
   bấm ô hàng (lít) ra dòng riêng · C3 nút "giá xị ⇄ theo giá lít" (làm tròn lên 1.000đ), nổi khi có dòng lít, M → menu · thu tiền: máy chủ lưu đúng tổng.
   Hàng là ví dụ (xăng thơm, mốc 1 xị = 10.000); cách làm dùng cho mọi hàng bán lượng nhỏ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PID = 'p3x' + T, NM = 'Xăng pha ba ' + T;
await call('POST', 'catalog/products', { id: PID, code: 'P3X' + T, name: NM, alias: '', spec: '', brand: '', cat: 'dn-van', base: 27000, floor: 0, costFix: 20000, gp: {}, warranty: 'Không',
  units: [{ n: 'lít', f: 1 }, { n: 'can 5 lít', f: 5, mul: true }], saleUnit: 'lít', buyUnit: 'lít', small: [{ at: 0.25, pct: (10000 / 6750 - 1) * 100 }] });
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: PID, v: 40 }] });

const br = await chromium.launch(), errs = [], seen = new Set();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const tile = () => pg.locator(`[data-pid="${PID}"]`).first();
  const lines = () => pg.locator('[data-testid=line]');
  const tot = (i) => lines().nth(i).getByTestId('ln-tot').inputValue();
  const cartOpen = async () => { if (ph && !(await lines().first().isVisible())) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  try {
    await pg.goto(BASE + '#/'); await w(1200);
    await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
    await pg.waitForSelector('[data-pid]'); await w(500); await esc();
    await pg.locator('#q').click(); await pg.fill('#q', 'xang pha ba ' + T); await w(600);

    /* C1 */
    const pw = tile().getByTestId('t-pw');
    ok(/^27\.000đ\s*\/\s*lít/.test((await pw.innerText()).replace(/ /g, ' ')) && (await pw.evaluate((e) => e.getBoundingClientRect().height)) <= 22, `${W}: ô hàng "27.000đ /lít ▾" một dòng`);
    ok(!(await tile().locator('select.fld').count()), `${W}: không còn dòng ô chọn đơn vị riêng`);
    await tile().getByTestId('t-unit').selectOption('can 5 lít'); await w();
    ok(/^135\.000đ/.test(await pw.innerText()) && await pw.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${W}: đổi sang "can 5 lít" → 135.000đ, không tràn`);
    await tile().getByTestId('t-unit').selectOption('lít'); await w();

    /* C2 */
    await tile().locator('.nm, [data-testid=t-name]').first().click().catch(async () => { await tile().click({ position: { x: 20, y: 20 } }); }); await w();
    await pg.locator('[data-testid=amt-pop] [data-one]').click(); await w(); /* RLN-1 C3: bấm ô hàng lượng nhỏ mở khung, chọn 1 lít */
    await tile().locator('[data-amt]').click(); await w(); await pg.locator('[data-q="1 xị"]').click(); await w();
    ok(/Đã thêm 1 xị .*dòng riêng/.test(await toast()), `${W}: chọn 1 xị → dòng riêng (POS-6: chọn lại mốc ra dòng mới, ＋ trên dòng mới tăng)`);
    await cartOpen();
    await lines().nth(1).getByLabel('Tăng').click(); await w();
    ok(await lines().count() === 2 && await tot(0) === '27.000' && await tot(1) === '20.000', `${W}: giỏ 2 dòng: 1 lít 27.000 · 1 xị × 2 phần = 2 × 10.000 = 20.000 · ${await tot(0)} | ${await tot(1)}`);
    ok(await lines().nth(1).getByLabel('Số phần').inputValue() === '2' && /cho 1 xị/.test(await lines().nth(1).getByTestId('ln-per').innerText()) && /1 xị × 2 phần · đong riêng/.test(await lines().nth(1).innerText()), `${W}: PH-1 dòng xị: ô Số phần = 2, "cho 1 xị", "1 xị × 2 phần · đong riêng"`);
    await lines().nth(1).getByTestId('ln-name').click(); await pg.locator('#cart-lines').focus(); await kb.press('+'); await w();
    ok(await tot(1) === '30.000', `${W}: chọn dòng xị, phím + → 3 phần: PH-1 mỗi phần tính như mua lẻ → 3 × 10.000 = 30.000 (${await tot(1)})`);
    await kb.press('-'); await w();

    /* C3 */
    const mp = lines().nth(1).locator('[data-mp]');
    ok(/solid/.test(await mp.getAttribute('class')) && /giỏ đã có dòng lít/.test(await mp.getAttribute('title')) && /^⇄ /.test(await mp.innerText()), `${W}: GG-1 có dòng lít → chip ⇄ đậm, tooltip "giỏ đã có dòng lít"`);
    await mp.click(); await w();
    ok(await tot(1) === '14.000' && /10\.000 → 7\.000đ|20\.000 → 14\.000đ/.test(await toast()) && /làm tròn lên/.test(await toast()), `${W}: theo giá lít: 27.000 × 0,25 → 7.000 × 2 = 14.000`);
    ok(await mp.getAttribute('aria-pressed') === 'true' && /Đổi sang giá/.test(await mp.getAttribute('title')), `${W}: đang theo giá lít (chip ⇄ ghi giá phần còn lại)`);
    await lines().nth(1).click({ position: { x: 30, y: 8 } }); await pg.locator('#cart-lines').focus(); await kb.press('m'); await w();
    ok(await pg.getByRole('menuitem', { name: /Về giá xị/ }).count() === 1, `${W}: M → menu có "Về giá xị"`);
    await kb.press('Escape'); await w();
    if (!ph) ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    else ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=line]')].every((l) => l.scrollWidth <= l.clientWidth + 1)), `${W}: dòng giỏ không tràn`);

    /* thu tiền: máy chủ lưu đúng tổng 27.000 + 14.000 */
    await cartClose();
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w();
    ok(/1 xị × 2 phần × 7\.000 \(theo giá lít\)/.test(await pg.getByTestId('receipt').innerText()), `${W}: bill ghi "1 xị × 2 phần × 7.000 (theo giá lít)"`);
    const inv = (await call('GET', 'sales/invoices')).invoices.find((x) => !seen.has(x.no) && x.lines.some((l) => l.pid === PID));
    seen.add(inv?.no);
    ok(inv && inv.lines.reduce((a, l) => a + +l.total, 0) === 41000 && inv.lines.some((l) => l.pid === PID && +l.qty === 0.5 && +l.total === 14000), `${W}: máy chủ lưu HĐ ${inv?.no}: 1 lít 27.000 + 0,5 lít 14.000 = 41.000`);
    await esc();

    /* báo giá giữ chữ lượng: giỏ 2 xị → Lưu thành báo giá → phiếu "2 xị × 10.000 = 20.000" → nạp lại vào giỏ vẫn là dòng xị */
    if (!ph) {
      await pg.fill('#q', 'xang pha ba ' + T); await w(600);
      await tile().locator('[data-amt]').click(); await w(); await pg.locator('[data-q="1 xị"]').click(); await w();
      await lines().first().getByLabel('Tăng').click(); await w(); /* PH-1: ＋ trên dòng = 1 xị × 2 phần */
      await (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(); await w(400);
      await pg.fill('#e-nn', 'Khách báo giá ' + T); await pg.getByLabel('SĐT khách').fill('0900' + T);
      await pg.click('#qe-s-none').catch(() => {}); await pg.click('#qe-save'); await w(1800); await esc();
      const q = (await call('GET', 'docs')).filter((x) => x.kind === 'quote' && x.lines.some((l) => l.pid === PID)).pop();
      ok(q?.lines[0].as === '1 xị × 2 phần' && +q.lines[0].qty === 0.5 && Math.round(q.lines[0].price * q.lines[0].qty) === 20000, `${W}: máy chủ lưu báo giá ${q?.no}: dòng "1 xị × 2 phần" (0,5 lít, 20.000) · ${q?.lines[0].as}`);
      await pg.evaluate((n) => { location.hash = '#/bao-gia?sel=' + n; }, q.no); await pg.waitForSelector('[data-testid=detail]'); await w(500);
      const body = await pg.getByTestId('detail').innerText();
      ok(/1 xị × 2 phần\s+10\.000\s+20\.000/.test(body), `${W}: trang Báo giá: "1 xị × 2 phần · 10.000 · 20.000"`);
      await pg.evaluate((n) => { location.hash = '#/?edit=' + n; }, q.no); await w(1500); await esc();
      ok(await lines().count() === 1 && await lines().first().getByLabel('Số phần').inputValue() === '2' && await tot(0) === '20.000', `${W}: nạp báo giá lại vào giỏ: 2 phần, 20.000`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split("\n")[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos3-${W}-err.png` }); console.log(e.message.split("\n").slice(0, 12).join(" / ")); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
