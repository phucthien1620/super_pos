/* R1 Báo cáo trên MÁY CHỦ THẬT ("đồng ý R-C1", wireframe bao-cao.html): ☰ › Báo cáo (Chủ) · thẻ số = máy chủ, dòng Cộng = thẻ · kỳ 7 ngày / tháng trước
   đúng số cột · chạm cột → số + chọn dòng · chia theo nhóm / thanh toán · dòng chưa có vốn · bán chạy / chậm · công nợ theo tuổi (cộng = tổng) · quỹ & tồn ·
   In A4 · nhân viên ngoài: không có mục, vào thẳng bị chặn · chống tràn 1440 + 390 (bảng cuộn trong khung). */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, pid = 'r1x' + T, f = (n) => Math.round(n).toLocaleString('vi-VN');
/* hàng mới chưa có vốn → bán 1 cái: dòng "chưa có vốn" */
await call('POST', 'catalog/products', { id: pid, code: 'R1X-' + T, name: 'Hàng chưa vốn ' + T, cat: 'dn-van', base: 15000, floor: 0, alias: '', spec: '', brand: '', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid, v: 5 }] });
await call('POST', 'sales/invoices', { uid: 'r1-' + T, cid: 'walk', group: 'Lẻ', lines: [{ pid, vid: null, unit: 'cái', qty: 1, total: 15000 }, { pid: 'keo', vid: null, unit: 'lon', qty: 2, total: 48000 }],
  need: 63000, pay: { cash: 63000 }, discount: { type: 'vnd', val: 0 } });
const t0 = new Date(), iso = (d) => d.toLocaleDateString('sv');
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  let ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=rp] *')].filter((e) => e.offsetParent && e.tagName !== 'INPUT' && !e.closest('.overflow-x-auto,[role=tablist],svg'))
    .every((e) => e.scrollWidth <= e.clientWidth + 2 || getComputedStyle(e).overflowX !== 'visible'));
  const oneLine = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=rp] .num,[data-testid=rp] .whitespace-nowrap,[data-testid=rp] .truncate')].filter((e) => e.offsetParent && !e.closest('table'))
    .every((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1));
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/r1-${W}-${n}.png` }) : null);
  const txt = (s) => pg.locator(s).first().innerText().catch(() => '');
  const card = (id) => txt(`[data-card=${id}] .text-\\[18px\\]`);
  const login = async (who) => {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
  };
  try {
    await login('Chủ');
    await pg.getByRole('button', { name: 'Mở menu chức năng' }).first().click(); await w();
    await pg.locator('aside[aria-label="Menu chức năng"]').getByRole('button', { name: 'Báo cáo', exact: true }).click(); await w(1800);
    const s = await call('GET', `reports/sales?from=${iso(t0)}&to=${iso(t0)}&by=ngay`);
    ok(await pg.locator('[data-tab=dt][aria-selected=true]').count() === 1 && (W < 640 ? await pg.inputValue('#rp-kys') === 'hn' : await pg.locator('[data-testid=rp-ky] [data-v=hn][aria-checked=true]').count() === 1), `${W}: ☰ › Báo cáo: tab Doanh thu · lãi, kỳ Hôm nay`);
    ok((await card('dt')) === f(s.cards.dt) && (await card('lai')) === f(s.cards.lai) && (await card('hd')) === f(s.cards.hd), `${W}: thẻ số = máy chủ (doanh thu ${f(s.cards.dt)})`);
    ok((await txt('[data-testid=rp-sum]')).includes(f(s.cards.dt)), `${W}: dòng Cộng = thẻ doanh thu`);
    ok(/chưa có vốn/.test(await txt('[data-testid=rp-miss]')), `${W}: nhắc dòng HĐ chưa có vốn`);
    await pg.getByTestId('rp-miss-b').click(); await w();
    ok(new RegExp('Hàng chưa vốn ' + T).test(await txt('[data-testid=rp-missl]')), `${W}: danh sách dòng chưa có vốn có hàng mới`);
    ok(await noX() && await oneLine(), `${W}: tab Doanh thu không tràn, số không ngắt dòng`);
    await shot('dt');
    await (W < 640 ? pg.selectOption('#rp-kys', '7n') : pg.click('[data-testid=rp-ky] [data-v=\"7n\"]')); await w(1500);
    ok(await pg.locator('[data-bar]').count() === 7, `${W}: 7 ngày → 7 cột`);
    await pg.locator('[data-bar]').nth(6).click(); await w(300);
    ok(/doanh thu [\d.]+ · lãi/.test(await txt('[data-testid=rp-tip]')) && await pg.locator('[data-row][aria-selected=true]').count() === 1, `${W}: chạm cột → số + chọn dòng bảng`);
    await (W < 640 ? pg.selectOption('#rp-kys', 'tt') : pg.click('[data-testid=rp-ky] [data-v=\"tt\"]')); await w(1500);
    const pm = new Date(t0.getFullYear(), t0.getMonth(), 0).getDate();
    ok(await pg.locator('[data-bar]').count() === pm, `${W}: Tháng trước → ${pm} cột`);
    await (W < 640 ? pg.selectOption('#rp-kys', 'hn') : pg.click('[data-testid=rp-ky] [data-v=\"hn\"]')); await w(1200);
    for (const [b, k] of [['nhom', 'Nhóm hàng'], ['tt', 'Hình thức thanh toán']]) {
      await (W < 640 ? pg.selectOption('#rp-bys', b) : pg.click(`[data-testid=rp-by] [data-v=${b}]`)); await w(1200);
      ok((await txt('[data-testid=rp-tb] th')) === k && (await txt('[data-testid=rp-sum]')).includes(f(s.cards.dt)) && await noX(), `${W}: chia theo ${k}, Cộng = thẻ, không tràn`);
    }
    await shot('by');
    /* In A4 */
    await pg.getByTestId('rp-print').click(); await w(800);
    ok(/BÁO CÁO DOANH THU/.test(await txt('[data-modal]')), `${W}: In A4 → xem trước báo cáo`);
    await esc();
    /* Bán chạy / chậm */
    await pg.click('[data-tab=hang]'); await w(1800);
    const it = await call('GET', `reports/items?from=${iso(t0)}&to=${iso(t0)}&sort=dt`);
    ok(await pg.locator('[data-top]').count() === it.rows.length && (await pg.locator('[data-top]').first().getAttribute('data-top')) === it.rows[0]?.pid, `${W}: bán chạy = máy chủ (${it.rows.length} hàng)`);
    await pg.click('[data-testid=rp-srt] [data-v=sl]'); await w(1200);
    const it2 = await call('GET', `reports/items?from=${iso(t0)}&to=${iso(t0)}&sort=sl`);
    ok((await pg.locator('[data-top]').first().getAttribute('data-top')) === it2.rows[0]?.pid, `${W}: xếp theo số lượng`);
    await pg.click('[data-testid=rp-slw] [data-v="90"]'); await w(1200);
    const sl = await call('GET', 'reports/slow?days=90');
    ok(await pg.locator('[data-slow]').count() === sl.rows.length, `${W}: bán chậm 90 ngày = máy chủ (${sl.rows.length})`);
    ok(await noX() && await oneLine(), `${W}: tab Hàng không tràn`);
    await shot('hang');
    /* Công nợ */
    await pg.click('[data-tab=no]'); await w(1800);
    const d = await call('GET', 'reports/debts');
    const ages = await pg.evaluate(() => [...document.querySelectorAll('[data-av]')].map((x) => +x.textContent.replace(/\D/g, '')));
    ok(ages.length === 4 && ages.reduce((a, b) => a + b, 0) === d.kh.total && (await txt('[data-testid=rp-kh] b')).includes(f(d.kh.total)), `${W}: tuổi nợ cộng = tổng khách nợ ${f(d.kh.total)}`);
    ok(/số hiện tại/.test(await txt('[data-testid=rp-kyl]')) && await noX() && await oneLine(), `${W}: công nợ không theo kỳ, không tràn`);
    await shot('no');
    if (d.kh.top.length) { await pg.locator('[data-testid=rp-kh] a').first().click(); await w(1500); ok(new RegExp(d.kh.top[0].name).test(await txt('[data-testid=dt-det] h2')), `${W}: bấm khách nợ → hồ sơ Đối tác`); await pg.goBack(); await w(1200); await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(1200); }
    /* Quỹ & tồn */
    await pg.click('[data-tab=tq]'); await w(1800);
    const o = await call('GET', `reports/overview?from=${iso(t0)}&to=${iso(t0)}`);
    ok((await txt('[data-testid=rp-quy]')).includes(f(o.cash.tm)) && (await txt('[data-testid=rp-ton]')).includes(f(o.stock)) && await noX(), `${W}: quỹ & tồn = máy chủ, không tràn`);
    await shot('tq');
    /* nhân viên */
    if (W === 1440) {
      await ctx.close(); ctx = await br.newContext({ viewport: { width: W, height: H } }); pg = await ctx.newPage(); kb = pg.keyboard; pg.on('pageerror', (e) => errs.push(e.message));
      await login('Lan');
      await pg.getByRole('button', { name: 'Mở menu chức năng' }).first().click(); await w();
      ok(!(await pg.locator('aside[aria-label="Menu chức năng"]').getByRole('button', { name: 'Báo cáo', exact: true }).count()), `${W}: nhân viên: menu không có Báo cáo`);
      await esc(); await kb.press('Escape');
      await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(1500);
      ok(await pg.getByTestId('rp-nv').isVisible() && !(await pg.locator('[data-card]').count()), `${W}: nhân viên vào thẳng #/bao-cao → bị chặn`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message}`); await shot('err'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `r1-real: ${fail} FAIL` : 'r1-real: ALL PASS');
process.exit(fail ? 1 : 0);
