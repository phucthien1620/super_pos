/* HH-10 ("đồng ý" 2026-12-09, wireframe hh-10.html) trên MÁY CHỦ THẬT · 1280 / 390 / 320.
   A1 hồ sơ hàng cũ không cảnh báo "Giống…", hàng mới tên giống vẫn cảnh báo · A2 nút In tem không emoji (icon SVG) · A3 chưa có ảnh → chữ cái đầu ·
   A4 nhãn việc bằng chữ (không "!1") · A5 tồn ≤ 0 → "Hết" · không tràn ·
   H2 thanh việc cần làm · H3 cột mặc định · H4 khung phải (≤ 300 ms, Esc về dòng) · H5 mục lục / thanh mục / thiếu / ⋯ · H6 điện thoại · H7 phím. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const T = Date.now() % 100000, { call } = await asUser('Chủ');
const NM = 'Hàng HH10 ' + T;
await call('POST', 'catalog/products', { id: 'h10' + T, code: 'H10' + T, name: NM, alias: '', spec: '', brand: '', cat: 'dn-van', base: 10000, floor: 0, gp: {}, warranty: 'Không', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
const EMO = /[\u{1F300}-\u{1FAFF}\u{FE0F}]/u;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let st = '';
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('#q'); await w(900);
    st = 'danh sách';
    await pg.fill('#q', NM); await w(700);
    const row = pg.locator(`[data-id=h10${T}]`).first();
    ok(await row.locator('[data-ini]').innerText() === 'HH', `${W}: A3 chưa có ảnh → chữ cái đầu "HH"`);
    const fl = await row.locator('[data-testid=flags]').innerText().catch(() => '');
    ok(/chưa vốn/.test(fl) && !/^!\d/.test(fl), `${W}: A4 nhãn việc bằng chữ (${fl})`);
    ok(await row.locator('[data-testid=tn-het]').innerText() === 'Hết', `${W}: A5 tồn 0 → "Hết"`);
    ok(!(await over()), `${W}: danh sách không tràn ngang`);
    if (!ph) { await row.locator('[data-testid=flags]').focus(); ok(await row.locator('[data-testid=flags]').evaluate((e) => e.matches(':focus')), `${W}: nhãn việc nhận focus bàn phím (đọc được danh sách việc)`); }
    st = 'H2 việc cần làm';
    ok(/\d+ việc/.test(await pg.getByTestId('tk-bar').innerText()), `${W}: H2 thanh việc cần làm có tổng số việc`);
    if (!(await pg.getByTestId('tk-nocost').count())) { await pg.getByTestId('tk-more').click(); await w(200); } /* điện thoại: 2 chip đầu + "+N" */
    await pg.getByTestId('tk-nocost').click(); await w(600);
    ok(await pg.getByTestId('tk-nocost').getAttribute('aria-pressed') === 'true' && await row.count() === 1, `${W}: H2 chip "chưa vốn" lọc ngay, hàng chưa vốn có trong danh sách`);
    await pg.getByTestId('tk-nocost').click(); await w(500);
    ok(await pg.getByTestId('tk-nocost').getAttribute('aria-pressed') === 'false', `${W}: H2 bấm lại chip → bỏ lọc`);
    const tch = await pg.locator('[data-testid=tk-bar] button').evaluateAll((xs) => xs.map((x) => x.getBoundingClientRect().height));
    if (ph) ok(tch.every((h) => h >= 43.5), `${W}: H2 chip chạm ≥ 44px (${tch.map(Math.round).join(',')})`);
    if (ph) {
      st = 'H6 điện thoại';
      ok(await pg.getAttribute('#q', 'placeholder') === 'Tìm hàng…', `${W}: H6 ô tìm chữ gợi ý ngắn`);
      ok((await row.evaluate((e) => e.getBoundingClientRect().height)) >= 56, `${W}: H6 dòng cao ≥ 56px`);
      ok(await pg.locator('#sp-l [data-testid=ph-price]').first().evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${W}: H6 giá không bị cắt`);
    } else {
      st = 'H3 cột';
      const th = (await pg.locator('#sp-t thead th').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
      ok(th[0] === 'Hàng' && th[1] === 'Giá lẻ' && th[2] === 'Tồn' && !th.some((x) => /Nhóm|Vốn|Tối thiểu|Kệ/.test(x)), `${W}: H3 cột mặc định Hàng · Giá lẻ · Tồn (· Lãi) (${th.join(' · ')})`);
      ok(/Van|phụ kiện/.test(await row.locator('.sub').first().innerText()), `${W}: H3 nhóm hiện dưới tên`);
      ok(await row.getByTestId('r-ed').isVisible() && /Sửa/.test(await row.getByTestId('r-ed').innerText()), `${W}: H3 nút Sửa luôn hiện`);
      st = 'H4 khung phải';
      await pg.fill('#q', ''); await w(800);
      const r0 = pg.locator('#sp-t tbody tr[data-id]').first(), id0 = await r0.getAttribute('data-id');
      const t0 = Date.now(); await r0.locator('td.nr').first().click({ position: { x: 3, y: 3 } }); await pg.waitForSelector('[data-testid=hh-pane] #e-name'); const ms = Date.now() - t0;
      ok(ms <= 300 + 150, `${W}: H4 bấm dòng → khung hồ sơ bên phải (${ms} ms, tính cả thao tác chuột)`);
      ok(await pg.locator('[data-testid=hh-pane] [data-testid=e-tabs]').isVisible() && await pg.getByTestId('e-full').isVisible(), `${W}: H4 khung có thanh mục + Mở cả trang`);
      ok(!(await over()), `${W}: H4 khung phải không tràn ngang`);
      st = 'H7 phím';
      await pg.evaluate(() => document.activeElement?.blur()); await kb.press('j'); await w(500);
      const id1 = await pg.locator('#sp-t tbody tr.on').first().getAttribute('data-id');
      ok(id1 && id1 !== id0 && await pg.locator('[data-testid=hh-pane] #e-name').inputValue() !== '', `${W}: H7 J xuống dòng, khung phải theo`);
      await kb.press('k'); await w(500);
      ok(await pg.locator('#sp-t tbody tr.on').first().getAttribute('data-id') === id0, `${W}: H7 K lên dòng`);
      await kb.press('Escape'); await w(400);
      ok(!(await pg.getByTestId('hh-pane').count()) && await pg.evaluate((i) => !!document.activeElement?.closest(`tr[data-id="${i}"]`), id0), `${W}: H4 Esc đóng khung, focus về dòng`);
      await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Enter'); await w(500);
      ok(await pg.getByTestId('hh-pane').count() === 1, `${W}: H7 Enter mở khung phải`);
      await pg.locator('[data-testid=hh-pane] #e-name').fill('tạm'); await kb.press('Escape'); await w(200);
      ok(await pg.getByTestId('hh-pane').count() === 1, `${W}: H4 khung có thay đổi → Esc lần đầu chỉ nhắc`);
      await kb.press('Escape'); await w(400);
      await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+Enter'); await w(700);
      ok(await pg.getByTestId('e-toc').isVisible(), `${W}: H7 Alt+Enter mở cả trang`);
      st = 'H5 cả trang';
      ok(await pg.locator('[data-testid=e-toc] [aria-current=true]').count() === 1, `${W}: H5 mục lục sáng mục đang xem`);
      await kb.press('Escape'); await w(500);
      await pg.evaluate(() => document.activeElement?.blur()); await kb.press('?'); await w(400);
      ok(/J K/.test(await pg.locator('[data-modal]').last().innerText().catch(() => '')), `${W}: H7 ? bảng phím tắt có phím mới`);
      await kb.press('Escape'); await w(300);
      await pg.fill('#q', NM); await w(700);
    }
    st = 'hồ sơ hàng cũ';
    if (ph) await row.click(); else await pg.getByLabel('Mở hồ sơ ' + NM).click();
    await pg.waitForSelector('#e-name'); await w(600);
    ok(!(await pg.locator('[data-testid=e-dup]').count()), `${W}: A1 hồ sơ hàng cũ không cảnh báo "Giống…"`);
    if (ph) { await pg.locator('[data-testid=ed]').evaluate((e) => e.scrollBy(0, 600)); await w(300); ok(await pg.getByTestId('e-tabs').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom < innerHeight / 2; }), `${W}: H5 thanh mục dính trên khi cuộn`); }
    ok(await pg.locator('[data-testid=ed] [data-cmiss]').count() >= 1, `${W}: H5 mục thiếu (chưa vốn) có chữ "thiếu"`);
    await pg.getByTestId('e-more').click(); await w(300);
    const tem = pg.getByTestId('e-tem');
    if (await tem.count()) ok(!EMO.test(await tem.innerText()) && await tem.locator('svg').count() === 1, `${W}: A2 In tem: icon SVG, không emoji`);
    else ok(false, `${W}: A2 In tem trong ⋯`);
    ok(await pg.getByTestId('e-clone').isVisible(), `${W}: H5 Tạo giống trong ⋯`);
    await kb.press('Escape'); await w(200);
    ok(!EMO.test(await pg.locator('main, body').first().innerText()), `${W}: hồ sơ không có emoji`);
    ok(!(await over()), `${W}: hồ sơ không tràn ngang`);
    if (W === 1280) {
      st = 'hàng mới';
      await kb.press('Escape'); await w(500);
      await pg.goto(BASE + '#/hang-hoa/moi').catch(() => {}); await w(800);
      if (!(await pg.locator('#e-name').count())) { await pg.getByRole('button', { name: /Hàng mới/ }).first().click(); await w(600); }
      await pg.fill('#e-name', NM + ' x'); await w(600);
      ok(await pg.locator('[data-testid=e-dup]').count() === 1, `${W}: A1 hàng mới tên giống hàng cũ → vẫn cảnh báo`);
    }
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `HH10: ${fail} FAIL` : 'HH10: tất cả PASS');
process.exit(fail ? 1 : 0);
