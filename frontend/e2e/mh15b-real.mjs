/* MH-15 đợt 2 trên MÁY CHỦ THẬT (DUYỆT WIREFRAME mh-15b.html W1–W6, "ok" 2026-12-14), 1280 / 390 / 320:
   hộp Trả NCC chọn "NCC đổi" → Giao ngay (trừ kho, dừng Đang ở NCC) · chi tiết: nhãn, bước "Nhận hàng đổi về (a/b)" · nhận 2 / 3 (chờ tiếp) → lịch sử ·
   nhận nốt bằng Enter → Hoàn tất · lọc Đổi · "NCC sửa": nhận 0, phần còn lại trừ nợ + phí sửa ghi nợ → Hoàn tất · Đang ở NCC (máy chủ). Hàng, NCC là ví dụ. */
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
  const ph = W < 500, A = 'mb' + W + T, N = 'Bơm MH15b ' + W + ' ' + T;
  const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC Đổi Sửa ' + W + ' ' + T, phone: '0284' + String(W * 100000 + T).slice(-6), term: 30 })).id;
  await call('POST', 'catalog/products', P({ id: A, code: 'MB' + W + T, name: N, base: 90000, costFix: 50000 }));
  await call('POST', 'inventory/adjust', { why: 'e2e mh15b', lines: [{ pid: A, v: 10 }] });
  const stock = async () => (await call('GET', 'catalog')).products.find((p) => p.id === A).stock;
  const tn = async (k) => (await call('GET', 'purchase')).tn.filter((x) => x.sid === sid && x.kind === k).pop();
  const debt = async () => (await call('GET', 'purchase')).debt?.[sid] ?? 0;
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
  const box = async (k) => {
    await pg.evaluate((sid) => { location.hash = '#/mua-hang?tn=' + sid; }, sid); await pg.waitForSelector('#rf-q'); await w(500);
    await pg.click('#rf-k-' + k); await w(200);
    await pg.fill('#rf-q', N); await w(400); await pg.press('#rf-q', 'Enter'); await w(300);
  };
  const open = async (no) => { await esc(); await pg.evaluate((no) => { location.hash = '#/mua-hang?no=' + no; }, no); await pg.waitForSelector('[data-testid=tn-detail]'); await w(600); };
  let s = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); await esc();
    s = 'W1 NCC đổi · Giao ngay';
    await box('doi');
    ok(await pg.locator('#rf-k-doi').getAttribute('aria-checked') === 'true' && /Gửi hàng cho NCC đổi/.test(await pg.locator('[data-modal]').last().innerText()), `${W}: chọn NCC đổi → tiêu đề "Gửi hàng cho NCC đổi"`);
    await pg.fill('#rf-n-0', '3'); await kb.press('Tab'); await w(1200);
    ok(/Giá trị hàng gửi/.test(await pg.getByTestId('rf-val').innerText()) && /GIAO NGAY/.test(await pg.locator('#rf-now').innerText()), `${W}: nhãn "Giá trị hàng gửi" + nút GIAO NGAY`);
    ok(!(await lay()).length, `${W}: hộp đổi không tràn ${(await lay()).join(' | ')}`);
    await pg.click('#rf-now'); await w(1500);
    let t = await tn('doi');
    ok(t?.st === 'giao' && await stock() === 7, `${W}: Giao ngay ${t?.no}: dừng Đang ở NCC, tồn 10 → 7`);
    ok((await call('GET', 'purchase/tns?away=1')).some((x) => x.no === t.no && x.left === 3), `${W}: Việc cần làm › Đang ở NCC có ${t.no} (3 chưa về)`);
    s = 'W2 chi tiết';
    await open(t.no);
    ok(await pg.getByTestId('tn-kind').isVisible() && /Nhận hàng đổi về \(0\/1\)/.test(await pg.getByTestId('tn-steps').innerText()), `${W}: chi tiết có nhãn NCC đổi + bước "Nhận hàng đổi về (0/1)"`);
    s = 'W3 nhận 2 / 3';
    await pg.getByTestId('tn-ve').click(); await pg.waitForSelector('#tv-0'); await w(300);
    ok(await pg.locator('#tv-0').inputValue() === '3', `${W}: mặc định nhận đủ phần còn ở NCC (3)`);
    await pg.fill('#tv-0', '2'); await kb.press('Tab'); await w(300);
    ok(await pg.getByTestId('tv-rest').isVisible() && await pg.locator('#tv-r-cho').getAttribute('aria-checked') === 'true', `${W}: còn 1 → hiện "Phần NCC chưa đổi", mặc định Chờ nhận tiếp`);
    ok(!(await lay()).length, `${W}: hộp nhận về không tràn ${(await lay()).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mh15b-ve-${W}.png` }).catch(() => {});
    await pg.click('#tv-ok'); await w(1500);
    t = await tn('doi');
    ok(t.st === 'giao' && t.lines[0].back === 2 && await stock() === 9, `${W}: nhận 2 → cộng kho (9), phiếu vẫn Đang ở NCC`);
    ok(/nhận về 2/.test(await pg.getByTestId('tn-ves').innerText().catch(() => '')), `${W}: chi tiết có lịch sử nhận`);
    s = 'nhận nốt bằng Enter';
    await pg.getByTestId('tn-ve').click(); await pg.waitForSelector('#tv-0'); await w(300);
    await pg.focus('#tv-0'); await kb.press('Enter'); await w(1500);
    t = await tn('doi');
    ok(t.st === 'xong' && t.how === 'none' && await stock() === 10, `${W}: Enter nhận nốt 1 → Hoàn tất, không tính tiền, tồn 10`);
    s = 'lọc Đổi';
    await esc(); if (ph) { await pg.click('#b-lo'); await w(400); }
    await pg.locator(`[data-testid=tn-kf] [data-kf=doi]`).first().click(); await w(400); if (ph) await esc();
    ok(await pg.locator('[data-testid=tn-kt]').count() > 0 && !(await pg.locator('[aria-label="Danh sách"]').first().innerText()).includes('NCC sửa'), `${W}: lọc Đổi chỉ còn phiếu NCC đổi`);
    if (ph) { await pg.click('#b-lo'); await w(400); }
    await pg.locator(`[data-testid=tn-kf] [data-kf=all]`).first().click(); await w(200); await esc();
    s = 'NCC sửa';
    await box('sua'); await pg.fill('#rf-n-0', '2'); await kb.press('Tab'); await w(1000); await pg.click('#rf-now'); await w(1500);
    t = await tn('sua');
    ok(t?.st === 'giao' && await stock() === 8, `${W}: NCC sửa ${t?.no} giao ngay, tồn 8`);
    await open(t.no); await pg.getByTestId('tn-ve').click(); await pg.waitForSelector('#tv-0'); await w(300);
    await pg.fill('#tv-0', '0'); await kb.press('Tab'); await w(200);
    await pg.click('#tv-r-debt'); await pg.fill('#tv-fee', '30000'); await kb.press('Tab'); await w(300);
    ok(await pg.locator('#tv-f-debt').getAttribute('aria-checked') === 'true' && /Phí sửa 30\.000đ cộng vào nợ NCC/.test(await pg.getByTestId('tv-sum').innerText()), `${W}: phí sửa 30.000 · mặc định ghi nợ NCC`);
    ok(!(await lay()).length, `${W}: hộp nhận sửa không tràn ${(await lay()).join(' | ')}`);
    const d0 = await debt();
    await pg.click('#tv-ok'); await w(1500);
    t = await tn('sua');
    ok(t.st === 'xong' && t.how === 'debt' && t.val === 100000 && t.fee === 30000 && await debt() === d0 - 100000 + 30000 && await stock() === 8,
      `${W}: không sửa được → trừ nợ 100.000, phí sửa +30.000 (nợ ${d0} → ${await debt()}), tồn 8`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mh15b-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `MH15b: ${fail} FAIL` : 'MH15b: tất cả PASS');
process.exit(fail ? 1 : 0);
