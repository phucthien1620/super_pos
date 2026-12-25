/* TTN-1 đợt 2 trên MÁY CHỦ THẬT (wireframe ttn-1.html W4): gõ thành tiền ở điều chỉnh phiếu nhập (nợ NCC đúng số, ↺ về giá phiếu gốc),
   Cần mua (giá dự kiến = TT ÷ SL, ↺ về giá NCC lần trước), báo giá hàng tự do (đơn giá = TT ÷ SL), linh kiện báo giá sửa chữa (↺ về giá niêm yết).
   Hàng / số là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PID = 'tu' + T, NM = 'Van thử TT ' + T;
await call('POST', 'catalog/products', { id: PID, code: 'TU' + T, name: NM, alias: '', spec: '', brand: '', cat: 'dn-ong', base: 36000, floor: 0, costFix: 20000, gp: {}, warranty: 'Không',
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: PID, v: 100 }] });
const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC TT2 ' + T, phone: '0284' + String(T).padStart(6, '0'), term: 30 })).id;
const pn = await call('POST', 'purchase/receipts', { uid: 'ttn2' + T, sid, lines: [{ pid: PID, vid: null, unit: 'cái', qty: 7, price: 30000, dT: '%', dV: 0, upd: true }],
  dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 900], [390, 844]]) {
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H }, ...(ph ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const val = (s) => pg.locator(s).inputValue();
  let s = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(800); await esc();

    if (!ph) { /* điều chỉnh phiếu nhập: 7 × 30.000 = 210.000 → HĐ NCC 190.000 */
      s = 'điều chỉnh';
      await pg.getByText(pn.no, { exact: true }).first().click(); await w(600);
      await pg.getByTestId('pn-more').click(); await w(200); await pg.getByTestId('pn-dcn-open').click(); await pg.waitForSelector('#dc-t-0');
      ok(await val('#dc-t-0') === '210.000', `${W}: hộp điều chỉnh có ô Thành tiền 210.000`);
      await pg.fill('#dc-t-0', '190000'); await kb.press('Tab'); await w();
      ok(await val('#dc-t-0') === '190.000' && /20\.000/.test(await pg.getByTestId('dc-dn').innerText()) && await pg.getByTestId('dc-back-0').isVisible(), `${W}: gõ 190.000 → công nợ −20.000, có ↺ Về giá phiếu gốc`);
      await pg.getByTestId('dc-back-0').click(); await w();
      ok(await val('#dc-t-0') === '210.000' && !(await pg.getByTestId('dc-back-0').count()), `${W}: ↺ → về 210.000`);
      await pg.fill('#dc-t-0', '190000'); await kb.press('Tab'); await w();
      await pg.fill('#dc-why', 'HĐ NCC 190.000'); await pg.getByTestId('dc-ok').click(); await w(1500);
      const rc = (await call('GET', 'purchase')).rc.find((r) => r.no === pn.no);
      ok(rc?.payable === 190000 && rc.lines[0].tt === 190000, `${W}: máy chủ: ${pn.no} phải trả ${rc?.payable}, thành tiền chốt ${rc?.lines[0].tt}`);
      await esc();
    }

    s = 'Cần mua';
    await call('POST', 'purchase/need/add', { pid: PID, vid: null, qty: 7 });
    await pg.reload(); await w(1500); await esc();
    await pg.getByRole('tab', { name: /Cần mua/ }).click(); await w(600);
    const tt = pg.getByLabel('Thành tiền ' + NM, { exact: true }), gp = pg.getByLabel('Giá dự kiến ' + NM, { exact: true });
    await tt.fill('200000'); await tt.press('Enter'); await w(800);
    ok(await gp.inputValue() === '28.571' && await tt.inputValue() === '199.997', `${W}: Cần mua gõ 200.000 cho 7 → giá dự kiến 28.571 (làm tròn đồng) · ${await gp.inputValue()} / ${await tt.inputValue()}`);
    const back = pg.locator('[data-testid^=n-back-]');
    ok(await back.count() === 1, `${W}: có ↺ Về giá NCC lần trước`);
    if (ph) ok((await back.boundingBox()).height >= 43, `${W}: nút ↺ cao ≥ 44px`);
    await back.click(); await w(800);
    ok(await gp.inputValue() !== '28.571' && !(await back.count()), `${W}: ↺ → bỏ giá gõ tay (${await gp.inputValue()})`);
    ok(await fit(), `${W}: Cần mua không tràn`);
    await call('POST', 'purchase/need/drop', { items: [{ pid: PID, vid: null }], why: 'thử xong' }).catch(() => {});

    if (!ph) { /* báo giá: hàng tự do 3 cái, gõ thành tiền 100.000 */
      s = 'báo giá tự do';
      await pg.goto(BASE + '#/'); await w(1200); await esc();
      await pg.fill('#q', 'TU' + T); await kb.press('Enter'); await w(600);
      await (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(); await w(400);
      await pg.click('#qe-free-add'); await w(200);
      await pg.fill('#fr-n-0', 'Đồng hồ nước thử ' + T); await w(200);
      const q = pg.locator('[data-testid=qe-free] [aria-label="Số lượng"]').first(); await q.fill('3'); await q.press('Tab'); await w();
      await pg.fill('#fr-tt-0', '100000'); await pg.locator('#fr-tt-0').press('Tab'); await w();
      ok(await val('#fr-tt-0') === '100.000' && await val('#fr-p-0') === '33.333', `${W}: hàng tự do 3 cái gõ 100.000 → đơn giá 33.333, thành tiền giữ 100.000`);
      await esc();
    }

    s = 'linh kiện sửa chữa';
    const sc = await call('POST', 'svc/sc', { name: `Chú Tư TT ${W} ${T}`, phone: '0918 ' + String(T).slice(-3) + ' ' + String(W).slice(-3), items: [{ name: 'Máy bơm TT ' + T, kind: 'sc', tt: 'Trầy nắp', loi: 'rỉ nước' }] });
    await call('POST', `svc/sc/${sc.no}/step`, { i: 0, a: 'kiem' });
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, sc.no); await w(400); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${sc.no}"]`); await w(); }
    const card = pg.locator(`[data-it="${sc.no}-1"]`);
    await card.locator('[data-go=bg]').click(); await w();
    await pg.fill('#bg-kt', 'phốt mòn'); await pg.fill('#bg-c', '100000'); await kb.press('Tab');
    await pg.fill('#bg-l', NM); await w(500); await kb.press('Enter'); await w(300);
    await pg.fill('#bg-q-0', '3'); await pg.locator('#bg-q-0').press('Tab'); await w();
    ok(await val('#bg-q-tt-0') === '108.000', `${W}: linh kiện 3 × 36.000 = 108.000 · ${await val('#bg-q-tt-0')}`);
    await pg.fill('#bg-q-tt-0', '100000'); await pg.locator('#bg-q-tt-0').press('Tab'); await w();
    ok(await val('#bg-q-tt-0') === '100.000' && /Về giá niêm yết 36\.000/.test(await card.locator(`[data-gia="${PID}"]`).innerText()), `${W}: gõ 100.000 → giữ 100.000, có ↺ Về giá niêm yết 36.000`);
    await card.locator(`[data-gia="${PID}"] [data-g0]`).click(); await w();
    ok(await val('#bg-q-tt-0') === '108.000', `${W}: ↺ → về 108.000`);
    ok(await fit(), `${W}: phiếu sửa chữa không tràn`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n').slice(0, 2).join(' ')}`); await pg.screenshot({ path: `/tmp/claude-1001/s/752695087451/scratchpad/tt2-${W}.png` }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
