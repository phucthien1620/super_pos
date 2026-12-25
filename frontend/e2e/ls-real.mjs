/* LS-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-23, wireframe ls-1.html), 1280 / 390 / 320. Tên, số là ví dụ.
   Thanh toán › Khách lấy sau (số kiện, để ở, phần chưa trả "Thu khi khách lấy") → HĐ + phiếu PG kiểu lay · quét tem (gõ "pg123") ở ô tìm →
   hộp Khách lấy hàng (SĐT đầy đủ, còn thu, gói khác của khách → Giao chung) → ĐÃ GIAO KHÁCH: máy chủ thu + phiếu Xong, ghi người nhận ·
   quét lại tem đã giao → báo, không giao · khách lẻ phải có tên hoặc SĐT · Giao nhận lọc Chờ khách lấy (1280) · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const keo = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
const ships = async () => (await call('GET', 'sales/ships?days=1')).ships;
const br = await chromium.launch(), errs = [];
for (const W of (process.env.LS_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, tag = `${W}-${T}`, phone = '09' + String(T).padStart(5, '0') + String(W).padStart(4, '0').slice(-3);
  const A = await call('POST', 'sales/customers', { name: `Anh Ba LS ${tag}`, type: 'than', group: 'Lẻ', member: false, phone, limit: 0, debt: 0, points: 0, notes: [], billOpts: {} });
  const b2 = await call('POST', 'sales/invoices', { uid: 'ls2-' + tag, cid: A.id, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: keo.saleUnit, qty: 1, total: keo.base }], need: keo.base, pay: { cash: keo.base }, discount: { type: 'vnd', val: 0 }, lay: { k: 1 } });
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard;
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (x) => x.accept());
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay = () => pg.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll('[data-modal] *')) { const b = e.getBoundingClientRect(); if (b.width && b.right > innerWidth + 1 && !e.closest('.overflow-x-auto,.overflow-auto')) bad.push(e.tagName + '.' + String(e.className).slice(0, 30)); }
    return [...new Set(bad)].slice(0, 5);
  });
  const tx = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
  const add = async (q) => { await pg.locator('#q').click(); await pg.fill('#q', q); await w(700); await kb.press('Enter'); await w(900); };
  const shot = (n) => process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/ls-${n}-${W}.png`, fullPage: true }).catch(() => {}) : null;
  let st = '';
  try {
    st = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();

    st = 'khách lẻ phải có tên / SĐT';
    await add('keo'); await esc();
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300);
    await pg.getByTestId('ls-on').click(); await pg.waitForSelector('#lt-go'); await w(300); /* PSD-1 W2: hộp chung Lấy sau / Giao sau */
    await pg.click('#lt-go'); await w(300);
    ok(/nhận dạng hoặc SĐT/.test(await pg.getByTestId('lt-err').innerText().catch(() => '')), `${W}: khách lẻ bỏ trống cả nhận dạng lẫn SĐT → nhắc, chưa cho tiếp`);
    /* LS-2: gõ toàn số vào ô nhận dạng → chuyển sang ô SĐT */
    const PH2 = '0901' + String(T).padStart(6, '0');
    await pg.fill('#lt-wnm', PH2); await kb.press('Tab'); await w(200);
    ok(await pg.inputValue('#lt-wph') === PH2 && await pg.inputValue('#lt-wnm') === '', `${W}: gõ SĐT vào ô nhận dạng → tự chuyển sang ô SĐT`);
    await pg.fill('#lt-wph', ''); await pg.fill('#lt-wnm', 'Anh áo xanh ' + W);
    await pg.click('#lt-m-ship'); await pg.click('#lt-go'); await w(300);
    ok(/cần SĐT/.test(await pg.getByTestId('lt-err').innerText().catch(() => '')), `${W}: giao tận nơi không SĐT → báo cần SĐT`);
    await pg.click('#lt-m-pickup'); await pg.click('#lt-go'); await w(500);
    ok(await pg.getByTestId('ls-on').getAttribute('aria-checked') === 'true' && !(await pg.getByTestId('ls-need').count()), `${W}: chỉ ghi nhận dạng, không SĐT → Thanh toán bật Khách lấy sau, hết nhắc`);
    ok((await pg.inputValue('#ls-wnm')).startsWith('Anh áo xanh'), `${W}: ô nhận dạng trong Thanh toán giữ "Anh áo xanh"`);
    let L0 = await lay(); ok(!L0.length, `${W}: Thanh toán (nhận dạng) không tràn ${L0.join(' | ')}`); await shot('ls2');
    await esc(); await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w(300);
    for (let i = 0; i < 3 && await pg.locator('[data-testid=line]').count(); i++) { await pg.locator('[aria-label^="Xoá bill"]').first().click().catch(() => {}); await w(300); await esc(); }

    st = 'bán · khách lấy sau';
    await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(A.name); await w(500); await pg.locator('[data-testid=cust-list] button', { hasText: A.name }).click(); await w(500);
    await add('keo'); await esc(); await add('keo'); await esc();
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300);
    await pg.getByTestId('ls-on').click(); await pg.waitForSelector('#lt-go'); await pg.click('#lt-go'); await w(400);
    await pg.fill('#ls-k', '3'); await kb.press('Tab'); await pg.fill('#ls-slot', 'kệ A2 ' + tag);
    await pg.locator('[data-pm=debt]').click(); await w(300);
    ok((await tx('[data-pm=debt]')).includes('Thu khi khách lấy') && (await tx('[data-testid=pay-cod]')).includes('khi khách đến lấy'), `${W}: hình thức "Thu khi khách lấy", không ghi nợ khách`);
    ok(await pg.locator('#ls-amt').isChecked(), `${W}: "Số tiền chưa TT trên tem" mặc định bật`);
    let L = await lay(); ok(!L.length, `${W}: hộp Thanh toán không tràn ${L.join(' | ')}`); await shot('pay');
    await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-saved]', { timeout: 15000 }); await w(800); await esc();
    const s1 = (await ships()).find((x) => x.cid === A.id && x.how === 'lay' && x.cod > 0);
    ok(s1 && s1.kien === 3 && s1.slot === 'kệ A2 ' + tag && s1.st === 'cho' && s1.cod > 0 && s1.cod % keo.base === 0, `${W}: máy chủ: phiếu ${s1?.no} kiểu khách lấy · 3 kiện · để ở · còn thu ${s1?.cod}`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w(300);

    st = 'quét tem';
    await add('pg' + String(+s1.no.slice(2))); await pg.waitForSelector('[data-testid=ly]', { timeout: 8000 }); await w(500);
    ok((await tx('[data-testid=ly-who]')).includes(phone) && (await tx('[data-testid=ly-left]')).includes(s1.cod.toLocaleString('vi-VN')), `${W}: hộp Khách lấy hàng: SĐT đầy đủ, còn thu ${s1.cod}`);
    ok((await tx('[data-testid=ly-more]')).includes(b2.ship), `${W}: báo gói khác của khách (${b2.ship}) · Giao chung`);
    await pg.getByTestId('ly-more').locator('input').first().check(); await w(200);
    await pg.fill('#ly-nhan', 'Hùng (con) ' + tag);
    L = await lay(); ok(!L.length, `${W}: hộp Khách lấy hàng không tràn ${L.join(' | ')}`); await shot('lay');
    await pg.getByTestId('ly-ok').click(); await w(1800);
    const all = await ships(), x1 = all.find((x) => x.no === s1.no), x2 = all.find((x) => x.no === b2.ship);
    ok(x1?.st === 'tl' && x1.nhan === 'Hùng (con) ' + tag && x2?.st === 'tl' && !(await pg.locator('[data-testid=ly]').count()), `${W}: ĐÃ GIAO KHÁCH → 2 phiếu Xong, ghi người nhận`);
    st = 'quét lại tem đã giao';
    await add(s1.no); await w(800);
    ok(/đã giao .*không giao lần nữa/.test(await pg.locator('body').innerText()) && !(await pg.locator('[data-testid=ly]').count()), `${W}: quét lại tem đã giao → báo, không mở hộp giao`);

    if (W === 1280) {
      st = 'Giao nhận';
      const b3 = await call('POST', 'sales/invoices', { uid: 'ls3-' + tag, cid: A.id, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: keo.saleUnit, qty: 1, total: keo.base }], need: keo.base, pay: { cash: 0, cod: keo.base }, discount: { type: 'vnd', val: 0 }, lay: { k: 2, slot: 'kệ B' } });
      await pg.goto(BASE + '#/giao-nhan'); await pg.waitForSelector('#gn-q'); await w(600); if (!(await pg.locator('#gn-lay').isVisible())) { await pg.click('#gn-flt'); await w(300); } /* GN-8: điện thoại lọc nằm trong nút Lọc */
      await pg.click('#gn-lay'); await w(400);
      ok(await pg.locator(`[data-pg="${b3.ship}"] [data-testid=f-lay]`).count() === 1 && !(await pg.locator('[data-pg] :text("Gửi xe")').count()), `${W}: Giao nhận lọc Chờ khách lấy · thẻ ghi "Khách lấy · 2 kiện · kệ B"`);
      await pg.locator(`[data-pg="${b3.ship}"]`).click(); await w(500);
      ok(!(await pg.locator('#pg-start').count()) && await pg.locator('#pg-tem').count() === 1 && (await tx('#pg-tl')).includes('Giao tại quầy'), `${W}: phiếu khách lấy: không "Bắt đầu giao", có In lại tem, Giao tại quầy`);
    }
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); await shot('err'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `LS: ${fail} FAIL` : 'LS: tất cả PASS');
process.exit(fail ? 1 : 0);
