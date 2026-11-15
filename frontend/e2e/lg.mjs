/* Mẫu in · cỡ chữ + logo (DUYỆT WIREFRAME Mẫu in · cỡ chữ + logo, "đồng ý LG-1…LG-4"), dữ liệu giả, 1440 · 390:
   Thông tin cửa hàng: Chọn ảnh (tự thu nhỏ ≤ 576, chỉ PNG / JPG) · cỡ logo · cỡ chữ K80 / A5 / A4 (phóng cả phiếu, giữ bề ngang) · xem trước K80 đen trắng + A4 · LƯU
   · mẫu phiếu: khối "Logo" (tắt theo mẫu; mẫu không đầu phiếu thì không có) + ghi chú cỡ chữ · Người nhà chỉ xem · Xoá logo. Máy chủ + Print Agent: lg-real.mjs.
   Chạy: npm run build:mock && npx vite preview --port 4173 & node e2e/lg.mjs */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const w = (t = 200) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const toast = async () => (await pg.locator('[role=status]').allTextContents()).join(' ');
  const role = async (r) => { await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await w(); await pg.locator('label:has-text("Vai trò") select').selectOption(r); await pg.getByRole('button', { name: 'Đóng menu' }).click(); await w(400); };
  const shop = async () => { await ev(() => { location.hash = '#/'; }); await w(300); await ev(() => { location.hash = '#/mau-in'; }); await w(500); await pg.locator('[data-t=shop]').click(); await w(); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  await shop();
  ok((await pg.getByTestId('logo-none').count()) === 1 && await ev(() => ['K80', 'A5', 'A4'].every((k) => document.getElementById('s-fz-' + k).value === '1')), 'Thông tin cửa hàng: chưa có logo, cỡ chữ 3 khổ mặc định Vừa');
  const png = Buffer.from((await ev(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#c0392b'; x.fillRect(0, 0, 300, 300); x.fillStyle = '#1a5276'; x.font = 'bold 120px Arial'; x.fillText('LOGO', 320, 200); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
  await pg.setInputFiles('#s-logo', { name: 'a.gif', mimeType: 'image/gif', buffer: png }); await w();
  ok(/Chỉ nhận ảnh PNG \/ JPG/.test(await toast()) && (await pg.getByTestId('logo-none').count()) === 1, 'ảnh GIF: báo chỉ nhận PNG / JPG, không đổi');
  const wK = await ev(() => document.querySelector('[data-pv=K80] .prt').getBoundingClientRect().width);
  await pg.setInputFiles('#s-logo', { name: 'logo.png', mimeType: 'image/png', buffer: png }); await w(600);
  ok((await pg.getByTestId('logo-th').count()) === 1 && (await pg.locator('[data-pv=K80] [data-testid=prt-logo]').count()) === 1 && (await pg.locator('[data-pv=A4] [data-testid=prt-logo]').count()) === 1 && (await pg.getByTestId('shop-dirty').count()) === 1,
    'chọn logo: ảnh thu nhỏ + xem trước K80 và A4 có logo, báo "Chưa lưu"');
  ok(await ev(() => { const k = document.querySelector('[data-pv=K80] [data-testid=prt-logo] img'), a = document.querySelector('[data-pv=A4] [data-testid=prt-logo] img'); return /grayscale/.test(k.style.filter) && !a.style.filter && document.querySelector('[data-testid=logo-th]').naturalWidth === 576; }),
    'ảnh 900 điểm tự thu nhỏ còn 576; K80 xem trước đen trắng, A4 giữ màu');
  await pg.selectOption('#s-logow', 'l'); await pg.selectOption('#s-fz-K80', '1.3'); await w();
  const k = await ev(() => { const p = document.querySelector('[data-pv=K80] .prt'); return { fz: p.dataset.fz, w: p.getBoundingClientRect().width, lw: document.querySelector('[data-pv=K80] [data-testid=prt-logo] img').style.width }; });
  ok(k.fz === '1.3' && Math.abs(k.w - wK) <= 2 && k.lw === '80%' && (await ev(() => document.querySelector('[data-pv=A4] .prt').dataset.fz)) === '1', 'cỡ chữ K80 Rất lớn: phóng 130%, bề ngang giấy giữ nguyên; logo Lớn 80%; A4 vẫn Vừa ' + JSON.stringify([wK, k]));
  await pg.fill('#s-name', 'Ngũ kim Minh Phát'); await pg.click('#shop-save'); await w(400);
  ok(/Đã lưu thông tin cửa hàng/.test(await toast()) && !(await pg.getByTestId('shop-dirty').count()), 'LƯU: đã lưu, hết "Chưa lưu"');
  /* mẫu phiếu */
  await pg.locator('[data-t="Bill khách"]').click(); await w();
  ok(/K80 Rất lớn/.test(await pg.getByTestId('fz-note').innerText()) && /logo: có/.test(await pg.getByTestId('fz-note').innerText()) && (await pg.locator('[data-testid=previews] [data-testid=prt-logo]').count()) === 3, 'mẫu Bill khách: ghi chú cỡ chữ + logo, 3 khổ có logo');
  await pg.locator('label', { hasText: 'Logo (trên tên cửa hàng)' }).locator('input').uncheck(); await w();
  ok((await pg.locator('[data-testid=previews] [data-testid=prt-logo]').count()) === 0, 'tắt khối Logo cho mẫu Bill khách: 3 khổ không còn logo');
  await pg.locator('label', { hasText: 'Logo (trên tên cửa hàng)' }).locator('input').check(); await w();
  await pg.locator('[data-t="Phiếu soạn hàng"]').click(); await w();
  ok(!(await pg.locator('label', { hasText: 'Logo (trên tên cửa hàng)' }).count()), 'mẫu không có đầu phiếu cửa hàng (Phiếu soạn): không có khối Logo');
  await pg.locator('[data-t="Bill khách"]').click(); await w(); await pg.getByRole('button', { name: 'In thử' }).click(); await w();
  ok((await pg.locator('[data-modal] [data-testid=prt-logo]').count()) === 1 && (await pg.locator('[data-modal] label', { hasText: 'Logo (trên tên cửa hàng)' }).count()) === 1, 'hộp In: phiếu có logo, có ô bật / tắt Logo');
  await pg.keyboard.press('Escape'); await w();
  /* Người nhà chỉ xem */
  await role('nha'); await shop();
  ok(!(await pg.locator('#s-logo').count()) && !(await pg.locator('#s-logo-x').count()) && await pg.locator('#s-fz-A4').isDisabled() && await pg.locator('#s-logow').isDisabled() && (await pg.getByTestId('logo-th').count()) === 1, 'Người nhà: thấy logo, không chọn / xoá, cỡ logo + cỡ chữ khoá');
  await role('chu'); await shop();
  await pg.click('#s-logo-x'); await w();
  ok((await pg.getByTestId('logo-none').count()) === 1 && !(await pg.locator('[data-pv=K80] [data-testid=prt-logo]').count()), 'Xoá logo: xem trước hết logo (chờ LƯU)');
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
