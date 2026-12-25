/* Chống ghi đè ("đồng ý" 2026-12-06) trên MÁY CHỦ THẬT · 1280 / 390 / 320. Tên / giá là ví dụ.
   Máy này mở hồ sơ hàng → "máy khác" (lệnh API) nhập phiếu (vốn mới) + đổi giá → máy này chỉ sửa Kệ rồi Lưu: giá + vốn máy khác còn, Kệ máy này còn, quầy thấy giá mới.
   Trùng ô: cả hai cùng đổi Giá lẻ → giữ bản máy khác, máy này báo "Lưu ý: máy khác vừa sửa …" (cảnh báo, không tràn). Không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, br = await chromium.launch(), errs = [];
const get = async (id) => (await call('GET', 'catalog/products?ids=' + id))[0];
const price = async (id, v) => call('PUT', 'catalog/products/' + id, { ...(await get(id)), base: v });
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const A = `cg${W}${T}`, NM = `Bec CGD ${W} ${T}`;
  await call('POST', 'catalog/products', { id: A, code: A.toUpperCase(), name: NM, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 40000, floor: 0, costMode: 'cd', costFix: 30000, shelf: 'A1', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
  await call('POST', 'inventory/adjust', { why: 'e2e CGD', lines: [{ pid: A, vid: '', v: 5 }] });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const open = async () => { await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, A); await pg.waitForSelector('[data-card="2"]'); await w(800); };
  const card = async (n) => { if (!(await pg.locator(`[data-card="${n}"] [data-testid=card-${n}]`).getAttribute('aria-expanded').then((x) => x === 'true').catch(() => true))) { await pg.getByTestId('card-' + n).click(); await w(300); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();

    s = 'sửa ô khác';
    await open();
    const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC CGD ' + W + T, phone: '0283' + String(W * 7 + T).padStart(6, '0').slice(-6), term: 30 })).id;
    await call('POST', 'purchase/receipts', { uid: `cgd-${W}-${T}`, sid, lines: [{ pid: A, vid: null, unit: 'cái', qty: 10, price: 32000, dT: '%', dV: 0, upd: true }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
    await price(A, 55000);
    const c1 = (await get(A)).costFix;
    await w(4500); /* máy này nhận bản mới trong lúc hồ sơ đang mở */
    await card(4); await pg.fill('#e-shelf', 'K9'); await kb.press('Control+Enter'); await w(2500);
    const p1 = await get(A);
    ok(p1.base === 55000 && p1.costFix === c1 && p1.shelf === 'K9', `${W}: máy khác đổi giá 55.000 + vốn ${c1} (phiếu nhập), máy này sửa Kệ → máy chủ: giá ${p1.base}, vốn ${p1.costFix}, kệ ${p1.shelf} (trước: bản nháp giá 40.000 / vốn 30.000 đè)`);
    await esc(); await pg.evaluate(() => { location.hash = '#/'; }); await w(800);
    await pg.fill('#q', NM); await w(800);
    const ct = await pg.locator(`[data-pid="${A}"]`).first().innerText().then((x) => x.replace(/\s+/g, ' ')).catch(() => '');
    ok(/55\.000/.test(ct), `${W}: quầy thấy giá mới "${ct.slice(0, 50)}"`);
    await pg.fill('#q', '');

    s = 'trùng ô';
    await open();
    await price(A, 60000);
    await card(2); await pg.fill('#e-base', '61000'); await kb.press('Tab'); await w(200); await kb.press('Control+Enter');
    const tt = await pg.waitForSelector('[data-testid=toast]:has-text("máy khác vừa sửa")', { timeout: 8000 }).then((e) => e.innerText()).catch(() => '');
    ok(/Lưu ý: máy khác vừa sửa .*Giá lẻ thành 60\.000/.test(tt), `${W}: báo "${tt.replace(/\s+/g, ' ').slice(0, 110)}"`);
    ok(await pg.locator('[data-testid=toast]').getAttribute('data-kind').catch(() => '') === 'warn', `${W}: thông báo dạng cảnh báo (6 giây)`);
    const bb = await pg.locator('[data-testid=toast]').boundingBox().catch(() => null);
    ok(!!bb && bb.x >= 0 && bb.x + bb.width <= W + 1 && !(await lay()), `${W}: thông báo không tràn`);
    ok((await get(A)).base === 60000, `${W}: máy chủ giữ giá máy khác 60.000`);
    await esc();
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'CGD: tất cả đạt');
process.exit(fail ? 1 : 0);
