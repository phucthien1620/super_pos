/* Đợt 2 · K-6 (bản dữ liệu giả, "đồng ý K-1…K-6", 2026-10-25) · 1440 · 390:
   T-3 Khung & giá theo dải: hàng có thuộc tính kiểu Số — nhánh mới = dòng dải trống, báo dải chồng / bỏ trống + khoá áp, Chia mỗi 10, Dán bảng giá NCC,
   Xem trước & áp (giá ● riêng không bị đè), Chép sang bản khác, Chép khung từ hàng khác ±%.
   T-4 bảng loại: cột Tồn (tồn hiện tại, V2-3) gõ thẳng (2b5), cũ → mới, Điền Tồn, Dán bảng có cột tồn, Đếm nhanh (trùng → chọn bằng chữ), thanh lưu "một phiếu".
   Hàng là ví dụ (dây cuaro: Loại › Bản › Số); cách làm dùng cho mọi hàng. */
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
  const tab2 = async () => { if (!D) { await pg.click('#tab-loai'); await w(); } };
  const tab1 = async () => { if (!D) { await pg.click('#tab-hang'); await w(); } };
  const nv = async () => +((await txt('[data-testid=br-n]')).match(/\d+/)?.[0] ?? -1);
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const attr = async (t) => { await pg.click('#a-new'); await w(80); await kb.type(t); await w(); await kb.press('Enter'); await w(); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* ---------- hàng mới: Loại › Bản › Số ---------- */
  const mk = async (name) => {
    await hash('#/hang-hoa'); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+a'); await w(300);
    await pg.fill('#e-name', name); await pg.click('#e-cat'); await w(80); await kb.type('day'); await w(); await kb.press('Enter'); await w();
    await pg.evaluate(() => document.getElementById('e-addv').click()); await w(); await tab2();
    await attr('Loại'); await attr('Bản'); await attr('Số (inch)');
  };
  await mk('Dây cuaro thử A');
  ok(/Loại.*›.*Bản.*›.*Số \(inch\) · Số/.test(await txt('[data-testid=k-attrs]')) && await pg.locator('[data-testid=khung]').isVisible(), 'thuộc tính kiểu Số → hiện khối Khung & giá');
  await pg.fill('#v1-add', 'Trơn Răng'); await pg.press('#v1-add', 'Enter'); await w(); await kb.press('Escape'); await w();
  const iT = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=br-row]')].findIndex((r) => r.textContent.startsWith('Trơn')));
  await pg.fill('#v2-add-' + iT, 'A B'); await pg.press('#v2-add-' + iT, 'Enter'); await w(); await kb.press('Escape'); await w();
  ok(await pg.locator('[data-testid=kh-row]').count() === 2 && /A: chưa có khung số/.test(await pg.locator('[data-testid=br-sum]').nth(iT).textContent()) && /gõ dải số/.test(await toast()), 'nhánh Trơn gõ "A B" → 2 dòng dải trống ở Khung & giá, nhánh ghi "chưa có khung số"');
  ok(await pg.locator('[data-testid=kh-err]').isVisible() && await pg.locator('#kh-pv').isDisabled(), 'dòng chưa gõ: báo đỏ, khoá Xem trước & áp');
  await pg.fill('#kh-f-0', '20'); await pg.fill('#kh-t-0', '30'); await pg.fill('#kh-a-0', '25000');
  await pg.fill('#kh-f-1', '20'); await pg.fill('#kh-t-1', '29'); await pg.fill('#kh-a-1', '30000'); await w();
  await pg.click('#kh-add'); await w();
  ok((await act()) === 'kh-t-1' && (await pg.inputValue('#kh-f-1')) === '31', '+ Dòng dải: điền sẵn từ số kế tiếp, vào ngay dưới nhánh Trơn A (KX), con trỏ ở "Đến số"');
  await kb.type('60'); await pg.selectOption('#kh-h-1', 'so'); await pg.fill('#kh-a-1', '900'); await w();
  ok(/Đã|✓/.test(await txt('[data-testid=kh-ok]')), 'dải hợp lệ: ✓ không chồng, không bỏ trống');
  await pg.fill('#kh-f-1', '35'); await w();
  ok(/bỏ trống số 31–34/.test(await txt('[data-testid=kh-err]')), 'đổi 31 → 35: báo bỏ trống 31–34');
  await pg.fill('#kh-f-1', '28'); await w();
  ok(/chồng nhau/.test(await txt('[data-testid=kh-err]')) && await pg.locator('#kh-pv').isDisabled(), 'đổi thành 28: báo chồng nhau, khoá nút áp');
  await pg.fill('#kh-f-1', '31'); await w();
  ok(/A: 20–60 \(41 số\)/.test(await pg.locator('[data-testid=br-sum]').nth(iT).textContent()), 'nhánh Trơn · A ghi dải 20–60 (41 số)');
  await pg.click('#kh-split-1'); await w();
  ok(await pg.locator('[data-testid=kh-row]').count() === 6 && /Đã tách 4 dòng/.test(await toast()), 'Chia mỗi 10: 31–60 → 4 dòng giá sợi');
  for (let n = 4; n >= 1; n--) await pg.locator('[data-testid=kh-row]').nth(n).locator('[aria-label^="Xoá dòng"]').click();
  await w();
  /* dán bảng giá NCC: thay dải của nhánh đã dán */
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+p'); await w(300);
  await pg.fill('#ps-t', 'Trơn A 20-30 26000\nTrơn A 31-60 900/số\nRăng X 20-29 1000'); await w();
  ok(/2 dòng hiểu được/.test(await txt('[data-testid=ps-pv]')) && /chưa hiểu/.test(await txt('[data-testid=ps-pv]')), 'Dán bảng giá NCC (Alt+P): 2 dòng hiểu, 1 dòng nhánh chưa khai báo lỗi');
  await kb.press('Control+Enter'); await w();
  ok(await pg.locator('[data-testid=kh-row]').count() === 3 && /Đã thay dải Trơn A/.test(await toast()), 'Ctrl+Enter: thay dải nhánh Trơn A, giữ dải Trơn B');
  ok((await pg.evaluate(() => [...document.querySelectorAll('[data-testid=kh-row] select[id^=kh-b-]')].map((x) => x.value).join(','))) === 'Trơn|A,Trơn|A,Trơn|B', '(KX) dán bảng giá NCC: dải dán vào vẫn xếp theo nhánh (Trơn A trước Trơn B)');
  /* xem trước & áp */
  await kb.press('Alt+g'); await w(300);
  ok(/Sẽ tạo 51 loại mới/.test(await txt('[data-testid=kh-sum]')), 'Xem trước (Alt+G): 11 + 30 + 10 = 51 loại mới');
  await kb.press('Control+Enter'); await w();
  ok((await nv()) === 51 && /Đã áp: 51 loại mới/.test(await toast()), 'áp: có 51 loại');
  ok(/52 × 900 → làm tròn/.test(await txt('[data-testid=v-t] tr[data-k="Trơn-A-52"]')) && /47\.000/.test(await pg.inputValue('[data-testid=v-t] tr[data-k="Trơn-A-52"] [data-col=p]')), 'Trơn A52 = 52 × 900 = 46.800 → 47.000 (làm tròn 500), ghi cách tính dưới tên loại');
  if (D) {
    await pg.fill('[data-testid=v-t] tr[data-k="Trơn-A-52"] [data-col=p]', '50000'); await w();
    ok(await pg.locator('[data-testid=v-t] tr[data-k="Trơn-A-52"] [data-testid=po]').isVisible() && /giá sửa tay/.test(await txt('[data-testid=v-t] tr[data-k="Trơn-A-52"]')), 'sửa tay giá A52 → ● riêng, "giá sửa tay"');
    await pg.fill('#kh-a-1', '950'); await w(); await kb.press('Alt+g'); await w(300);
    ok(/đổi giá \d+ loại/.test(await txt('[data-testid=kh-sum]')) && /1 loại có giá ● riêng/.test(await txt('[data-testid=kh-sum]')), 'đổi đơn giá → xem trước: n đổi giá, 1 giá riêng không bị đè');
    await kb.press('Control+Enter'); await w();
    ok(/50\.000/.test(await pg.inputValue('[data-testid=v-t] tr[data-k="Trơn-A-52"] [data-col=p]')) && /50\.500/.test(await pg.inputValue('[data-testid=v-t] tr[data-k="Trơn-A-53"] [data-col=p]')), 'áp: A52 giữ 50.000 (riêng), A53 = 53 × 950 = 50.350 → 50.500');
  }
  /* V2-5: chép nhánh cha Trơn → Răng (thuộc tính 3 kiểu Số: chép cả dải ở Khung & giá) */
  const r0 = await pg.locator('[data-testid=kh-row]').count(), q0 = await nv();
  await pg.click('#k-cp'); await w(300); await pg.selectOption('#cn-f', 'Trơn'); await w(); await pg.click('#cn-all'); await pg.check('#cn-pr'); await pg.click('#cn-go'); await w();
  ok((await pg.locator('[data-testid=kh-row]').count()) === r0 * 2 && (await nv()) === q0 * 2 && /Đã chép Trơn sang 1 nhánh/.test(await toast()), '(V2-5) Chép nhánh Trơn → Răng kèm giá: chép đủ dải Khung & giá + loại');
  if (!D) ok(await noH(), '390: Khung & giá không cuộn ngang');
  await kb.press('Control+Enter'); await w(500);
  ok(/Đã thêm Dây cuaro thử A/.test(await toast()), 'lưu hàng mới có Khung & giá');

  /* ---------- hàng thứ hai: Chép khung từ hàng khác ±% ---------- */
  await mk('Dây cuaro thử B');
  await pg.fill('#v1-add', 'Trơn'); await pg.press('#v1-add', 'Enter'); await w(); await kb.press('Escape'); await w();
  await pg.click('#kh-from'); await w(300);
  ok(/Dây cuaro thử A/.test(await txt('#fr-p')), 'Chép khung từ hàng khác: danh sách có hàng A');
  await pg.selectOption('#fr-p', { label: (await pg.locator('#fr-p option', { hasText: 'Dây cuaro thử A' }).textContent()) }); /* dữ liệu giả có thêm Dây cuaro Bando (Đ3-2) */
  await pg.fill('#fr-pc', '10'); await kb.press('Control+Enter'); await w();
  ok(await pg.locator('[data-testid=kh-row]').count() === 6 && (await pg.inputValue('#kh-a-0')) === '28.600' && (await pg.inputValue('#kh-a-2')) === '33.000' && /\+10%/.test(await toast()), 'chép khung +10%: 6 dải (cả nhánh Răng), 26.000 → 28.600 · 30.000 → 33.000');
  ok((await pg.evaluate(() => [...document.querySelectorAll('[data-testid=kh-row] select[id^=kh-b-]')].map((x) => x.value).join(','))) === 'Răng|A,Răng|A,Răng|B,Trơn|A,Trơn|A,Trơn|B' && (await pg.locator('tr[data-kg]').count()) === 4 && (await pg.locator('[data-testid=kh-ad]').count()) === 4,
    '(KX) chép khung xong: xếp theo thứ tự nhánh ở Khai loại (Răng trước Trơn) rồi Từ số; 4 nhánh có vạch đầu nhánh + nút "+ dải"');
  /* KX: + dải cuối nhánh · đổi nhánh chưa rời dòng không nhảy · rời dòng thì xếp, con trỏ theo ô vừa sang */
  await pg.click('#kh-ad-1'); await w();
  ok((await act()) === 'kh-t-2' && (await pg.inputValue('#kh-f-2')) === '61' && (await pg.inputValue('#kh-b-2')) === 'Răng|A', '(KX) "+ dải" nhánh Răng A: thêm ngay dưới nhánh, từ số 61 (= 60 + 1), con trỏ ở Đến số');
  await pg.focus('#kh-b-2'); await pg.selectOption('#kh-b-2', 'Trơn|B'); await w(); await kb.press('Tab'); await w();
  await pg.fill('#kh-f-2', '30'); await w();
  ok((await act()) === 'kh-f-2' && (await pg.inputValue('#kh-b-2')) === 'Trơn|B', '(KX) đổi nhánh dòng mới sang Trơn B + gõ Từ số: còn trong dòng → chưa xếp, không nhảy');
  await kb.press('Shift+Tab'); await w();
  ok((await act()) === 'kh-b-2' && (await pg.inputValue('#kh-b-2')) === 'Trơn|B', '(KX) đi lại trong cùng dòng (Shift+Tab): vẫn chưa xếp');
  await pg.click('#kh-a-3'); await w(300); /* bấm chuột sang dòng khác */
  ok((await pg.evaluate(() => [...document.querySelectorAll('[data-testid=kh-row] select[id^=kh-b-]')].map((x) => x.value).join(','))) === 'Răng|A,Răng|A,Răng|B,Trơn|A,Trơn|A,Trơn|B,Trơn|B' && (await act()) === 'kh-a-2' && (await pg.inputValue('#kh-b-2')) === 'Răng|B' && /xếp lại dải theo nhánh/.test(await toast()),
    '(KX) sang dòng khác: dòng mới về cuối nhánh Trơn B (từ số 30), con trỏ theo đúng ô Số tiền dòng Răng B vừa sang, báo "Đã xếp lại"');
  await pg.click('#kh-x-6'); await w();
  ok(/A: 20–60 \(41 số\)/.test(await txt('[data-testid=br-sum]')) && /B: 20–29/.test(await txt('[data-testid=br-sum]')), 'nhánh Trơn ở Khai loại ghi dải theo khung vừa chép (A, B tự khai)');
  if (D) {
    await pg.click('#kh-cp'); await w(300);
    await pg.selectOption('#cb-f', 'Trơn|A'); await pg.selectOption('#cb-t', 'Trơn|B'); await pg.fill('#cb-p', '-10'); await kb.press('Control+Enter'); await w();
    ok(/Đã chép 2 dải Trơn A → Trơn B/.test(await toast()), 'Chép sang bản khác: Trơn A → Trơn B −10% (thay dải của B)');
  }
  await kb.press('Alt+g'); await w(300); await kb.press('Control+Enter'); await w();

  /* ---------- T-4: cột Tồn, Điền Tồn, đếm nhanh, thanh lưu ---------- */
  await pg.fill('#v-q', 'trơn'); await w();
  if (D) {
    await pg.fill('[data-testid=v-t] tr[data-k="Trơn-A-25"] [data-col=st]', '3'); await w();
    ok(/0 → 3 \(\+3\)/.test(await txt('[data-testid=v-t] tr[data-k="Trơn-A-25"] [data-testid=st-chg]')) && /Sửa tồn 1 loại → một phiếu điều chỉnh.*Tồn khi tạo hàng/.test(await txt('[data-testid=sb-st]')), '(V2-3) cột Tồn gõ 3: ghi 0 → 3 (+3); thanh lưu "một phiếu điều chỉnh · Tồn khi tạo hàng"');
    await pg.press('[data-testid=v-t] tr[data-k="Trơn-A-25"] [data-col=st]', 'Enter'); await w();
    ok(await pg.evaluate(() => document.activeElement?.closest('tr')?.dataset.k) === 'Trơn-A-26', 'Enter: xuống loại dưới cùng cột');
    await kb.press('Home'); await kb.press('ArrowLeft'); await w();
    ok((await act()).startsWith('vc-'), '← ở đầu ô Tồn: sang cột Vốn đầu (hàng mới vốn BQ, "đồng ý VD-1…VD-4")');
    await kb.press('ArrowLeft'); await w();
    ok((await act()).startsWith('vp-'), '← tiếp: sang cột Giá lẻ');
  }
  await pg.fill('#v-q', 'trơn b'); await w();
  await pg.selectOption('#fill-f', 's'); await pg.fill('#fill-v', '2'); await pg.click('#fill-b'); await w();
  ok(new RegExp(`Đã điền Tồn cho ${D ? 41 : 10} loại đang lọc`).test(await toast()), 'lọc "trơn b" → Điền Tồn cho các loại Trơn B đang lọc');
  await pg.click('#v-clr'); await w();
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+e'); await w(300);
  ok((await act()) === 'cn-k', 'Đếm nhanh (Alt+E): con trỏ ở ô loại');
  await kb.type('trơn 25'); await kb.press('Enter'); await w();
  ok(await pg.locator('[data-testid=cn-amb]').isVisible() && /A Trơn\/A\/25.*B Trơn\/B\/25/.test(await txt('[data-testid=cn-amb]')), '"trơn 25" trùng Trơn A / Trơn B → nút A / B chọn bằng phím');
  await kb.press('b'); await w();
  ok((await act()) === 'cn-q', 'bấm phím trên nút → chọn loại, sang ô SL');
  await kb.type('4'); await kb.press('Enter'); await w();
  ok(/1 loại/.test(await txt('[data-testid=cn-l]')) && (await act()) === 'cn-k', 'SL Enter → ghi vào danh sách, về ô loại');
  await kb.type('trơn a 30'); await kb.press('Enter'); await w(); await kb.type('1b'); await kb.press('Enter'); await w();
  ok(/không có đơn vị|gõ số/.test(await txt('[data-testid=cn]')), 'SL gõ sai → báo, không ghi');
  await pg.fill('#cn-q', '6'); await kb.press('Enter'); await w();
  await kb.press('Control+Enter'); await w();
  ok(/2 loại đã đếm điền vào cột Tồn/.test(await toast()), 'Ctrl+Enter: 2 loại điền vào cột Tồn');
  await tab1(); await tab2();
  await kb.press('Control+Enter'); await w(500);
  ok(/Đã thêm Dây cuaro thử B.*phiếu điều chỉnh ĐC-\d+ \(\d+ dòng tồn · Tồn khi tạo hàng\)/.test(await toast()), '(V2-3) lưu: một phiếu điều chỉnh "Tồn khi tạo hàng" gồm mọi dòng tồn');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
