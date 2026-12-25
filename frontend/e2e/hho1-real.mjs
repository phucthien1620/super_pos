/* HHO-1 (người dùng 2026-12-18 "duyệt và code thẳng"): Hàng hoá gọn, đồng bộ, liên kết.
   A tab chính có số + dải tab con Danh mục · trạng thái trống có nút · B việc cần làm cùng hàng trạng thái, nút thanh công cụ 32px, ⓘ + Sửa một hàng
   C khung bên một hàng đầu, dải mục ‹ ›, Xem nhóm › / ← Về Nhóm hàng · D điện thoại: ô tìm Thuộc tính không bị bóp, Nhóm hàng danh sách + tấm sửa. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
const over = (pg) => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 860 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), w = (t = 400) => pg.waitForTimeout(t), shot = (n) => process.env.SHOT && pg.screenshot({ path: `${process.env.SHOT}/hho1-${n}-${W}.png` }).catch(() => {});
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const tabTo = async (t) => { if (ph) { await pg.getByTestId('tab-ph').click(); await w(200); await pg.getByTestId('tab-' + t).click(); } else if (t === 'dv') await pg.locator('[role=tab]', { hasText: 'Dịch vụ' }).click(); else if (t === 'sp') await pg.locator('[role=tab]', { hasText: 'Sản phẩm' }).first().click(); else { await pg.getByTestId('tab-dm').click(); await w(200); await pg.getByTestId('tab-' + t).click(); } await w(600); };
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await pg.keyboard.type('204816', { delay: 20 });
    await pg.waitForSelector('#q'); await w(900);
    ok(!(await over(pg)), `${W}: Sản phẩm không tràn ngang`); await shot('sp');
    if (!ph) {
      /* A1 / A2 */
      const sp = pg.locator('[role=tab]', { hasText: 'Sản phẩm' }).first();
      ok(await sp.getAttribute('aria-selected') === 'true' && /\d/.test(await sp.getByTestId('tab-n').textContent()), `${W}: tab Sản phẩm đang chọn, có số`);
      ok(!(await pg.getByTestId('dm-sub').count()), `${W}: ở Sản phẩm không có dải tab con`);
      /* B1: việc cần làm cùng hàng trạng thái */
      const tb = await pg.locator('#selbar [data-testid=tk-bar]').boundingBox(), st = await pg.getByTestId('sp-st').boundingBox();
      ok(tb && st && Math.abs(tb.y + tb.height / 2 - (st.y + st.height / 2)) < 8, `${W}: B1 "n việc" cùng hàng với trạng thái bán`);
      /* B2: nút thanh công cụ cao 32px */
      const hs = await pg.getByTestId('sp-tools').locator(':scope > .btn, :scope > span > .btn, :scope > button').evaluateAll((l) => l.filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().height)));
      ok(hs.length >= 3 && hs.every((h) => h === 32), `${W}: B2 nút thanh công cụ cao 32px (${hs.join(',')})`);
      /* B3: ⓘ và Sửa cùng hàng */
      const r0 = pg.locator('#sp-t tbody tr[data-id]').first(), a = await r0.locator('[id^=qv_]').boundingBox(), b = await r0.getByTestId('r-ed').boundingBox();
      ok(a && b && Math.abs(a.y - b.y) < 4, `${W}: B3 ⓘ và Sửa cùng một hàng`);
      /* C1: khung bên */
      await r0.locator('.sub').first().click(); await w(900);
      ok(await pg.getByTestId('hh-pane').isVisible(), `${W}: bấm dòng mở khung bên`);
      const c1 = await pg.getByTestId('e-close').boundingBox(), c2 = await pg.locator('#e-save').boundingBox();
      ok(c1 && c2 && Math.abs(c1.y - c2.y) < 8, `${W}: C1 đầu khung bên một hàng (✕ … LƯU)`);
      const sb = pg.getByTestId('sp-tools'), sbh = (await sb.boundingBox()).height;
      ok(sbh < 44, `${W}: B2 mở khung bên vẫn một hàng công cụ (${Math.round(sbh)}px)`);
      if (await pg.getByTestId('e-tabs-r').count()) {
        const x0 = await pg.getByTestId('e-tabs').evaluate((e) => e.scrollLeft); await pg.getByTestId('e-tabs-r').click(); await w(500);
        const x1 = await pg.getByTestId('e-tabs').evaluate((e) => e.scrollLeft);
        ok(x1 > x0 && await pg.getByTestId('e-tabs-l').count() === 1, `${W}: C1 nút › cuộn dải mục, hiện ‹`);
      } else ok(false, `${W}: C1 dải mục bị khuất mà không có nút ›`);
      await shot('pane');
      /* C2: Xem nhóm › → Danh mục › Nhóm hàng, chọn sẵn đúng nhóm */
      await pg.getByTestId('go-e-cat').click(); await w(900);
      const on = await pg.getByTestId('tab-nhom').getAttribute('aria-selected'), cid = await pg.evaluate(() => document.activeElement?.closest('[data-cat]')?.getAttribute('data-cat'));
      ok(on === 'true' && !!cid && await pg.locator(`tr[data-cat="${cid}"]`).getAttribute('class') === 'on', `${W}: C2 Xem nhóm › mở Nhóm hàng, đứng đúng dòng (${cid})`);
      ok(await pg.getByTestId('tab-dm').getAttribute('aria-selected') === 'true' && await pg.getByTestId('dm-sub').isVisible(), `${W}: A1 Danh mục đang chọn + dải tab con`);
      const subN = await pg.getByTestId('dm-sub').getByTestId('tab-n').count();
      ok(subN === 5, `${W}: A1 năm tab con đều có số (${subN})`); await shot('nhom');
      /* C3: n hàng → Sản phẩm, ← Về Nhóm hàng đúng dòng */
      await pg.locator(`tr[data-cat="${cid}"] [data-testid=c-n]`).click(); await w(800);
      ok(await pg.locator('#hh-back').isVisible(), `${W}: C3 có nút ← Nhóm hàng khi lọc từ Danh mục`);
      await pg.locator('#hh-back').click(); await w(900);
      ok(await pg.getByTestId('tab-nhom').getAttribute('aria-selected') === 'true' && await pg.locator(`tr[data-cat="${cid}"]`).getAttribute('class') === 'on', `${W}: C3 ← về đúng nhóm`);
      /* Danh mục nhớ tab con gần nhất */
      await pg.getByTestId('tab-th').click(); await w(400); await tabTo('sp'); await pg.getByTestId('tab-dm').click(); await w(500);
      ok(await pg.getByTestId('tab-th').getAttribute('aria-selected') === 'true', `${W}: A1 bấm Danh mục mở lại tab con gần nhất (Thương hiệu)`);
      ok(await pg.getByTestId('br-hint').count() + await pg.getByTestId('empty').count() > 0, `${W}: A4 Thương hiệu không để trống bên phải / có trạng thái trống`);
    }
    /* A4 trạng thái trống có nút */
    await tabTo('ghim');
    if (W === 1280) { /* bộ tạo ở đây còn lại cho 390 / 320 */
      ok(await pg.getByTestId('g-empty').isVisible() && await pg.locator('#g-new0').isVisible(), `${W}: A4 Bộ ghim trống có câu + nút Bộ ghim mới`);
      await pg.locator('#g-new0').click(); await w(500);
    }
    ok(await pg.getByTestId('g-sets').isVisible() && !(await over(pg)), `${W}: A4 Bộ ghim có bộ, không tràn`);
    await tabTo('dv');
    ok(await pg.getByTestId('empty').locator('button', { hasText: 'Dịch vụ mới' }).isVisible(), `${W}: A4 Dịch vụ trống có nút Dịch vụ mới`);
    ok(!(await over(pg)), `${W}: Dịch vụ không tràn`);
    await tabTo('dong');
    ok(await pg.getByTestId('empty').count() + await pg.locator('#ln-new').count() > 0 && !(await pg.getByText('Alt+A để thêm', { exact: false }).locator('visible=true').count() > 1), `${W}: A4 Dòng hàng một thông báo trống`);
    /* D1: ô tìm Thuộc tính */
    await tabTo('tt');
    const qw = (await pg.locator('#q').boundingBox()).width;
    ok(qw >= 170, `${W}: D1 ô tìm Thuộc tính đủ rộng (${Math.round(qw)}px)`); ok(!(await over(pg)), `${W}: Thuộc tính không tràn`); await shot('tt');
    /* D2: Nhóm hàng */
    await tabTo('nhom');
    if (ph) {
      ok(/Danh mục ›/.test(await pg.getByTestId('tab-ph').textContent()) || W < 380, `${W}: A1 nút tab ghi "Danh mục › Nhóm hàng"`);
      ok(await pg.getByTestId('cat-list').isVisible() && !(await pg.getByTestId('cat-t').count()), `${W}: D2 Nhóm hàng là danh sách, không bảng`);
      const hh = await pg.getByTestId('cat-open').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().height));
      ok(hh.length > 0 && hh.every((h) => h >= 44), `${W}: D2 dòng nhóm ≥ 44px`);
      ok(!(await over(pg)), `${W}: D2 Nhóm hàng không tràn ngang`); await shot('nhom');
      await pg.getByTestId('cat-open').first().click(); await w(600);
      ok(await pg.getByTestId('cat-sheet').isVisible(), `${W}: D2 bấm nhóm mở tấm sửa`);
      const sov = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=cat-sheet] *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }));
      ok(!sov, `${W}: D2 tấm sửa không tràn`); await shot('sheet');
      await pg.locator('[data-modal] button', { hasText: 'Xong' }).click(); await w(400);
      ok(!(await pg.getByTestId('cat-sheet').count()), `${W}: D2 Xong đóng tấm sửa`);
    } else ok(await pg.getByTestId('cat-t').isVisible(), `${W}: Nhóm hàng máy tính vẫn là bảng`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `hho1-real: ${fail} FAIL` : 'hho1-real: ALL PASS'); process.exit(fail ? 1 : 0);
