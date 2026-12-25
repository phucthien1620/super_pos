/* MH-15 đợt 1 trên MÁY CHỦ THẬT (DUYỆT WIREFRAME mh-15.html W1–W4), 1280 / 390 / 320:
   Nhà cung cấp › Trả hàng → hộp Trả NCC chọn sẵn NCC · thêm hàng chưa có phiếu nhập (nhãn, giá vốn hiện tại, sửa giá) · ô NCC gõ tìm (↓ Enter)
   · đổi NCC khi đã có món: hỏi, giữ món · Trả ngay trừ nợ · phiếu nhập › ⋯ › Trả hàng NCC mở cùng hộp (điền sẵn món, SL 0). Hàng, NCC là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van',
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...o });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, A = 'ma' + W + T, N = 'Van MH15 ' + W + ' ' + T;
  const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC Mười Lăm ' + W + ' ' + T, phone: '0282' + String(W * 100000 + T).slice(-6), term: 30 })).id;
  const s2 = (await call('POST', 'purchase/suppliers', { name: 'NCC Phụ MH15 ' + W + ' ' + T, phone: '0283' + String(W * 100000 + T).slice(-6), term: 30 })).id;
  await call('POST', 'catalog/products', P({ id: A, code: 'MA' + W + T, name: N, base: 90000, costFix: 50000 }));
  await call('POST', 'inventory/adjust', { why: 'e2e mh15', lines: [{ pid: A, v: 10 }] });
  /* nợ NCC 200.000 để Trả ngay trừ vào */
  await call('POST', 'purchase/receipts', { uid: 'mh15-' + W + T, sid, lines: [{ pid: 'bang', vid: null, unit: 'cuộn', qty: 50, price: 4000, dT: '%', dV: 0 }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
  const debt = async () => (await call('GET', 'purchase')).debt?.[sid] ?? 0; /* sổ nợ máy chủ (trả không gắn phiếu nhập không đổi số còn nợ của phiếu) */
  const ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay = () => pg.evaluate(() => {
    const bad = [], m = [...document.querySelectorAll('[data-modal]')].pop(), R = innerWidth;
    if (document.documentElement.scrollWidth > R + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of (m ?? document).querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right > R + 1) bad.push('lòi: ' + (e.innerText || e.getAttribute('aria-label') || e.tagName).slice(0, 30)); }
    for (const e of (m ?? document).querySelectorAll('button')) if (e.scrollWidth > e.clientWidth + 2) bad.push('tràn: ' + e.innerText.slice(0, 30));
    return [...new Set(bad)].slice(0, 5);
  });
  let s = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); await esc();
    s = 'Nhà cung cấp › Trả hàng';
    await pg.evaluate((sid) => { location.hash = '#/mua-hang?tab=debt'; setTimeout(() => { location.hash = '#/mua-hang?ncc=' + sid; }, 50); }, sid); await w(1500); await esc();
    const tnb = pg.getByTestId('sup-tn').first();
    if (!(await tnb.isVisible().catch(() => false))) await pg.evaluate((sid) => { location.hash = '#/mua-hang?tn=' + sid; }, sid); else await tnb.click();
    await pg.waitForSelector('#rf-q'); await w(500);
    ok((await pg.locator('#rf-s').inputValue()).includes('NCC Mười Lăm ' + W), `${W}: hộp Trả NCC chọn sẵn NCC (${await pg.locator('#rf-s').inputValue()})`);
    s = 'thêm hàng chưa có phiếu nhập';
    await pg.fill('#rf-q', N); await w(400);
    ok(await pg.getByTestId('rf-hits').locator('[data-testid=rf-nb]').count() > 0, `${W}: gợi ý có nhãn "chưa có phiếu nhập"`);
    await pg.press('#rf-q', 'Enter'); await w(300);
    await pg.fill('#rf-n-0', '2'); await kb.press('Tab'); await w(1200);
    const row = pg.locator('[data-rf="0"]');
    ok(/chưa có phiếu nhập/.test(await row.innerText()) && await pg.locator('#rf-np-0').inputValue().then((v) => v.replace(/\D/g, '')) === '50000', `${W}: dòng có nhãn, giá mặc định = giá vốn 50.000 (${await pg.locator('#rf-np-0').inputValue()})`);
    ok(/100\.000/.test(await pg.getByTestId('rf-val').innerText()), `${W}: tạm tính 100.000 (${(await pg.getByTestId('rf-val').innerText()).replace(/\s+/g, ' ')})`);
    await pg.fill('#rf-np-0', '55000'); await kb.press('Tab'); await w(1200);
    ok(/110\.000/.test(await pg.getByTestId('rf-val').innerText()), `${W}: sửa giá 55.000 → tạm tính 110.000`);
    ok(!(await lay()).length, `${W}: hộp Trả NCC không tràn ${(await lay()).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mh15-box-${W}.png` }).catch(() => {});
    s = 'đổi NCC hỏi lại';
    await pg.click('#rf-s'); await kb.type('NCC Phụ MH15 ' + W); await w(300); await kb.press('ArrowDown'); await kb.press('ArrowUp'); await kb.press('Enter'); await w(300);
    ok(await pg.getByTestId('rf-ask').isVisible() && await pg.locator('[data-rf]').count() === 1, `${W}: đổi NCC khi có món → hỏi, chưa xoá món`);
    await pg.getByTestId('rf-ask').getByRole('button', { name: 'Ở lại NCC cũ' }).click(); await w(300);
    ok((await pg.locator('#rf-s').inputValue()).includes('NCC Mười Lăm') && await pg.locator('[data-rf]').count() === 1, `${W}: Ở lại NCC cũ → giữ NCC + món`);
    void s2;
    s = 'Trả ngay';
    const d0 = await debt();
    await pg.click('#rf-now'); await w(1500);
    const t = (await call('GET', 'purchase')).tn.find((x) => x.sid === sid);
    ok(t?.st === 'xong' && t.val === 110000 && t.lines[0]?.src === 'chưa có phiếu nhập' && await debt() === d0 - 110000, `${W}: Trả ngay ${t?.no}: 110.000 trừ nợ, dòng "chưa có phiếu nhập"`);
    ok((await call('GET', 'catalog')).products.find((p) => p.id === A).stock === 8, `${W}: tồn 10 → 8`);
    s = 'phiếu nhập › Trả hàng NCC';
    await esc(); await pg.locator('[role=tab]', { hasText: ph ? 'Phiếu' : 'Phiếu nhập' }).first().click(); await w(500);
    await pg.locator('input[aria-label="Tìm"]').first().fill('NCC Mười Lăm ' + W); await w(600);
    await pg.locator('[aria-label="Danh sách"] button').first().click(); await w(600);
    await pg.getByTestId('pn-more').click(); await w(250); await pg.getByTestId('pn-ret').click(); await w(800);
    ok(await pg.locator('[data-rf]').count() === 1 && await pg.locator('#rf-n-0').inputValue() === '0' && (await pg.locator('#rf-s').inputValue()).includes('NCC Mười Lăm'), `${W}: menu phiếu nhập → hộp Trả NCC chung, điền sẵn món (SL 0)`);
    ok(!(await lay()).length, `${W}: hộp mở từ phiếu nhập không tràn ${(await lay()).join(' | ')}`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mh15-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `MH15: ${fail} FAIL` : 'MH15: tất cả PASS');
process.exit(fail ? 1 : 0);
