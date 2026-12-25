/* Lát D (DUYỆT WIREFRAME Đối tác · SĐT & điều chỉnh nợ · Lát D; "đồng ý T-1…T-8"), dữ liệu giả.
   NCC: 3 SĐT [Nhãn][Tên người][Số] ở Hồ sơ, tìm theo số phụ / tên người, ± Điều chỉnh nợ (Alt+E; Người nhà cần PIN Chủ; nhân viên không thấy), sổ nợ có dòng Điều chỉnh,
   T-7 NCC mới ngay trong phiếu nhập (Alt+N, nghi trùng, Enter chọn luôn). Khách: thẻ khách đủ số + ✎ Sửa SĐT + ± Điều chỉnh nợ, thêm khách mới 3 SĐT + Nợ đầu kỳ,
   tìm khách theo tên người. NCC, khách, số là ví dụ. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W >= 640, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const txt = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
  const noH = () => ev(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.getBoundingClientRect().right <= innerWidth + 1));
  const modal = () => pg.locator('[data-modal]').last(), toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const role = async (r) => { const ov = pg.locator('div.fixed.inset-0.z-30'); if (await ov.count() && await ov.first().isVisible()) { await ov.first().click({ position: { x: 5, y: 5 } }); await w(); } /* điện thoại: đóng ngăn giỏ */
    await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await pg.locator('label:has-text("Vai trò") select').selectOption(r); await pg.getByRole('button', { name: 'Đóng menu' }).click(); await w(400); };
  const debt = async () => Number((await txt('[data-testid=sup-debt]')).replace(/\D/g, ''));
  await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '#/mua-hang'); await w(600);
  await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w();
  const pick = async (sid) => { await pg.click(`[data-sid=${sid}]`); await w(); };
  await pick('s1');

  /* ---------- D-1 / T-8 Hồ sơ NCC ---------- */
  await pg.click('[data-nt=hs]'); await w();
  ok((await pg.locator('[data-testid=nf-phs] [data-ph]').count()) === 3 && await pg.inputValue('#nf-nm1') === 'Chị Thảo' && await pg.inputValue('#nf-lb2') === 'Giao hàng', 'Hồ sơ: 3 dòng [Nhãn][Tên người][Số], nhãn tự đặt');
  ok(await ev(() => { const a = document.getElementById('nf-lb0').getBoundingClientRect(), n = document.getElementById('nf-n0').getBoundingClientRect(); return n.top > a.top + 10; }), 'cột Hồ sơ hẹp: Số xuống tầng dưới');
  await pg.fill('#nf-lb2', 'Tài xế'); await pg.fill('#nf-nm2', 'Anh Tư'); await pg.fill('#nf-n2', '0977 123 456'); await kb.press('Enter'); await w(400);
  ok(/Đã lưu SĐT/.test(await toast()), 'Enter lưu SĐT');
  await pg.locator('#nf-mst').focus(); await w();
  if (!D) { await pg.getByRole('button', { name: 'Danh sách' }).click(); await w(); }
  await pg.fill('#sup-q', 'anh tu'); await w();
  ok((await pg.locator('[data-sid=s1]').count()) === 1 && /khớp: Tài xế · Anh Tư/.test(await txt('[data-sid=s1]')), 'tìm theo tên người giữ số → "khớp: Tài xế · Anh Tư"');
  await pg.fill('#sup-q', '0977123'); await w();
  ok(/khớp: Tài xế/.test(await txt('[data-sid=s1]')) && /\+2 số/.test(await txt('[data-sid=s1]')), 'tìm theo số phụ; dòng ghi "+2 số"');
  await pg.fill('#sup-q', ''); await w(); await pick('s1');

  /* ---------- D-2 điều chỉnh nợ NCC ---------- */
  await pg.click('[data-nt=no]'); await w();
  const d0 = await debt();
  await pg.locator('body').click({ position: { x: 2, y: 2 } }); await kb.press('Alt+e'); await w();
  ok(/Điều chỉnh nợ/.test(await modal().textContent()) && Number((await txt('[data-testid=adj-cur]')).replace(/\D/g, '')) === d0, 'Alt+E mở Điều chỉnh nợ, nợ hiện tại theo sổ');
  await pg.fill('#adj-v', String(d0 - 250000)); await w();
  ok(/−250\.000/.test(await txt('[data-testid=adj-pv]')), 'Đặt nợ thành → xem trước "Nợ A → B (−250.000)"');
  await pg.fill('#adj-d', iso(2)); await w();
  ok(await pg.getByTestId('adj-ok').isDisabled(), 'ngày sau hôm nay → không ghi được');
  await pg.fill('#adj-d', iso(-3)); await pg.selectOption('#adj-w', 'Khác'); await w();
  ok(await pg.getByTestId('adj-ok').isDisabled(), 'lý do Khác bắt buộc gõ');
  await pg.selectOption('#adj-w', 'Lệch khi đối chiếu'); await pg.locator('#adj-v').focus(); await kb.press('Enter'); await w(400);
  ok((await debt()) === d0 - 250000 && /DC-0001/.test(await toast()) && /DC-0001/.test(await txt('[data-testid=sup-adjs]')), 'Enter ghi phiếu DC: nợ giảm, mục Điều chỉnh nợ có phiếu');
  await pg.click('[data-nt=so]'); await w(400);
  ok(/Điều chỉnh · DC-0001/.test(await txt('[data-testid=led] tr[data-lt=dc]')) && /Lệch khi đối chiếu/.test(await txt('[data-testid=led] tr[data-lt=dc]')), 'Sổ nợ có dòng Điều chỉnh + lý do');
  await pg.click('[data-nt=no]'); await w();
  await role('nha');
  await pg.getByTestId('sup-more').click(); await w(200); await pg.getByTestId('sup-adj').click(); await w();
  await modal().locator('[data-am=delta]').click(); await modal().locator('[data-am="1"]').click(); await pg.fill('#adj-v', '100000'); await w();
  ok((await pg.getByTestId('adj-pin').count()) === 1, 'Người nhà: cần PIN Chủ');
  await kb.press('Control+Enter'); await w(300);
  await pg.fill('#pin-in', '1234'); await kb.press('Enter'); await w(300);
  ok(/đã duyệt/.test(await txt('[data-testid=adj-pin]')), 'nhập PIN Chủ → đã duyệt');
  await kb.press('Control+Enter'); await w(400);
  ok((await debt()) === d0 - 150000, 'Tăng 100.000 (Ctrl+Enter) → nợ tăng');
  await role('nv');
  ok(!(await pg.getByTestId('sup-adj').count()) && !(await pg.getByTestId('sup-more').count()), 'Nhân viên ngoài không thấy nút Điều chỉnh nợ');
  await role('chu');
  ok(await noH(), 'không cuộn ngang (Nhà cung cấp)');

  /* ---------- T-7 NCC mới ngay trong phiếu nhập ---------- */
  if (!(await pg.getByTestId('sup-sum').isVisible())) await pick('s1');
  await pg.click('[data-testid=sup-sum] button:has-text("Nhập hàng")'); await w(500);
  if (await pg.getByRole('button', { name: 'LẬP MỚI' }).count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(400); }
  if (await pg.getByTestId('pn-sup-on').count()) { await pg.getByTestId('pn-sup-on').getByRole('button', { name: 'Đổi' }).click(); await w(); }
  await pg.fill('#pn-sup', 'binh minh'); await w();
  ok((await pg.getByTestId('pn-supnew').count()) === 1, 'gõ tên có NCC gần giống vẫn có dòng ＋ NCC mới');
  await kb.press('Alt+n'); await w(300);
  ok(await pg.inputValue('#ns-name') === 'binh minh' && await ev(() => document.activeElement?.id === 'ns-n0'), 'Alt+N mở popup, tên điền sẵn, con trỏ ở ô SĐT');
  ok(/Bình Minh/.test(await txt('[data-testid=ns-dup]')), 'nghi trùng → nút Chọn NCC đó');
  await pg.fill('#ns-name', 'Bình Minh 2'); await pg.fill('#ns-nm0', 'Anh Hai'); await pg.fill('#ns-n0', '0911 222 333'); await pg.fill('#ns-d0', '700000');
  await pg.locator('#ns-n0').focus(); await kb.press('Enter'); await w(500);
  ok(/Bình Minh 2/.test(await txt('[data-testid=pn-sup-on]')) && await ev(() => document.activeElement?.id === 'pn-f'), 'Enter lưu: NCC mới được chọn cho phiếu, con trỏ sang ô tìm hàng');
  ok(await noH(), 'không cuộn ngang (phiếu nhập)');
  await kb.press('Escape'); await w(); if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  if (!D) { await pg.getByRole('button', { name: 'Danh sách' }).click().catch(() => {}); await w(); }
  await pg.fill('#sup-q', 'binh minh 2'); await w();
  ok(/700\.000/.test(await pg.locator('[data-sid]', { hasText: 'Bình Minh 2' }).textContent()), 'NCC mới có nợ đầu kỳ 700.000');

  /* ---------- POS · khách ---------- */
  await pg.goto(URL + '#/'); await pg.waitForSelector('[data-pid]'); await w(400);
  const cart = async () => { if (!D && !(await pg.locator('#c-name').isVisible())) { await pg.locator('#q').focus(); await kb.press('Escape'); await kb.press('Alt+g'); await w(300); } };
  await cart(); await pg.locator('#c-name').click(); await w();
  await pg.getByLabel('Tìm khách').fill('co hanh'); await w();
  ok(/khớp: Kế toán · Cô Hạnh/.test(await modal().textContent()), 'popup khách: tìm theo tên người giữ số');
  await modal().getByRole('button', { name: /Anh Tùng – thợ điện/ }).click(); await w();
  if (await pg.locator('[data-modal]').count()) { await modal().getByRole('button', { name: 'XÁC NHẬN' }).click(); await w(); }
  await cart(); await pg.locator('#c-name').click(); await w();
  ok(/Cô Hạnh/.test(await txt('[data-testid=cc-phs]')) && /Vợ/.test(await txt('[data-testid=cc-phs]')), 'thẻ khách hiện đủ số kèm nhãn · tên người');
  await pg.getByTestId('cc-ph-ed').click(); await w();
  await pg.fill('#ce-lb2', 'Con trai'); await pg.fill('#ce-nm2', 'Bé Tí'); await pg.getByTestId('ce-save').click(); await w(300);
  ok(/Con trai · Bé Tí/.test(await txt('[data-testid=cc-phs]')), 'Sửa SĐT ngay trên thẻ khách → lưu');
  const c0 = Number((/([\d.]+)đ \/ hạn mức/.exec(await txt('[data-testid=cc-body]')) ?? [])[1]?.replace(/\./g, ''));
  await kb.press('Alt+e'); await w();
  ok(await pg.getByTestId('adj').isVisible(), 'Alt+E trong thẻ khách mở Điều chỉnh nợ');
  ok(!(await ev(() => [...document.querySelectorAll('#adj-w option')].some((o) => /NCC/.test(o.textContent)))), 'khách: lý do không có "CK / thưởng NCC"');
  await modal().locator('[data-am=delta]').click(); await modal().locator('[data-am="-1"]').click(); await pg.fill('#adj-v', '300000'); await pg.selectOption('#adj-w', 'Xoá nợ khó đòi'); await w();
  await pg.getByTestId('adj-ok').click(); await w(400);
  ok(new RegExp(new Intl.NumberFormat('vi-VN').format(c0 - 300000).replace(/\./g, '\\.') + 'đ').test(await txt('[data-testid=cc-body]')) && /DCK000001/.test(await txt('[data-testid=cc-adjs]')), 'giảm 300.000: nợ trên thẻ giảm, ghi phiếu DCK');
  await kb.press('Escape'); await w();
  await role('nv');
  await cart(); if (!(await pg.getByTestId('cc-body').count())) { await pg.locator('#c-name').click(); await w(); }
  ok(!(await pg.getByTestId('cc-adj').count()) && (await pg.getByTestId('cc-ph-ed').count()) === 1, 'Nhân viên ngoài: không Điều chỉnh nợ, vẫn sửa được SĐT');
  await kb.press('Escape'); await w();
  await role('chu');
  /* thêm khách mới: 3 SĐT + nợ đầu kỳ */
  await cart(); await pg.locator('#c-name').click(); await w();
  if (await pg.getByTestId('cc-body').count()) { await modal().getByRole('button', { name: /Đổi khách/ }).click(); await w(); }
  await pg.getByTestId('cust-new').click(); await w(300);
  ok((await pg.locator('[data-testid=nc-phs] [data-ph]').count()) === 3 && (await pg.locator('#nc-d0').count()) === 1, 'thêm khách mới: 3 dòng SĐT + ô Nợ đầu kỳ');
  await pg.fill('#nc-n', 'Khách Lát D'); await pg.fill('#nc-n0', '0944 222 333'); await pg.fill('#nc-lb1', 'Kế toán'); await pg.fill('#nc-nm1', 'Chị Na'); await pg.fill('#nc-n1', '0944 222 444'); await pg.fill('#nc-d0', '500000');
  await pg.getByTestId('nc-save').click(); await w(400);
  await cart(); await pg.locator('#c-name').click(); await w();
  ok(/Chị Na/.test(await txt('[data-testid=cc-phs]')) && /500\.000đ/.test(await txt('[data-testid=cc-body]')) && /Nợ đầu kỳ/.test(await txt('[data-testid=cc-adjs]')), 'khách mới: 2 số + nợ đầu kỳ 500.000 (phiếu điều chỉnh)');
  await kb.press('Escape'); await w();
  ok(await noH(), 'không cuộn ngang (POS)');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
