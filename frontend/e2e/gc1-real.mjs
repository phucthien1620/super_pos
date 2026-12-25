/* GC-1 · GN-6 trên MÁY CHỦ THẬT ("đồng ý GN-6C1…C2, GC-1C1…C3"), Chủ · 1440 / 390:
   GC-1 hộp Ghi chú dòng có "In ghi chú lên: Bill khách · Phiếu soạn (mặc định) · Phiếu giao", Space tick, dòng giỏ ghi "in: …" ·
   máy chủ giữ cờ in theo dòng HĐ → Giao nhận hiện + in ghi chú dòng chọn phiếu giao, ghi chú HĐ chọn phiếu giao ·
   GN-6 "Cần thu khi giao: X (gồm phí giao 30.000đ)" (chi tiết + dòng danh sách + phiếu in "(đã gồm phí giao)"), cửa hàng chịu: "không thu khách". Tên / tiền là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PH = '0906' + String(T).padStart(6, '0');
const cu = await call('POST', 'sales/customers', { name: 'Khách GC1 ' + T, type: 'than', phone: PH, limit: 0 });
const DL = (o = {}) => ({ on: true, name: 'Khách GC1 ' + T, phone: PH, addr: `${T} Lê Lợi`, note: '', fee: 30000, feeBy: 'Khách', cod: true, ...o });
const sell = (uid, lines, need, o = {}, x = {}) => call('POST', 'sales/invoices', { uid: uid + T, cid: cu.id, group: 'Lẻ', lines, need, pay: { cod: need }, discount: { type: 'vnd', val: 0 }, delivery: DL(o), ...x });
const ships = async () => (await call('GET', 'sales/ships?days=7')).ships;
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const txt = (s) => pg.locator(s).first().innerText();
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    /* GC-1C1 hộp ghi chú dòng */
    await pg.locator('#q').click(); await pg.fill('#q', 'keo'); await w(500); await kb.press('Enter'); await w(600); await esc();
    if (W < 1024 && !(await pg.locator('#cart-lines').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); }
    await pg.locator('#cart-lines').focus(); await kb.press('m'); await w(300); await kb.press('Enter'); await w(500);
    ok(await pg.getByTestId('ln-np').isVisible() && await pg.isChecked('[data-np=p]') && !(await pg.isChecked('[data-np=b]')) && !(await pg.isChecked('[data-np=s]')),
      `${W}: C1 hộp Ghi chú dòng có "In ghi chú lên", mặc định chỉ Phiếu soạn`);
    await pg.fill('#ln-t', 'bó riêng ' + T); await pg.focus('[data-np=s]'); await kb.press('Space'); await w(150);
    ok(await pg.isChecked('[data-np=s]') && await pg.evaluate(() => { const s = getComputedStyle(document.activeElement); return document.activeElement.dataset.np === 's' && s.outlineStyle !== 'none'; }),
      `${W}: C1 Space tick Phiếu giao, ô tick có viền focus`);
    ok(await pg.evaluate(() => { const m = document.querySelector('[data-modal]'); return m.scrollWidth <= m.clientWidth + 1; }), `${W}: hộp ghi chú không tràn`);
    await pg.locator('[data-modal] [data-save]').click(); await w(500);
    ok(/in: soạn · giao/.test(await txt('[data-testid=ln-np-t]')), `${W}: C2 dòng giỏ ghi "in: soạn · giao"`);
    /* GC-1C3 ghi chú HĐ */
    const h = await sell('gc1a' + W, [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000, note: 'bó riêng ' + T, np: 'bs' }, { pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000, note: 'kệ ' + T }], 78000, {},
      { note: 'gọi trước ' + T, nship: true });
    const hs = await sell('gc1b' + W, [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], 24000, { feeBy: 'Cửa hàng' });
    const sh = (await ships()).filter((s) => s.phone === PH), s1 = sh.find((s) => s.hd === h.no), s2 = sh.find((s) => s.hd === hs.no);
    await pg.evaluate((no) => { location.hash = '#/giao-nhan?pg=' + no; }, s1.no); await w(400); await pg.reload(); await w(2000);
    if (!(await pg.getByTestId('pg-cod').count())) { await esc(); await pg.click(`[data-pg="${s1.no}"]`); await w(600); }
    /* GN-6C1 */
    ok(/Cần thu khi giao: 78\.000đ \(gồm phí giao 30\.000đ\)/.test(await txt('[data-testid=pg-cod]')) && !/chịu\)/.test(await txt('[data-testid=pg-cod]')), `${W}: GN-6C1 "Cần thu khi giao: 78.000đ (gồm phí giao 30.000đ)"`);
    ok(new RegExp('Ghi chú: bó riêng ' + T).test(await txt('[data-testid=pg-lnote]')) && await pg.getByTestId('pg-lnote').count() === 1, `${W}: GC-1C2 phiếu giao hiện ghi chú dòng chọn "Phiếu giao" (dòng chỉ soạn thì không)`);
    await pg.getByTestId('pg-more').click(); await w(200); await pg.click('#pg-prt'); await w(500);
    { const t = await pg.locator('.prt').innerText();
      ok(/CẦN THU KHI GIAO/.test(t) && /\(số trên đã gồm phí giao\)/.test(t) && !/gồm phí giao\)\s*30\.000/.test(t) && t.includes('bó riêng ' + T) && !t.includes('kệ ' + T) && t.includes('gọi trước ' + T),
        `${W}: GN-6C2 / GC-1 phiếu giao in: cần thu + "(số trên đã gồm phí giao)" không kèm số, ghi chú dòng chọn giao, ghi chú HĐ`); }
    await pg.locator('[data-modal]').last().getByRole('button', { name: 'Đóng', exact: true }).click(); await w(300); await esc();
    ok(/thu 78\.000đ \(gồm phí 30\.000\)/.test(await txt(`[data-pg="${s1.no}"]`)), `${W}: GN-6C1 dòng danh sách "thu 78.000đ (gồm phí 30.000)"`);
    ok(/thu 24\.000đ · phí 30\.000đ cửa hàng chịu/.test(await txt(`[data-pg="${s2.no}"]`)), `${W}: GN-6C1 cửa hàng chịu: dòng danh sách ghi riêng, không cộng vào số thu`);
    await pg.click(`[data-pg="${s2.no}"]`); await w(600);
    ok(/Cần thu khi giao: 24\.000đ/.test(await txt('[data-testid=pg-cod]')) && /cửa hàng chịu · không thu khách/.test(await txt('[data-testid=pg-cod]')), `${W}: GN-6C1 chi tiết cửa hàng chịu: "không thu khách"`);
    await esc();
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/gc1-${W}.png` }).catch(() => {});
    ok(await fit(), `${W}: không tràn ngang`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/gc1-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
