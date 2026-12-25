/* PTT-1 trên MÁY CHỦ THẬT ("đồng ý PTT-1" 2026-11-24, wireframe ptt-1.html): Đơn mua › Trả trước… (phiếu chi gắn đơn) → nhãn + dải bước + tổng ·
   NCC gửi nhà xe có hẹn tới (trễ → Việc cần làm) · Đã nhận ở nhà xe (người lấy, thiếu kiện) · Nhận hàng: tự trừ trả trước, còn phải trả ·
   thẻ NCC: Trả trước… tạo đơn nhanh, mục "Đã trả trước, chờ hàng". 1280 / 390 / 320. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, yday = new Date(Date.now() - 2 * 864e5).toLocaleDateString('sv');
const xe = (await call('POST', 'sales/drivers', { name: 'Xe PTT ' + T, phone: '0907' + String(T).padStart(6, '0'), kind: 'nx' })).id;
const S = async () => call('GET', 'purchase');
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 860], [390, 844], [320, 640]]) {
  const sid = (await call('POST', 'purchase/suppliers', { name: `NCC PTT ${W} ${T}`, phone: '0282' + String(T + W).padStart(6, '0'), term: 30 })).id;
  const no = (await call('POST', 'purchase/orders', { orders: [{ sid, lines: [{ pid: 'keo', vid: null, unit: 'thùng', qty: 2, price: 400000 }] }] })).nos[0];
  const ctx = await br.newContext({ viewport: { width: W, height: H }, ...(W < 1000 ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((e) => e.scrollWidth <= e.clientWidth + 1));
  const dm = async () => { await pg.evaluate((x) => { location.hash = '#/mua-hang?no=' + x; }, no); await w(1300); await esc();
    if (!(await pg.getByTestId('po-more').isVisible().catch(() => false))) { await pg.getByText(no).first().click(); await w(); } };
  let st = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    st = 'trả trước';
    await dm();
    await pg.getByTestId('po-more').click(); await pg.getByTestId('po-pp').click(); await w(500);
    ok(/800\.000/.test(await pg.inputValue('#pp-a')) && /Tổng đơn 800\.000/.test(await pg.getByTestId('pp-sum').innerText()), `${W}: C1 hộp Trả trước điền sẵn còn phải trả 800.000`);
    await pg.fill('#pp-a', '600.000'); await pg.fill('#pp-note', 'cọc PTT'); await w(200);
    ok(await noX(), `${W}: hộp Trả trước không tràn`);
    await kb.press('Control+s'); await w(1500);
    let o = (await S()).po.find((x) => x.no === no);
    ok(o.pre?.[0] === 600000 && !(await pg.locator('[data-modal]').count()), `${W}: C1 Ctrl+S lưu phiếu chi trả trước 600.000 gắn ${no}`);
    ok(/Đã trả trước 600\.000 · chờ hàng/.test(await pg.getByTestId('po-pre').innerText()) && /Còn phải trả\s*200\.000/.test(await pg.getByTestId('po-tot').innerText())
      && /Đã trả trước/.test(await pg.getByTestId('po-flow').innerText()), `${W}: C1 nhãn, dải bước, Tổng đơn − Đã trả trước = Còn phải trả 200.000`);
    st = 'nhà xe';
    await call('POST', `purchase/orders/${no}/xe`, { xe, k: 3, d: yday, hen: yday, cuocBy: 'ncc' });
    await pg.evaluate(() => { location.hash = '#/'; }); await w(300); await pg.reload(); await w(1500); await esc();
    await kb.press('Alt+j'); await w(800);
    const rr = pg.locator(`[data-rid="xe${no}"]`);
    ok(await rr.count() === 1 && /trễ hẹn \d+ ngày/.test(await rr.innerText()) && /đã trả trước 600\.000/.test(await rr.innerText()), `${W}: C2 nhà xe quá hẹn tới → Việc cần làm "trễ hẹn", ghi tiền đã trả trước`);
    await esc();
    await dm();
    await pg.getByTestId('po-lay').click(); await w(400);
    await pg.fill('#lay-k', '2'); await w(200);
    ok(await pg.getByTestId('lay-thieu').isVisible(), `${W}: C2 nhận 2 / 3 kiện → báo thiếu 1 kiện`);
    await pg.click('#lay-ok'); await w(1500);
    o = (await S()).po.find((x) => x.no === no);
    ok(o.xe.lay && o.xe.layK === 2 && o.xe.layBy === 'Chủ', `${W}: C2 máy chủ: đã nhận ở nhà xe (Chủ, 2 kiện)`);
    st = 'nhập kho';
    await pg.getByTestId('po-recv').click(); await w(1500);
    if (await pg.locator('[data-modal] [data-testid=pn-pick]').count()) { await kb.press('Escape'); await w(400); }
    if (await pg.getByTestId('pn-du-all').count()) { await pg.getByTestId('pn-du-all').click(); await w(300); } /* NHK-1: đếm từ 0 */ 
    const pre = pg.getByTestId('pn-pre');
    ok(/Trừ trả trước[\s\S]*−600\.000/.test(await pre.innerText()) && /Còn phải trả\s*200\.000/.test(await pre.innerText()), `${W}: C3 phiếu nhập: Trừ trả trước −600.000, còn phải trả 200.000`);
    const wide = await pg.evaluate(() => [...document.querySelectorAll('[data-modal] *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible').slice(0, 3).map((e) => e.tagName + '.' + String(e.className).slice(0, 60)));
    ok(await noX(), `${W}: hộp Nhận hàng không tràn ${wide.join(' | ')}`);
    await kb.press('Control+Enter'); await w(2500);
    const s1 = await S(); o = s1.po.find((x) => x.no === no);
    const rc = s1.rc.find((x) => x.no === o.recs?.at(-1));
    ok(o.st === 'Hoàn tất' && rc?.paid === 600000 && !s1.pre.w[sid] && !s1.pre.h[sid], `${W}: C3 nhập kho: phiếu ${rc?.no} đã trả 600.000 từ tiền trả trước, hết "chờ hàng"`);
    await esc();
    st = 'thẻ NCC';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(500); await pg.evaluate((x) => { location.hash = '#/mua-hang?ncc=' + x; }, sid); await w(1500); await esc();
    if (!(await pg.getByTestId('sup-more').isVisible().catch(() => false))) { await pg.getByText(`NCC PTT ${W} ${T}`).first().click(); await w(); }
    await pg.getByTestId('sup-more').click(); await w(200); await pg.getByTestId('sup-pp').click(); await w(400);
    ok(await pg.inputValue('#pp-po') === '', `${W}: C1 NCC chưa có đơn mở → "Tạo đơn nhanh"`);
    await pg.fill('#pp-a', '100.000'); await pg.click('#pp-ok'); await w(1500);
    const s2 = await S();
    ok(s2.pre.w[sid] === 100000 && s2.po.some((x) => x.sid === sid && x.lines.length === 0 && x.pre?.[0] === 100000), `${W}: C1 đơn nhanh + phiếu chi trả trước 100.000`);
    ok(/100\.000/.test(await pg.getByTestId('sup-prew').innerText().catch(() => '')), `${W}: C4 thẻ NCC: "Đã trả trước, chờ hàng 100.000"`);
    ok(await noX(), `${W}: không tràn ngang`);
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ptt-err-${W}.png` }).catch(() => {}); }
  if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ptt-${W}.png`, fullPage: true }).catch(() => {});
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ptt-real: ALL PASS');
process.exit(fail ? 1 : 0);
