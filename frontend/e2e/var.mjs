/* GRD-09 ô hàng co giãn · VAR-05/06/07 popup chọn loại dạng dòng + chip lọc, Ma trận tuỳ chọn · CNT-13 ghi chú đặc thù theo phạm vi loại (duyệt 2026-10-07)
   Chạy: npm run build && npx vite preview --port 4173 & node e2e/var.mjs */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();

for (const [W, H] of [[1440, 900], [390, 844]]) {
  console.log('--', W);
  const wide = W >= 1024, phone = W < 640;
  const pg = await br.newPage({ viewport: { width: W, height: H } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 120) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const modal = () => pg.locator('[data-modal]').last(), lines = () => pg.locator('[data-testid=line]');
  const vids = () => ev(() => [...document.querySelectorAll('[data-testid=v-list] tr.vtr')].map((r) => r.dataset.vid));
  const act = () => ev(() => document.activeElement?.closest('tr.vtr')?.dataset.vid ?? document.activeElement?.id);
  const q = async (t) => { await pg.locator('#q').click(); await pg.fill('#q', t); await kb.press('Enter'); await w(); };
  await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* GRD-09 */
  await pg.getByRole('tab', { name: 'Tất cả hàng' }).click(); await w();
  const cut = () => ev(() => [...document.querySelectorAll('[data-testid=grid] [data-pid] *')].filter((e) => { const s = getComputedStyle(e); return (s.textOverflow === 'ellipsis' || s.overflowX === 'hidden') && e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent.trim().slice(0, 30)));
  ok(!(await cut()).length, 'ô hàng không cắt chữ theo chiều ngang (Vừa) ' + (await cut()).join('|'));
  const cols = () => ev(() => new Set([...document.querySelectorAll('[data-testid=grid] [data-pid]')].map((t) => Math.round(t.getBoundingClientRect().left))).size);
  const tw = () => ev(() => Math.round(document.querySelector('[data-testid=grid] [data-pid]').getBoundingClientRect().width));
  if (phone) ok((await cols()) === 2, 'điện thoại: lưới 2 cột');
  else {
    const w0 = await tw(); await pg.getByTestId('dsp').click(); await pg.locator('[data-testid=dens]').getByRole('radio', { name: 'Rộng' }).click(); await w();
    ok(await ev(() => document.querySelector('[data-testid=grid]').dataset.dens === 'rong' && localStorage.getItem('spos.grid.v1') === 'rong') && (await tw()) > w0, `chọn Rộng: ô to hơn (${w0} → ${await tw()}px), nhớ theo quầy`);
    await pg.locator('[data-testid=dens]').getByRole('radio', { name: 'Gọn' }).click(); await w();
    ok(!(await cut()).length, 'ô Gọn vẫn không cắt chữ ngang');
    await pg.locator('[data-testid=dens]').getByRole('radio', { name: 'Vừa' }).click(); await w();
  }
  ok(await ev(() => { const t = document.querySelector('[data-testid=grid] [data-pid]').getBoundingClientRect(), i = document.querySelector('[data-testid=grid] [data-icons]').getBoundingClientRect(); return i.right > t.right - 12 && i.top < t.top + 12; }), 'nút ảnh / ⚖ ở góc phải trên');
  ok(await ev(() => [...document.querySelectorAll('[data-testid=grid] [data-pid]')].every((t) => { const i = t.querySelector('[data-icons]').getBoundingClientRect(); return [...t.querySelectorAll('[data-icons] ~ div > :not(:first-child)')].every((e) => { const r = e.getBoundingClientRect(); return r.top >= i.bottom - 1 || r.right <= i.left; }); })), 'nút ảnh / ⚖ không đè chữ');
  await pg.screenshot({ path: `/tmp/spos-e2e-var-grid-${W}.png` });

  /* VAR-05/07 */
  await kb.press('F4'); await pg.getByLabel('Tìm khách').fill('tung tho'); await modal().getByRole('button', { name: /Anh Tùng – thợ điện/ }).click(); await w();
  if (await pg.locator('[data-modal]').count()) { await modal().getByRole('button', { name: 'XÁC NHẬN' }).click(); await w(); }
  await q('bu long m8 30 inox');
  ok((await lines().allTextContents()).some((t) => t.includes('Bu lông lục giác M8/30/Inox')), 'gõ đủ 3 thông số: thêm thẳng M8/30/Inox');
  await q('2*bu long thep m6');
  ok(await ev(() => document.activeElement?.id === 'v-f' && document.getElementById('v-f').value === 'thep m6'), 'chưa đủ thông số: mở popup, ô lọc điền sẵn "thep m6", con trỏ ở ô lọc');
  ok((await vids()).length > 0 && (await vids()).every((v) => /^M6-\d+-Thép mạ$/.test(v)), 'mỗi dòng một loại, đã lọc còn M6 Thép mạ');
  ok((await modal().locator('tr.vtr .vn b').first().textContent()).startsWith('M6/'), 'dòng ghi đủ tên loại M6/…/Thép mạ');
  await kb.press('ArrowDown'); await w(60); const v0 = await act();
  await kb.press('Enter'); await w();
  ok((await modal().getByLabel('SL ' + v0.replace(/-/g, '/')).inputValue()) === '2' && (await act()) === 'v-f', 'Enter trên dòng trống: lấy SL gõ sẵn 2, về ô lọc');
  await kb.press('ArrowDown'); await kb.press('ArrowDown'); await kb.type('7'); await w(); const v1 = await act();
  await kb.press('+'); await kb.press('+'); await kb.press('-'); await w();
  ok((await modal().getByLabel('SL ' + v1.replace(/-/g, '/')).inputValue()) === '8', '↓↓ gõ 7, + + −: dòng 2 SL 8');
  await kb.press('Backspace'); await w();
  ok(!(await modal().locator(`tr.vtr.sel[data-vid="${v1}"]`).count()), 'xoá trống SL: bỏ chọn loại đó');
  await kb.press('Escape'); await w();
  ok((await pg.locator('#v-f').inputValue()) === '' && (await pg.locator('[data-modal]').count()) === 1, 'Esc khi còn chữ lọc: xoá lọc, chưa đóng popup');
  ok((await vids()).length === 16, 'hết lọc: 16 loại đã có SKU');
  await kb.type('10*m8 30 inox'); await kb.press('Enter'); await w();
  ok((await modal().getByLabel('SL M8/30/Inox').inputValue()) === '10' && (await pg.locator('#v-f').inputValue()) === '', '10*m8 30 inox + Enter: chọn luôn SL 10, ô lọc trống để gõ tiếp');
  ok((await modal().locator('[data-vid="M8-30-Inox"] .vnote').textContent()).includes('inox 304'), 'ghi chú của khách cho riêng M8/30/Inox hiện dưới dòng');
  ok(/M8•1/.test(await modal().locator('[data-testid=v-chips]').first().textContent()) && /M6•1/.test(await modal().locator('[data-testid=v-chips]').first().textContent()), 'chip Cỡ ren hiện số loại đã chọn');
  await modal().locator('[data-testid=v-chips]').nth(2).getByRole('button', { name: 'Inox' }).click(); await w();
  ok((await vids()).length > 0 && (await vids()).every((v) => /Inox$/.test(v)), 'chip Chất liệu = Inox');
  await modal().locator('[data-testid=v-chips]').nth(2).getByRole('button', { name: 'Tất cả' }).click();
  /* Lát P · P-1: chỉ loại có thật (bỏ nút "Hiện cả loại chưa có SKU"); "Đã chọn" = chỉ hiện loại đã chọn (bỏ bảng phụ) */
  ok((await vids()).length === 16 && !/chưa có SKU/.test(await modal().textContent()), 'P-1: chỉ loại có thật (16 dòng), không còn "chưa có SKU"');
  ok(await ev(() => [...document.querySelectorAll('[data-modal] .overflow-auto')].every((b) => b.scrollWidth <= b.clientWidth + 1)), 'popup không cuộn ngang');
  await pg.getByTestId('v-sum').click(); await w();
  ok((await vids()).length === 2, 'bấm "Đã chọn": chỉ hiện 2 loại đã chọn để sửa / bỏ');
  await pg.getByTestId('v-sum').click(); await w();
  await pg.screenshot({ path: `/tmp/spos-e2e-var-list-${W}.png` });
  await kb.press('Control+Enter'); await w(250);
  ok(!(await pg.locator('[data-modal]').count()) && (await lines().allTextContents()).filter((t) => t.includes('Bu lông')).length === 2, 'Ctrl+Enter: cập nhật giỏ (M8/30/Inox SL 10 + loại mới)');
  ok((await lines().filter({ hasText: 'M8/30/Inox' }).getByLabel('Số lượng').inputValue()) === '10', 'dòng M8/30/Inox trong giỏ: SL 10');

  /* hàng 2 thuộc tính: Ma trận tuỳ chọn (Alt+X), nhớ theo quầy; ⇄ ở ô góc; Chủ đặt hướng mặc định trong ⋯ */
  await pg.locator('[data-pid=ong]').click(); await w();
  ok(/Ma trận/.test(await pg.getByTestId('v-view').textContent()) && await pg.locator('#v-f').isVisible(), 'ống (2 thuộc tính): mặc định Danh sách, có nút Ma trận');
  /* Lát P · D3: điện thoại để Ma trận trong ⋯ */
  if (W < 640) { await pg.getByTestId('v-menu').locator('summary').click(); await pg.getByTestId('v-menu').getByRole('button', { name: /Ma trận/ }).click(); } else await kb.press('Alt+x');
  await w();
  ok(await pg.getByTestId('v-grid').isVisible() && await pg.getByTestId('v-sel').isVisible() && (await ev(() => localStorage.getItem('spos.varview.v1'))) === 'mx', 'Alt+X: Ma trận, mở sẵn "Đã chọn", nhớ theo quầy');
  const hd = () => ev(() => [...document.querySelectorAll('[data-testid=v-grid] > div.text-center')].slice(0, 2).map((e) => e.textContent).join(','));
  const h0 = await hd(); await pg.getByTestId('v-swap').click(); await w();
  ok((await hd()) !== h0, `⇄ ở ô góc: đảo hàng ↔ cột (${h0} → ${await hd()})`);
  await modal().locator('details:not([data-testid=v-menu]) summary').click(); await modal().getByRole('button', { name: /Đặt hướng này làm mặc định/ }).click(); await w();
  ok(!!(await ev(() => JSON.parse(localStorage.getItem('spos.varax.v1') || '{}').ong)), 'Chủ: ⋯ → đặt hướng mặc định');
  await kb.press('Escape'); await w();
  ok(!(await pg.locator('[data-modal]').count()), 'Esc ở Ma trận (không có ô lọc): đóng popup');
  await pg.locator('[data-pid=bl]').click(); await w();
  ok(!(await pg.getByTestId('v-view').count()) && await pg.locator('#v-f').isVisible(), 'hàng 3 thuộc tính: chỉ dạng dòng, không có Ma trận');
  await kb.press('Escape'); await w();
  await pg.locator('[data-pid=ong]').click(); await w();
  ok(await pg.getByTestId('v-grid').isVisible(), 'mở lại ống: vẫn Ma trận');
  if (W < 640) { await pg.getByTestId('v-menu').locator('summary').click(); await pg.getByTestId('v-menu').getByRole('button', { name: /Danh sách/ }).click(); } else await kb.press('Alt+x');
  await w();
  ok(await pg.locator('#v-f').isVisible() && (await ev(() => localStorage.getItem('spos.varview.v1'))) === 'list', 'Alt+X lần nữa: về Danh sách');
  await kb.press('Escape'); await w();

  /* CNT-13 (màn rộng: giỏ hiện sẵn) */
  if (wide) {
    await q('bu long m8 30 thep'); await q('1*ong 27 1.6'); await q('1*ong 10 1.6');
    const tags = (name) => lines().filter({ hasText: name }).locator('button.tag, span.tag, [data-testid=ln-note], [data-testid=ln-snote]').allTextContents();
    ok(!(await tags('M8/30/Thép mạ')).some((t) => t.includes('inox 304')), 'ghi chú "chỉ loại M8/30/Inox" không hiện ở M8/30/Thép mạ');
    ok((await tags('Ø27/1.6')).some((t) => t.includes('Lấy loại 2')) && (await tags('Ø27/1.6')).some((t) => t.includes('Ø27: giao kèm')), 'Ø27/1.6: ghi chú mọi loại + ghi chú "mọi loại Ø27"');
    ok(!(await tags('Ø10/1.6')).some((t) => t.includes('Ø27')), 'Ø10/1.6: không có ghi chú của Ø27');
    await lines().filter({ hasText: 'Ø10/1.6' }).click(); await lines().filter({ hasText: 'Ø10/1.6' }).getByRole('button', { name: /Thao tác dòng/ }).click(); await pg.getByRole('menuitem', { name: /Ghi chú · bảo hành/ }).click(); await w();
    ok((await pg.locator('#ln-ss option').count()) === 4 && (await pg.locator('#ln-ss').inputValue()) === 'all', 'hộp ghi chú: "Áp cho" 4 lựa chọn, ghi chú cũ đang là mọi loại');
    await pg.selectOption('#ln-ss', 'sku'); await modal().getByRole('button', { name: 'LƯU' }).click(); await w();
    ok(!(await tags('Ø27/1.6')).some((t) => t.includes('Lấy loại 2')) && (await tags('Ø10/1.6')).some((t) => t.includes('Lấy loại 2')), 'thu hẹp ghi chú cũ về chỉ Ø10/1.6: Ø27 không còn "Lấy loại 2"');
    await lines().filter({ hasText: 'M8/30/Thép mạ' }).click(); await lines().filter({ hasText: 'M8/30/Thép mạ' }).getByRole('button', { name: /Thao tác dòng/ }).click(); await pg.getByRole('menuitem', { name: /Ghi chú · bảo hành/ }).click(); await w();
    ok((await pg.locator('#ln-ss').inputValue()) === 'sku' && (await pg.locator('#ln-ss option:checked').textContent()).includes('M8/30/Thép mạ'), 'dòng chưa có ghi chú: mặc định "Chỉ loại này"');
    await pg.fill('#ln-st', 'Thép mạ: đếm đủ 50 con/bịch'); await modal().getByRole('button', { name: 'LƯU' }).click(); await w();
    ok((await tags('M8/30/Thép mạ')).some((t) => t.includes('Thép mạ: đếm đủ')) && !(await tags('M8/30/Inox')).some((t) => t.includes('Thép mạ: đếm đủ')), 'ghi chú mới chỉ gắn M8/30/Thép mạ');
    await pg.screenshot({ path: `/tmp/spos-e2e-var-cart-${W}.png` });
    /* nhân viên: không thấy ⋯ đặt mặc định */
    await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await pg.locator('label:has-text("Vai trò") select').selectOption('nv'); await pg.getByRole('button', { name: 'Đóng menu' }).click(); await w();
    await pg.locator('[data-pid=ong]').click(); await w();
    if (W < 640) { await pg.getByTestId('v-menu').locator('summary').click(); await pg.getByTestId('v-menu').getByRole('button', { name: /Ma trận/ }).click(); } else await kb.press('Alt+x');
    await w();
    ok(await pg.getByTestId('v-grid').isVisible() && !(await modal().locator('details:not([data-testid=v-menu])').count()), 'nhân viên: xem Ma trận được, không có ⋯ đặt mặc định');
    await kb.press('Alt+x'); await kb.press('Escape'); await w();
  }
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth), 'trang không cuộn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? fail + ' FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
