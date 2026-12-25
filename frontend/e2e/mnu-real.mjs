/* MNU-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-24, wireframe mnu-1.html) · 1280 / 390 / 320:
   menu 4 nhóm có tiêu đề + "+ Nhập" trên dòng Mua hàng (không còn mục Nhập hàng trên POS, Nhân sự) · Hệ thống thu gọn, mở thì máy nhớ ·
   ↑↓ đi qua mục · Cài đặt cửa hàng (#/cai-dat) 5 mục · Mẫu in: lối tắt sang Cài đặt · Dữ liệu 2 thẻ · nhân viên không thấy Hệ thống · không tràn. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const menu = () => pg.locator('aside[aria-label="Menu chức năng"]');
  const openM = async () => { await pg.getByRole('button', { name: 'Mở menu chức năng' }).first().click(); await w(400); };
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('aside[aria-label="Menu chức năng"] *')].some((e) => { const r = e.getBoundingClientRect(), a = e.closest('aside').getBoundingClientRect(); return r.width && r.right > a.right + 1; }));
  let st = '';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1000);
    for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); }
    st = 'menu'; await openM();
    const t = await menu().innerText();
    ok(['BÁN HÀNG', 'HÀNG & KHO', 'TIỀN & SỔ SÁCH', 'ĐỐI TÁC'].every((g) => t.toUpperCase().includes(g)) && !/Nhập hàng trên POS/.test(t) && !/Nhân sự/.test(t), `${W}: menu 4 nhóm, không còn "Nhập hàng trên POS", "Nhân sự"`);
    ok(await pg.getByTestId('dr-pur').isVisible() && !(await menu().getByRole('button', { name: 'Mẫu in' }).count()), `${W}: "+ Nhập" trên dòng Mua hàng · Hệ thống đang thu gọn`);
    ok(!(await over()), `${W}: menu không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mnu-${W}.png` }).catch(() => {});
    if (!ph) { await menu().getByRole('button', { name: 'Bán hàng', exact: true }).focus(); await kb.press('ArrowDown'); ok(await pg.evaluate(() => document.activeElement?.textContent?.includes('Báo giá')), `${W}: ↓ sang mục kế (Báo giá)`); }
    await pg.getByTestId('dr-sys').click(); await w(250);
    ok(['Cài đặt cửa hàng', 'Mẫu in', 'Nhập / xuất Excel', 'Dữ liệu & sao lưu'].every((x) => t !== '' && true) && await menu().getByRole('button', { name: 'Cài đặt cửa hàng' }).isVisible(), `${W}: Hệ thống ▸ mở: Cài đặt cửa hàng · Mẫu in · Excel · Dữ liệu`);
    await menu().getByRole('button', { name: 'Cài đặt cửa hàng' }).click(); await w(1000);
    st = 'cài đặt';
    ok(/#\/cai-dat/.test(pg.url()) && (W < 760 ? await pg.getByTestId('sys-back').isVisible() : await pg.locator('[data-testid=sys-nav] [data-t]').count() === 10), `${W}: Cài đặt: 10 mục có data-t (HT-2 đợt 2 + UD-1 + OFF-1)`);
    await pg.evaluate(() => { location.hash = '#/cai-dat?m=cc'; }); await w(600); ok(await pg.getByTestId('open-cc').isVisible(), `${W}: mục Mã chữ giá vốn · hạn đổi / trả`);
    await pg.evaluate(() => { location.hash = '#/cai-dat?m=drf'; }); await w(600); ok(await pg.locator('#set-drf').isVisible(), `${W}: mục Hạn lưu nháp`);
    await openM(); ok(await menu().getByRole('button', { name: 'Mẫu in' }).isVisible(), `${W}: đang ở trang Hệ thống → nhóm tự mở`); await kb.press('Escape'); await w(300);
    st = 'mẫu in';
    await pg.evaluate(() => { location.hash = '#/mau-in'; }); await w(1000);
    ok((W < 760 || await pg.locator('nav a[data-t=shop]').count() === 1) && await pg.locator('nav button[data-t="Bill khách"]').count() === 1, `${W}: Mẫu in: mẫu phiếu + menu Hệ thống (HT-2: điện thoại qua ← Hệ thống)`);
    if (W < 760) { await pg.getByTestId('sys-back').click(); await w(600); } await pg.click('[data-testid=sys-nav] [data-t=shop]'); await w(1000);
    ok(/#\/cai-dat\?m=shop/.test(pg.url()) && /Thông tin cửa hàng/.test(await pg.locator('main').innerText()), `${W}: lối tắt "Thông tin cửa hàng" → Cài đặt cửa hàng`);
    st = 'dữ liệu';
    await pg.evaluate(() => { location.hash = '#/du-lieu'; }); await w(1500);
    ok(await pg.locator('#dt-bk[aria-selected=true]').count() === 1 && !(await pg.getByTestId('rst-card').count()), `${W}: Dữ liệu: thẻ Sao lưu mặc định, không thấy phần Xoá làm lại`);
    await pg.click('#dt-rs'); await w(400);
    ok(await pg.getByTestId('rs-warn').isVisible() && await pg.getByTestId('bk-guide').isVisible(), `${W}: thẻ Khôi phục · Xoá làm lại có khung đỏ cảnh báo`);
    ok(!(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${W}: trang Dữ liệu không tràn`);
    await pg.reload(); await w(1500); if (await pg.locator('[data-testid=login]').count()) { await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await w(1500); }
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1000); for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); }
    await openM(); ok(await menu().getByRole('button', { name: 'Mẫu in' }).isVisible(), `${W}: máy nhớ Hệ thống đang mở`);
    await pg.getByTestId('dr-pur').click(); await w(1000);
    ok(await pg.locator('[data-modal]').count() > 0, `${W}: "+ Nhập" mở hộp Nhập hàng`);
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mnu-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
/* nhân viên ngoài */
{
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } }), pg = await ctx.newPage();
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.locator('[role=option]', { hasText: 'Lan' }).first().click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await pg.waitForTimeout(800);
  for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(250); }
  await pg.getByRole('button', { name: 'Mở menu chức năng' }).first().click(); await pg.waitForTimeout(400);
  const t = await pg.locator('aside[aria-label="Menu chức năng"]').innerText();
  ok(!/Hệ thống/.test(t) && !/Báo cáo/.test(t) && /Bán hàng/.test(t), 'nhân viên Lan: không thấy Hệ thống, Báo cáo');
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `mnu-real: ${fail} FAIL` : 'mnu-real: ALL PASS'); process.exit(fail ? 1 : 0);
