/* NCT-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-05, wireframe nct-1.html W1–W3) · 1280 / 390 / 320. NCC, hàng, tiền là ví dụ.
   W3 ô Tặng: phiếu nhập có tặng → chi tiết "+ tặng", tồn cộng cả tặng, tiền HĐ chỉ SL mua · W2 NCC giảm giá HĐ 10% (HĐ đã trả đủ) → in phiếu giảm giá,
   phiếu ghi "đã giảm", NCC nợ cửa hàng · W1 thẻ NCC "NCC nợ cửa hàng" + Thu tiền NCC: gõ quá → báo, nút tắt; thu một phần → in phiếu thu, sổ quỹ + sổ nợ
   · W3 Nhận hàng tặng NCC… → phiếu 0đ, không nợ, chương trình. Nhân viên bị chặn (máy chủ). Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const { call: lan } = await asUser('Lan');
const T = Date.now() % 100000;
const st = async () => call('GET', 'purchase');
const debt = async (sid) => (await st()).debt?.[sid] ?? 0;
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const A = `nt${W}${T}`, NM = `Keo NCT ${W} ${T}`, SN = `NCC NCT ${W} ${T}`;
  await call('POST', 'catalog/products', { id: A, code: A.toUpperCase(), name: NM, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 15000, floor: 0, units: [{ n: 'lon', f: 1 }], saleUnit: 'lon', buyUnit: 'lon', warranty: 'Không', gp: {} });
  const sid = (await call('POST', 'purchase/suppliers', { name: SN, phone: '0281' + String(T).padStart(6, '0').slice(-6), term: 30 })).id;
  const pn = (await call('POST', 'purchase/receipts', { uid: `nt-${W}-${T}`, sid, lines: [{ pid: A, vid: null, unit: 'lon', qty: 10, tg: 1, km: 'Mua 10 tặng 1', price: 10000, dT: '%', dV: 0, upd: true }],
    dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 100000, payM: 'Tiền mặt' })).no;
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const txt = (s) => pg.locator(s).first().innerText().then((x) => x.replace(/\s+/g, ' ')).catch(() => '');
  const ncc = async () => { await esc(); await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(700); await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w(); if (!(await pg.locator('#sup-q').isVisible())) { await pg.getByRole('button', { name: 'Danh sách' }).first().click(); await w(); } await pg.fill('#sup-q', SN); await w(500); await pg.click(`[data-sid="${sid}"]`); await w(600); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();

    s = 'W3 ô Tặng';
    const r0 = (await st()).rc.find((r) => r.no === pn), p0 = (await call('GET', 'catalog')).products.find((p) => p.id === A);
    ok(r0.payable === 100000 && r0.lines[0].tg === 1 && p0.stock === 11, `${W}: phiếu có tặng: phải trả ${r0.payable} (chỉ SL mua), tồn ${p0.stock} = 10 + tặng 1`);
    await pg.evaluate((no) => { location.hash = '#/mua-hang?no=' + no; }, pn); await w(1200);
    ok(/\+ tặng 1/.test(await txt('[data-testid=pn-det-tg]')), `${W}: chi tiết phiếu nhập ghi "+ tặng 1"`);

    s = 'W2 NCC giảm giá HĐ';
    if (await pg.getByTestId('pn-gh-btn').isVisible()) await pg.getByTestId('pn-gh-btn').click(); else { await pg.getByTestId('pn-more').click(); await pg.getByTestId('pn-gh-open').click(); } /* MH-13: điện thoại nút này trong ⋯ */
    await pg.waitForSelector('#gh-v'); await w(300);
    ok(!(await lay()), `${W}: hộp NCC giảm giá HĐ không tràn`);
    await pg.fill('#gh-v', '10'); await w(200);
    ok(/10\.000đ/.test(await txt('[data-testid=gh-amt]')) && /HĐ đã trả đủ/.test(await txt('[data-testid=gh-sum]')), `${W}: 10% = "${await txt('[data-testid=gh-amt]')}", "${(await txt('[data-testid=gh-sum]')).slice(0, 60)}"`);
    await pg.click('#gh-ok'); await w(300);
    ok(/lý do/i.test(await txt('[data-testid=gh] .alert.bad')), `${W}: thiếu lý do → báo`);
    await pg.fill('#gh-why', 'NCC giảm cuối tháng'); await pg.click('#gh-ok'); await w(1500);
    ok(/PHIẾU NCC GIẢM GIÁ HOÁ ĐƠN/.test(await txt('.prt-tt')), `${W}: lưu → in phiếu giảm giá`);
    await esc();
    ok(await debt(sid) === -10000 && /đã giảm 10\.000 · GH\d+/.test(await txt('[data-testid=pn-gh-tag]')), `${W}: nợ NCC ${await debt(sid)} (NCC nợ cửa hàng), phiếu "${await txt('[data-testid=pn-gh-tag]')}"`);

    s = 'W1 Thu tiền NCC';
    await ncc();
    ok(/NCC nợ cửa hàng/.test(await txt('[data-testid=sup-debt-l]')) && /^10\.000đ$/.test(await txt('[data-testid=sup-debt]')), `${W}: thẻ NCC "${await txt('[data-testid=sup-debt-l]')} ${await txt('[data-testid=sup-debt]')}" (không số âm)`);
    await pg.getByTestId('sup-ct').click(); await pg.waitForSelector('#ct-a'); await w(300);
    ok(!(await lay()), `${W}: hộp Thu tiền NCC không tràn`);
    await pg.fill('#ct-a', '20000'); await w(300);
    ok(await pg.getByTestId('ct-over').isVisible() && await pg.locator('#ct-ok').isDisabled(), `${W}: gõ 20.000 > 10.000 → báo dưới ô, nút Lưu tắt`);
    await pg.fill('#ct-a', '6000'); await pg.getByRole('radio', { name: 'Chuyển khoản' }).click(); await pg.fill('#ct-n', 'NCC chuyển khoản'); await pg.click('#ct-ok'); await w(1500);
    ok(/PHIẾU THU/.test(await txt('.prt-tt')), `${W}: lưu → in phiếu thu`);
    await esc();
    const led = await call('GET', `purchase/suppliers/${sid}/ledger`);
    ok(await debt(sid) === -4000 && led.rows.some((x) => x.k === 'thu' && x.inc === 6000) && led.rows.some((x) => x.k === 'gh' && x.dec === 10000), `${W}: sổ nợ có dòng thu 6.000 + giảm HĐ 10.000, NCC còn nợ 4.000`);
    ok(await lan('POST', 'purchase/collect', { sid, amt: 1000 }).then(() => false, (e) => /403/.test(String(e))) && await lan('POST', `purchase/receipts/${pn}/gh`, { t: 'đ', v: 1000, why: 'x' }).then(() => false, (e) => /403/.test(String(e))), `${W}: nhân viên bị chặn thu tiền / giảm giá HĐ (máy chủ)`);

    s = 'W3 Nhận hàng tặng NCC';
    await ncc();
    await pg.getByTestId('sup-more').click(); await w(200); await pg.getByTestId('sup-lt').click(); await pg.waitForSelector('#pn-f'); await w(500);
    ok(/Nhận hàng tặng NCC/.test(await txt('[data-modal]')) && await pg.getByTestId('pn-lt').isVisible(), `${W}: mở "Nhận hàng tặng NCC" phiếu 0đ`);
    await pg.fill('#pn-lt-km', 'Mua 10 tặng 1 quý 4'); await pg.fill('#pn-f', A.toUpperCase()); await w(500); await kb.press('Enter'); await w(500);
    await pg.fill('#pn-q-0', '2'); await kb.press('Tab'); await w(400);
    ok(await pg.inputValue('#pn-p-0') === '0', `${W}: giá dòng = 0`);
    ok(!(await lay()), `${W}: phiếu tặng không tràn`);
    await pg.getByTestId('pn-ok').click(); await pg.waitForSelector('[data-testid=pn-done]', { timeout: 8000 }).catch(() => {}); await w(600);
    const r2 = (await st()).rc.find((r) => r.sid === sid && r.late);
    ok(!!r2 && r2.payable === 0 && r2.late === 'Mua 10 tặng 1 quý 4' && await debt(sid) === -4000, `${W}: phiếu ${r2?.no ?? '—'} 0đ, chương trình "${r2?.late ?? ''}", nợ NCC không đổi`);
    ok((await call('GET', 'catalog')).products.find((p) => p.id === A).stock === 13, `${W}: tồn + 2 tặng`);
    await esc();
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 4).join(' ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'NCT-1: tất cả đạt');
process.exit(fail ? 1 : 0);
