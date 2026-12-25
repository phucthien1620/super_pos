/* PSD-1 POS trên MÁY CHỦ THẬT ("đồng ý" 2026-12-05, wireframe psd-1.html W1–W4) · 1280 / 390 / 320. Hàng, tiền, tên là ví dụ.
   W1 "Khách đưa trước…" dưới tổng giỏ → giữ tiền, giỏ ghi chưa thối · W3 in soạn → bill có mã PS…, THANH TOÁN bị chặn tới khi đối chiếu
   W4 quét mã PS ở ô tìm (từ bill khác) → mở đúng bill + Đối chiếu soạn: quét mã hàng +1, hàng ngoài đơn hỏi Thêm / Bỏ qua, thiếu → Sửa đơn theo soạn → THANH TOÁN mở Thanh toán, SL bill = đã soạn; giỏ đổi → đối chiếu lại
   W2 một nút "Lấy sau / Giao sau": khách lẻ phải có tên + SĐT; lấy ngay một phần → tạo hồ sơ khách theo SĐT, sang đơn giao sau điền sẵn. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (id, name, base, barcode) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode, cat: 'dn-van', base, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const A = `pa${W}${T}`, B = `pb${W}${T}`, C = `pc${W}${T}`, BA = `29${String(W).padStart(4, '0')}${String(T).padStart(6, '0')}1`, BC = `29${String(W).padStart(4, '0')}${String(T).padStart(6, '0')}3`;
  await P(A, `Co PSD ${W} ${T}`, 50000, BA); await P(B, `Keo PSD ${W} ${T}`, 20000, ''); await P(C, `Băng keo PSD ${W} ${T}`, 5000, BC);
  await call('POST', 'inventory/adjust', { why: 'e2e PSD-1', lines: [A, B, C].map((pid) => ({ pid, vid: '', v: 50 })) });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const cart = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').evaluate((e) => e.click()); await w(); } };
  const add = async (q) => { await esc(); if (ph && await pg.getByLabel('Thu giỏ').count() && await pg.getByLabel('Thu giỏ').first().isVisible()) { await pg.getByLabel('Thu giỏ').first().click(); await w(300); } await pg.fill('#q', q); await kb.press('Enter'); await w(700); await esc(); };
  const qtyOf = (pid) => pg.evaluate((p) => [...document.querySelectorAll(`[data-testid=line]`)].filter((x) => x.textContent.includes(p)).map((x) => x.querySelector('input[aria-label^="SL"], input[aria-label*="Số lượng"]')?.value ?? '')[0] ?? '', pid);
  const newBill = async () => { await esc(); await pg.locator('#q').focus(); await kb.press('Control+b').catch(() => {}); await w(300); if (!(await pg.locator('[data-testid=line]').count())) return; await pg.getByRole('button', { name: /Bill mới/i }).first().evaluate((e) => e.click()); await w(400); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();

    s = 'W1 khách đưa trước';
    await add('2*' + A.toUpperCase()); await add('3*' + B.toUpperCase()); await cart();
    await pg.click('#c-give'); await pg.waitForSelector('#gv-in'); await w(200);
    ok(!(await lay()), `${W}: hộp Khách đưa trước không tràn`);
    await pg.getByRole('button', { name: '200k' }).click(); await pg.click('#gv-ok'); await w(400);
    const cd = (await pg.getByTestId('c-cash').innerText()).replace(/\s+/g, ' ');
    ok(/Đã đưa 200\.000/.test(cd) && /chưa thối 40\.000/.test(cd), `${W}: giỏ "${cd.slice(0, 60)}"`);

    s = 'W3 in soạn → mã PS, chặn thanh toán';
    await pg.click('[data-testid=b-print]'); await w(200); await pg.click('[data-testid=b-pick]'); await pg.waitForSelector('#pk-ok'); await pg.click('#pk-ok'); await w(1200);
    const ck = await pg.locator('#c-chk').innerText().catch(() => '');
    const psn = /PS[0-9A-Z]{6}/.exec(ck)?.[0] ?? '';
    ok(!!psn && /Đối chiếu soạn/.test(ck), `${W}: in soạn → giỏ có nút "${ck.trim()}"`);
    ok(/chưa đối chiếu soạn/i.test(await pg.locator('.alert.bad').first().innerText().catch(() => '')) && await pg.getByRole('button', { name: /^THANH TOÁN/ }).first().isDisabled(), `${W}: THANH TOÁN bị chặn "chưa đối chiếu soạn" (6a)`);

    s = 'W4 quét mã phiếu soạn từ bill khác';
    await newBill(); await esc();
    await pg.fill('#q', psn); await kb.press('Enter'); await pg.waitForSelector('#ck-scan', { timeout: 8000 }); await w(300);
    ok((await pg.locator('[data-modal]').last().innerText()).includes(psn) && /Đã đối chiếu 0\/2/.test(await pg.getByTestId('ck-n').innerText()), `${W}: quét ${psn} → mở đúng bill + khung Đối chiếu soạn 0/2`);
    for (let i = 0; i < 2; i++) { await pg.fill('#ck-scan', BA); await kb.press('Enter'); await w(250); }
    ok(await pg.locator(`[data-ck] [data-testid=ck-du]`).count() === 1, `${W}: quét mã vạch Co 2 lần → dòng Co "✓ Đủ"`);
    await pg.fill('#ck-scan', BC); await kb.press('Enter'); await w(300);
    ok(await pg.getByTestId('ck-ask').isVisible(), `${W}: quét hàng không có trong đơn → hỏi Thêm vào bill / Bỏ qua`);
    await pg.getByTestId('ck-ask').getByRole('button', { name: 'Bỏ qua' }).click(); await w(200);
    const kb2 = pg.locator('[data-ck] input').nth(1); await kb2.fill('2'); await kb.press('Tab'); await w(300);
    ok(/Thiếu 1/.test(await pg.locator('[data-ck][data-st=thieu]').innerText()) && await pg.locator('#ck-go').isDisabled(), `${W}: soạn 2/3 → "Thiếu 1", THANH TOÁN còn tắt (chưa chọn cách xử lý)`);
    ok(!(await lay()), `${W}: khung đối chiếu không tràn`);
    await pg.locator('[data-ck-how]').selectOption('sua'); await w(200);
    ok(await pg.locator('#ck-go').isEnabled() && /^THANH TOÁN$/.test((await pg.locator('#ck-go').innerText()).trim()), `${W}: chọn "Sửa đơn theo soạn" → THANH TOÁN bật`);
    await pg.click('#ck-go'); await pg.waitForSelector('#py-ok', { timeout: 8000 }); await w(300);
    ok(true, `${W}: THANH TOÁN → mở hộp Thanh toán`);
    await esc(); await cart();
    ok(/Đã đối chiếu soạn ✓/.test(await pg.locator('#c-chk').innerText()) && /Đã đưa 200\.000 · chưa thối 60\.000/.test((await pg.getByTestId('c-cash').innerText()).replace(/\s+/g, ' ')), `${W}: giỏ "Đã đối chiếu soạn ✓", Keo 3 → 2 theo đã soạn (chưa thối 60.000)`);
    await add(C.toUpperCase()); await cart();
    ok(/^Đối chiếu soạn/.test((await pg.locator('#c-chk').innerText()).trim()), `${W}: thêm hàng sau khi đối chiếu → phải đối chiếu lại`);

    s = 'W2 Lấy sau / Giao sau';
    await newBill(); await add('2*' + A.toUpperCase()); await cart();
    await pg.click('[data-testid=b-more]'); await w(200); await pg.click('#b-lay2'); /* GIO-1: Lấy sau trong Thêm ▾ */ await pg.waitForSelector('#lt-go'); await w(300);
    ok(!(await lay()), `${W}: hộp Lấy sau / Giao sau không tràn`);
    await pg.fill('#lt-n-0', '1'); await kb.press('Tab'); await pg.click('#lt-go'); await w(300);
    ok(/nhận dạng hoặc SĐT/.test(await pg.getByTestId('lt-err').innerText().catch(() => '')), `${W}: khách lẻ chưa có tên + SĐT → báo, chưa đi tiếp`);
    const PH = '09' + String(T).padStart(5, '0') + String(W).slice(-3), NM = `Anh Tâm PSD ${W} ${T}`;
    await pg.fill('#lt-wnm', NM); await pg.fill('#lt-wph', PH); await pg.click('#lt-go'); await pg.waitForSelector('#sp-addr, [data-testid=sp]', { timeout: 8000 }); await w(500);
    const cu = (await call('GET', 'sales/customers')).find?.((c) => c.phone === PH) ?? ((await call('GET', 'sales/customers')).customers ?? []).find((c) => c.phone === PH);
    ok(!!cu && await pg.inputValue('#sp-l-0') === '1', `${W}: lấy ngay 1 → tạo hồ sơ khách ${cu?.name ?? '—'}, đơn giao sau điền sẵn giao sau 1`);
    await esc();

    s = 'LS-2 đơn đặt không SĐT';
    await newBill(); await add('2*' + A.toUpperCase()); await cart();
    await pg.click('[data-testid=b-more]'); await w(200); await pg.click('#b-lay2'); await pg.waitForSelector('#lt-go'); await w(300);
    const NM2 = `Chị áo đỏ ${W} ${T}`;
    await pg.fill('#lt-n-0', '1'); await kb.press('Tab'); await pg.fill('#lt-wnm', NM2); await pg.click('#lt-go'); await pg.waitForSelector('#sp-addr, [data-testid=sp]', { timeout: 8000 }); await w(500);
    const cs2 = await call('GET', 'sales/customers'), cu2 = (Array.isArray(cs2) ? cs2 : cs2.customers ?? []).find((c) => c.name === NM2);
    ok(!!cu2 && !cu2.phone, `${W}: đơn đặt khách tới lấy, chỉ ghi nhận dạng → tạo hồ sơ "${cu2?.name ?? '—'}" chưa có SĐT`);
    await esc();
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 4).join(' ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'PSD-1: tất cả đạt');
process.exit(fail ? 1 : 0);
