/* Lát P · POS (DUYỆT WIREFRAME Bán hàng · Lát P, 2026-10-18; "đồng ý T-1…T-5"), dữ liệu giả.
   GĐ1 hộp chọn loại chia theo hàng (P-1) + Cả dòng hàng / chip thương hiệu ảo / ★ (P-2) + nhóm giá chỉ xem, THÊM mới áp (A1) + Alt+L (A3).
   Hàng là ví dụ (ống 4 hãng); cách làm dùng cho mọi dòng hàng. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W >= 640, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const modal = () => pg.locator('[data-modal]').last(), toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const rows = () => ev(() => [...document.querySelectorAll('[data-testid=v-list] tr.vtr')].map((r) => r.dataset.pid + '|' + r.dataset.vid));
  const noH = () => ev(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.getBoundingClientRect().right <= innerWidth + 1));
  const lines = () => ev(() => [...document.querySelectorAll('[data-testid=cart-line], [data-line]')].length);
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  const open = async (q) => { await pg.locator('#q').click(); await pg.fill('#q', q); await kb.press('Enter'); await w(300); };

  /* ---------- P-1 ---------- */
  await open('ong binh minh');
  ok(await modal().getByTestId('m-tools').isVisible() && await pg.locator('#v-g').isVisible(), 'P-1 hàng 1 đầu hộp: nhóm giá · công tắc Cả dòng hàng' + (D ? ' · Bảng giá · Ma trận' : ''));
  ok(await ev(() => { const f = document.getElementById('v-f').getBoundingClientRect(), c = document.getElementById('v-inst').getBoundingClientRect(); return Math.abs(f.top + f.height / 2 - (c.top + c.height / 2)) < 16; }), 'P-1 hàng 2: ô lọc + "chỉ còn hàng" cùng dòng');
  ok(await ev(() => [...document.querySelectorAll('[data-scr]')].every((x) => getComputedStyle(x).flexWrap === 'nowrap' && x.getBoundingClientRect().height < 44)), 'R-1 mỗi thuộc tính 1 dòng chip cuộn ngang');
  ok(await ev(() => document.querySelector('[data-testid=v-flt]').getBoundingClientRect().height <= 140), 'R-2 khung lọc thấp');
  const n0 = (await rows()).length;
  ok(n0 > 5 && !/chưa có SKU/.test(await modal().textContent()), `P-1 bảng chỉ loại có thật (${n0}), không còn "chưa có SKU"`);
  ok((await ev(() => [...document.querySelectorAll('.vtb thead th')].filter((x) => getComputedStyle(x).display !== 'none').map((x) => x.textContent).join('|'))) === (D ? 'Loại|Giá|Tồn|SL|ĐV|Thành tiền' : 'Loại|Giá|Tồn|SL|ĐV'), 'D2 cột Loại · Giá · Tồn · SL · ĐV · Thành tiền' + (D ? '' : ' (điện thoại ẩn Thành tiền)'));
  ok(await ev(() => { const th = document.querySelector('.vtb th'), wr = th.closest('.overflow-auto'); wr.scrollTop = 300; return getComputedStyle(th).position === 'sticky' && Math.abs(th.getBoundingClientRect().top - wr.getBoundingClientRect().top) < 3; }), 'R-3 tiêu đề bảng đứng yên');
  ok(!(await pg.getByTestId('v-sub').count()), 'dòng bậc thang: con trỏ ở ô lọc → không dòng nào mở dòng phụ (không mặc định dòng đầu)');
  await pg.locator('#vr-0').focus(); await w();
  ok(/bó \(10 cây\)/.test(await pg.getByTestId('v-sub').textContent()) && !/không bậc thang/.test(await pg.getByTestId('v-sub').textContent()), 'P-1 dòng phụ: giá đơn vị phụ của loại, bỏ chữ "không bậc thang"');
  await pg.locator('#vr-1').focus(); await w();
  const k1 = await ev(() => document.getElementById('vr-1').dataset.vid);
  ok((await pg.getByTestId('v-sub').textContent()).includes(k1.replace('-', '/')), 'đứng dòng khác → dòng phụ theo dòng đó');
  await kb.press('Alt+t'); await w();
  ok(!(await pg.getByTestId('v-sub').count()), 'Alt+T ẩn dòng phụ');
  await kb.press('Alt+t'); await w();
  await pg.locator('#v-f').focus(); await w();
  ok(!(await pg.getByTestId('v-sub').count()), 'về ô lọc → hết dòng phụ');
  await pg.locator('[data-testid=v-list] tr.vtr').nth(2).locator('td.vn').click(); await w();
  ok(await pg.getByTestId('v-sub').count() === 1, 'bấm vào dòng → mở dòng phụ dòng đó');
  await pg.fill('#vr-0', '3'); await w();
  ok(/Đã chọn 1 loại: Ø\d+\/[\d.]+×3/.test(await pg.getByTestId('v-sum').textContent()), 'chân: "Đã chọn 1 loại: …×3"');
  await pg.getByTestId('v-sum').click(); await w();
  ok((await rows()).length === 1 && !(await pg.getByTestId('v-sel').count()), 'bấm "Đã chọn" → chỉ hiện loại đã chọn (không còn bảng phụ)');
  await pg.getByTestId('v-sum').click(); await w();
  /* A1: nhóm giá trong hộp chỉ để xem */
  const p0 = await ev(() => document.querySelector('[data-testid=v-list] tr.vtr td.nr').textContent);
  await pg.selectOption('#v-g', 'Thợ'); await w();
  ok(await pg.getByTestId('v-gnote').isVisible() && (await ev(() => document.querySelector('[data-testid=v-list] tr.vtr td.nr').textContent)) !== p0, 'A1 đổi nhóm trong hộp → giá đổi, nhãn "bill Lẻ → Thợ khi THÊM"');
  await pg.getByRole('button', { name: 'Huỷ' }).click(); await w();
  await open('ong binh minh');
  ok((await pg.inputValue('#v-g')) === 'Lẻ' && !(await pg.getByTestId('v-gnote').count()), 'A1 Huỷ → bill vẫn Lẻ');
  await pg.locator('#v-f').focus(); await kb.press('F6'); await w();
  ok((await pg.inputValue('#v-g')) === 'Thợ', 'A1 F6 trong hộp: đổi nhóm đang xem');
  await pg.fill('#vr-0', '2'); await w(); await kb.press('Control+Enter'); await w(300);
  ok(/Bill: Lẻ → Thợ/.test(await toast()) && /Thợ/.test(await pg.locator('body').textContent()), 'A1 THÊM → bill đổi sang Thợ, báo "Bill: Lẻ → Thợ"');
  for (let i = 0; i < 6 && !/Giá: Lẻ|nhóm Lẻ|Nhóm giá: Lẻ/.test(await toast()); i++) { await pg.locator('body').click({ position: { x: 2, y: H - 80 } }); await kb.press('F6'); await w(); } /* về Lẻ */

  /* ---------- P-2 ---------- */
  await open('ong binh minh');
  await kb.press('Alt+l'); await w();
  ok(/4 hãng/.test(await modal().locator('b').first().textContent()), 'A3 Alt+L: Cả dòng hàng · 4 hãng');
  ok(await ev(() => { const r = document.querySelector('[data-testid=v-chips]'); return /Hàng/.test(r.textContent) && r.querySelector('.pri')?.textContent === 'Tất cả'; }), 'L-2 / L-3 dòng chip Hàng đầu tiên, chọn sẵn Tất cả');
  ok(await ev(() => [...document.querySelectorAll('[data-testid=v-list] thead th')].some((x) => x.textContent === 'Hàng') && [...new Set([...document.querySelectorAll('[data-testid=v-hang]')].map((x) => x.textContent))].sort().join('|') === 'Bình Minh|Hoa Sen|Stoman|Đạt Hoà'), 'POS đợt 24/10: cột "Hàng" chỉ ghi chữ phân biệt (C-1: chỉ khác hãng → tên hãng)');
  ok(await ev(() => document.querySelectorAll('[data-testid=v-list] .pst').length > 3), '★ rẻ nhất cùng thông số');
  await pg.fill('#v-f', 'hoa sen 21 1.8'); await w();
  ok(JSON.stringify(await rows()) === '["ong-hs|21-1.8"]', 'ô lọc hiểu tên hãng: "hoa sen 21 1.8" → 1 dòng Hoa Sen');
  await pg.fill('#vr-0', '2'); await w();
  await pg.fill('#v-f', 'binh minh 21 1.6'); await w(); await pg.fill('#vr-0', '5'); await w();
  ok(/Đã chọn \d+ loại:.*Hoa Sen Ø21\/1\.8×2/.test(await pg.getByTestId('v-sum').textContent()), 'chân ghi hãng của dòng hãng khác');
  await kb.press('Control+Enter'); await w(300);
  ok(/Ø21\/1\.8/.test(await pg.locator('#cart-lines').textContent()) && /Ống PVC Hoa Sen/.test(await pg.locator('#cart-lines').textContent()), 'THÊM: dòng giỏ thuộc đúng hàng của hãng (Hoa Sen Ø21/1.8)');
  ok(await noH(), 'không tràn ngang');
  /* nhãn ⇄ trên ô hàng */
  await pg.fill('#q', 'ong'); await w(300);
  ok(/4 hãng/.test(await pg.locator('[data-pid=ong] [data-testid=t-hx]').textContent()), 'ô hàng có nhãn "⇄ 4 hãng"');
  await pg.locator('[data-pid=ong-st] [data-testid=t-hx]').click(); await w();
  ok(/4 hãng/.test(await modal().locator('b').first().textContent()) && /Hàng/.test(await modal().locator('[data-testid=v-chips]').first().textContent()), 'bấm nhãn ⇄ → mở thẳng Cả dòng hàng');
  await kb.press('Escape'); await w();

  /* ---------- P-5 · B1 · B2: hàng con trên lưới ---------- */
  await pg.locator('#q').click(); await pg.fill('#q', 'ong 21'); await w(300);
  const kids = () => ev(() => [...document.querySelectorAll('[data-testid=kid]')].map((x) => x.dataset.pid + '|' + x.dataset.vid));
  ok((await kids()).length > 3 && (await kids()).every((x) => /\|21-/.test(x)), 'P-5 gõ "ong 21" → ô riêng từng loại Ø21 sau hàng cha');
  const nL = await pg.locator('[data-testid=line]').count();
  await pg.locator('[data-testid=kid][data-pid=ong][data-vid="21-1.8"]').click(); await w();
  ok((await pg.locator('[data-testid=line]').count()) === nL + 1 && !(await pg.locator('[data-modal]').count()), 'bấm ô loại → vào giỏ luôn, không qua hộp chọn loại');
  await pg.locator('#q').click(); await pg.fill('#q', 'ong 21'); await w(300);
  await kb.press('ArrowDown'); await w();
  const hk = await ev(() => document.querySelector('[data-hl]')?.dataset.vid);
  ok(hk && /^21-/.test(hk) && await ev(() => document.querySelector('[data-hl]').dataset.testid === 'kid'), 'B2 ↓ từ ô hàng cha sang ô hàng con đầu');
  const q0 = await pg.locator('[data-testid=line]').allTextContents();
  await kb.press('Enter'); await w();
  const q1 = await pg.locator('[data-testid=line]').allTextContents();
  ok(JSON.stringify(q1) !== JSON.stringify(q0) && !(await pg.inputValue('#q')), 'B2 Enter thêm đúng ô hàng con đang viền, xoá ô tìm');
  await pg.fill('#q', 'ong 21'); await w(300);
  await kb.down('F3'); await w();
  ok(/Vốn .* · Lãi .*\(\-?\d+%\)/.test(await pg.locator('[data-testid=kid-cost]').first().textContent()), 'B1 giữ F3: ô hàng con có vốn / lãi của đúng loại');
  await kb.up('F3'); await w();
  await pg.fill('#q', 'ong'); await w(300);
  ok(!(await pg.locator('[data-testid=kid]').count()), 'không gõ giá trị loại → chỉ hàng cha');
  await pg.fill('#q', ''); await w();

  /* ---------- P-4 · D1: hộp thông tin hàng ---------- */
  await pg.locator('[data-pid=ong]').hover(); await pg.locator('[data-pid=ong] [aria-label="Ảnh / thông tin"]').click(); await w(300);
  ok(await ev(() => { const f = document.querySelector('[data-testid=if-flt]').getBoundingClientRect(), l = document.querySelector('.ifx > .ilc').getBoundingClientRect(), m = document.querySelector('.ifx > .imc').getBoundingClientRect(), d = document.querySelector('.ifx > .id').getBoundingClientRect();
    return innerWidth >= 1024 ? f.left <= l.left + 1 && f.right >= m.right - 12 && d.top <= f.top + 2 && f.bottom <= l.top + 1 : f.bottom <= l.top + 1 && l.bottom <= m.top + 1 && m.bottom <= d.top + 1; }), 'D1 lọc ở đầu hộp' + (D ? ' trải cột 1 + 2, cột 3 từ đỉnh xuống' : ', điện thoại xếp dọc'));
  ok(await ev(() => document.querySelectorAll('[data-testid=if-chips]').length === 2 && [...document.querySelectorAll('[data-testid=if-chips] [data-scr]')].every((x) => getComputedStyle(x).flexWrap === 'nowrap')), 'D1 mỗi thuộc tính 1 dòng chip cuộn ngang');
  ok(/Chưa có ảnh/.test(await pg.getByTestId('if-gal').textContent()) && await pg.locator('#if-add').isVisible(), 'HH-7 chưa có ảnh → "Chưa có ảnh" + nút "+ Ảnh" (ảnh to / ‹ › kiểm ở hh7-real)');
  const n1 = await pg.locator('[data-testid=if-list] [role=option]').count();
  await pg.check('#if-inst'); await w();
  ok((await pg.locator('[data-testid=if-list] [role=option]').count()) < n1, 'D1 "chỉ còn hàng" lọc danh sách loại');
  await kb.press('Escape'); await w();

  /* ---------- P-6 · B5: thẻ khách (điện thoại: mở ngăn giỏ trước, Alt+G) ---------- */
  const cart = async () => { if (!D && !(await pg.locator('#c-name').isVisible())) { await pg.locator('#q').focus(); await kb.press('Escape'); await kb.press('Alt+g'); await w(300); } };
  await cart(); await pg.locator(D ? '#c-name' : '#c-pick').click(); await w(); /* GIO-2: điện thoại bấm khung khách mua nhanh = mở Tên · SĐT */
  ok(/Tìm khách/.test(await modal().textContent()) || (await pg.getByLabel('Tìm khách').count()) > 0, 'khách mua nhanh: bấm tên → chọn khách');
  await pg.getByLabel('Tìm khách').fill('tung tho'); await modal().getByRole('button', { name: /Anh Tùng – thợ điện/ }).click(); await w();
  if (await pg.locator('[data-modal]').count()) { await modal().getByRole('button', { name: 'XÁC NHẬN' }).click(); await w(); }
  await cart(); if (D) await pg.getByTestId('c-debt').click(); else { await pg.getByTestId('c-more').click(); await w(300); await pg.getByTestId('c-debt-m').click(); } await w(); /* GIO-2: điện thoại nợ trong +▾ */
  ok(/Thu nợ/.test(await modal().textContent()) && /Anh Tùng/.test(await modal().textContent()), 'nhãn nợ ở giỏ → thu nợ đúng khách');
  await kb.press('Escape'); await w();
  await cart(); await pg.locator('#c-name').click(); await w();
  const cc = await pg.getByTestId('cc-body').textContent();
  ok(/SĐT/.test(cc) && /Thợ/.test(cc) && /HOÁ ĐƠN GẦN NHẤT/.test(cc) && /GHI CHÚ/.test(cc) && await pg.locator('#cc-debt').isVisible() && /Hồ sơ đầy đủ/.test(await modal().textContent()), 'P-6 thẻ khách: SĐT, nhóm giá, nợ + Thu nợ, hoá đơn gần nhất, ghi chú (DT-1: có "Hồ sơ đầy đủ")');
  const nb = await pg.getByTestId('cc-bills').locator('button').count();
  if (nb) {
    const no = (/HĐ (\S+)/.exec(await pg.getByTestId('cc-bills').locator('button').first().textContent()) ?? [])[1];
    await pg.getByTestId('cc-bills').locator('button').first().click(); await w();
    ok(/Hoá đơn/.test(await modal().textContent()) && (await modal().locator('input').first().inputValue()) === no, 'B5 bấm hoá đơn → mở Hoá đơn lọc đúng số ' + no);
    await kb.press('Escape'); await w();
  } else ok(true, 'B5 (khách chưa có hoá đơn trong dữ liệu giả)');
  await pg.locator('body').click({ position: { x: 2, y: H - 80 } }); await kb.press('Shift+F4'); await w();
  ok(await pg.getByTestId('cc-body').isVisible(), 'Shift+F4 mở thẻ khách');
  await pg.locator('#cc-debt').click(); await w();
  ok(/Thu nợ/.test(await modal().textContent()) && !(await pg.getByTestId('cc-body').count()), 'Thu nợ trong thẻ khách → hộp thu nợ đúng khách');
  await kb.press('Escape'); await w();
  ok(await noH(), 'không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
