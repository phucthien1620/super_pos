/* DC-1 đợt 1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-22, wireframe dc-1.html bản 2), 1280 / 390 / 320. Tên, số là ví dụ.
   Sổ nợ anh X: Mở hết (DC-2) → món + "Giảm giá bill" + "Tổng · trả ngay · ghi nợ" · Theo HĐ còn nợ (các lần trả, Đã chọn) · Xuất Excel (tải file) · In A4
   · Sổ nợ anh A (mua hộ X, Y): tách theo người, "Thu nợ phần này" của X → hộp Thu nợ tick sẵn HĐ của X → phiếu thu "Còn nợ phần … 0" + "Còn nợ tổng"
   · sổ NCC: Chi tiết hàng phiếu nhập (Chiết khấu phiếu), Theo phiếu nhập còn nợ · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, mk = (n, o = {}) => call('POST', 'sales/customers', { name: n + ' ' + T, type: 'than', phone: '06' + String(T).padStart(5, '0') + (globalThis.sdtN = (globalThis.sdtN || 500) + 1), limit: 90000000, ...o });
const kp = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').base;
const vn = (n) => n.toLocaleString('vi-VN');
let seq = 0;
const sell = (o, q = 1, pay) => call('POST', 'sales/invoices', { uid: `dc1-${T}-${++seq}`, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: q, total: kp * q }], need: kp * q,
  pay: pay ?? { debt: kp * q }, discount: { type: 'vnd', val: 0 }, ...o });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.DC_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500;
  const A = await mk('Anh A DC ' + W), X = await mk('Anh X DC ' + W), Y = await mk('Anh Y DC ' + W);
  await sell({ cid: A.id }); await sell({ cid: X.id, buyer: A.id, payer: 'buyer' }, 2); await sell({ cid: Y.id, buyer: A.id, payer: 'buyer' });
  const hx = (await sell({ cid: X.id, need: kp * 3 - 2000, discount: { type: 'vnd', val: 2000 } }, 3, { cash: 10000, debt: kp * 3 - 12000 })).no; /* X tự mua: giảm 2.000, trả ngay 10.000 */
  const sid = (await call('POST', 'purchase/suppliers', { name: `NCC DC ${W} ${T}`, phone: '028' + String(T).padStart(5, '0') + String(W).slice(0, 2), term: 30 })).id;
  const pn = (await call('POST', 'purchase/receipts', { uid: `dc1p${W}${T}`, sid, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 10, price: 17000, dT: '%', dV: 0 }], dT: 'đ', dV: 5000, fee: 0,
    feeTo: 'other', feeBy: 'value', pay: 50000, payM: 'Tiền mặt' })).no;
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', acceptDownloads: true, viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard;
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay = () => pg.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll('[data-testid=dc-bar] *, [data-testid=dc-owed] *, [data-testid=cled] > *')) { const b = e.getBoundingClientRect(); if (b.width && b.right > innerWidth + 1 && !e.closest('.overflow-x-auto')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
    return [...new Set(bad)].slice(0, 5);
  });
  const t = (s) => pg.locator(s).first().innerText().then((x) => x.replace(/\s+/g, ' '));
  let st = '';
  try {
    st = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    st = 'sổ X chi tiết';
    await pg.goto(BASE + `#/doi-tac?kh=${X.id}&sub=no`); await pg.waitForSelector('[data-testid=dc-openall]'); await w(600);
    await pg.getByTestId('dc-openall').click(); await w(1200);
    const sub = await t(`[data-ref="${hx}"] + [data-testid=dc-sub]`);
    ok(/Keo dán ống 3 lon/.test(sub) && /Giảm giá bill −2\.000/.test(sub) && sub.includes(`Tổng ${vn(kp * 3 - 2000)} · trả ngay 10.000 · ghi nợ ${vn(kp * 3 - 12000)}`) && /Đã trả lúc mua \(Tiền mặt 10\.000\) −10\.000/.test(sub),
      `${W}: chi tiết HĐ "${sub.slice(0, 160)}"`);
    let L = await lay(); ok(!L.length, `${W}: sổ + chi tiết không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dc1-det-${W}.png`, fullPage: true }).catch(() => {});
    st = 'tham khảo (đợt 2)';
    const hoT = await t('[data-testid=cl-ho]');
    ok(await pg.locator('[data-testid=cl-ho] [data-ho]').count() === 1 && hoT.includes(A.name) && hoT.includes(vn(kp * 2)) && /không cộng/.test(hoT) && (await t('[data-testid=cl-end]')).includes(vn(kp * 3 - 12000)),
      `${W}: sổ X có phần tham khảo "anh A chịu nợ thay" ${vn(kp * 2)}, không cộng vào nợ X`);
    st = 'Excel';
    const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }), pg.getByTestId('dc-xls').first().click()]);
    ok(/^doi-chieu-anh-x-dc-/.test(dl.suggestedFilename()) && (await dl.createReadStream().then((s) => new Promise((r) => { let n = 0; s.on('data', (c) => { n += c.length; }); s.on('end', () => r(n)); }))) > 3000,
      `${W}: Xuất Excel → ${dl.suggestedFilename()}`);
    st = 'Theo HĐ còn nợ';
    await pg.locator('[data-dm=hd]').click(); await pg.waitForSelector('[data-testid=dc-owed]'); await w(800);
    const pays = await t(`[data-owed="${hx}"] + tr [data-testid=dc-pays]`);
    ok(/Trả lúc mua · Tiền mặt 10\.000$/.test(pays.trim()) && await pg.locator('[data-testid=dc-owed] [data-owed]').count() === 1, `${W}: theo HĐ còn nợ — chỉ HĐ X tự chịu nợ, "${pays}"`);
    ok((await t('[data-testid=dc-sel]')).includes(vn(kp * 3 - 12000)) && !(await pg.getByTestId('cl-rcn').count()), `${W}: Đã chọn = còn nợ, không có Chốt ở cách này`);
    await pg.getByTestId('dc-print').click(); await w(800);
    ok(await pg.locator('[data-modal]').filter({ hasText: 'ĐỐI CHIẾU CÔNG NỢ THEO HOÁ ĐƠN' }).count() === 1, `${W}: In A4 theo HĐ`);
    await esc();
    L = await lay(); ok(!L.length, `${W}: theo HĐ còn nợ không tràn ${L.join(' | ')}`);
    st = 'sổ A tách theo người';
    await pg.goto(BASE + `#/doi-tac?kh=${A.id}&sub=no`); await pg.waitForSelector('[data-pg]'); await w(600);
    const pgs = await pg.locator('[data-pg]').evaluateAll((es) => es.map((e) => e.dataset.pg));
    ok(pgs.join() === `me,cho:${X.id},cho:${Y.id}`, `${W}: tách theo người ${pgs.join(' · ')}`);
    await pg.locator(`[data-pg="cho:${X.id}"] [data-testid=cl-thu-g]`).click(); await pg.waitForSelector('#dt-save'); await w(800);
    await pg.locator('#dt-save').click(); await pg.waitForSelector('[data-testid=debt-gl]'); await w(400);
    const gl = await t('[data-testid=debt-rcp]');
    ok(/Còn nợ phần Mua hộ cho Anh X DC[^\n]* 0/.test(gl) && gl.includes(`Còn nợ tổng ${A.name} ${vn(kp * 2)}`), `${W}: phiếu thu "Còn nợ phần … 0" + "Còn nợ tổng ${vn(kp * 2)}"`);
    await esc(); await w(800);
    ok(!(await pg.locator(`[data-pg="cho:${X.id}"] [data-testid=cl-thu-g]`).count()) && (await t(`[data-pg="cho:${X.id}"]`)).includes(' 0'), `${W}: phần X còn 0, hết nút Thu`);
    st = 'X sau khi A trả';
    await pg.goto(BASE + `#/doi-tac?kh=${X.id}&sub=no`); await pg.waitForSelector('[data-testid=cl-ho]'); await w(600);
    ok(/trả đủ/.test(await t('[data-testid=cl-ho] [data-ho]')), `${W}: sổ X phần tham khảo → "trả đủ"`);
    st = 'hồ sơ A · Mua hộ / Giới thiệu';
    await pg.goto(BASE + `#/doi-tac?kh=${A.id}&sub=role`); await pg.waitForSelector('[data-testid=role-print]'); await w(600);
    await pg.locator('#role-ky').selectOption('all'); await w(800);
    await pg.getByTestId('role-print').click(); await w(800);
    ok(await pg.locator('[data-modal]').filter({ hasText: 'HOÁ ĐƠN MUA HỘ / GIỚI THIỆU' }).count() === 1, `${W}: In A4 HĐ mua hộ / giới thiệu`);
    await esc();
    const [d2] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }), pg.locator('[data-testid=role-out] [data-testid=dc-xls]').click()]);
    ok(/^hd-mua-ho-gioi-thieu-anh-a-dc-/.test(d2.suggestedFilename()), `${W}: Excel ${d2.suggestedFilename()}`);
    L = await lay(); ok(!L.length && !(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${W}: tab Mua hộ / Giới thiệu không tràn ${L.join(' | ')}`);
    st = 'NCC';
    await pg.goto(BASE + '#/mua-hang'); await w(800); await esc();
    if (await pg.getByRole('tab', { name: /Nhà cung cấp/ }).count()) await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click();
    await w(400); await pg.fill('#sup-q', `NCC DC ${W} ${T}`); await w(500); await pg.click(`[data-sid="${sid}"]`); await w(500);
    await pg.click('[data-nt=so]'); await w(800);
    await pg.getByTestId('dc-openall').click(); await w(1200);
    const ps = await t(`[data-ref="${pn}"] + [data-testid=dc-sub]`);
    ok(/Keo dán ống 10 lon (17\.000 )?170\.000/.test(ps) && /Chiết khấu phiếu −5\.000/.test(ps), `${W}: NCC chi tiết phiếu nhập "${ps.slice(0, 120)}"`);
    await pg.locator('[data-dm=hd]').click(); await pg.waitForSelector('[data-testid=dc-owed]'); await w(800);
    ok((await t(`[data-owed="${pn}"]`)).includes('115.000') && /Tiền mặt 50\.000/.test(await t(`[data-owed="${pn}"] + tr`)), `${W}: NCC theo phiếu nhập còn nợ 115.000, đã trả 50.000`);
    L = await lay(); ok(!L.length, `${W}: NCC không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dc1-ncc-${W}.png`, fullPage: true }).catch(() => {});
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dc1-err-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `DC1: ${fail} FAIL` : 'DC1: tất cả PASS');
process.exit(fail ? 1 : 0);
