/* HĐ-LS trên MÁY CHỦ THẬT ("DUYỆT MÔ TẢ" 2026-11-29), 1280 / 390 / 320. Tên, số là ví dụ.
   Quét tem gói khách lấy → hộp Khách lấy hàng: nút "In HĐ" (ghi "Còn thu khi lấy", không "Thu hộ (COD)") · ô "In HĐ khi giao" → ĐÃ GIAO KHÁCH in HĐ
   ghi "Đã thu khi lấy · Tiền mặt", máy nhớ ô · Giao nhận › phiếu đã giao: "In HĐ" · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const keo = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, tag = `${W}-${T}`;
  const A = await call('POST', 'sales/customers', { name: `Cô Sáu HĐ ${tag}`, type: 'than', group: 'Lẻ', member: false, phone: '08' + String(T).padStart(5, '0') + String(W).slice(-3), limit: 0, debt: 0, points: 0, notes: [], billOpts: {} });
  const b = await call('POST', 'sales/invoices', { uid: 'lshd-' + tag, cid: A.id, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: keo.saleUnit, qty: 1, total: keo.base }], need: keo.base, pay: { cash: 0, cod: keo.base }, discount: { type: 'vnd', val: 0 }, lay: { k: 1 } });
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t), sent = [];
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  pg.on('request', (r) => { if (r.method() === 'POST' && /\/print\/jobs$/.test(r.url())) try { sent.push(JSON.parse(r.postData() || '{}')); } catch { /* */ } });
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-modal] button, [data-modal] label')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }));
  const hd = () => sent.filter((x) => x.ref === b.no).at(-1)?.html ?? '';
  const money = keo.base.toLocaleString('vi-VN');
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    s = 'quét tem';
    await pg.locator('#q').click(); await pg.fill('#q', 'pg' + String(+b.ship.slice(2))); await w(600); await kb.press('Enter'); await pg.waitForSelector('[data-testid=ly]', { timeout: 8000 }); await w(500);
    ok(!(await pg.getByTestId('ly-hd').isChecked()), `${W}: ô "In HĐ khi giao" mặc định tắt`);
    ok(!(await lay()), `${W}: hộp Khách lấy hàng không tràn (thêm nút In HĐ)`);
    s = 'In HĐ trước khi giao';
    await pg.getByTestId('ly-hdp').click(); await w(1500);
    let h = hd();
    ok(/HOÁ ĐƠN BÁN HÀNG/.test(h) && h.includes('Còn thu khi lấy') && h.includes(money) && !h.includes('Thu hộ (COD)'), `${W}: In HĐ trước khi giao → "Còn thu khi lấy ${money}"`);
    s = 'giao + in HĐ';
    await pg.getByTestId('ly-hd').check(); await pg.fill('#ly-nhan', 'Cô Sáu'); await pg.getByTestId('ly-ok').click(); await w(2500);
    h = hd();
    ok(/Đã thu khi lấy · Tiền mặt/.test(h) && /BẢN IN LẠI/.test(h) && sent.filter((x) => x.ref === b.no).length === 2, `${W}: ĐÃ GIAO KHÁCH + ô bật → in HĐ "Đã thu khi lấy · Tiền mặt" (bản in lại)`);
    ok(await pg.evaluate(() => localStorage.getItem('spos.ly.hd')) === '1', `${W}: máy nhớ ô "In HĐ khi giao"`);
    s = 'Giao nhận › In HĐ';
    await pg.goto(BASE + '#/giao-nhan?pg=' + b.ship); await w(1500);
    if (!(await pg.locator('#pg-hdp').count())) { await pg.locator('select').filter({ hasText: 'Hôm nay' }).first().selectOption({ index: 0 }).catch(() => {}); }
    await pg.locator('#pg-hdp').click(); await w(1500);
    ok(/Đã thu khi lấy · Tiền mặt/.test(hd()) && sent.filter((x) => x.ref === b.no).length === 3, `${W}: Giao nhận phiếu đã giao → In HĐ`);
    ok(!(await lay()), `${W}: phiếu Giao nhận không tràn`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.slice(0, 300).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
