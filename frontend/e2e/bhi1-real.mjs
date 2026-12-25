/* BHI-1 phiếu bảo hành trên MÁY CHỦ THẬT ("đồng ý" 2026-12-01, wireframe phieu-bh.html W1–W3) · 1280 / 390 / 320. Hàng, ghi chú là ví dụ.
   Thanh toán › In bill: tick Phiếu BH → ghi chú từng dòng (Enter sang ô kế) → máy chủ lưu · bản xem phiếu BH có Thời hạn / Từ ngày / Đến ngày + "Ghi chú:"
   · Sổ HĐ: dòng có nhãn "BH … → …" + "Ghi chú BH" · "In lại…" chọn phiếu / khổ, sửa ghi chú chỉ lần in này (HĐ không đổi), nhớ lựa chọn, không tick → khoá nút. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => call('POST', 'catalog/products', { alias: '', spec: '', barcode: '', brand: '', floor: 0, cat: 'son', gp: {}, warrantyOwn: true, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...o });
const strip = (h) => (h ?? '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;| /g, ' ').replace(/\s+/g, ' ');
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const B = `bhb${W}${T}`, O = `bho${W}${T}`, NB = `Máy bơm BH ${W}${T}`, NO = `Ổ cắm BH ${W}${T}`, GN = `Bảo hành tại nhà ${W}`;
  await P({ id: B, code: B.toUpperCase(), name: NB, base: 900000, warranty: '12 tháng' });
  await P({ id: O, code: O.toUpperCase(), name: NO, base: 35000, warranty: '7 ngày' });
  await call('POST', 'inventory/adjust', { why: 'e2e BHI', lines: [{ pid: B, v: 5 }, { pid: O, v: 5 }] });
  const ctx = await br.newContext({ viewport: { width: W, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const jobs = [];
  pg.on('request', (r) => { if (r.method() === 'POST' && /print\/jobs$/.test(r.url())) { try { jobs.push(JSON.parse(r.postData() ?? '{}')); } catch { /* bỏ qua */ } } });
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-modal] *')].some((x) => x.getBoundingClientRect().right > innerWidth + 1));
  const settle = async (n0) => { for (let i = 0; i < 25 && jobs.length <= n0; i++) await w(200); await w(400); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(800); await esc();
    await pg.evaluate(() => { try { localStorage.removeItem('spos.reprint'); } catch { /* */ } });
    s = 'W2 bán + ghi chú BH';
    for (const c of [B, O]) { await pg.fill('#q', c.toUpperCase()); await kb.press('Enter'); await w(700); await esc(); }
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.click('#py-t-prt'); await w(300);
    await pg.getByLabel('Ghi chú BH ' + NB).fill(GN); await kb.press('Enter'); await w(150);
    ok(await pg.evaluate((n) => document.activeElement?.getAttribute('aria-label') === 'Ghi chú BH ' + n, NO), `${W}: Enter ở ô ghi chú BH → sang ô hàng kế`);
    ok(/12 tháng → \d\d\/\d\d\/\d{4}/.test(await pg.getByTestId('py-bhn').innerText()), `${W}: ô ghi chú kèm thời hạn → đến ngày`);
    ok(!(await lay()), `${W}: hộp thanh toán không tràn`);
    await pg.click('#py-t-pay'); await w(200);
    if (await pg.locator('#py-cash').count()) await pg.fill('#py-cash', '2000000');
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(1200);
    const inv = (await call('GET', 'sales/invoices')).invoices.at(-1), hd = inv.no;
    ok(inv.lines[0].bh?.n === GN && !inv.lines[1].bh?.n && /^\d{4}-\d\d-\d\d$/.test(inv.d), `${W}: máy chủ lưu ghi chú BH dòng 1 (HĐ ${hd}), dòng 2 trống · có ngày bán`);
    if (await pg.locator('[data-testid=rcp-tab][data-k=war]').count()) { await pg.locator('[data-testid=rcp-tab][data-k=war]').click(); await w(300); }
    const rc = strip(await pg.getByTestId('receipt').innerHTML());
    ok(/PHIẾU BẢO HÀNH/.test(rc) && /Đến ngày/.test(rc) && rc.includes('Ghi chú: ' + GN) && /7 ngày/.test(rc), `${W}: bản xem phiếu BH có cột Đến ngày + "Ghi chú: …"` + (/Đến ngày/.test(rc) ? '' : ' · ' + rc.slice(0, 400)));
    await esc();
    s = 'W3 xem HĐ';
    await kb.press('Alt+o'); await w(500);
    await pg.locator('[aria-label="Tìm hoá đơn"]').fill(hd); await w(500);
    if (!(await pg.getByTestId('h-reprint').isVisible().catch(() => false))) { await pg.locator('[data-testid=h-list] button').first().click(); await w(400); }
    const bh = await pg.getByTestId('h-bh').allInnerTexts();
    ok(bh.length === 2 && /BH 12 tháng → \d\d\/\d\d\/\d{4}/.test(bh[0]) && bh[0].includes('Ghi chú BH: ' + GN) && /BH 7 ngày →/.test(bh[1]), `${W}: xem HĐ có nhãn BH từng dòng + ghi chú (${bh.join(' | ').replace(/\s+/g, ' ')})`);
    s = 'W3 In lại…';
    await pg.getByTestId('h-reprint').click(); await pg.waitForSelector('[data-testid=rp-box]'); await w(300);
    ok(await pg.isChecked('#rp-bill') && !(await pg.isChecked('#rp-war')) && /In 1 phiếu/.test(await pg.getByTestId('rp-go').innerText()), `${W}: lần đầu chỉ tick Hoá đơn`);
    await pg.check('#rp-war'); await w(200);
    ok(await pg.getByTestId('rp-n').first().inputValue() === GN, `${W}: tick Phiếu BH → ô ghi chú lấy ghi chú lúc bán`);
    await pg.getByTestId('rp-n').first().fill('Chỉ lần này'); await pg.uncheck('#rp-bill'); await w(150);
    await pg.uncheck('#rp-war'); await w(150);
    ok(await pg.getByTestId('rp-go').isDisabled() && /Chọn ít nhất 1 phiếu/.test(await pg.getByTestId('rp-go').innerText()), `${W}: không tick gì → nút In khoá`);
    await pg.check('#rp-war'); await pg.getByTestId('rp-war-K80').click(); await w(150);
    await pg.getByTestId('rp-n').first().fill('Chỉ lần này');
    ok(!(await lay()), `${W}: hộp In lại không tràn`);
    let n0 = jobs.length; await kb.press('Control+Enter'); await settle(n0);
    const j = jobs.at(-1), t = strip(j?.html);
    ok(jobs.length === n0 + 1 && /PHIẾU BẢO HÀNH/.test(t) && t.includes('Ghi chú: Chỉ lần này') && /BH 12 tháng: \d\d\/\d\d\/\d{4} → \d\d\/\d\d\/\d{4}/.test(t) && /BẢN IN LẠI/.test(t), `${W}: Ctrl+Enter in 1 phiếu BH K80: ghi chú lần này, "từ → đến", BẢN IN LẠI` + (t ? '' : ' · không có lệnh in'));
    ok((await call('GET', 'sales/invoices')).invoices.find((x) => x.no === hd).lines[0].bh.n === GN, `${W}: ghi chú sửa lúc in lại không đổi HĐ`);
    await pg.getByTestId('h-reprint').click(); await pg.waitForSelector('[data-testid=rp-box]'); await w(300);
    ok(await pg.isChecked('#rp-war') && !(await pg.isChecked('#rp-bill')) && await pg.getByTestId('rp-war-K80').getAttribute('aria-pressed') === 'true', `${W}: mở lại nhớ lựa chọn lần trước (Phiếu BH · K80)`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `BHI1: ${fail} lỗi` : 'BHI1: tất cả đạt');
process.exit(fail ? 1 : 0);
