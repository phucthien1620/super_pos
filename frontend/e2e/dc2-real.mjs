/* DC-2 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-23, wireframe dc-2.html), 1280 / 390 / 320. Tên, số là ví dụ.
   Anh A mua hộ X (2 HĐ) + tự mua (giá khác) · một phiếu thu gạch cả HĐ của X lẫn HĐ riêng (như ảnh góp ý):
   chip Phần "Mua hộ cho X" → Mở hết → dòng Thu nợ chỉ gạch HĐ của X + "Phiếu thu tổng … còn lại trả HĐ khác" · In A4: Người chịu nợ / Phần, không có HĐ riêng ·
   tab ←/→ · tab Bảng kê: theo HĐ, Gộp cùng mặt hàng (nhiều giá → dòng con), In, Excel · NCC bảng kê · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, mk = (n, o = {}) => call('POST', 'sales/customers', { name: n + ' ' + T, type: 'than', phone: '07' + String(T).padStart(5, '0') + (globalThis.sdtN = (globalThis.sdtN || 500) + 1), limit: 90000000, ...o });
const kp = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').base, k2 = kp + 1000;
const vn = (n) => n.toLocaleString('vi-VN');
let seq = 0;
const sell = (o, q, tot) => call('POST', 'sales/invoices', { uid: `dc2-${T}-${++seq}`, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: q, total: tot }], need: tot,
  pay: { debt: tot }, discount: { type: 'vnd', val: 0 }, ...o });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.DC_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500;
  const A = await mk('Anh A DC2 ' + W), X = await mk('Cty X DC2 ' + W);
  const x1 = (await sell({ cid: X.id, buyer: A.id, payer: 'buyer' }, 2, kp * 2)).no, x2 = (await sell({ cid: X.id, buyer: A.id, payer: 'buyer' }, 1, kp)).no;
  const a1 = (await sell({ cid: A.id }, 3, k2 * 3)).no; /* A tự mua, giá khác */
  await call('POST', 'sales/receipts', { cid: A.id, pay: { cash: kp * 2 + k2 }, alloc: [{ no: x1, amt: kp * 2 }, { no: a1, amt: k2 }] });
  const sid = (await call('POST', 'purchase/suppliers', { name: `NCC DC2 ${W} ${T}`, phone: '029' + String(T).padStart(5, '0') + String(W).slice(0, 2), term: 30 })).id;
  await call('POST', 'purchase/receipts', { uid: `dc2p${W}${T}`, sid, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 10, price: 17000, dT: '%', dV: 0 }], dT: 'đ', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', acceptDownloads: true, viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard;
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay = () => pg.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll('[data-testid=dc-bar] *, [data-testid=dc-bk] *, [data-testid=cl-grp] *, [data-testid=cled] > *')) { const b = e.getBoundingClientRect(); if (b.width && b.right > innerWidth + 1 && !e.closest('.overflow-x-auto')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
    return [...new Set(bad)].slice(0, 5);
  });
  const t = (s) => pg.locator(s).first().innerText().then((x) => x.replace(/\s+/g, ' '));
  let st = '';
  try {
    st = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    st = 'phần mua hộ X';
    await pg.goto(BASE + `#/doi-tac?kh=${A.id}&sub=no`); await pg.waitForSelector(`[data-testid=cl-grp] [data-g="cho:${X.id}"]`); await w(600);
    await pg.locator(`[data-g="cho:${X.id}"]`).click(); await w(400);
    ok(await pg.locator(`[data-g="cho:${X.id}"]`).getAttribute('aria-pressed') === 'true' && !(await pg.locator(`[data-ref="${a1}"]`).count()), `${W}: chip "Mua hộ cho X" → sổ không có HĐ riêng ${a1}`);
    await pg.getByTestId('dc-openall').click(); await w(1200);
    const rc = pg.locator('[data-lt=tn]').first();
    const rs = await rc.locator('xpath=following-sibling::tr[1]').innerText().then((x) => x.replace(/\s+/g, ' '));
    ok(rs.includes(`Gạch: ${x1} ${vn(kp * 2)}`) && !rs.includes(a1) && rs.includes(`Phiếu thu tổng ${vn(kp * 2 + k2)}`) && rs.includes(`${vn(k2)} còn lại trả HĐ khác`), `${W}: dòng Thu nợ chỉ gạch HĐ của X + dòng tổng phiếu "${rs.slice(0, 150)}"`);
    ok(!(await rc.innerText()).includes(vn(kp * 2 + k2)), `${W}: dòng Thu nợ không ghi số tiền cả phiếu`);
    ok(await pg.locator(`[data-ref="${x1}"] + [data-testid=dc-sub] [data-testid=dc-it]`).count() === 1 && /Keo dán ống/.test(await t(`[data-ref="${x1}"] + [data-testid=dc-sub]`)), `${W}: món HĐ thành bảng con`);
    ok(await pg.getByTestId('cl-rcn').isDisabled(), `${W}: đang xem một phần → Chốt mờ`);
    let L = await lay(); ok(!L.length, `${W}: sổ một phần không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dc2-so-${W}.png`, fullPage: true }).catch(() => {});
    st = 'in một phần';
    await pg.getByTestId('cl-print').click(); await w(1200);
    const pv = (await pg.locator('[data-modal]').last().innerText()).replace(/\s+/g, ' ');
    ok(pv.includes('Người chịu nợ ' + A.name) && pv.includes('Phần Mua hộ cho ' + X.name) && !pv.includes(a1) && pv.includes('còn lại trả HĐ khác') && !pv.includes('lập:'),
      `${W}: In A4: Người chịu nợ / Phần, Thu nợ không có HĐ riêng, bỏ "lập:"`);
    await esc();
    st = 'tab bằng phím';
    await pg.locator('[data-dm=ky]').focus(); await kb.press('ArrowRight'); await w(600);
    ok(await pg.locator('[data-dm=hd]').getAttribute('aria-selected') === 'true' && await pg.locator('[data-testid=dc-owed]').count() === 1, `${W}: → chuyển sang tab HĐ cần thanh toán`);
    st = 'bảng kê phần X';
    await kb.press('ArrowRight'); await pg.waitForSelector('[data-testid=bk-sum]'); await w(600);
    ok(await pg.locator('[data-testid=bk-list] [data-bh]').count() === 1 && (await t('[data-testid=bk-sum]')).includes('CÒN PHẢI THANH TOÁN ' + vn(kp)), `${W}: bảng kê phần X: 1 HĐ còn nợ ${x2}, còn ${vn(kp)}`);
    st = 'bảng kê tất cả + gộp';
    await pg.locator('[data-testid=cl-grp] [data-g=""]').click(); await w(1200);
    const left = kp + k2 * 2;
    ok(await pg.locator('[data-testid=bk-list] [data-bh]').count() === 2 && (await t('[data-testid=bk-sum]')).includes(vn(left)), `${W}: Tất cả: 2 HĐ, còn ${vn(left)}`);
    if (ph) ok((await t('[data-testid=bk-list] [data-bl=i]')).includes('×'), `${W}: điện thoại: dòng 2 "SL ĐVT × giá"`);
    ok(await pg.locator('[data-testid=bk-list] [data-bs-sum]').count() === 2 && /^Cộng HD\d+: .*còn nợ/.test(await t('[data-testid=bk-list] [data-bs-sum]')), `${W}: dòng Cộng HĐ là chữ trải ngang (không ở cột Thành tiền)`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dc2-bkhd-${W}.png`, fullPage: true }).catch(() => {});
    await pg.getByTestId('bk-gop').check(); await w(400);
    const g = await t('[data-testid=bk-list] [data-bl=i]');
    ok(g.includes(`${vn(kp)}–${vn(k2)}`) || ph, `${W}: gộp: khoảng giá ${vn(kp)}–${vn(k2)}`);
    ok(await pg.locator('[data-testid=bk-list] [data-bl=c]').count() === 2 && /\(\d/.test(await t('[data-testid=bk-list] [data-bl=c]')), `${W}: gộp: 2 dòng con theo giá, số trong ngoặc`);
    L = await lay(); ok(!L.length, `${W}: bảng kê không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dc2-bk-${W}.png`, fullPage: true }).catch(() => {});
    await pg.getByTestId('bk-print').click(); await w(800);
    ok(await pg.locator('[data-modal]').filter({ hasText: 'BẢNG KÊ HÀNG HOÁ CẦN THANH TOÁN' }).count() === 1, `${W}: In bảng kê A4`);
    await esc();
    const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }), pg.locator('[data-testid=dc-bk] [data-testid=dc-xls]').click()]);
    ok(/^bang-ke-anh-a-dc2-/.test(dl.suggestedFilename()), `${W}: Excel ${dl.suggestedFilename()}`);
    st = 'NCC bảng kê';
    await pg.goto(BASE + '#/mua-hang'); await w(800); await esc();
    if (await pg.getByRole('tab', { name: /Nhà cung cấp/ }).count()) await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click();
    await w(400); await pg.fill('#sup-q', `NCC DC2 ${W} ${T}`); await w(500); await pg.click(`[data-sid="${sid}"]`); await w(500);
    await pg.click('[data-nt=so]'); await w(800);
    await pg.locator('[data-dm=bk]').click(); await pg.waitForSelector('[data-testid=bk-sum]'); await w(600);
    ok(/Keo dán ống/.test(await t('[data-testid=bk-list]')) && (await t('[data-testid=bk-sum]')).includes('170.000'), `${W}: NCC bảng kê phiếu nhập 170.000`);
    L = await lay(); ok(!L.length, `${W}: NCC không tràn ${L.join(' | ')}`);
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dc2-err-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `DC2: ${fail} FAIL` : 'DC2: tất cả PASS');
process.exit(fail ? 1 : 0);
