/* KH-1 trên MÁY CHỦ THẬT ("đồng ý KH-1"), Chủ · 1440 / 390:
   C1 "＋ Thêm ▾" → Người mua hộ mở đúng tab, khách đang mua bị khoá "đang là Khách hàng của bill này" · ← → sang tab Người giới thiệu ·
   C2 Bên chịu công nợ = người mua hộ · C5 nhãn "Giới thiệu: … · HH 5% · số tiền" · thanh toán → HĐ ghi đủ vai trò ·
   C6 hồ sơ tab "Mua hộ / Giới thiệu" + Trả hoa hồng (Enter, focus về nút) · Báo cáo bảng Hoa hồng (Enter → hồ sơ). Tên / số tiền là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, mk = (n, o = {}) => call('POST', 'sales/customers', { name: n + ' ' + T, type: 'than', phone: '09' + String(T).padStart(5, '0') + (globalThis.sdtN = (globalThis.sdtN || 500) + 1), limit: 0, ...o });
const K = await mk('Khách KH1', { member: true }), B = await mk('Thầu KH1', { limit: 5000000 }), R = await mk('Giới thiệu KH1');
const shop = (await call('GET', 'catalog')).shop;
await call('PUT', 'catalog/settings/shop', { ...shop, hh: 5 });
const br = await chromium.launch(), errs = [], hhs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const mfit = () => pg.evaluate(() => [...document.querySelectorAll('[data-modal]')].every((m) => m.scrollWidth <= m.clientWidth + 1));
  const txt = (s) => pg.locator(s).first().innerText();
  const cart = async () => { if (W < 1024 && !(await pg.locator('#c-name').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); } };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    await pg.locator('#q').click(); await pg.fill('#q', 'keo'); await w(500); await kb.press('Enter'); await w(600); await esc();
    /* chọn khách hàng (F4) */
    await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(K.name); await w(300);
    await pg.locator('[data-testid=cust-list] button', { hasText: K.name }).click(); await w(400);
    await cart();
    /* C1 Thêm ▾ → Người mua hộ */
    await pg.getByTestId('c-more').click(); await w(200); await pg.getByRole('menuitem', { name: 'Người mua hộ' }).click(); await w(400);
    ok(await pg.getAttribute('#cm-t-buyer', 'aria-selected') === 'true', `${W}: C1 "Thêm ▾ › Người mua hộ" mở đúng tab`);
    await kb.type(K.name); await w(300);
    ok(/đang là Khách hàng của bill này/.test(await txt(`[data-used="${K.id}"]`)), `${W}: C1 khách đang mua bị khoá ở tab Người mua hộ (mỗi người một vai)`);
    await pg.click(`[data-used="${K.id}"]`, { force: true }); await w(300);
    ok(!(await pg.locator('[data-testid=c-buyer]').count()) || !(await txt('[data-testid=c-buyer]')).includes(K.name), `${W}: bấm dòng bị khoá không nhận`);
    await pg.fill('[aria-label="Tìm khách"]', B.name); await w(300); await pg.locator('[data-testid=cust-list] button', { hasText: B.name }).click(); await w(300);
    await pg.click('#cm-pay-buyer'); await w(200);
    ok(await pg.getAttribute('#cm-pay-buyer', 'aria-checked') === 'true' && await pg.isDisabled('#cm-pts-o') === false, `${W}: C2 Bên chịu công nợ = Người mua hộ · C3 chuyển điểm được (khách là thành viên)`);
    await pg.focus('#cm-t-buyer'); await kb.press('ArrowRight'); await w(200);
    ok(await pg.getAttribute('#cm-t-ref', 'aria-selected') === 'true' && await pg.evaluate(() => document.activeElement.id === 'cm-t-ref' && getComputedStyle(document.activeElement).outlineStyle !== 'none'), `${W}: ← → đổi tab, focus có viền`);
    await pg.fill('[aria-label="Tìm khách"]', R.name); await w(300); await pg.locator('[data-testid=cust-list] button', { hasText: R.name }).click(); await w(300);
    ok(await mfit(), `${W}: hộp Khách hàng không tràn`);
    await pg.click('#cm-ok'); await w(300);
    ok(new RegExp('Mua hộ: ' + B.name + ' · chịu nợ').test(await txt('[data-testid=c-buyer]')), `${W}: nhãn "Mua hộ: … · chịu nợ" trên giỏ`);
    const kp = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').base, hh = Math.round(kp * 0.05).toLocaleString('vi-VN'); /* giá keo lấy từ máy chủ (bộ khác có thể đã đổi) */
    hhs.push(Math.round(kp * 0.05));
    ok(new RegExp('Giới thiệu: .* · HH 5% · ' + hh.replace('.', '\\.')).test(await txt('[data-testid=c-ref]')), `${W}: C5 nhãn "Giới thiệu: … · HH 5% · ${hh}" (giá keo × 5%)`);
    ok(await fit(), `${W}: không tràn ngang (giỏ)`);
    /* thanh toán (tiền mặt) */
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-go]'); await pg.getByTestId('rcp-go').click(); await w(1800); await esc();
    const inv = (await call('GET', 'sales/invoices')).invoices.filter((x) => x.roles?.buyer === B.name).pop();
    ok(inv && inv.cid === B.id && inv.roles.khach === K.name && inv.roles.ref === R.name && inv.roles.payer === 'buyer', `${W}: HĐ ${inv?.no}: bên chịu nợ = người mua hộ, ghi đủ khách hàng / người giới thiệu`);
    /* C6 hồ sơ người giới thiệu */
    await pg.evaluate((id) => { location.hash = '#/doi-tac?kh=' + encodeURIComponent(id) + '&sub=role'; }, R.id); await w(1500);
    await pg.click(`[data-g="ref:${K.id}"]`); await w(800); /* MHH-1 A1: gom theo người → mở dòng khách */
    ok(await pg.getByTestId('dt-role').isVisible() && (await txt('[data-testid=dt-role]')).includes(inv.no), `${W}: C6 hồ sơ mở thẳng tab "Mua hộ / Giới thiệu", có HĐ vừa bán`);
    ok((await txt('[data-testid=role-rowhh]')).includes('HH 5% · ' + hh), `${W}: dòng giới thiệu có hoa hồng`);
    const left0 = +(await txt('[data-testid=role-left]')).replace(/\D/g, '');
    await pg.click('#role-pay'); await w(300);
    ok(await pg.isChecked('#hp-tm') && +(await pg.inputValue('#hp-amt')).replace(/\D/g, '') === left0, `${W}: Trả hoa hồng: không nợ → mặc định tiền mặt, số còn phải trả`);
    ok(await mfit(), `${W}: hộp Trả hoa hồng không tràn`);
    await pg.focus('#hp-amt'); await kb.press('Enter'); await w(900);
    ok(+(await txt('[data-testid=role-left]')).replace(/\D/g, '') === 0 && await pg.evaluate(() => document.activeElement?.id !== 'hp-amt') && await pg.getByTestId('role-paid').count() >= 1, `${W}: Enter lưu → còn 0, có dòng "Đã trả hoa hồng"`);
    ok(await fit(), `${W}: hồ sơ không tràn ngang`);
    /* C6 Báo cáo */
    await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(1500);
    await pg.locator('[data-testid=rp-hh] summary').click().catch(() => {}); await w(200); /* R3: mục thu gọn */
    const rw = pg.locator(`[data-hh="${R.id}"]`);
    ok(await rw.count() === 1 && (await rw.innerText()).includes(hhs.reduce((x, y) => x + y, 0).toLocaleString('vi-VN')), `${W}: Báo cáo › Hoa hồng giới thiệu có dòng người giới thiệu (cộng các HĐ trong kỳ)`);
    await rw.focus(); await kb.press('Enter'); await w(1500);
    ok(/doi-tac/.test(await pg.evaluate(() => location.hash)) || await pg.getByTestId('dt-role').isVisible(), `${W}: Enter dòng → hồ sơ tab Mua hộ / Giới thiệu`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/kh1-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/kh1-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
await call('PUT', 'catalog/settings/shop', { ...shop, hh: 0 });
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
