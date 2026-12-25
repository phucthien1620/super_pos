/* POS-5 trên MÁY CHỦ THẬT ("đồng ý POS-5C1…C3", wireframe pos-5.html · t123): giá gói không tự áp · dòng đủ gói + rẻ hơn có nút gợi ý ·
   bấm / Alt+G áp ⇄ bỏ · giảm dưới một gói tự bỏ, báo · thu tiền: máy chủ lưu đúng giá gói. Hàng / gói là ví dụ (cây · bó 10 cây). Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PID = 'p5' + T, NM = 'Ống gói thử ' + T;
await call('POST', 'catalog/products', { id: PID, code: 'P5' + T, name: NM, alias: '', spec: '', brand: '', cat: 'dn-ong', base: 10000, floor: 0, costFix: 6000, gp: {}, warranty: 'Không',
  units: [{ n: 'cây', f: 1 }, { n: 'bó', f: 10, fixed: 89500 }], saleUnit: 'cây', buyUnit: 'cây' });
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: PID, v: 100 }] });

const br = await chromium.launch(), errs = [], seen = new Set();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const ln = () => pg.locator('[data-testid=line]').first(), tot = () => ln().getByTestId('ln-tot').inputValue(), pk = () => ln().locator('[data-pk]');
  const cartOpen = async () => { if (ph && !(await ln().isVisible())) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
    await pg.waitForSelector('[data-pid]'); await w(500); await esc();
    await pg.fill('#q', NM); await w(600); await pg.locator(`[data-pid="${PID}"]`).first().click({ position: { x: 20, y: 20 } }); await w();
    await cartOpen();
    const q = ln().getByLabel('Số lượng'); await q.fill('12'); await q.press('Enter'); await w();
    ok(await tot() === '120.000', `${W}: 12 cây đủ 1 bó: không tự áp gói, 120.000 · ${await tot()}`);
    ok(/1 bó \+ 2 cây: áp giá bó · −10\.500đ/.test(await pk().innerText()) && /Alt\+G/.test(await pk().innerText()) === (W >= 640) /* TOIUU-1: điện thoại ẩn chữ phím */, `${W}: nút gợi ý ngắn (POS-5b) "1 bó + 2 cây: áp giá bó · −10.500đ · Alt+G"`);
    await pk().click(); await w();
    ok(await tot() === '109.500' && /Giá sỉ theo gói · 1 bó \+ 2 cây/.test(await ln().innerText()) && /Về giá cây/.test(await pk().innerText()), `${W}: bấm áp → 109.500, dòng ghi "Giá sỉ theo gói · 1 bó + 2 cây"`);
    await ln().getByTestId('ln-name').click(); await pg.locator('#cart-lines').focus(); await kb.press('Alt+g'); await w();
    ok(await tot() === '120.000' && /Về giá cây/.test(await toast()), `${W}: Alt+G trên dòng → bỏ giá gói`);
    await kb.press('Alt+g'); await w();
    for (let i = 0; i < 3; i++) { await kb.press('-'); await w(250); }
    ok(await tot() === '90.000' && /Dưới một gói: đã bỏ giá gói/.test(await toast()) && !(await pk().count()), `${W}: giảm còn 9 cây → tự bỏ gói, báo, hết gợi ý`);
    for (let i = 0; i < 3; i++) { await kb.press('+'); await w(250); }
    await pk().click(); await w();
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=line]')].every((l) => l.scrollWidth <= l.clientWidth + 1)), `${W}: dòng giỏ không tràn`);
    await cartClose();
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(600);
    const inv = (await call('GET', 'sales/invoices')).invoices.find((x) => x.lines.some((l) => l.pid === PID) && !seen.has(x.no)); seen.add(inv?.no);
    ok(inv && +inv.lines.find((l) => l.pid === PID).total === 109500, `${W}: máy chủ lưu HĐ ${inv?.no}: 12 cây giá gói 109.500`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w();
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
