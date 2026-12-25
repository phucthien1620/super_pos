/* PKH-2 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-02, wireframe pkh-2.html W1–W2) · 1280 / 390 / 320. Tên, SĐT là ví dụ.
   Khách mua nhanh gõ từ 6 số → gợi ý khách (khớp giữa số, cả số phụ) · Esc đóng tạm, bấm lại ô → hiện lại · ↓ Enter chọn khách
   · quét mã → hàng vào giỏ, ô tìm trống, đầu lưới dải "Vừa quét" (ô hàng + hàng đi kèm) · gõ chữ khác / × → ẩn. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = String(Date.now() % 100000).padStart(5, '0');
const cat = await call('GET', 'catalog'), keo = cat.products.find((p) => p.code === 'KEO-100');
const mate = cat.products.find((p) => p.id !== keo.id && !p.variants && (p.st ?? 'ban') === 'ban' && !p.nopos && !p.svc);
if (!cat.links.some((l) => (l.a === keo.id && l.b === mate.id) || (l.b === keo.id && l.a === mate.id))) await call('POST', 'catalog/links', { a: keo.id, b: mate.id, bv: '' });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const K6 = T.slice(-3) + String(W).slice(-3); /* 6 số chung ở giữa SĐT hai khách */
  const NM = `Anh Ba Gợi Ý ${W} ${T}`, NM2 = `Chị Tư Số Phụ ${W} ${T}`;
  await call('POST', 'sales/customers', { name: NM, type: 'than', group: 'Lẻ', member: false, phone: '091' + K6 + '9', limit: 0, debt: 0, points: 0, notes: [], billOpts: {} });
  await call('POST', 'sales/customers', { name: NM2, type: 'than', group: 'Lẻ', member: false, phone: '0388' + String(W).slice(-3) + T.slice(-3), phones: [{ n: '0388' + String(W).slice(-3) + T.slice(-3), lb: 'Chính' }, { n: '0' + '7' + K6 + '12', lb: 'Chồng' }], limit: 0, debt: 0, points: 0, notes: [], billOpts: {} });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const cart = async () => { if (ph && !(await pg.locator('#c-name').isVisible()) && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const wo = async () => { if (ph && !(await pg.locator('#w-name').count())) { await pg.click('#c-name'); await w(300); } }; /* GIO-2: điện thoại Tên · SĐT gập trong khung khách */
  const drop = async () => { if (ph) { await pg.getByTestId('c-more').click(); await w(300); await pg.getByTestId('c-drop-m').click(); } else await pg.click('#c-drop'); }; /* GIO-2: điện thoại × bỏ khách trong +▾ */
  const grid = async () => { if (ph && await pg.locator('#c-name').isVisible()) { await kb.press('Escape'); await w(300); } };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    s = 'W2 vừa quét';
    await pg.fill('#q', 'KEO-100'); await kb.press('Enter'); await w(700); await esc();
    const st = pg.getByTestId('scan-strip');
    ok(await st.isVisible() && await pg.inputValue('#q') === '' && (await st.innerText()).includes(keo.name) && await st.locator(`[data-pid="${mate.id}"]`).count() >= 1,
      `${W}: quét mã → ô tìm trống, dải "Vừa quét" có ${keo.name} + hàng đi kèm ${mate.name}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pkh2-scan-${W}.png` });
    ok(!(await lay()), `${W}: dải Vừa quét không tràn`);
    await pg.fill('#q', 'ong'); await w(300);
    ok(await st.count() === 0, `${W}: gõ chữ khác → dải ẩn`);
    await pg.fill('#q', ''); await w(200);
    ok(await st.count() === 0, `${W}: xoá chữ → dải không tự hiện lại`);
    await pg.fill('#q', 'KEO-100'); await kb.press('Enter'); await w(700); await esc();
    await pg.getByTestId('scan-x').click(); await w(200);
    ok(await st.count() === 0, `${W}: × → ẩn dải`);
    s = 'W1 gợi ý SĐT';
    await cart();
    await wo(); await pg.fill('#w-phone', K6.slice(0, 5)); await w(300);
    ok(await pg.getByTestId('ph-sug').count() === 0, `${W}: 5 số → chưa gợi ý`);
    await pg.fill('#w-phone', K6.slice(0, 3) + ' ' + K6.slice(3)); await w(400);
    const tx = await pg.getByTestId('ph-sug').innerText();
    ok(tx.includes(NM) && tx.includes(NM2) && await pg.getByTestId('ph-opt').count() <= 20, `${W}: gõ 6 số giữa SĐT → gợi ý ${NM} và ${NM2} (số phụ), ≤ 20 dòng`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pkh2-sug-${W}.png` });
    ok(!(await lay()), `${W}: danh sách gợi ý không tràn`);
    await kb.press('Escape'); await w(200);
    ok(await pg.getByTestId('ph-sug').count() === 0 && await pg.locator('#w-phone').count() === 1, `${W}: Esc → đóng tạm, vẫn khách mua nhanh`);
    await pg.click('#w-phone'); await w(300);
    ok(await pg.getByTestId('ph-sug').count() === 1, `${W}: bấm lại ô SĐT → hiện lại gợi ý`);
    const i2 = await pg.getByTestId('ph-opt').evaluateAll((es, n) => es.findIndex((e) => e.innerText.includes(n)), NM2);
    for (let i = 0; i < i2; i++) await kb.press('ArrowDown');
    await kb.press('Enter'); await w(500);
    ok((await pg.locator('#c-name').innerText()).includes(NM2), `${W}: ↓ Enter → chọn ${NM2}`);
    await drop(); await w(300);
    await grid();
    s = 'W2 sau thanh toán';
    await pg.fill('#q', 'KEO-100'); await kb.press('Enter'); await w(700); await esc();
    ok(await pg.getByTestId('scan-strip').count() === 1, `${W}: quét lại → có dải Vừa quét`);
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300); await pg.click('#py-ok'); await w(1500); await esc(); await grid();
    ok(await pg.getByTestId('scan-strip').count() === 0, `${W}: thanh toán xong → dải Vừa quét ẩn, chờ lượt sau`);
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.slice(0, 600).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `PKH2: ${fail} lỗi` : 'PKH2: tất cả đạt');
process.exit(fail ? 1 : 0);
