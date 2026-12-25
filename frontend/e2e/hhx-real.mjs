/* HHX-1 đợt 1 trên MÁY CHỦ THẬT ("đồng ý HHX-1" 2026-11-24, wireframe hhx-1.html) · 1280 / 390 / 320:
   A tab Sản phẩm · Danh mục ▾ (5 mục, Alt+7 vẫn chạy, nút đổi tên theo tab) · Dịch vụ không bị cắt · "+ Hàng mới ▾" (Combo mới, Dịch vụ mới) ·
   B thanh lọc 1 hàng (tìm · Nhóm · Lọc ▾ · Xếp · Cột · ⋯) · Lọc ▾ thương hiệu / kiểu hàng → chip có ×, Bỏ hết lọc · Alt+K lọc kích thước ·
   C 5 trạng thái + Cần làm ▾ (7 việc, số) → "Cần làm: Sắp hết" + × · D hướng dẫn 1 dòng + Phím tắt ? · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const T = Date.now() % 100000, { call } = await asUser('Chủ'), BR = 'HHX ' + T;
await call('POST', 'catalog/products', { id: 'hx' + T, code: 'HX' + T, name: 'Hàng HHX ' + T, alias: '', spec: '', brand: BR, cat: 'dn-van', base: 10000, floor: 0, gp: {}, warranty: 'Không', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', min: 5 });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('header *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }));
  const tx = async (s) => ((await pg.locator(s).first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ');
  let st = '';
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('#q'); await w(800);
    st = 'A tab';
    const TB = ph ? 'tab-ph' : 'tab-dm';
    if (!ph) {
      ok(await pg.locator('header [role=tablist] [role=tab]').count() === 3 && await pg.getByTestId('tab-dm').isVisible(), `${W}: tab Sản phẩm · Danh mục · Dịch vụ (HHO-1: Danh mục là tab, tab con ở thanh dưới)`);
      ok(await pg.getByRole('tab', { name: 'Dịch vụ' }).evaluate((e) => { const r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return r.right <= p.right + 1 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1; }), `${W}: "Dịch vụ" hiện đủ, không bị cắt`);
    } else {
      const hs = await pg.locator('header').evaluate((h) => [...h.children].filter((e) => e.getBoundingClientRect().width).map((e) => { const r = e.getBoundingClientRect(); return Math.round((r.top + r.bottom) / 2 / 4); }));
      ok(new Set(hs).size === 1 && /Sản phẩm ▾/.test(await tx('[data-testid=tab-ph]')), `${W}: điện thoại: thanh trên 1 dòng (☰ Hàng hoá · Sản phẩm ▾ · + · ⋯)`);
      await pg.getByTestId('hh-more').click(); await w(250);
      const mm = await tx('[role=menu]'); ok(['Thêm ảnh nhanh', 'Vốn', 'Bán hàng', 'Công thức mới', 'Dịch vụ mới'].every((x) => mm.includes(x)), `${W}: ⋯ có Thêm ảnh nhanh · Vốn · Bán hàng · Combo / Dịch vụ mới`);
      await kb.press('Escape'); await w(200);
    }
    await pg.getByTestId(TB).click(); await w(250);
    const m = await tx(ph ? '[role=menu]' : '[data-testid=dm-sub]');
    ok(['Nhóm hàng', 'Thương hiệu', 'Dòng hàng', 'Thuộc tính dùng chung', 'Bộ ghim'].every((x) => m.includes(x)), `${W}: ${ph ? 'Sản phẩm ▾' : 'Danh mục ▾'} có đủ các tab`);
    await pg.getByTestId('tab-th').click(); await w(500);
    ok(await pg.getByTestId('br-tab').isVisible() && (ph ? /Thương hiệu ▾/.test(await tx(`[data-testid=${TB}]`)) : await pg.getByTestId('tab-th').getAttribute('aria-selected') === 'true' && await pg.getByTestId('tab-dm').getAttribute('aria-selected') === 'true'), `${W}: chọn Thương hiệu → ${ph ? 'nút ghi "Thương hiệu ▾"' : 'tab Danh mục + tab con Thương hiệu sáng'}`);
    if (ph) { await pg.getByTestId(TB).click(); await w(250); await pg.getByTestId('tab-sp').click(); } else await pg.getByRole('tab', { name: /Sản phẩm/ }).click();
    await w(500);
    ok(!(await over()), `${W}: thanh trên không tràn`);
    if (!ph) {
      await kb.press('Alt+7'); await w(500); ok(await pg.getByTestId('br-tab').isVisible(), `${W}: Alt+7 vẫn mở Thương hiệu`);
      await kb.press('Alt+1'); await w(500);
      await pg.getByTestId('b-new-more').click(); await w(200);
      ok(await pg.getByTestId('b-cb').isVisible() && await pg.getByTestId('b-svc').isVisible(), `${W}: "+ Hàng mới ▾" có Combo mới · Dịch vụ mới`); await kb.press('Escape'); await w(200);
      st = 'B lọc';
      const ys = await Promise.all(['#q', '#f-cat', '[data-testid=b-filter]', '#f-srt', '#b-cols', '#b-more'].map((s) => pg.locator(s).first().evaluate((e) => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2))));
      ok(Math.max(...ys) - Math.min(...ys) <= 6, `${W}: thanh lọc 1 hàng: tìm · Nhóm · Lọc ▾ · Xếp · Cột · ⋯ (${ys.join(',')})`);
      await pg.getByTestId('b-filter').click(); await w(250);
      await pg.click('#f-brand'); await kb.type(BR, { delay: 10 }); await w(300); await kb.press('Enter'); await w(500);
      if (await pg.locator('[role=menu]').count()) { await kb.press('Escape'); await w(200); }
      ok(/Thương hiệu: HHX/.test(await tx('[data-testid=filt-chips]')) && (await tx('[data-testid=filt-n]')) === '1' && await pg.locator('#sp-t tbody tr[data-id]').count() === 1, `${W}: Lọc ▾ › Thương hiệu → chip "Thương hiệu: ${BR}" + số 1, bảng 1 hàng`);
      await pg.locator('[data-fc=brand] button').click(); await w(400);
      ok(!(await pg.getByTestId('filt-chips').count()), `${W}: bấm × → bỏ lọc thương hiệu`);
      await pg.getByTestId('b-filter').click(); await w(250); await pg.getByTestId('st-cb').click(); await w(400);
      ok(/Kiểu: Công thức/.test(await tx('[data-testid=filt-chips]')), `${W}: Lọc ▾ › Kiểu hàng Combo → chip "Kiểu: Combo"`);
      await pg.getByTestId('filt-clear').click(); await w(400);
      ok(!(await pg.getByTestId('filt-chips').count()), `${W}: Bỏ hết lọc`);
      await pg.locator('#q').blur(); await kb.press('Alt+k'); await w(400);
      ok(await pg.locator('#szf-o0').count() > 0 && /Kích thước/.test(await tx('[data-testid=filt-chips]')), `${W}: Alt+K → ô lọc kích thước + chip`);
      await pg.locator('[data-fc=sz] button').click(); await w(300);
      st = 'E bảng';
      ok(await pg.locator('.qtw').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${W}: bảng cột mặc định vừa khít, không cuộn ngang`);
      ok(!/tên sửa tại chỗ|không in/.test(await tx('#sp-t thead')), `${W}: tiêu đề bảng gọn (chữ phụ vào chú thích)`);
      st = 'C trạng thái';
      const sb = await pg.locator('[data-testid=sp-st] > button').allInnerTexts();
      ok(sb.length === 5 && /Đang bán/.test(sb[0]) && /Lưu trữ/.test(sb[4]), `${W}: tầng chính 5 trạng thái (${sb.map((x) => x.replace(/\d/g, '').trim()).join(' · ')})`);
      ok(await pg.locator('[data-testid^=tk-]:visible').count() >= 2, `${W}: HH-10 H2 thanh việc cần làm có chip kèm số`);
      await pg.getByTestId('tk-low').click(); await w(500);
      ok(await pg.getByTestId('tk-low').getAttribute('aria-pressed') === 'true' && await pg.locator('#sp-t tr[data-id="hx' + T + '"]').count() === 1, `${W}: chip Sắp hết → lọc, có hàng dưới tối thiểu`);
      await pg.getByTestId('tk-low').click(); await w(400);
      ok(await pg.locator('[data-testid=sp-st] > button[aria-pressed=true]').innerText().then((x) => /Đang bán/.test(x)), `${W}: bấm lại chip → về Đang bán`);
      st = 'D hướng dẫn';
      ok(await pg.getByTestId('sp-help').evaluate((e) => e.getBoundingClientRect().height <= 22), `${W}: hướng dẫn 1 dòng`);
      await pg.getByTestId('sp-help').getByRole('button', { name: 'Phím tắt ?' }).click(); await w(400);
      ok(await pg.locator('[data-modal]').count() > 0, `${W}: "Phím tắt ?" mở bảng phím`); await kb.press('Escape'); await w(300);
    }
    ok(!(await over()), `${W}: trang không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hhx-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hhx-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `hhx-real: ${fail} FAIL` : 'hhx-real: ALL PASS'); process.exit(fail ? 1 : 0);
