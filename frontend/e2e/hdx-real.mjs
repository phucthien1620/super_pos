/* HDX-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-24, wireframe hdx-1.html) · 1280 / 390 / 320. HĐ khách có hồ sơ tên dài, hàng tên dài, ghi nợ:
   danh sách 2 dòng + nhãn Nợ · đầu khung số HĐ + Ghi nợ + Tổng · bảng thông tin · thanh nút Đổi / Trả · In lại · Mua lại · ⋯ (Khách báo thiếu, Mở thẻ khách) ·
   cột số không ngắt dòng · điện thoại 2 màn (‹ Danh sách, thanh nút dính đáy) · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const T = Date.now() % 100000, { call } = await asUser('Chủ');
const NM = `Công ty TNHH Xây dựng và Thương mại Phú Thịnh Phát công trình ${T}`;
const c = await call('POST', 'sales/customers', { name: NM, phones: [{ n: '09' + String(T).padStart(8, '0'), lb: 'Chính' }], limit: 5000000 });
await call('PUT', 'catalog/products/keo', { ...(await call('GET', 'catalog')).products.find((p) => p.id === 'keo') });
const inv = await call('POST', 'sales/invoices', { uid: 'hdx' + T, cid: c.id, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 12, total: 288000 }], need: 288000, pay: { cash: 200000, debt: 88000 }, discount: { type: 'vnd', val: 0 } });
const NO = inv.no;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 760, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-modal] *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }));
  const tx = async (s) => ((await pg.locator(s).first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ');
  let st = '';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1000);
    for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); }
    await pg.evaluate((no) => { location.hash = '#/?hd=' + no; }, NO); await w(1500);
    st = 'danh sách';
    const it = pg.locator('[data-testid=h-list] button').first();
    const lines = await it.evaluate((b) => [...b.children].filter((x) => x.getBoundingClientRect().height).map((x) => Math.round(x.getBoundingClientRect().height)));
    ok(lines.length >= 2 && lines[0] <= 24 && lines[1] <= 20 && /Nợ 88\.000/.test(await it.innerText()), `${W}: danh sách: dòng số HĐ + tổng, dòng giờ + khách (cắt …), nhãn Nợ (${lines.join('/')}px)`);
    if (ph) {
      ok(!(await pg.getByTestId('h-detail').count()), `${W}: điện thoại: chưa chọn → chỉ danh sách`);
      await it.click(); await w(500);
      ok(await pg.getByTestId('h-back').isVisible() && !(await pg.getByTestId('h-list').isVisible()), `${W}: bấm HĐ → màn chi tiết có "‹ Danh sách"`);
    }
    st = 'đầu khung';
    ok(/HĐ /.test(await tx('[data-testid=h-head]')) && /Ghi nợ 88\.000/.test(await tx('[data-testid=h-head]')) && /288\.000đ/.test(await tx('[data-testid=h-total]')), `${W}: đầu khung: HĐ + Ghi nợ + Tổng 288.000đ`);
    ok((await tx('[data-testid=h-info]')).includes('Phú Thịnh') && /Thu ngân/.test(await tx('[data-testid=h-info]')), `${W}: bảng thông tin Lúc · Nhóm giá · Khách · Thu ngân`);
    const acts = pg.getByTestId('h-acts'), at = await acts.evaluate((a) => [...a.children].filter((x) => x.getBoundingClientRect().width).map((x) => [x.innerText.trim(), Math.round(x.getBoundingClientRect().top)]));
    ok(new Set(at.map((x) => x[1])).size === 1 && /Đổi \/ Trả/.test(at[0][0]) && /In lại|In bill/.test(at[1][0]), `${W}: thanh nút 1 hàng: ${at.map((x) => x[0] || '⋯').join(' · ')}`);
    if (ph) ok(await acts.evaluate((a) => { const r = a.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.bottom > innerHeight - 90; }), `${W}: thanh nút dính đáy màn`);
    ok(await pg.locator('[data-testid=h-lines] td.whitespace-nowrap, [data-testid=h-lines] .whitespace-nowrap').evaluateAll((xs) => xs.every((x) => { const r = document.createRange(); r.selectNodeContents(x); return new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size <= 1; })), `${W}: cột số không ngắt dòng`);
    st = '⋯';
    await pg.getByTestId('h-more').click(); await w(250);
    const m = await tx('[role=menu]');
    ok(/Khách báo thiếu/.test(m) && /Mở thẻ khách/.test(m) && (!ph || /Mua lại/.test(m)), `${W}: ⋯ có Khách báo thiếu · Mở thẻ khách${ph ? ' · Mua lại' : ''}`);
    await kb.press('Escape'); await w(250);
    ok(!(await over()), `${W}: hộp Hoá đơn không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hdx-${W}.png` }).catch(() => {});
    if (ph) { await pg.getByTestId('h-back').click(); await w(400); ok(await pg.getByTestId('h-list').isVisible(), `${W}: ‹ Danh sách → về danh sách`); }
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hdx-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `hdx-real: ${fail} FAIL` : 'hdx-real: ALL PASS'); process.exit(fail ? 1 : 0);
