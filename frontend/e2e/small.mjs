/* Bán lượng nhỏ UOM-06..16 + sơn đong lẻ VAR-10 (duyệt 2026-10-10): ◔ / Alt+M mở khung lượng, mốc = nút nhanh kèm giá, lượng khác + nút đơn vị + bàn phím số,
   giá hiện khi gõ, mỗi lượng một dòng, ＋/− theo bước, ô giá theo lượng khách mua, gõ 1 xị*xăng.
   Chạy: npm run build:mock && npx vite preview --port 4173 & node e2e/small.mjs */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = bang(await chromium.launch());

for (const [W, H] of [[1440, 900], [390, 844]]) {
  console.log('--', W);
  const phone = W < 640;
  /* điện thoại: màn cảm ứng thật (pointer coarse) để kiểm vùng chạm 44 px */
  const pg = await br.newPage({ viewport: { width: W, height: H }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 120) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const pop = () => pg.locator('[data-testid=amt-pop]');
  const rows = () => pop().locator('[data-q]').allInnerTexts().then((x) => x.map((t) => t.replace(/\s+/g, ' ')).join(' | '));
  const pv = () => pg.locator('[data-testid=amt-pv]').innerText();
  const q = async (t) => { await pg.locator('#q').click(); await pg.fill('#q', t); await w(); };
  /* đọc giỏ (điện thoại: mở giỏ rồi đóng lại) */
  const cart = async () => {
    if (phone) { await pg.getByLabel('Xem giỏ').click(); await w(); }
    const r = await ev(() => [...document.querySelectorAll('[data-testid=line]')].map((l) => ({
      name: l.querySelector('[data-testid=ln-name]').textContent.replace(l.querySelector('[data-testid=ln-spec]')?.textContent ?? '', ''), qty: l.querySelector('[aria-label="Số lượng"]')?.value ?? l.querySelector('[data-testid=ln-fix]')?.textContent ?? '',
      price: l.querySelector('[aria-label="Đơn giá"]').value, per: l.querySelector('[data-testid=ln-per]').textContent.trim(),
      total: l.querySelector('b.num').textContent, rule: l.querySelector('[data-rule]')?.dataset.rule ?? '', title: l.querySelector('[data-rule]')?.title ?? '' })));
    if (phone) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); }
    return r;
  };
  await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  await q('xang');
  const ico = pg.locator('[data-amt=xang]');
  ok(await ico.count() === 1, 'ô Xăng thơm có nút bán lượng nhỏ ◔');
  if (phone) ok(await ico.evaluate((e) => e.getBoundingClientRect().height) >= 44, 'màn cảm ứng: vùng bấm ◔ cao ≥ 44 px (touch-44)');
  await ico.click(); await w();
  ok(await rows() === '1 xị 10.000đ | ½ lít 18.000đ | 1 lít 27.000đ', 'khung lượng: mốc = nút nhanh kèm giá · ' + await rows());
  ok(await ev(() => document.activeElement?.dataset.q === '1 xị'), 'con trỏ ở mốc đầu');
  await kb.press('Enter'); await w();
  ok(await pop().count() === 0, 'Enter chọn 1 xị → khung đóng');
  await ico.click(); await w(); await kb.press('Enter'); await w();
  let c = await cart();
  ok(c.length === 2 && c[0].qty === '1' && c[1].qty === '1' && c[1].total === '10.000', 'POS-6: chọn lại 1 xị → dòng riêng (khúc riêng): 1 xị | 1 xị');
  ok(c[0].price === '10.000' && /đ\/xị/.test(c[0].per), 'ô giá theo lượng khách mua: 10.000 đ/xị (không hiện giá theo lít)');
  ok(/theo giá 1 xị/.test(c[0].rule) && /từ 1 xị \+48,1%/.test(c[0].title), 'luật "theo giá 1 xị" + các mốc: rê chuột xem (dòng phụ không ghi chữ luật)');
  await pg.locator('[data-pid=xang]').click({ position: { x: 20, y: 20 } }); await w();
  c = await cart();
  ok(c.length === 3 && c[0].qty === '1' && c[2].qty === '1' && c[2].total === '27.000', 'bấm ô hàng (1 lít) khi giỏ có dòng xị → dòng lít mới, không cộng vào dòng xị · ' + c.map((l) => l.qty).join(' | '));

  /* lượng khác: nút đơn vị + giá hiện khi gõ + bàn phím số */
  await ico.click(); await w();
  ok((await pop().locator('[data-u]').allInnerTexts()).join(' ') === 'ml xị lít', 'nút đơn vị theo hàng lít: ml · xị · lít');
  ok(await pop().locator('[data-testid=amt-pad]').count() === (phone ? 1 : 0), phone ? 'điện thoại: bàn phím số hiện sẵn' : 'máy tính: bàn phím số ẩn sẵn');
  await pop().locator('[data-u="lít"]').click(); await pg.fill('#amt-in', '0,3'); await w();
  ok(/0,3 lít = 12\.000đ · theo giá 1 xị/.test(await pv()), 'gõ 0,3 + lít → hiện ngay ' + await pv());
  await pg.fill('#amt-in', '0,48'); await w();
  ok(/18\.000đ · theo giá 1 xị \(bằng ½ lít\)/.test(await pv()), '0,48 lít không đắt hơn ½ lít: ' + await pv());
  await pg.fill('#amt-in', '150g'); await w();
  ok(/tính theo lít/.test(await pv()), 'chữ đo sai họ → báo ngay');
  if (!phone) { await pop().getByRole('button', { name: 'Bàn phím số' }).click(); await w(); }
  await pg.fill('#amt-in', ''); await pop().locator('[data-u="xị"]').click();
  await pop().locator('[data-testid=amt-pad] button', { hasText: /^3$/ }).click(); await w();
  ok(/3 xị = 27\.000đ/.test(await pv()), 'bàn phím số: 3 + xị → 3 × 10.000 chặn bằng giá 1 lít · ' + await pv());
  await pop().getByRole('button', { name: 'THÊM VÀO GIỎ' }).click(); await w();
  c = await cart();
  ok(c.length === 4 && c[3].qty === '3' && c[3].total === '27.000', 'POS-6: THÊM VÀO GIỎ 3 xị → dòng riêng: 3 xị = 27.000 (bằng 1 lít)');
  if (!phone) { await ico.click(); await pop().getByRole('button', { name: 'Bàn phím số' }).click(); await kb.press('Escape'); await w(); }
  ok(await pop().count() === 0, 'Esc đóng khung lượng');

  /* ＋ trên dòng, sửa giá theo lượng, gõ chữ đo vào ô SL */
  if (phone) { await pg.getByLabel('Xem giỏ').click(); await w(); }
  const ln = pg.locator('[data-testid=line]').first();
  await ln.getByRole('button', { name: 'Tăng' }).click(); await w();
  ok(await ln.locator('[aria-label="Số lượng"]').inputValue() === '2' && await ln.locator('[data-testid=ln-tot]').inputValue() === '18.000', '＋ trên dòng xị → cắt liền 2 xị = 18.000 (chặn bằng ½ lít)');
  await ln.locator('[aria-label="Số lượng"]').fill('1'); await ln.locator('[aria-label="Số lượng"]').press('Enter'); await w();
  ok(await ln.locator('[data-testid=ln-tot]').inputValue() === '10.000', 'gõ 1 vào ô SL dòng xị → 1 xị = 10.000');
  await ln.locator('[aria-label="Đơn giá"]').fill('8500'); await ln.locator('[aria-label="Đơn giá"]').press('Enter'); await w();
  ok(await ln.locator('[data-testid=ln-tot]').inputValue() === '8.500', 'sửa giá 8.500 đ/xị → dòng 8.500');
  if (phone) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); }

  /* gõ nhanh lượng*tên, mốc theo nhóm, Alt+M */
  await q('200g*bong pu'); await kb.press('Enter'); await w();
  c = await cart();
  ok(c.at(-1).name === 'Bóng PU' && c.at(-1).qty === '200 g' && c.at(-1).total === '51.000' && c.at(-1).per === 'cho 200 g', '200g*bong pu (không khớp mốc) → dòng 200 g = 51.000 (theo giá 100 g, mốc của nhóm Sơn) · "cho 200 g" cạnh ô giá');
  if (phone) { await pg.getByLabel('Xem giỏ').click(); await w(); }
  { const fx = pg.locator('[data-testid=line]').last();
    ok(await fx.locator('[data-testid=ln-fix]').innerText() === '200 g' && !(await fx.getByRole('button', { name: 'Tăng' }).count()) && !(await fx.locator('[data-mp]').count()), 'POS-3: lượng gõ tay = dòng cố định (chữ "200 g", không ±, không nút chuyển giá)'); }
  if (phone) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); }
  await q('3 tấc*ong deo'); await kb.press('Enter'); await w();
  c = await cart();
  ok(c.at(-1).total === '5.000' && c.at(-1).qty === '1' && c.at(-1).per === 'đ/3 tấc', '3 tấc*ống dẻo (đúng mốc 3 tấc) → 5.000 đ/3 tấc × 1');
  await q('bong pu'); await kb.press('Alt+m'); await w();
  ok(await rows() === '100 g 26.000đ | 300 g 68.000đ | 500 g 99.000đ | 1 kg 180.000đ', 'Alt+M ở ô đang viền mở khung · ' + await rows());
  await kb.press('ArrowDown'); await kb.press('Enter'); await w();
  ok((await cart()).at(-1).total === '68.000', '↓ Enter chọn 300 g → 68.000');

  /* VAR-10 sơn đong lẻ */
  await q('son nuoc kova'); await pg.locator('[data-amt=sonkova]').click(); await w();
  ok((await pop().locator('[data-testid=amt-col] button').allInnerTexts()).join(' ') === 'Trắng Đỏ', 'chọn màu: chỉ màu có cỡ đong lẻ 18L');
  await pop().getByRole('radio', { name: 'Đỏ' }).click(); await w();
  ok(/Đỏ\/18L: 2 thùng nguyên · đang khui còn 12,5 lít/.test(await pg.locator('[data-testid=amt-stock]').innerText()), 'tồn: 2 thùng nguyên · đang khui 12,5 lít');
  ok(await rows() === '1 xị 24.000đ | ½ lít 42.000đ | 1 lít 66.000đ | Nguyên thùng 18L · không đong 1.188.000đ', 'giá theo lít của thùng Đỏ 18L + chip nguyên thùng (CL-4b) · ' + await rows());
  await pop().locator('[data-q="1 xị"]').click(); await w();
  c = await cart();
  ok(/Đỏ\/18L$/.test(c.at(-1).name) && c.at(-1).total === '24.000', 'dòng "… Đỏ/18L" 24.000 (chữ "đong lẻ" xuống dòng phụ)');
  ok(await ev(() => [...document.querySelectorAll('[data-testid=line]')].at(-1).textContent.includes('đong thùng 18L đang khui') && ![...document.querySelectorAll('[data-testid=line]')].at(-1).querySelector('select')), 'dòng đong lẻ: không có ô đơn vị, dòng phụ ghi "đong thùng 18L đang khui"');
  await q('1 xị*son nuoc kova'); await kb.press('Enter'); await w();
  ok(await pop().count() === 1 && await pg.locator('#amt-in').inputValue() === '1 xị', 'gõ 1 xị*sơn nước kova → mở khung đong, điền sẵn lượng');
  await kb.press('Escape');

  if (!phone) {
    /* ---- Hàng hoá: bảng mốc bằng tiền (UOM-16) ---- */
    await pg.goto(URL + '#/hang-hoa'); await w(300);
    await pg.fill('#q', 'xang thom'); await w(); await pg.press('#q', 'Enter'); await w(300);
    const ed = pg.locator('[data-testid=e-small]');
    ok(await ed.isVisible() && await pg.locator('#e-sm-1').getAttribute('aria-pressed') === 'true', 'hồ sơ Xăng thơm: khối Bán lượng nhỏ, đang "Riêng hàng này"');
    ok(await pg.locator('[data-testid=sm-e] tbody tr').count() === 3 && /1 lít\s*giá thường\s*27\.000/.test(await pg.locator('[data-testid=sm-fixed]').innerText()), 'bảng 2 mốc + dòng cố định "1 lít · giá thường 27.000"');
    ok(await pg.inputValue('#sm-e-at-0') === '1 xị' && await pg.inputValue('#sm-e-amt-0-0') === '10.000' && await pg.inputValue('#sm-e-amt-1-0') === '18.000', 'mốc gõ như khách nói, giá Lẻ bằng tiền: 1 xị 10.000 · ½ lít 18.000');
    ok(await pg.locator('#sm-e-amt-0-1').getAttribute('data-auto') === '', 'giá nhóm tự tính cùng mức tăng (chữ xám)');
    await pg.fill('#e-try', '0,3 lít'); await w();
    ok(/Lẻ 12\.000.*theo giá 1 xị/.test(await pg.locator('[data-testid=e-try-r]').innerText()), 'ô Thử: ' + await pg.locator('[data-testid=e-try-r]').innerText());
    await pg.fill('#sm-e-amt-1-0', '22.000'); await pg.press('#sm-e-amt-1-0', 'Tab'); await w();
    ok(await pg.inputValue('#sm-e-amt-1-0') === '22.000', 'gõ ½ lít = 22.000 → giữ đúng 22.000 (% không làm tròn)');
    await pg.fill('#sm-e-amt-0-1', '9.000'); await pg.press('#sm-e-amt-0-1', 'Tab'); await w();
    ok(await pg.inputValue('#sm-e-amt-0-1') === '9.000' && await pg.locator('#sm-e-amt-0-1').getAttribute('data-auto') === null, 'gõ giá nhóm riêng 9.000 → hết xám');
    await pg.fill('#sm-e-amt-0-1', ''); await pg.press('#sm-e-amt-0-1', 'Tab'); await w();
    ok(await pg.locator('#sm-e-amt-0-1').getAttribute('data-auto') === '', 'xoá ô giá nhóm → về tự tính');
    await kb.press('Control+Enter'); await w(300);
    await pg.goto(URL + '#/'); await w(300); if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } /* hộp "Đã mở lại bill đang dở" (DRF) */ await q('xang'); await pg.locator('[data-amt=xang]').click(); await w();
    ok(await rows() === '1 xị 10.000đ | ½ lít 22.000đ | 1 lít 27.000đ', 'lưu hồ sơ → POS thấy ngay mốc mới: ' + await rows());
    await kb.press('Escape');
    await pg.goto(URL + '#/hang-hoa'); await w(300); await pg.fill('#q', 'xang thom'); await w(); await pg.press('#q', 'Enter'); await w(300);
    await pg.fill('#sm-e-at-1', '2 lít'); await pg.press('#sm-e-at-1', 'Tab'); await w();
    ok(/nhỏ hơn 1 lít/.test(await pg.locator('body').innerText()), 'mốc ≥ 1 lít → báo (1 lít trở lên là giá thường)');
    for (let k = 0; k < 3; k++) { await pg.click('#sm-e-add'); await w(80); }
    ok(await pg.locator('#sm-e-add').isDisabled(), '＋ Mốc tối đa 5');
    await pg.click('#e-sm-0'); await w();
    ok(await pg.locator('#sm-e-at-0').count() === 0 && /Sơn & hoá chất/.test(await pg.locator('#e-sm-0').innerText()), '"Theo nhóm" → bảng tính từ % nhóm Sơn & hoá chất (chỉ xem)');
    await pg.goto(URL + '?r2#/hang-hoa'); await pg.waitForSelector('#sp-t'); await w(300); /* tải lại: rời hồ sơ đang sửa dở */
    await kb.press('Alt+4'); await w(); /* tab Nhóm hàng */
    await pg.click('tr[data-cat="son"] [data-testid=c-sm]'); await w(); /* bước 5 (H5): bảng mốc mở ngay dưới dòng nhóm */
    ok(await pg.locator('#c-sm-1').getAttribute('aria-pressed') === 'true' && await pg.locator('[data-testid=sm-c] tbody tr').count() === 3, 'Nhóm Sơn & hoá chất: bảng % 3 mốc');
    ok(/VD Bóng PU/.test(await pg.locator('[data-testid=sm-c]').innerText()) && /100 g = 26\.000/.test(await pg.locator('[data-testid=sm-c]').innerText()), 'cột ví dụ: Bóng PU 100 g = 26.000');
  }
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
