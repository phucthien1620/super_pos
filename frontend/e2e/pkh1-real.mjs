/* PKH-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-02, wireframe pos-kh.html W1–W5) · 1280 / 390 / 320. Tên, SĐT là ví dụ.
   Khách mua nhanh gõ thẳng Tên · SĐT ở giỏ · SĐT trùng hồ sơ → "Không phải" ẩn / "Dùng hồ sơ" đổi khách · × bỏ khách về khách mua nhanh
   · hộp chọn khách không có kết quả → "＋ Thêm khách mới" điền sẵn tên + SĐT · giữ tiền khách đã đưa (nhãn ₫ giỏ + thẻ bill, lần sau tự điền)
   · nút Lấy sau mở Thanh toán bật sẵn "Khách lấy sau". Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const PH = '08' + String(T).padStart(5, '0') + String(W).slice(-3), NM = `Anh Tùng PKH ${W} ${T}`;
  await call('POST', 'sales/customers', { name: NM, type: 'than', group: 'Lẻ', member: false, phone: PH, limit: 0, debt: 0, points: 0, notes: [], billOpts: {} });
  const PH2 = '07' + String(T).padStart(5, '0') + String(W).slice(-3), NM2 = `Chị Hai PKH ${W} ${T}`;
  await call('POST', 'sales/customers', { name: NM2, type: 'than', group: 'Lẻ', member: false, phone: PH2, limit: 0, debt: 0, points: 0, notes: [], billOpts: {} });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const cart = async () => { if (ph && !(await pg.locator('#c-name').isVisible()) && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const wo = async () => { if (ph && !(await pg.locator('#w-name').count())) { await pg.click('#c-name'); await w(300); } }; /* GIO-2: điện thoại Tên · SĐT gập trong khung khách */
  const drop = async () => { if (ph) { await pg.getByTestId('c-more').click(); await w(300); await pg.getByTestId('c-drop-m').click(); } else await pg.click('#c-drop'); }; /* GIO-2: điện thoại × bỏ khách trong +▾ */
  const addKeo = async () => { await pg.fill('#q', 'KEO-100'); await kb.press('Enter'); await w(700); await esc(); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    await addKeo(); await cart();
    s = 'W1 khách mua nhanh';
    await wo();
    ok(await pg.locator('#w-name').isVisible() && await pg.locator('#c-pick').count() === 1 && await pg.locator('#c-chg').count() === 0, `${W}: khách mua nhanh: ô Tên · SĐT ở giỏ, nút "Chọn khách", không có "Đổi"`);
    await pg.fill('#w-name', 'Anh khách'); await pg.fill('#w-phone', PH.replace(/(\d{4})(\d{3})(\d+)/, '$1 $2 $3')); await w(300);
    ok((await pg.getByTestId('ph-sug').innerText()).includes(NM), `${W}: gõ SĐT trùng hồ sơ → gợi ý ${NM} (PKH-2: danh sách gợi ý thay hộp Dùng hồ sơ / Không phải)`);
    await kb.press('Escape'); await w(200);
    ok(!(await lay()), `${W}: giỏ khách mua nhanh không tràn`);
    s = 'W3 thêm khách mới điền sẵn';
    await pg.click('#c-pick'); await pg.waitForSelector('[aria-label="Tìm khách"]'); await w(300);
    const NEW = `Chị Mới Pkh ${'abc'[[1280, 390, 320].indexOf(W)]}`, NP = '0912 ' + String(T).padStart(5, '0').slice(0, 3) + ' ' + String(W).slice(-3);
    await pg.fill('[aria-label="Tìm khách"]', `${NEW} ${NP}`); await w(400);
    await (await pg.getByTestId('cust-new-q').count() ? pg.getByTestId('cust-new-q') : pg.getByTestId('cust-new')).click(); await pg.waitForSelector('#nc-n'); await w(300);
    const vals = await pg.locator('[data-modal] input').evaluateAll((es) => es.map((e) => e.value));
    ok(await pg.inputValue('#nc-n') === NEW && vals.some((v) => v.replace(/\D/g, '') === NP.replace(/\D/g, '')), `${W}: không có khách → "＋ Thêm khách mới" điền sẵn tên "${NEW}" + SĐT`);
    await esc(); await cart();
    s = 'W1 dùng hồ sơ + W2 bỏ khách';
    await pg.click('#c-pick'); await pg.waitForSelector('[aria-label="Tìm khách"]'); await pg.fill('[aria-label="Tìm khách"]', NM); await w(400); await kb.press('Enter'); await w(500); await esc(); await cart();
    ok((await pg.locator('#c-name').innerText()).includes(NM) && (ph || await pg.locator('#c-drop').count() === 1), `${W}: hộp chọn khách: gõ tên + Enter chọn ${NM}; có nút × bỏ khách`);
    await drop(); await w(400);
    ok(await pg.locator('#c-pick').count() === 1 && /Đã bỏ khách/.test(await pg.locator('body').innerText()), `${W}: × → về khách mua nhanh, báo "Đã bỏ khách"`);
    s = 'W4 nhắc SĐT ở Thanh toán';
    await wo(); await pg.fill('#w-phone', PH2); await w(300);
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300);
    ok((await pg.getByTestId('pay-phm').innerText()).includes(NM2), `${W}: Thanh toán nhắc "SĐT … là của ${NM2}" (chưa bấm Không phải)`);
    await pg.getByTestId('pay-phm-no').click(); await w(200);
    ok(await pg.getByTestId('pay-phm').count() === 0, `${W}: "Vẫn bán khách mua nhanh" → ẩn nhắc`);
    await esc(); await cart(); await wo(); await pg.fill('#w-phone', ''); await w(200);
    s = 'W4 giữ tiền đã đưa';
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300);
    await pg.fill('#py-cash', '500000'); await w(200);
    await pg.click('#py-keep'); await w(500);
    await cart();
    ok(/Đã đưa 500\.000\s*· chưa thối [\d.]+/.test(await pg.getByTestId('c-cash').innerText()) && await pg.getByTestId('btab-cash').count() >= 1, `${W}: giữ tiền → giỏ "₫ Đã đưa 500.000 · chưa thối", thẻ bill có ₫`);
    await esc(); await addKeo(); await cart();
    ok(/chưa thối [\d.]+|còn thiếu [\d.]+|Đã đưa đủ/.test(await pg.getByTestId('c-cash').innerText()), `${W}: thêm hàng → nhãn tính lại (chưa thối / còn thiếu): ${(await pg.getByTestId('c-cash').innerText()).replace(/\s+/g, ' ')}`);
    ok(!(await lay()), `${W}: giỏ giữ tiền không tràn`);
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300);
    ok((await pg.inputValue('#py-cash')).replace(/\D/g, '') === '500000', `${W}: thanh toán lần sau tự điền "Khách đưa" 500.000`);
    await esc(); await cart();
    s = 'W5 Lấy sau';
    await pg.click('[data-testid=b-more]'); await w(200); await pg.click('#b-lay2'); /* GIO-1: Lấy sau trong Thêm ▾ */ await pg.waitForSelector('#lt-go'); await w(300); /* PSD-1 W2: hộp chung → cả giỏ để sau + khách tự đến lấy */
    if (await pg.locator('#lt-wnm').count()) { if (!(await pg.inputValue('#lt-wnm'))) await pg.fill('#lt-wnm', 'Anh khách'); if ((await pg.inputValue('#lt-wph')).replace(/\D/g, '').length < 9) await pg.fill('#lt-wph', PH); }
    await pg.click('#lt-go'); await pg.waitForSelector('#py-ok'); await w(300);
    ok(await pg.getByTestId('ls-on').getAttribute('aria-checked') === 'true', `${W}: nút "Lấy sau" mở Thanh toán bật sẵn "Khách lấy sau"`);
    await esc(); await cart();
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300);
    ok(await pg.getByTestId('ls-on').getAttribute('aria-checked') === 'false', `${W}: F9 sau đó vẫn mở thường (không sót cờ Lấy sau)`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.slice(0, 600).replace(/\n/g, " ")}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `PKH1: ${fail} lỗi` : 'PKH1: tất cả đạt');
process.exit(fail ? 1 : 0);
