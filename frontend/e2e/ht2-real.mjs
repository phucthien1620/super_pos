/* HT-2 đợt 1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-30, ht-2.html W1 / W2 / W6), Chủ · 1280 / 390 / 320:
   khung chung mọi trang Hệ thống (đầu trang Hệ thống › nhóm › mục, menu 4 nhóm, ô lọc phím /, Enter mở mục khớp) · Mẫu in không còn lối tắt trùng ·
   thanh Lưu dính dưới (có thay đổi → báo, rời trang hỏi lại, Bỏ thay đổi) · điện thoại: #/he-thong danh sách → trang → ← Hệ thống · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 760, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  let dlg = 0; pg.on('dialog', (d) => { dlg++; void d.dismiss(); });
  const go = async (h) => { await pg.evaluate((x) => { location.hash = x; }, h); await w(1200); };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    if (!ph) {
      s = 'khung chung';
      await go('#/cai-dat?m=shop');
      const nav = await pg.getByTestId('sys-nav').innerText();
      ok(['CỬA HÀNG', 'IN ẤN', 'SỬA CHỮA / BH', 'DỮ LIỆU'].every((g) => nav.toUpperCase().includes(g)) && /Hệ thống › Cửa hàng › Thông tin cửa hàng/.test(await pg.getByTestId('sys-crumb').innerText()),
        `${W}: menu 4 nhóm, đầu trang "Hệ thống › Cửa hàng › Thông tin cửa hàng"`);
      for (const [h, c] of [['#/mau-in', 'In ấn › Mẫu phiếu'], ['#/du-lieu', 'Dữ liệu › Sao lưu'], ['#/nhap-xuat', 'Dữ liệu › Nhập Excel'], ['#/cai-dat?m=svc', 'Sửa chữa / BH']]) {
        await go(h);
        ok(await pg.getByTestId('sys-nav').isVisible() && (await pg.getByTestId('sys-crumb').innerText()).includes(c) && !(await lay()), `${W}: ${h} dùng khung chung (${c}), không tràn`);
      }
      await go('#/mau-in');
      ok(await pg.locator('nav a[data-t=shop]').count() === 1 && await pg.locator('nav button[data-t="Bill khách"]').count() === 1, `${W}: Mẫu in: danh sách phiếu, không còn lối tắt Cài đặt trùng`);
      s = 'ô lọc';
      await pg.locator('body').click({ position: { x: 600, y: 5 } }); await kb.press('/'); await w(150);
      ok(await pg.evaluate(() => document.activeElement?.id === 'sys-q'), `${W}: phím / vào ô lọc`);
      await kb.type('logo'); await w(200);
      ok(await pg.locator('[data-testid=sys-nav] a').count() === 1, `${W}: lọc "logo" → còn mục Thông tin cửa hàng`);
      await pg.fill('#sys-q', 'sao luu'); await kb.press('Enter'); await w(1200);
      ok(/#\/du-lieu/.test(pg.url()), `${W}: gõ không dấu "sao luu" + Enter → mở Sao lưu`);
      s = 'thanh lưu';
      await go('#/cai-dat?m=shop');
      ok(/Đã lưu/.test(await pg.getByTestId('sys-save').innerText()), `${W}: thanh Lưu: chưa sửa → "Đã lưu"`);
      await pg.fill('#s-foot', 'Cảm ơn quý khách HT2'); await w(200);
      ok(/Có thay đổi chưa lưu/.test(await pg.getByTestId('sys-save').innerText()), `${W}: sửa ô → "Có thay đổi chưa lưu"`);
      await pg.locator('[data-sys=prn]').click(); await w(600);
      const hoi = await pg.getByTestId('sure-n').isVisible(); if (hoi) await pg.getByTestId('sure-n').click(); await w(400);
      ok(hoi && !dlg && /m=shop/.test(pg.url()), `${W}: bấm mục khác khi chưa lưu → hỏi lại, chọn ở lại`);
      await pg.click('#shop-undo'); await w(200);
      ok(/Đã lưu/.test(await pg.getByTestId('sys-save').innerText()), `${W}: Bỏ thay đổi → hết báo`);
      s = 'đợt 2 tách trang';
      for (const [m, sel, t] of [['pay', '[data-testid=shop-banks]', 'Thanh toán'], ['look', '[data-testid=shop-font]', 'Giao diện phiếu'], ['rule', '[data-testid=open-cc]', 'Quy định bán hàng'],
        ['hold', '[data-testid=sp-rule]', 'Giữ hàng'], ['anh', '[data-testid=ph-box]', 'Ảnh sửa chữa']]) {
        await go('#/cai-dat?m=' + m);
        ok(await pg.locator(sel).isVisible() && (await pg.getByTestId('sys-crumb').innerText()).includes(t) && !(await lay()), `${W}: trang ${t} có đúng phần của nó, không tràn`);
      }
      await go('#/cai-dat?m=shop');
      ok(!(await pg.locator('[data-testid=shop-banks], [data-testid=shop-font], [data-testid=shop-bot]').count()) && await pg.locator('#s-name').isVisible(), `${W}: Thông tin cửa hàng chỉ còn tên, địa chỉ, SĐT, dòng cuối`);
      await go('#/cai-dat?m=cc');
      ok(/m=cc/.test(pg.url()) && await pg.locator('#set-drf').isVisible() && await pg.getByTestId('open-cc').isVisible(), `${W}: đường dẫn cũ ?m=cc → Quy định bán hàng (mã chữ + hạn lưu nháp)`);
      await go('#/xuat-excel');
      ok(await pg.locator('#x-dm').isVisible() && !(await pg.locator('#t-dm').count()), `${W}: Xuất Excel: trang riêng, chỉ nút xuất`);
      await go('#/nhap-xuat');
      ok(await pg.locator('#t-dm').isVisible() && !(await pg.locator('#x-dm').count()) && !(await pg.locator('[data-testid=nx-guide]').getAttribute('open')), `${W}: Nhập Excel: mỗi loại một dòng, không nút xuất, hướng dẫn gập`);
      await go('#/du-lieu');
      ok(!(await pg.locator('#bk-excel, [data-testid=ph-box]').count()), `${W}: Sao lưu: bỏ nút Xuất Excel và khối ảnh (đã chuyển)`);
      await go('#/mau-in');
      await pg.locator('[data-grp="Giao nhận"]').click(); await w(200);
      ok(await pg.locator('[data-grp="Giao nhận"][aria-expanded=false]').count() === 1 && !(await pg.locator('nav button[data-t="Phiếu giao hàng"]').count()), `${W}: Mẫu phiếu: gập nhóm Giao nhận`);
      await pg.fill('#mau-q', 'giao hang'); await w(200);
      ok(await pg.locator('nav button[data-t="Phiếu giao hàng"]').count() === 1, `${W}: lọc "giao hang" → thấy cả phiếu trong nhóm đã gập`);
      await pg.fill('#mau-q', ''); await pg.locator('[data-grp="Giao nhận"]').click(); await w(200);
      await pg.locator('nav button[data-t="Bill tạm (phiếu tạm tính)"]').click(); await w(500);
      ok(/Giá trị quà 0đ/.test(await pg.locator('body').innerText()) && /được tặng quà trị giá/.test(await pg.locator('body').innerText()), `${W}: Mẫu phiếu › Bill tạm có 2 ô KM (giá trị quà 0đ · câu quà tặng)`);
    } else {
      s = 'điện thoại';
      await go('#/he-thong');
      ok(await pg.getByTestId('sys-nav').isVisible() && await pg.locator('[data-testid=sys-nav] a').count() >= 7 && !(await lay()), `${W}: #/he-thong = danh sách mục, không tràn`);
      const h = await pg.locator('[data-sys=prn]').evaluate((e) => e.getBoundingClientRect().height);
      ok(h >= 44, `${W}: mục cao ≥ 44px (${h})`);
      await pg.locator('[data-sys=svc]').click(); await w(1200);
      ok(await pg.getByTestId('sys-back').isVisible() && !(await pg.getByTestId('sys-nav').count()) && !(await lay()), `${W}: mở mục → trang riêng có ← Hệ thống, không tràn`);
      await pg.getByTestId('sys-back').click(); await w(800);
      ok(/#\/he-thong/.test(pg.url()) && await pg.getByTestId('sys-nav').isVisible(), `${W}: ← Hệ thống quay lại danh sách`);
      for (const x of ['#/mau-in', '#/du-lieu', '#/nhap-xuat', '#/xuat-excel', '#/cai-dat?m=shop', '#/cai-dat?m=pay', '#/cai-dat?m=look', '#/cai-dat?m=rule', '#/cai-dat?m=hold', '#/cai-dat?m=anh']) { await go(x); ok(!(await lay()), `${W}: ${x} không tràn`); }
      await go('#/mau-in');
      ok(await pg.locator('[data-testid=previews] > div').count() === 1 && await pg.locator('[data-pvz]').count() === 3, `${W}: Mẫu phiếu: xem trước một khổ, chọn khổ bằng chip`);
      await pg.locator('[data-pvz=A4]').click(); await w(300);
      ok(/A4/.test(await pg.locator('[data-testid=previews]').innerText()) && !(await lay()), `${W}: bấm A4 → xem trước A4, không tràn`);
    }
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
