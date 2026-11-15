/* HM-1C4 Bổ sung vốn trên MÁY CHỦ THẬT ("đồng ý HM-1C4"), Chủ · 1440 / 390: hàng bán lúc chưa có vốn → Báo cáo "Bổ sung vốn" (chỉ Chủ) ·
   hộp gộp theo hàng + đơn vị, trống = bỏ qua, xem trước lãi / "lỗ" + "Lãi tăng" · Enter lưu → báo cáo tính lãi, HĐ không sửa, focus về nút. Tên / số tiền là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const id = `hm4${W}${T}`, nm = `Vít HM4 ${W} ${T}`;
  await call('POST', 'catalog/products', { id, code: 'HM4' + W + T, name: nm, alias: '', spec: '', brand: '', cat: 'dn-ong', floor: 0, gp: {}, warranty: 'Không', base: 10000,
    units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
  const no = (await call('POST', 'sales/invoices', { uid: id, cid: 'walk', group: 'Lẻ', lines: [{ pid: id, vid: null, unit: 'cái', qty: 3, total: 30000 }], need: 30000, pay: { cash: 30000 },
    discount: { type: 'vnd', val: 0 } })).no;
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.scrollWidth <= m.clientWidth + 1));
  const row = () => pg.locator(`[data-sup="${id}||cái"]`);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(600);
    await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(1500);
    ok(await pg.getByTestId('rp-sup').isVisible(), `${W}: C1 Báo cáo có nút "Bổ sung vốn" (Chủ, cạnh "Xem danh sách")`);
    await pg.getByTestId('rp-sup').click(); await w(800);
    ok(await row().count() === 1 && (await row().innerText()).includes(no) && await row().locator('input').inputValue() === '', `${W}: C2 dòng thiếu vốn gộp theo hàng + đơn vị, chưa có vốn hiện tại → ô trống`);
    await row().locator('input').fill('12000'); await w(200);
    ok(/-6\.000/.test(await row().locator('[data-lai]').innerText()) && /lỗ/.test(await row().locator('[data-lai]').innerText()), `${W}: xem trước lãi: vốn > giá bán → "lỗ"`);
    await row().locator('input').fill('7000'); await w(200);
    ok(/9\.000/.test(await row().locator('[data-lai]').innerText()) && /Lãi tăng/.test(await pg.getByTestId('sup-add').innerText()), `${W}: lãi 30.000 − 3 × 7.000 = 9.000, có "Lãi tăng"`);
    ok(await fit(), `${W}: hộp Bổ sung vốn không tràn`);
    await row().locator('input').press('Enter'); await w(1200);
    ok(!(await pg.getByTestId('sup').count()) && await pg.evaluate(() => document.activeElement?.id === 'rp-sup' || document.activeElement?.dataset.tab === 'dt'), `${W}: C3 Enter lưu, hộp đóng, focus về nút (hết dòng thiếu thì về tab Doanh thu)`);
    const h = (await call('GET', 'sales/invoices')).invoices.find((x) => x.no === no);
    ok(h.lines[0].c === 21000, `${W}: HĐ ${no} đọc vốn bổ sung 21.000 (HĐ không sửa)`);
    const left = (await call('GET', 'reports/sup')).rows.some((r) => r.k === `${id}||cái`);
    ok(!left, `${W}: dòng đã bổ sung không còn trong hộp`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/hm4-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/hm4-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
