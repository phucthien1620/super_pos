/* PSX-1 đợt 1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-24, wireframe psx-1.html) · 1280 / 390 / 320:
   thanh trên: Thu tiền ▾ + Tra cứu ▾, ghim nút (máy nhớ, tối đa 4), phím Alt cũ vẫn chạy (Alt+O Hoá đơn, Alt+N Nhập hàng) · menu chính › Nhập hàng trên POS ·
   thanh công cụ lưới: Thêm ▾ (Thêm công, Hàng gõ tay, So sánh, Tạo bộ ghim) + Vốn + Hiển thị cùng hàng, không còn hàng riêng khi chưa có bộ ghim ·
   giỏ: In ▾ (In soạn, In tạm) · Lưu / Giữ ▾ · giỏ trống gợi ý phím + hoá đơn gần nhất (bấm mở Hoá đơn đúng số) · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
await call('PUT', 'catalog/settings/pinned', []); /* chưa có bộ ghim nào bật */
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('header, [data-testid=acts4]')].some((e) => e.scrollWidth > e.clientWidth + 1));
  const esc = async () => { for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const blur = () => pg.evaluate(() => document.activeElement?.blur());
  let st = '';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1000); await esc();
    st = 'thanh trên';
    if (!ph) {
      ok(await pg.getByTestId('tb-thu').isVisible() && await pg.getByTestId('tb-tra').isVisible() && !(await pg.locator('[data-testid=topbar] [data-k=o]').count()), `${W}: thanh trên có Thu tiền ▾ + Tra cứu ▾, không còn dãy nút rời`);
      await pg.getByTestId('tb-tra').click(); await w(250);
      const m = await pg.getByRole('menu').innerText();
      ok(['Hoá đơn', 'Sổ CT', 'Báo giá', 'Sửa / BH', 'Các quầy'].every((x) => m.includes(x)) && m.includes('Ghim lên thanh trên'), `${W}: Tra cứu ▾ đủ 5 mục + chỗ ghim`);
      await pg.check('#pin-d'); await w(200); await kb.press('Escape'); await w(200);
      ok(await pg.locator('[data-testid=topbar] [data-k=d]').isVisible(), `${W}: ghim "Thu nợ" → nút hiện trên thanh`);
      await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
      ok(await pg.locator('[data-testid=topbar] [data-k=d]').isVisible(), `${W}: máy nhớ nút đã ghim sau tải lại`);
      await pg.getByTestId('tb-tra').click(); await w(200); await pg.uncheck('#pin-d'); await kb.press('Escape'); await w(200);
    }
    await blur(); await kb.press('Alt+o'); await w(600);
    ok(/Hoá đơn/.test(await pg.locator('[data-modal]').first().innerText().catch(() => '')), `${W}: Alt+O vẫn mở Hoá đơn`); await esc();
    await blur(); await kb.press('Alt+n'); await w(800);
    ok(/Nhập hàng|nhập/i.test(await pg.locator('[data-modal]').first().innerText().catch(() => '')), `${W}: Alt+N vẫn mở Nhập hàng`); await esc();
    if (await pg.getByRole('button', { name: 'LẬP MỚI' }).count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(300); await esc(); }
    await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await w(300);
    await pg.getByTestId('dr-pur').click(); await w(800);
    ok(await pg.locator('[data-modal]').count() > 0, `${W}: menu chính › Nhập hàng trên POS mở hộp nhập`); await esc();
    if (await pg.getByRole('button', { name: 'LẬP MỚI' }).count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(300); await esc(); }
    st = 'thanh công cụ';
    ok(await pg.locator('[role=tablist][aria-label="Bộ ghim"] [role=tab]', { hasText: 'Tất cả ghim' }).count() === 0, /* tab "Bán hôm nay" / KM vẫn được hiện (lượt trước đã bán hàng) */ `${W}: chưa có bộ ghim → không còn hàng riêng chỉ có nút +`);
    await pg.getByTestId('p-more').click(); await w(250);
    const pm = await pg.getByRole('menu').innerText();
    ok(['Thêm công', 'Hàng gõ tay', 'So sánh', 'Tạo bộ ghim'].every((x) => pm.includes(x)), `${W}: Thêm ▾ có Thêm công · Hàng gõ tay · So sánh · Tạo bộ ghim`);
    await kb.press('Escape'); await w(200);
    ok((ph || await pg.getByRole('button', { name: 'Xem vốn lãi' }).isVisible()) && await pg.getByTestId('dsp').isVisible(), `${W}: Vốn + Hiển thị cùng hàng ô tìm (POS-15: điện thoại Vốn trong Thêm ▾)`);
    st = 'đợt 2';
    if (!ph) { /* C: 1280 < 1366 → cột nhóm tự thu gọn; mở / thu, máy nhớ */
      ok(await pg.getByTestId('cat-slim').isVisible() && !(await pg.locator('aside[aria-label="Nhóm hàng"]').isVisible()), `${W}: màn < 1366: cột nhóm tự thu thành dải hẹp`);
      await pg.getByTestId('cat-slim').click(); await w(300);
      ok(await pg.locator('aside[aria-label="Nhóm hàng"]').isVisible(), `${W}: bấm dải → mở cột nhóm`);
      await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
      ok(await pg.locator('aside[aria-label="Nhóm hàng"]').isVisible(), `${W}: máy nhớ cột nhóm đang mở`);
      const rows = await pg.evaluate(() => { const b = document.querySelector('#q').closest('label').parentElement; return new Set([...b.children].filter((e) => e.getBoundingClientRect().width > 1).map((e) => Math.round(e.getBoundingClientRect().top))).size; });
      ok(rows === 1, `${W}: cột nhóm mở: thanh công cụ vẫn 1 dòng (${rows})`);
      await pg.getByTestId('cat-min').click(); await w(300);
      ok(await pg.getByTestId('cat-slim').isVisible(), `${W}: nút ‹ thu gọn lại`);
    } else { /* F: điện thoại: camera trong ô tìm, nút có chữ, Bảng giá / Giỏ mẫu / Cần mua vào Thêm ▾ */
      ok(await pg.locator('label:has(#q) button[aria-label="Quét mã bằng camera"]').count() === 1, `${W}: camera nằm trong ô tìm`);
      ok(/Hàng mới|^\s*Mới/.test(await pg.locator('button.add').first().innerText()) && /Thêm ▾/.test(await pg.getByTestId('p-more').innerText()), `${W}: nút có chữ "Hàng mới" · "Thêm ▾"`);
      await pg.getByTestId('p-more').click(); await w(250);
      ok(await pg.getByTestId('p-prl').isVisible() && await pg.getByTestId('p-tpl').isVisible() && await pg.getByTestId('p-cm').isVisible(), `${W}: Thêm ▾ có Bảng giá · Giỏ mẫu · Cần mua`);
      await kb.press('Escape'); await w(200);
    }
    st = 'giỏ';
    ok((await pg.getByTestId('cart-empty').innerText().catch(() => '')).includes('5*keo') || ph, `${W}: giỏ trống có gợi ý phím`);
    await pg.fill('#q', 'KEO-100'); await kb.press('Enter'); await w(600);
    if (ph && await pg.getByRole('button', { name: 'Xem giỏ' }).count()) { await pg.getByRole('button', { name: 'Xem giỏ' }).first().click(); await w(400); }
    await pg.getByTestId('b-print').click(); await w(250);
    ok(await pg.getByTestId('b-pick').isVisible() && await pg.getByTestId('b-tmp').isVisible(), `${W}: In ▾ có In soạn + In tạm`); await kb.press('Escape'); await w(200);
    ok(/Thêm/.test(await pg.getByTestId('b-more').innerText()), `${W}: nút Thêm ▾ (GIO-1: Lưu / Giữ ▾ đổi tên)`);
    ok(!(await over()), `${W}: thanh trên + hàng nút giỏ không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/psx-${W}.png` }).catch(() => {});
    if (!ph) {
      await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(600); await pg.click('#py-ok'); await w(1500); await esc(); await w(400);
      const rc = pg.getByTestId('cart-recent');
      ok(await rc.isVisible(), `${W}: giỏ trống sau bán: hiện hoá đơn gần nhất`);
      const no = (await rc.locator('button b').first().innerText()).trim();
      await rc.locator('button').first().click(); await w(900);
      ok((await pg.locator('[data-modal]').first().innerText().catch(() => '')).includes(no), `${W}: bấm hoá đơn gần nhất → mở Hoá đơn ${no}`); await esc();
    }
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/psx-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `psx-real: ${fail} FAIL` : 'psx-real: ALL PASS'); process.exit(fail ? 1 : 0);
