/* CL-4b trên MÁY CHỦ THẬT ("đồng ý CL-4bC1…C4", wireframe cat-le-3.html · t126): hộp đong lẻ có chip "Nguyên thùng 18L · giá" theo cỡ / màu đang chọn ·
   bấm / ↓ + Enter = dòng bán thường 1 thùng (không đong, không khui) · hết thùng nguyên → chip mờ "Hết thùng nguyên". Hàng / giá là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const prod = async (pid) => (await call('GET', 'catalog')).products.find((p) => p.id === pid);

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const A = `s4b${W}${T}`, NA = `Sơn đong CL4b ${W} ${T}`;
  await call('POST', 'catalog/products', { id: A, code: 'S4B' + W + T, name: NA, alias: '', spec: '', brand: '', cat: 'son', floor: 0, gp: {}, warranty: 'Không', base: 0,
    units: [{ n: 'lon', f: 1 }], saleUnit: 'lon', buyUnit: 'lon',
    variants: { attrs: [{ key: 'mau', label: 'Màu', values: ['Trắng', 'Đỏ'] }, { key: 'co', label: 'Cỡ', values: ['18L'] }],
      price: { 'Trắng-18L': 1080000, 'Đỏ-18L': 1188000 }, cost: { 'Trắng-18L': 900000, 'Đỏ-18L': 990000 } },
    pour: { key: 'co', size: { '18L': 18 }, on: ['18L'] } });
  await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: A, vid: 'Trắng-18L', v: 2 }, { pid: A, vid: 'Đỏ-18L', v: 0 }] });
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const pop = () => pg.locator('[data-testid=amt-pop]'), chip = () => pop().locator('[data-whole]');
  const openPop = async () => { await pg.fill('#q', NA); await w(700); await pg.locator(`[data-amt="${A}"]`).first().click(); await pg.waitForSelector('[data-testid=amt-pop]'); await w(); };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await openPop();
    ok(/Nguyên thùng 18L/.test(await chip().innerText()) && /1\.080\.000đ/.test(await chip().innerText()) && await chip().isEnabled(), `${W}: chip "Nguyên thùng 18L · 1.080.000đ"`);
    ok(await pop().evaluate((b) => b.scrollWidth <= b.clientWidth + 1) && (await chip().boundingBox()).height < 50, `${W}: khung không tràn, chip một dòng`);
    await pop().getByRole('radio', { name: 'Đỏ' }).click(); await w();
    ok(await chip().isDisabled() && /Hết thùng nguyên/.test(await chip().innerText()), `${W}: Đỏ hết thùng nguyên → chip mờ`);
    await pop().getByRole('radio', { name: 'Trắng' }).click(); await w();
    await pop().locator('[data-q]').first().focus();
    for (let i = 0; i < 6 && !(await pg.evaluate(() => document.activeElement?.hasAttribute('data-whole'))); i++) { await kb.press('ArrowDown'); await w(100); }
    ok(await pg.evaluate(() => document.activeElement?.hasAttribute('data-whole')), `${W}: ↓ tới chip nguyên thùng`);
    await kb.press('Enter'); await w(600);
    if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); }
    const ln = pg.locator('[data-testid=line]').filter({ hasText: NA });
    ok(!(await pop().count()) && await ln.count() === 1 && await ln.getByTestId('ln-tot').inputValue() === '1.080.000' && !/lít/.test(await ln.innerText()), `${W}: Enter → dòng 1 thùng 1.080.000, không đong`);
    if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); }
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(600);
    const p = await prod(A);
    ok(+p.variants.stock['Trắng-18L'] === 1 && !(p.pour.open?.['Trắng-18L'] > 0), `${W}: máy chủ trừ 1 thùng nguyên, không khui: ${JSON.stringify(p.variants.stock)} · ${JSON.stringify(p.pour.open ?? {})}`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w();
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/cl4b-' + W + '.png' }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
