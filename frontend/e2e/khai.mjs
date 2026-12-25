/* Khai loại gộp + nút ? (DUYỆT WIREFRAME Hàng hoá · Khai loại gộp, "đồng ý K-1…K-6", 2026-10-25), bản dữ liệu giả · 1440 · 390:
   K-1 khối gộp (dòng thuộc tính ›, nhánh, chip lọc ở thanh lọc bảng loại) · K-2 thuộc tính 3 dùng chung / khai theo nhánh, tự nhận ra khi mở lại
   · K-3 gợi ý Của hàng này / Danh mục · K-4 Ma trận Alt+M · K-5 nút ? + F1 theo khối, ? / Ctrl+/ = bảng phím. Hàng là ví dụ; cách làm dùng cho mọi hàng. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W > 760, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t);
  const act = () => pg.evaluate(() => document.activeElement?.id ?? '');
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
  const hash = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(); await pg.evaluate((h) => { location.hash = h; }, h); await w(400); };
  const open = async (q) => { await hash('#/hang-hoa'); await pg.fill('#q', q); await w(); await pg.press('#q', 'Enter'); await w(500); if (!D) { await pg.click('#tab-loai'); await w(); } };
  const brN = async () => +((await txt('[data-testid=br-n]')).match(/\d+/)?.[0] ?? -1);
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* ---------- K-1 · khối gộp ---------- */
  await open('bu long luc giac');
  ok(/Cỡ ren.*›.*Dài \(mm\).*›.*Chất liệu/.test(await txt('[data-testid=k-attrs]')), 'dòng thuộc tính "Cỡ ren › Dài › Chất liệu"');
  ok(await pg.locator('[data-testid=khai] [data-testid=vals-0]').count() === 0 && await pg.locator('[data-testid=f-bar] [id^=vv-0-]').count() > 0, '(G-4) chip lọc nằm ở thanh lọc bảng loại, không ở khối Khai loại');
  const nBr = await pg.locator('[data-testid=br-row]').count();
  ok(nBr === 3, 'mỗi Cỡ ren một nhánh (3 dòng)');

  /* ---------- K-2 · thuộc tính 3 ---------- */
  ok(await pg.isChecked('#m3-nhanh') && await pg.locator('#b3-0-0').count() === 1 && !(await pg.locator('#v3c-add').count()), '(G-1) tự nhận "khai theo nhánh" (M6 · 50 chỉ có Thép mạ): chip Dài có ▸');
  await pg.click('#b3-0-0'); await w();
  ok(await pg.locator('[data-testid=br3-row]').isVisible() && (await act()) === 'v3-add', 'bấm chip M6 · 20 → dòng con Chất liệu, con trỏ vào ô gõ');
  const k0 = await brN();
  await kb.type('Đồng'); await kb.press('Enter'); await w();
  ok((await brN()) === k0 + 1, 'nhánh M6 · 20 gõ "Đồng" → thêm đúng 1 loại (chỉ nhánh này)');
  await pg.click('#b3-0-2'); await w();
  await pg.locator('#v3-add').click(); await w();
  ok(!/Của hàng này|Danh mục:/.test(await txt('[data-testid=br3-row] [data-testid=sug]')) && await pg.evaluate(() => document.querySelector('[data-testid=br3-row] [data-testid=sug] [data-sug]')?.classList.contains('own')),
    '(V2-1) gợi ý một hàng không nhãn: giá trị hàng này đã dùng ở nhánh khác đứng đầu, in đậm');
  await kb.press('Escape'); await w();
  ok(await pg.locator('[data-testid=ed]').isVisible() && !(await pg.locator('[data-testid=sug]').count()), 'Esc: đóng gợi ý, không rời hồ sơ');
  const k1 = await brN();
  await pg.selectOption('#v3-cp', { index: 1 }); await w();
  ok(/Đã chép Chất liệu/.test(await toast()) && (await brN()) > k1, 'Chép từ ▾ ở dòng con: chép Chất liệu từ nhánh khác sang M6 · 50');
  /* đổi sang dùng chung: giá trị mới sinh ở mọi nhánh */
  await pg.check('#m3-chung'); await w();
  ok(/dùng chung mọi nhánh/.test(await toast()) && await pg.locator('#v3c-add').isVisible(), 'chọn "dùng chung mọi nhánh": hiện chip + ô gõ Chất liệu chung');
  const b0 = await brN(), nb = await pg.evaluate(() => new Set([...document.querySelectorAll('[data-testid=v-t] tr[data-k]')].map((r) => r.dataset.k.split('-').slice(0, 2).join('|'))).size);
  await pg.click('#v3c-add'); await w(); await kb.type('Kẽm'); await kb.press('Enter'); await w();
  ok((await brN()) === b0 + nb && /ở \d+ nhánh/.test(await toast()), `dùng chung: thêm "Kẽm" → sinh ở mọi nhánh đã khai (+${nb} loại)`);
  await pg.locator('[data-testid=m3]').locator('button[aria-label="Xoá giá trị Kẽm"]').click(); await w();
  ok((await brN()) === b0, 'bỏ chip "Kẽm" (chưa tồn) → về như cũ');
  await pg.click('#v3c-add'); await w(); await kb.type('Lục Giác'); await kb.press('Enter'); await w();
  const m3 = pg.locator('[data-testid=m3]');
  ok((await m3.locator('button[aria-label="Xoá giá trị Lục Giác"]').count()) === 1 && !(await m3.locator('button[aria-label="Xoá giá trị Lục"]').count()) && (await brN()) === b0 + nb, 'gõ "Lục Giác": một giá trị hai chữ, không tách Lục + Giác');
  await m3.locator('button[aria-label="Xoá giá trị Lục Giác"]').click(); await w();
  ok(!(await pg.locator('#k-mx').count()), '(V2-2) không còn nút Ma trận');
  /* V2-4 xổ tất cả nhánh · V2-2 bỏ chip con khi đang dùng chung */
  const nx = await pg.locator('[data-testid=br-row] [aria-label^="Bỏ "][aria-label*=" của M"]').count();
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+x'); await w();
  ok((await pg.locator('[data-testid=br3-row]').count()) === nx && /Thu gọn/.test(await txt('#k-all')), `(V2-4) Alt+X xổ tất cả: ${nx} dòng con Chất liệu, nút đổi "Thu gọn ▴"`);
  const c0 = await brN();
  await pg.locator('[data-testid=br3-row]').first().locator('[aria-label^="Bỏ Đồng"]').click(); await w();
  ok(await pg.isChecked('#m3-nhanh') && (await brN()) === c0 - 1 && /đã chuyển sang "khai theo nhánh"/.test(await toast()), '(V2-2) đang dùng chung, ✕ chip con (chưa tồn) → bỏ đúng 1 loại, tự chuyển "khai theo nhánh"');
  await pg.locator('#v3-add-0-0').click(); await kb.type('Đồng'); await kb.press('Enter'); await w();
  ok((await brN()) === c0, 'gõ lại Đồng ở dòng con khi đang xổ → có lại loại đó');
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+x'); await w();
  ok(!(await pg.locator('[data-testid=br3-row]').count()) && /Xổ tất cả/.test(await txt('#k-all')), 'Alt+X lần nữa: thu gọn');
  /* V2-5 chép nhánh */
  await pg.click('#k-cp'); await w(300);
  ok(/M6 \(cha · cả nhánh\)/.test(await pg.locator('#cn-f option').first().textContent()) && (await pg.locator('[data-testid=cn-part] input[type=radio]').count()) === 3, '(V2-5) Chép nhánh: nguồn cha/con, 3 lựa chọn chép phần');
  const p0 = await brN();
  await pg.click('#cn-all'); await pg.check('#cn-pr'); await pg.click('#cn-go'); await w();
  ok(/Đã chép M6 sang 2 nhánh: thêm \d+ loại kèm giá/.test(await toast()) && (await brN()) > p0, 'chép cả nhánh M6 sang M8, M10 kèm giá: chỉ thêm phần thiếu');
  await pg.click('#k-cp'); await w(300);
  const ci = await pg.evaluate(() => [...document.querySelectorAll('#cn-f option')].findIndex((o) => /\(con\)/.test(o.textContent)));
  await pg.selectOption('#cn-f', { index: ci }); await w();
  ok(/nhánh con/.test(await txt('[data-testid=cn-part]')) && await pg.evaluate(() => [...document.querySelectorAll('.cn-t')].every((c) => c.value.includes('|'))), 'chọn nhánh con → chỉ chép Chất liệu, đích là các nhánh con');
  await kb.press('Escape'); await w();
  /* giá cho loại mới rồi lưu → mở lại tự nhận "khai theo nhánh" */
  await pg.selectOption('#fill-f', 'p'); await pg.fill('#fill-v', '5000'); await pg.click('#fill-b'); await w();
  const k2 = await brN();
  await kb.press('Control+Enter'); await w(500);
  ok(/Đã lưu Bu lông/.test(await toast()), 'lưu hồ sơ bu lông (có loại khai theo nhánh)');
  await open('bu long luc giac');
  ok(await pg.isChecked('#m3-nhanh') && (await brN()) === k2, 'mở lại: tự nhận "khai theo nhánh" (các nhánh có Chất liệu khác nhau), đủ loại');
  if (!D) ok(await noH(), '390: khối Khai loại không cuộn ngang');

  /* ---------- K-5 · nút ? + F1 ---------- */
  await pg.focus('#v1-add'); await kb.press('F1'); await w();
  ok(/^\? Khai loại/.test(await txt('[data-modal]')) && /Ví dụ:/.test(await txt('[data-testid=help-box]')), 'F1 ở ô của khối Khai loại → trợ giúp Khai loại');
  await kb.press('Escape'); await w();
  ok(!(await pg.locator('[data-testid=help-box]').count()) && await pg.locator('[data-testid=ed]').isVisible(), 'Esc đóng trợ giúp, hồ sơ vẫn mở');
  await pg.focus('#v-q'); await kb.press('F1'); await w();
  ok(/Ô mờ = theo chung/.test(await txt('[data-testid=help-box]')), 'F1 ở ô Tìm loại → trợ giúp Bảng loại (chú thích dài chuyển vào đây)');
  await kb.press('Escape'); await w();
  await pg.click('[data-testid=help-khai]'); await w();
  ok(await pg.locator('[data-testid=help-box]').isVisible(), 'bấm nút ? của khối → trợ giúp');
  await kb.press('Escape'); await w();
  await pg.focus(D ? '#e-name' : '#tab-loai'); await kb.press('F1'); await w();
  ok(await pg.locator('[data-testid=keys]').isVisible() && !(await pg.locator('[data-testid=help-box]').count()), 'F1 ở chỗ không có nút ? → bảng phím');
  await kb.press('Escape'); await w();
  await pg.focus('#e-name'); await kb.press('Control+/'); await w();
  ok(await pg.locator('[data-testid=keys]').isVisible() && /\? \/ Ctrl\+\//.test(await txt('[data-testid=keys]')), 'Ctrl+/ → bảng phím (ghi "? / Ctrl+/")');
  await kb.press('Escape'); await w();
  await kb.press('Escape'); await w(300); if (await pg.locator('[data-testid=ed]').count()) { await kb.press('Escape'); await w(300); }

  /* ---------- tab Thuộc tính dùng chung: nút ? ---------- */
  await hash('#/hang-hoa'); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+2'); await w(300);
  await pg.click('[data-testid=help-tt]'); await w();
  ok(/Tiền tố \/ hậu tố/.test(await txt('[data-testid=help-box]')), 'tab Thuộc tính dùng chung: nút ? → trợ giúp');
  await kb.press('Escape'); await w();

  /* ---------- Mua hàng: nút ? ở hộp Nhập hàng ---------- */
  await hash('#/'); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+n'); await w(400);
  await kb.press('F1'); await w();
  ok(/Lập phiếu nhập/.test(await txt('[data-testid=help-box]')) && /5\*/.test(await txt('[data-testid=help-box]')), 'hộp Nhập hàng: F1 → trợ giúp Nhập hàng');
  await kb.press('Escape'); await w();
  ok(await pg.locator('[data-testid=help-pur]').isVisible(), 'hộp Nhập hàng vẫn mở sau khi đóng trợ giúp');
  await kb.press('Escape'); await w(300);
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
