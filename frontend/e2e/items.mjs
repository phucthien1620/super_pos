/* Hàng hoá #/hang-hoa (brd.md 4.30 ITM-01..22, UX-06/07, VAR-08, INV-05) · wireframe duyệt docs/wireframes/hang-hoa.html.
   Kiểm cả đồng bộ sang POS: sửa giá / ngừng bán / bộ ghim ở Hàng hoá thì POS thấy ngay */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { mkdirSync } from 'fs';
import { tmpdir } from 'os';

const URL = process.env.POS_URL || 'http://localhost:4173/';
const SHOT = tmpdir() + '/spos-shots/';
mkdirSync(SHOT, { recursive: true });
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  console.log('--', W);
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 100) => pg.waitForTimeout(t), act = () => pg.evaluate(() => document.activeElement?.id ?? '');
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const opts = (id) => pg.evaluate((i) => [...document.querySelectorAll(`#${i}-l [role=option]`)].map((x) => x.textContent), id);
  const fill = async (sel, v) => { await pg.click(sel); await pg.fill(sel, v); await w(50); };
  const row = (id) => pg.locator(`#sp-t tr[data-id="${id}"]`).first();
  const ic = async (id, label) => { await row(id).hover(); await pg.click(`[aria-label="${label}"]`); await w(); };
  const role = async (r) => { await pg.click('[aria-label="Mở menu chức năng"]'); await w(250); await pg.locator('aside select').first().selectOption(r); await kb.press('Escape'); await w(250); };
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=c-left], [data-testid=c-right]')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1));
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* ---------- vào trang ---------- */
  await pg.click('[aria-label="Mở menu chức năng"]'); await w(250);
  await pg.getByRole('button', { name: 'Hàng hoá', exact: true }).click(); await w(200);
  ok((await pg.evaluate(() => location.hash)) === '#/hang-hoa' && await pg.locator('#sp-t').isVisible(), 'menu Hàng hoá → #/hang-hoa, bảng Sản phẩm');
  ok((await pg.locator('[role=tablist] [role=tab]').count()) === 2 && await pg.getByTestId('tab-dm').isVisible() && !(await pg.locator('.sp2').count()), 'HHX-1: Sản phẩm · Danh mục ▾ · Dịch vụ; Sản phẩm là bảng toàn rộng (không chia đôi)');
  ok((await pg.locator('#sp-t tbody tr').first().getAttribute('data-id')) === 'p-cho1', 'hàng chờ duyệt (nhân viên tạo tại POS) lên đầu');

  /* ---------- tìm + ô chọn gõ tìm (UX-06) ---------- */
  await kb.press('/'); await kb.type('ong hoa sen'); await w();
  ok((await act()) === 'q' && (await pg.locator('#sp-t tr.on').getAttribute('data-id')) === 'ong-hs', '/ về ô tìm; "ong hoa sen" → Ống PVC Hoa Sen được chọn');
  await pg.fill('#q', 'ong pvc'); await w(); const s0 = await pg.locator('#sp-t tr.on').getAttribute('data-id'); await kb.press('ArrowDown'); await w();
  ok((await pg.locator('#sp-t tr.on').getAttribute('data-id')) !== s0 && (await act()) === 'q', '↓ trong ô tìm: chọn dòng kế, con trỏ vẫn ở ô tìm');
  await kb.press('Escape'); await w();
  ok((await pg.inputValue('#q')) === '', 'Esc: xoá ô tìm');
  await (async () => { if (!(await pg.locator('#f-brand').isVisible())) await pg.getByTestId('b-filter').click(); await pg.click('#f-brand'); })(); await w(150);
  ok((await opts('f-brand')).length > 5, 'bấm ô lọc thương hiệu: danh sách hiện ngay');
  await kb.type('dat hoa'); await w(); const o1 = await opts('f-brand');
  ok(/^Đạt Hoà/.test(o1[0] ?? ''), 'gõ không dấu "dat hoa" → Đạt Hoà đầu tiên');
  await kb.press('Enter'); await w();
  const brs = await pg.locator('#sp-t tbody tr[data-id]').count();
  ok(brs === 1 && (await row('ong-dh').count()) === 1, 'Enter chọn: chỉ còn hàng Đạt Hoà');
  await (async () => { if (!(await pg.locator('#f-brand').isVisible())) await pg.getByTestId('b-filter').click(); await pg.click('#f-brand'); })(); await w(150); const o2 = await opts('f-brand');
  ok(/Mọi thương hiệu/.test(o2[0]) && /Đạt Hoà.*gần đây/.test(o2[1]), 'mở lại: mục vừa dùng có nhãn "gần đây"');
  await kb.press('Escape'); await w();
  ok((await pg.inputValue('#f-brand')) === 'Đạt Hoà' && !(await pg.locator('#f-brand-l').count()), 'Esc đóng danh sách, giữ lựa chọn');
  await (async () => { if (!(await pg.locator('#f-brand').isVisible())) await pg.getByTestId('b-filter').click(); await pg.click('#f-brand'); })(); await w(80); await kb.type('moi'); await w(); await kb.press('Enter'); await w();
  ok((await pg.locator('#sp-t tbody tr[data-id]').count()) > 10, '"moi" → Mọi thương hiệu: bỏ lọc');

  /* ---------- sửa tại chỗ + sửa tồn có phiếu điều chỉnh (ITM-13, INV-05) ---------- */
  await fill('#c_keo_p_base', '25000');
  ok((await pg.getAttribute('#c_keo_p_base', 'class')).includes('chg') && /1 thay đổi/.test(await pg.textContent('[data-testid=ch-n]')), 'gõ giá keo: ô đánh dấu đã sửa, thanh dưới 1 thay đổi');
  await kb.press('ArrowDown'); await w();
  ok(/_base$/.test(await act()) && (await act()) !== 'c_keo_p_base', '↓ trong ô: sang ô giá dòng dưới');
  await pg.fill('#c_bang_p_base', '1'); await w(); await kb.press('Escape'); await w();
  ok((await pg.inputValue('#c_bang_p_base')) === '6.000' && /1 thay đổi/.test(await pg.textContent('[data-testid=ch-n]')), 'Esc trong ô đã sửa: trả giá trị cũ');
  await fill('#c_keo_p_stock', '30');
  ok((await pg.inputValue('#ch-why')) === 'Kiểm kê thực tế', 'sửa tồn: thanh dưới hiện lý do chỉnh tồn (mặc định Kiểm kê thực tế)');
  await pg.click('#ch-view'); await w();
  const cl = await pg.textContent('[data-testid=ch-list]');
  ok(/tồn: 36 → 30 \(-6\)/.test(cl) && /24\.000đ → 25\.000đ/.test(cl), 'Xem cũ → mới: tồn 36 → 30 (-6), giá 24.000đ → 25.000đ');
  await pg.click('#ch-why'); await w(80); await kb.type('hu hong'); await w(); await kb.press('Enter'); await w();
  ok((await pg.inputValue('#ch-why')) === 'Hàng hư hỏng', 'lý do gõ tìm: "hu hong" → Hàng hư hỏng');
  await pg.click('#cat_keo'); await w(120);
  ok((await opts('cat_keo')).length > 3, 'ô nhóm trong bảng: bấm là mở');
  await kb.type('son'); await w(); await kb.press('Enter'); await w();
  ok((await pg.getAttribute('#cat_keo', 'class')).includes('chg'), 'chọn nhóm Sơn cho keo: đánh dấu đã sửa');
  await kb.press('Escape'); await w();
  ok((await pg.inputValue('#cat_keo')) === 'Van & phụ kiện' && !(await pg.getAttribute('#cat_keo', 'class')).includes('chg'), 'Esc ở ô nhóm (đang đóng): trả nhóm cũ');
  await kb.press('ArrowDown'); await w();
  ok(/^cat_/.test(await act()) && (await act()) !== 'cat_keo', '↓ ở ô nhóm đang đóng: sang ô nhóm dòng dưới');
  await kb.press('Control+Enter'); await w(150);
  ok(/phiếu điều chỉnh ĐC-0001.*Hàng hư hỏng/.test(await toast()) && !(await pg.locator('[data-testid=ch-n]').count()), 'Ctrl+Enter lưu 2 thay đổi + phiếu điều chỉnh ĐC-0001, thanh dưới ẩn');
  ok((await pg.inputValue('#c_keo_p_base')) === '25.000' && (await pg.inputValue('#c_keo_p_stock')) === '30', 'giá + tồn keo đã lưu');
  await role('nha');
  await fill('#c_bang_p_stock', '199'); await kb.press('Control+Enter'); await w(150);
  ok(/ĐC-0002/.test(await toast()), 'Người nhà sửa được tồn (người dùng chốt 2026-10-08), tạo phiếu ĐC-0002');
  await role('chu');
  await pg.click('#xp_ong-hs'); await w();
  ok((await pg.locator('#sp-t tr.vc[data-id="ong-hs"]').count()) > 10, '▸ mở từng loại của hàng nhiều loại');
  await fill('#c_ong-hs_0_base', '33000'); await fill('#c_ong-hs_0_stock', '70'); await kb.press('Control+Enter'); await w(150);
  ok((await pg.inputValue('#c_ong-hs_0_base')) === '33.000' && (await pg.inputValue('#c_ong-hs_0_stock')) === '70', 'sửa giá + tồn từng loại ngay trong bảng');
  await pg.click('#xp_ong-hs'); await w();
  await fill('#c_khoa_p_war', '7n'); await kb.press('Control+Enter'); await w(150);
  ok((await pg.inputValue('#c_khoa_p_war')) === '7n', 'cột BH: gõ "7n" → bảo hành 7 ngày (ITM-14)');

  /* ---------- chọn nhiều: đổi giá, lưu trữ, ngừng bán (ITM-11) ---------- */
  await pg.check('#sp-t tr[data-id="ong"] input[type=checkbox]'); await pg.check('#sp-t tr[data-id="co"] input[type=checkbox]'); await w();
  ok(/2 hàng đã chọn/.test(await pg.textContent('[data-testid=selbar]')), 'chọn 2 hàng: thanh thao tác thay dòng trạng thái');
  await pg.click('#sel-price'); await w(); await pg.fill('#bk-val', '5'); await w();
  ok(/38\.000 → 40\.000/.test(await pg.textContent('[data-testid=bk-rows]')), 'Đổi giá lẻ +5% (làm tròn 500): xem trước cũ → mới cho từng loại');
  await kb.press('Control+Enter'); await w(200);
  ok(/Đã áp giá mới/.test(await toast()) && (await pg.locator('[data-testid=toast-act]').textContent()) === 'Hoàn tác', 'Ctrl+Enter áp giá, toast có Hoàn tác');
  await pg.click('[data-testid=toast-act]'); await w();
  ok(/Đã hoàn tác/.test(await toast()), 'Hoàn tác đổi giá');
  await pg.click('[data-testid=selbar] >> text=Bỏ chọn'); await pg.check('#sp-t tr[data-id="cua"] input[type=checkbox]'); await pg.click('#sel-more'); await w(); await pg.click('[data-testid=pop-selm] >> text=Ngừng bán'); await w();
  ok(/1 hàng: Ngừng bán/.test(await toast()), 'Ngừng bán Lưỡi cưa sắt (có Hoàn tác)');
  await pg.check('#sp-t tr[data-id="khoa"] input[type=checkbox]'); await pg.click('#sel-more'); await w(); await pg.click('[data-testid=pop-selm] >> text=Lưu trữ'); await w();
  ok(!(await row('khoa').count()) && /gỡ khỏi bộ ghim/.test(await toast()), 'Lưu trữ ổ khoá: ẩn khỏi bảng, tự gỡ khỏi bộ ghim (PNS-10)');
  await pg.click('[data-testid=toast-act]'); await w();
  ok((await row('khoa').count()) === 1, 'Hoàn tác lưu trữ');

  /* ---------- UX-09 Esc tắt thông báo chuyển vốn; ITM-23 đổi tên nhóm giá áp cho khách ---------- */
  await pg.click('#sp-t tr[data-id="co"] .lkv'); await w();
  ok(/Chuyển "Co nối/.test(await toast()) && /Esc tắt/.test(await toast()), 'bấm vốn BQ: thông báo chuyển cố định, ghi "Esc tắt"');
  await kb.press('Escape'); await w();
  ok(!(await pg.locator('[data-testid=toast-act]').count()) && (await pg.locator('#sp-t tr[data-id="co"] .lkv').count()) === 1, 'Esc tắt ngay, vốn vẫn bình quân');
  await pg.click('#b-more'); await pg.getByRole('button', { name: 'Nhóm giá…' }).click(); await w();
  const gm = await pg.textContent('[data-testid=gm-rows]');
  ok(/Số khách/.test(gm) && (await pg.locator('[aria-label="Bỏ nhóm Thợ"]').isDisabled()), 'Nhóm giá: cột Số khách; nhóm còn khách thì không bỏ được');
  await pg.fill('[aria-label="Tên nhóm Thợ"]', 'Thợ xây'); await pg.locator('[aria-label="Tên nhóm Thợ"]').press('Tab'); await w();
  ok(/1 khách/.test(await toast()), 'đổi tên Thợ → Thợ xây: báo cả số khách đổi theo');
  await pg.fill('[aria-label="Tên nhóm Thợ xây"]', 'Thợ'); await pg.locator('[aria-label="Tên nhóm Thợ xây"]').press('Tab'); await w();
  await kb.press('Escape'); await w();

  /* ---------- xem nhanh (ITM-15) ---------- */
  await pg.click('#c_ong-st_p_name'); await kb.press('Alt+i'); await w();
  ok(await pg.locator('[data-testid=qv]').isVisible() && (await pg.locator('[data-testid=qv-var] table').count()) === 1, 'Alt+I: xem nhanh ngay dưới dòng, có bảng loại');
  await pg.click('[data-testid=qv] >> text=Đóng · Esc'); await w();
  ok(!(await pg.locator('[data-testid=qv]').count()), 'đóng xem nhanh');

  /* ---------- hồ sơ v3 (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v3): danh sách loại, chip thuộc tính / giá trị, dán bảng, đơn vị quy đổi (ITM-04/12/18) ---------- */
  const tab2 = async () => { if (W < 760) { await pg.click('#tab-loai'); await w(); } };
  await pg.fill('#q', 'ong hoa sen'); await w(); await pg.press('#q', 'Enter'); await w(300);
  ok(await pg.locator('[data-testid=ed]').isVisible() && (await act()) === 'e-name' && /Hồ sơ · Ống PVC Hoa Sen/.test(await pg.textContent('[data-testid=ed] h2')), 'Enter: hồ sơ toàn trang, con trỏ ở ô tên');
  await tab2();
  const nv = async () => +(/(\d+)(?:\/\d+)? loại/.exec(await pg.textContent('#f-cnt')) ?? [])[1];
  const n0 = await nv();
  ok(n0 > 10, 'danh sách loại: ' + n0 + ' loại');
  await pg.click('#v1-add'); await w();
  ok((await act()) === 'v1-add' && await pg.locator('[data-testid=sug]').isVisible(), 'bấm ô thêm Đường kính → gợi ý');
  const sg0 = await pg.locator('[data-testid=sug] [id^=sg-]:not(#sg-all)').count();
  await pg.fill('#v1-add', '1'); await w();
  const sg1 = await pg.locator('[data-testid=sug] [id^=sg-]:not(#sg-all)').allTextContents();
  ok(sg0 > 0 && sg0 <= 8 && sg1.length > 0 && sg1.every((t) => t.includes('1')), `(B) gợi ý giá trị danh mục chưa dùng: ${sg0} nút (≤ 8), gõ "1" còn ${sg1.join(' ')}`);
  await pg.fill('#v1-add', '110'); await pg.press('#v1-add', 'Enter'); await w();
  ok((await nv()) === n0 && /gõ Độ dày.* của từng nhánh/.test(await toast()), '(A) thêm Ø110: chưa sinh loại, chờ khai nhánh');
  const i110 = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=br-row]')].findIndex((r) => r.textContent.startsWith('Ø110')));
  ok(i110 >= 0 && /chưa khai/.test(await pg.locator('[data-testid=br-row]').nth(i110).textContent()), 'nhánh Ø110 hiện "chưa khai"');
  await pg.click('#v2-add-' + i110); await w();
  ok(await pg.evaluate(() => document.querySelector('[data-testid=sug] [data-sug]')?.classList.contains('own')), '(V2-1) gợi ý nhánh: độ dày nhánh khác đã dùng đứng đầu, in đậm');
  await kb.press('ArrowDown'); await w();
  const f1 = await act(); await kb.press('ArrowRight'); await w();
  ok(f1 === 'sg-0' && (await act()) === 'sg-1', '↓ vào gợi ý, → sang gợi ý kế');
  await kb.press('Enter'); await w();
  ok((await nv()) === n0 + 1 && (await act()) === 'v2-add-' + i110, 'Enter trên gợi ý: thêm 1 loại, con trỏ về ô gõ');
  await kb.press('Escape'); await w();
  await pg.fill('#v2-add-' + i110, '4.5'); await pg.press('#v2-add-' + i110, 'Enter'); await w();
  ok((await nv()) === n0 + 2, 'gõ "4.5" Enter ở nhánh Ø110 → thêm đúng 1 loại');
  await pg.fill('#v-q', '110'); await w();
  await pg.selectOption('#fill-f', 'p'); await pg.fill('#fill-v', '99000'); await pg.click('#fill-b'); await w();
  ok(/Đã điền Giá lẻ cho 2 loại đang lọc/.test(await toast()), 'lọc "110" → Điền Giá lẻ cho 2 loại Ø110');
  await pg.click('#v-clr'); await w();
  const gst = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=v-t] tr[data-k]')].find((r) => +(r.querySelector('[data-col=st]')?.placeholder ?? '0').replace(/\./g, '') > 0)?.dataset.k);
  const [gv, gx] = gst.split('-');
  await pg.locator(`[data-testid=br-row] button[aria-label="Bỏ ${gx} của Ø${gv}"]`).click(); await w();
  ok((await nv()) === n0 + 2 && /còn tồn.*không bỏ được/.test(await toast()), 'bỏ chip của loại còn tồn: chặn');
  ok(await noH(), 'không tràn ngang (khối Khai loại)');
  await kb.press('Escape'); await w();
  await pg.click('#e-paste-t'); await w();
  await pg.fill('#e-paste', 'DN15 2.5 41000\n27; 3,0; 60.000\n125 1.5 99000\nabc'); await w();
  const pv = await pg.textContent('[data-testid=e-pv]');
  ok(/3 dòng đọc được/.test(pv) && /1 lỗi/.test(pv) && /Ø125/.test(pv) && /Ø21\/2\.5 · 41\.000đ/.test(pv) && /Ø27\/3\.0 · 60\.000đ/.test(pv), 'dán bảng: DN15 → Ø21, 3,0 → 3.0, giá trị mới Ø125, 1 dòng lỗi');
  await pg.click('#e-paste-go'); await w();
  ok(/Đã tạo \d+ loại mới/.test(await toast()), 'tạo / cập nhật loại từ bảng dán');
  await kb.press('Control+Enter'); await w(250);
  ok(/Đã lưu Ống PVC Hoa Sen \(\d+ thay đổi\)/.test(await toast()) && (await act()) === 'c_ong-hs_p_name', 'Ctrl+Enter lưu hồ sơ: báo số thay đổi, về bảng đúng dòng');
  await ic('bl', 'Mở hồ sơ Bu lông lục giác'); await w(200); await tab2();
  const nb = await nv();
  await pg.click('#vv-2-0'); await w();
  ok(/^\d+\/\d+ loại$/.test((await pg.textContent('#f-cnt')).trim()) && (await nv()) < nb, '3 thuộc tính: bấm chip giá trị Chất liệu → lọc danh sách');
  await pg.click('#vv-2-0'); await w();
  await pg.fill('#v1-add', 'M20'); await pg.press('#v1-add', 'Enter'); await w(); await kb.press('Escape'); await w();
  ok((await nv()) === nb, '3 thuộc tính: thêm M20 không sinh loại (nhánh chưa khai)');
  await kb.press('Escape'); await w();
  ok(await pg.locator('[data-testid=ed]').isVisible() && /Esc lần nữa để bỏ/.test(await toast()), 'Esc khi có thay đổi: nhắc trước, chưa rời');
  await kb.press('Escape'); await w(200);
  ok(!(await pg.locator('[data-testid=ed]').count()), 'Esc lần nữa: về bảng, không lưu');
  await ic('oc', 'Mở hồ sơ Ốc vít inox M6'); await w(200); await tab2();
  ok((await pg.inputValue('#u-p-1')) === '60.000' && /−14,3% · = 600\/con/.test(await pg.textContent('#u-p-1-s')), 'ốc 700đ/con, bịch 100 = 60.000: ô hiện −14,3% · = 600/con');
  await pg.click('#u-p-1-m'); await w();
  ok((await pg.inputValue('#u-p-1')) === '600' && /^\/con$/.test((await pg.textContent('#u-p-1-m')).trim()), 'nút /bịch ⇄ /con cạnh ô (G-1): ô bịch hiện giá 1 con');
  await pg.fill('#u-p-1', '650'); await kb.press('Tab'); await w();
  ok(/= 65\.000\/bịch/.test(await pg.textContent('#u-p-1-s')), 'gõ 650/con → giá bịch 65.000 (ITM-12)');
  await pg.click('#u-p-1-m'); await w();
  await pg.fill('#u-p-1', '660/con'); await kb.press('Tab'); await w();
  ok(/= 66\.000\/bịch/.test(await pg.textContent('#u-p-1-s')) && /^\/con$/.test((await pg.textContent('#u-p-1-m')).trim()), 'gõ kèm "/con" (G-3): 660 × 100 = 66.000/bịch, ô tự sang /con');
  await pg.click('#u-p-1-m'); await w();
  await pg.fill('#u-p-1', ''); await kb.press('Tab'); await w();
  ok((await pg.inputValue('#u-p-1')) === '' && (await pg.getAttribute('#u-p-1', 'placeholder')) === '70.000', 'xoá giá bịch: tự tính theo giá lẻ (ô mờ 70.000)');
  await pg.click('#u-add'); await w(150);
  ok((await act()) === 'u-n-2', 'thêm đơn vị phụ: con trỏ vào ô tên đơn vị');
  await kb.type('thu'); await w(); await kb.press('Enter'); await w();
  ok((await pg.inputValue('#u-n-2')) === 'thùng', 'gõ "thu" → thùng');
  /* hệ số thập phân gõ từng phím (trước đây "0," bị ghi lại thành "" → không gõ được 0,5) + đơn vị hệ số < 1 giữ giá gõ tay (trước đây ép về giá lẻ × hệ số) */
  await pg.click('#u-f-2'); await kb.press('Control+a'); await kb.type('0,5', { delay: 40 }); await w();
  ok((await pg.inputValue('#u-f-2')) === '0,5', 'gõ từng phím hệ số 0,5: ô giữ "0,5"');
  await pg.click('#u-f-1'); await w();
  ok((await pg.inputValue('#u-f-2')) === '0,5', 'rời ô: hệ số vẫn 0,5');
  await fill('#u-p-2', '500'); await kb.press('Tab'); await w();
  ok((await pg.inputValue('#u-p-2')) === '500' && /\+42,9% · = 1\.000\/con/.test(await pg.textContent('#u-p-2-s')), 'đơn vị hệ số 0,5: giá gõ 500 giữ nguyên (không ép về 700 × 0,5 → 400), cao hơn 350 ghi +42,9% (không "−-")');
  await fill('#u-p-2', ''); await kb.press('Tab'); await w();
  await pg.click('#u-f-2'); await kb.press('Control+a'); await kb.type('1000'); await kb.press('Control+Enter'); await w(250);
  ok(/Đã lưu Ốc vít inox M6 \(\d+ thay đổi\)/.test(await toast()), 'lưu: báo số thay đổi (đơn vị / giá quy đổi)');
  /* thêm mới + chống trùng */
  await kb.press('Alt+a'); await w(250);
  ok(/Thêm hàng mới/.test(await pg.textContent('[data-testid=ed] h2')), 'Alt+A: hồ sơ Thêm hàng mới');
  await kb.press('Control+Enter'); await w();
  ok(/nhập tên hàng/.test(await pg.textContent('#e-err')), 'lưu thiếu thông tin: báo rõ thiếu gì');
  await pg.fill('#e-name', 'Ong PVC Hoa Sen loai 2'); await w();
  ok(/Ống PVC Hoa Sen/.test(await pg.textContent('[data-testid=e-dup]')), 'tên giống hàng cũ > 70%: cảnh báo + nút mở hàng cũ (ITM-03)');
  await pg.fill('#e-name', 'Ống PPR Tiền Phong'); await w();
  await pg.click('#e-cat'); await w(80); await kb.type('ong nhua'); await w();
  ok(/Ống nhựa.*Điện nước/.test((await opts('e-cat'))[0] ?? ''), 'nhóm: gõ "ong nhua" → nhóm lá Ống nhựa kèm nhóm cha');
  await kb.press('Enter'); await w();
  await pg.click('#e-brand'); await w(80); await kb.type('Dekko'); await w();
  ok((await opts('e-brand')).some((x) => /Tạo "Dekko"/.test(x)), 'thương hiệu chưa có: dòng "＋ Tạo"');
  await kb.press('Enter'); await w();
  await tab2();
  await pg.click('#u-n-0'); await w(80); await kb.type('cay'); await w(); await kb.press('Enter'); await w();
  await fill('#e-base', '30000'); await kb.press('Control+Enter'); await w(250);
  ok(/Đã thêm Ống PPR Tiền Phong \(OPTP(-\d)?\)/.test(await toast()), 'thêm hàng: tự sinh Mã SP gợi nhớ ≤ 8 (OPTP, Lát 0)');
  await pg.click('#c_ong-st_p_name'); await kb.press('Alt+c'); await w(250);
  ok(/Tạo giống · Ống PVC Stoman/.test(await pg.textContent('[data-testid=ed] h2')) && (await pg.inputValue('#e-code')) === '', 'Alt+C: tạo giống hàng đang đứng, xoá mã');
  await kb.press('Escape'); await w(200);
  /* duyệt hàng chờ duyệt: chưa có vốn → mở mục vốn */
  await pg.click('[aria-label="Duyệt Ống luồn điện Ø20"]'); await w(250);
  ok(/Bổ sung giá vốn/.test(await toast()) && await pg.locator('[data-testid=ed]').isVisible(), 'duyệt hàng chưa có vốn: nhắc, mở hồ sơ ở mục vốn');
  await pg.click('#e-cm >> text=Cố định'); await w(); await fill('#e-cost', '9000'); await kb.press('Control+Enter'); await w(250);
  await pg.click('[aria-label="Duyệt Ống luồn điện Ø20"]'); await w();
  ok(/Đã duyệt Ống luồn điện Ø20/.test(await toast()) && !(await pg.locator('[aria-label="Duyệt Ống luồn điện Ø20"]').count()), 'có vốn cố định rồi duyệt: Đang bán');
  ok(await noH(), 'trang Sản phẩm không cuộn ngang');
  await pg.screenshot({ path: SHOT + `items-${W}-sp.png` });

  /* ---------- Thuộc tính: bảng toàn rộng, mở rộng tại chỗ (H6 · bước 5 thay chia đôi) ---------- */
  await kb.press('Alt+2'); await w();
  ok(!(await pg.locator('.sp2').count()) && await pg.locator('[data-testid=tt-t]').isVisible() && !(await pg.locator('[data-testid=tt-sub]').count()), 'Alt+2: Thuộc tính là bảng toàn rộng, chưa mở dòng nào');
  await pg.click('[data-testid=tt-t] tr[data-tt="phi"] td:nth-child(2)'); await w();
  ok((await pg.inputValue('[data-testid=a-vals] tr[data-v="21"] [aria-label^="Tên gọi khác"]')) === 'DN15', 'giá trị có tên gọi khác (Ø21 = DN15)');
  await pg.locator('[data-testid=tt-t] tr[data-tt]', { hasText: 'Độ dày' }).locator('td').nth(1).click(); await w();
  await pg.click('[data-testid=a-vals] tr[data-v="2.0"] >> text=Đổi / gộp'); await w(); await pg.fill('#rv-in', '2'); await kb.press('Enter'); await w();
  ok(/Đã đổi 2\.0 → 2/.test(await toast()), 'đổi 2.0 → 2 ở mọi hàng');
  await pg.click('[data-testid=a-vals] tr[data-v="1.6"] >> text=Đổi / gộp'); await w(); await pg.fill('#rv-in', '1.8'); await kb.press('Enter'); await w();
  ok(/Ống PVC Bình Minh/.test(await pg.textContent('#rv-err')), 'gộp 1.6 vào 1.8 bị chặn: hàng có loại cả hai');
  await kb.press('Escape'); await w();
  await kb.press('Alt+a'); await w(); await pg.fill('#na-lb', 'Đường kính ống'); await kb.press('Control+Enter'); await w();
  ok(/gần giống/.test(await pg.textContent('#na-err')), 'thuộc tính mới gần giống: cảnh báo dùng lại');
  await kb.press('Escape'); await w();

  /* ---------- Dòng hàng (ITM-08) ---------- */
  await kb.press('Alt+3'); await w();
  await pg.fill('#ln-q', 'ong nuoc'); await w(); await pg.locator('#ln-q').press('Enter'); await w(); /* Lát P2: dữ liệu giả có nhiều dòng hàng */
  ok(!(await pg.locator('.sp2').count()) && (await pg.locator('[data-testid=l-cov] tbody tr').count()) === 4, 'Dòng hàng: không chia đôi, bảng phủ 4 hãng');
  await pg.click('[data-testid=l-cov] [aria-label^="Hoa Sen Ø21"]'); await w();
  ok(/Hoa Sen · Ø21/.test(await pg.textContent('[data-testid=l-cell]')), 'bấm ô Hoa Sen Ø21: bảng loại sửa tại chỗ');
  await pg.locator('[data-testid=l-cell] input.ci[data-f=base]').first().fill('34000'); await w(); await kb.press('Control+Enter'); await w(150);
  ok(/Đã lưu 1 thay đổi/.test(await toast()), 'sửa giá ở Dòng hàng: lưu qua cùng thanh dưới');

  /* ---------- Nhóm hàng (ITM-09) ---------- */
  await kb.press('Alt+4'); await w();
  ok(!(await pg.locator('.sp2').count()) && await pg.locator('[data-testid=cat-t]').isVisible(), 'Alt+4: Nhóm hàng là bảng cây toàn rộng (H5)');
  await pg.click('tr[data-cat="dn-ong"] .cni'); await w(); await pg.click('[aria-label="Thêm nhóm con của Ống nhựa"]'); await w();
  ok(/chuyển vào nhóm con mới/.test(await pg.textContent('[data-testid=nc-move]')), 'thêm nhóm con vào nhóm lá có hàng: báo chuyển hàng (CAT-02)');
  await kb.press('Escape'); await w();
  await pg.selectOption('tr[data-cat="dn"] select[aria-label^="Cách tính vốn"]', 'cd'); await w();
  ok(/áp cho \d+ hàng trong nhánh/.test(await toast()) && await pg.locator('tr[data-cat="dn"] select[aria-label^="Cách tính vốn"].own').count() === 1, 'ô Vốn trong bảng cây: Cố định kế thừa xuống nhánh, chữ đậm = đặt riêng');
  await pg.click('tr[data-cat="oc"] .cni'); await w(); await pg.click('[aria-label="Chuyển nhánh Ốc vít"]'); await w(); await pg.click('#mv-to'); await w(120);
  const mvo = await opts('mv-to');
  ok(mvo[0] === '(Cấp 1)' && !mvo.some((x) => /^Inox/.test(x) || /^Khác/.test(x)), 'chuyển nhánh: chỉ nơi đến hợp lệ');
  await kb.press('Escape'); await kb.press('Escape'); await w();

  /* ---------- Bộ ghim (ITM-10) ---------- */
  await kb.press('Alt+5'); await w();
  await pg.click('[aria-label="Điện gia dụng: tắt"]'); await w();
  ok((await pg.getAttribute('[aria-label="Điện gia dụng: đang bật"]', 'aria-pressed')) === 'true', 'bật bộ ghim một chạm');
  await pg.fill('#g-add', 'ong hoa sen 21 1.8'); await w(); await pg.press('#g-add', 'Enter'); await w();
  ok(/Đã ghim: Ống PVC Hoa Sen Ø21\/1\.8/.test(await toast()), 'ghim một loại bằng một ô tìm');
  await pg.click('#pv-r-0'); await w();
  ok((await act()) === 'pv-r-1', '▶ đổi thứ tự, con trỏ theo mục vừa chuyển');
  ok((await pg.locator('[data-testid=g-items] .pvt').count()) === 6, 'xem trước dạng ô như lưới POS');

  /* ---------- POS thấy ngay (kho hàng dùng chung) ---------- */
  await pg.click('header a[href="#/"]'); await w(400);
  await pg.fill('#q', 'keo dan'); await w(200);
  ok(/25\.000/.test(await pg.locator('[data-pid="keo"]').textContent()), 'POS: giá keo 25.000 vừa sửa ở Hàng hoá');
  await pg.fill('#q', 'cua sat'); await w(200);
  ok(!(await pg.locator('[data-pid="cua"]').count()), 'POS: hàng ngừng bán không hiện (ITM-02)');
  await pg.fill('#q', ''); await w(150);
  ok(await pg.getByRole('tab', { name: 'Điện gia dụng' }).count() === 1, 'POS: bộ ghim vừa bật hiện tab');
  await pg.getByRole('tab', { name: 'Mùa mưa' }).click(); await w(150);
  const mua = await pg.evaluate(() => [...document.querySelectorAll('[data-pid]')].map((x) => x.dataset.pid));
  ok(mua[0] === 'keo' && mua[1] === 'ong', 'POS: thứ tự tab ghim theo thứ tự đặt ở Hàng hoá');

  /* ---------- quyền ---------- */
  await pg.goto(URL + '#/hang-hoa'); await w(300); await role('nv');
  ok(/Nhân viên ngoài không vào Hàng hoá/.test(await pg.textContent('body')), 'Nhân viên ngoài: không vào Hàng hoá (MOD-01)');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? fail + ' FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
