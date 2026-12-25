/* GMH-1 + BGL-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-23, wireframe gmh-1.html), 1280 / 390 / 320. Tên, số là ví dụ.
   Báo giá ĐT (không khách) → ô hàng "Có báo giá ĐT" (không giá) → thêm bằng ô tìm + Enter → hộp hỏi khách trước → Đúng khách này: dòng giỏ "giá theo BG ĐT"
   · chọn khách A sau khi đã thêm keo → tự lấy giá BG của A + dải "A có báo giá" · thanh toán: 2 báo giá ghi chốt · hộp "Báo giá ĐT": số trùng khách → gợi ý gắn,
   lưu không gắn → BG ĐT 3 số cuối · trang Báo giá: Khách gọi ĐT, Huỷ · giá cũ: nhãn "cho X", bảng hỗ trợ giá lọc Mua cho · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, vn = (n) => n.toLocaleString('vi-VN');
const cat = (await call('GET', 'catalog')).products;
const keo = cat.find((p) => p.id === 'keo');
const p2 = cat.find((p) => p.id !== 'keo' && !p.variants && !p.svc && !p.cb && p.base > 2000 && p.saleUnit === p.units?.[0]?.n && p.stock >= 5 && p.st !== 'tam');
const doc = async (no) => (await call('GET', 'docs')).find((d) => d.no === no);
const br = await chromium.launch(), errs = [];
for (const W of (process.env.BG_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, tag = `${W}-${T}`;
  const mk = (n, o = {}) => call('POST', 'sales/customers', { name: `${n} ${tag}`, type: 'than', group: 'Lẻ', member: false, phone: '07' + String(T).padStart(5, '0') + (globalThis.sdtN = (globalThis.sdtN || 500) + 1), limit: 90000000, ...o });
  const A = await mk('Chị A BGL'), X = await mk('Cty X BGL'), Y = await mk('Anh Y BGL');
  const qa = (await call('POST', 'docs', { kind: 'quote', cid: A.id, lines: [{ pid: 'keo', vid: null, unit: keo.saleUnit, qty: 3, price: keo.base - 500 }], days: 3 })).doc;
  const qt = (await call('POST', 'docs', { kind: 'quote', tel: { ph: '0909 000 123', note: `hẻm 5 · ${tag}` }, days: 1, lines: [{ pid: p2.id, vid: null, unit: p2.saleUnit, qty: 4, price: p2.base - 300 }] })).doc;
  /* giá cũ: Y chỉ từng mua hộ cho X */
  const hp = Math.floor((keo.base - 200) / 1000) * 1000; /* tự bớt lẻ dưới 1.000đ */
  await call('POST', 'sales/invoices', { uid: `bgl-${tag}`, cid: X.id, buyer: Y.id, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: keo.saleUnit, qty: 1, total: hp }], need: hp,
    pay: { cash: hp }, discount: { type: 'vnd', val: 0 } });
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard;
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (x) => x.accept());
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const cart = async () => { if (W < 1024 && !(await pg.locator('#c-name').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); } };
  const lay = () => pg.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll('[data-modal] *, [data-testid=c-bq] *, [data-testid=ln-r3] *')) { const b = e.getBoundingClientRect(); if (b.width && b.right > innerWidth + 1 && !e.closest('.overflow-x-auto, .overflow-auto')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
    return [...new Set(bad)].slice(0, 5);
  });
  const tx = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
  const add = async (q) => { await pg.locator('#q').click(); await pg.fill('#q', q); await w(600); await kb.press('Enter'); await w(900); };
  const pick = async (c) => { await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(c.name); await w(400); await pg.locator('[data-testid=cust-list] button', { hasText: c.name }).click(); await w(400); if (await pg.locator('#cm-ok').count()) { await pg.click('#cm-ok'); await w(300); } };
  let st = '';
  try {
    st = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    st = 'nhãn ô hàng';
    await pg.locator('#q').click(); await pg.fill('#q', p2.name); await w(800);
    const tg = pg.locator(`[data-pid="${p2.id}"] [data-testid=t-bq]`).first();
    ok(await tg.count() === 1 && await tg.getAttribute('data-bq') === 'tel' && (await tg.textContent()) === 'Có báo giá ĐT', `${W}: ô ${p2.name} có nhãn "Có báo giá ĐT" (không ghi giá)`);
    st = 'thêm món có BG ĐT';
    await kb.press('Enter'); await pg.waitForSelector('[data-testid=bq-hint]', { timeout: 5000 }); await w(300);
    const mo = await tx('[data-modal]');
    ok(mo.includes('Hỏi khách trước') && mo.includes('…123') && mo.includes(`hẻm 5 · ${tag}`) && mo.includes(vn(p2.base - 300)), `${W}: hộp hỏi khách trước · số …123 · ghi chú · giá báo`);
    if (W !== 1280) ok(/Số …123 đã xin báo giá [2-9]\d* lần · mua \d+/.test(await tx('[data-modal] [data-testid=bq-tn]')), `${W}: BGL-2 hộp hỏi ghi "${await tx('[data-modal] [data-testid=bq-tn]')}"`);
    let L = await lay(); ok(!L.length, `${W}: hộp xác nhận không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bgl-ask-${W}.png`, fullPage: true }).catch(() => {});
    await pg.locator('[data-modal] [data-testid=bq-opt]', { hasText: `hẻm 5 · ${tag}` }).locator('input').check(); await pg.getByTestId('bq-ok').click(); await w(800);
    ok((await tx('[data-testid=ln-bq]')).includes(`giá theo BG ĐT`) && (await pg.locator('[data-testid=ln-tot]').first().inputValue()).includes(vn(p2.base - 300)), `${W}: dòng giỏ "giá theo BG ĐT", tiền = giá báo ${vn(p2.base - 300)}`);
    st = 'bỏ qua rồi mở lại báo giá ĐT';
    await cart(); await pg.getByTestId('bq-drop').first().click(); await w(500);
    ok(/Có báo giá · đang giá thường/.test(await tx('[data-testid=ln-bqx]')), `${W}: Bỏ giá báo → nhãn "Có báo giá · đang giá thường" còn bấm được`);
    for (let n = 1; n <= 2; n++) {
      await pg.getByTestId('ln-bqx').first().click(); await pg.waitForSelector('[data-testid=bq-hint]', { timeout: 5000 }); await w(300);
      ok(true, `${W}: bấm nhãn lần ${n} → mở lại hộp báo giá ĐT`);
      await pg.getByTestId('bq-no').click(); await w(500);
      ok(/Có báo giá · đang giá thường/.test(await tx('[data-testid=ln-bqx]')), `${W}: "Không phải · giá thường" lần ${n} → nhãn vẫn còn`);
    }
    await pg.getByTestId('ln-bqx').first().click(); await pg.waitForSelector('[data-testid=bq-hint]', { timeout: 5000 }); await w(300);
    await pg.locator('[data-modal] [data-testid=bq-opt]', { hasText: `hẻm 5 · ${tag}` }).locator('input').check(); await pg.getByTestId('bq-ok').click(); await w(800);
    ok((await tx('[data-testid=ln-bq]')).includes('giá theo BG ĐT') && !(await pg.getByTestId('ln-bqx').count()), `${W}: mở lại → Đúng khách này: lấy lại giá BG ĐT`);
    if (W < 1024) { await pg.evaluate(() => document.querySelector('.fixed.inset-0.z-30')?.click()); await w(400); } /* điện thoại: đóng giỏ về lưới hàng */
    st = 'chọn khách sau khi thêm keo';
    await add('keo'); await esc();
    ok(await pg.locator('[data-testid=ln-bq]').count() === 1, `${W}: khách lẻ: keo không lấy giá BG có tên của khách khác`);
    await pick(A); await cart(); await w(800);
    const lb = await pg.locator('[data-testid=ln-bq]').allTextContents();
    ok(lb.some((x) => x.includes(`giá theo ${qa.no}`)), `${W}: chọn ${A.name} → keo tự lấy giá ${qa.no}`);
    ok((await tx('[data-testid=c-bq]')).includes(qa.no), `${W}: dải "${A.name.split(' ')[0]} có báo giá ${qa.no}" trong giỏ`);
    L = await lay(); ok(!L.length, `${W}: giỏ không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bgl-cart-${W}.png`, fullPage: true }).catch(() => {});
    st = 'BGL-2 tự điền số khách có tên';
    await pg.getByTestId('b-more').click(); await pg.getByTestId('b-tel').click(); await pg.waitForSelector('#tel-ph'); await w(300);
    ok((await pg.inputValue('#tel-ph')).replace(/\D/g, '') === A.phone.replace(/\D/g, '') && (await tx('[data-testid=tel-src]')).includes('khách') && await pg.getByTestId('tel-link').getAttribute('aria-pressed') === 'true',
      `${W}: hộp Báo giá ĐT tự điền SĐT ${A.name} + gắn sẵn khách`);
    await pg.locator('[data-modal] button', { hasText: /^Huỷ$/ }).click(); await w(300); await cart();
    st = 'thanh toán';
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-go]'); await pg.getByTestId('rcp-go').click(); await w(1800); await esc();
    const [da, dt] = [await doc(qa.no), await doc(qt.no)];
    ok(da.status.startsWith('Chốt') && dt.status.startsWith('Chốt') && !!da.bill && da.bill === dt.bill, `${W}: thanh toán → ${qa.no} ${da.status}, ${qt.no} ${dt.status} · ${da.bill}`);
    await pg.fill('#q', p2.name); await w(700);
    ok(!(await pg.locator(`[data-pid="${p2.id}"] [data-testid=t-bq][data-bq=tel]`).count()) || (await doc(qt.no)).status === 'Đã gửi', `${W}: bán xong → hết nhãn BG ĐT của ${qt.no}`);
    st = 'hộp Báo giá ĐT';
    await kb.press('Enter'); await w(700); await esc(); await cart();
    if (!(await pg.locator('#w-phone').isVisible())) { await pg.click('#c-name'); await w(300); }
    await pg.fill('#w-name', 'Anh Sáu ví dụ'); await pg.fill('#w-phone', '0912 345 678'); await w(200); await kb.press('Escape'); await w(300); await cart();
    await pg.getByTestId('b-more').click(); await pg.getByTestId('b-tel').click(); await pg.waitForSelector('#tel-ph'); await w(1000);
    ok(await pg.inputValue('#tel-ph') === '0912 345 678' && (await tx('[data-testid=tel-src]')).includes('SĐT'), `${W}: BGL-2 khách mua nhanh: tự điền SĐT ở giỏ`);
    ok(await pg.inputValue('#tel-nm') === 'Anh Sáu ví dụ', `${W}: BGL-3 tự điền tên đã gõ ở giỏ`);
    const th = await tx('[data-testid=tel-hist]');
    ok(W === 1280 ? /Số mới|đã xin báo giá/.test(th) : /đã xin báo giá [1-9]\d* lần.*không mua [1-9]/.test(th), `${W}: BGL-2 lịch sử số: "${th}"`);
    if (await pg.locator('[data-testid=tel-hist] summary').count()) { await pg.locator('[data-testid=tel-hist] summary').click(); await w(300); ok((await tx('[data-testid=tel-hist] table')).includes('không mua · huỷ'), `${W}: Xem từng lần: có lần "không mua · huỷ"`); }
    await pg.fill('#tel-ph', A.phone); await w(300);
    ok(await pg.getByTestId('tel-hit').isVisible() && (await tx('[data-testid=tel-hit]')).includes(A.name), `${W}: số trùng khách → gợi ý gắn báo giá cho ${A.name}`);
    await pg.fill('#tel-ph', '0912 345 678'); await pg.fill('#tel-nt', `anh áo xanh ${tag}`); await pg.locator('[data-days="0"]').click(); await w(200);
    L = await lay(); ok(!L.length, `${W}: hộp Báo giá ĐT không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bgl-tel-${W}.png`, fullPage: true }).catch(() => {});
    await pg.getByTestId('tel-ok').click(); await w(1200);
    const nt = (await call('GET', 'docs')).filter((d) => d.tel?.note === `anh áo xanh ${tag}`).pop();
    ok(nt && nt.tel.p3 === '678' && nt.expOff === 0 && nt.status === 'Đã gửi' && nt.cid === '', `${W}: lưu BG ĐT ${nt?.no} · 3 số cuối 678 · hết hạn hôm nay · không khách`);
    st = 'trang Báo giá';
    await pg.evaluate((n) => { location.hash = '#/bao-gia?sel=' + n; }, nt.no); await w(1200);
    if (!(await pg.getByTestId('q-tel-void').isVisible().catch(() => false))) { const b = pg.locator(`button:visible`, { hasText: nt.no }).first(); if (await b.count()) { await b.click(); await w(800); } }
    const dt3 = await tx('[data-testid=detail]'), both = (t) => t.includes('Anh Sáu ví dụ') && t.includes('0912 345 678');
    ok(both(dt3), `${W}: BGL-3 chi tiết ${nt.no}: tên + đủ SĐT`);
    L = await lay(); ok(!L.length, `${W}: chi tiết không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bgl3-doc-${W}.png` });
    await pg.click('#q-zalo'); await pg.getByTestId('zalo').waitFor(); ok(/Kính gửi: Anh Sáu ví dụ · 0912.345.678/.test(await pg.getByTestId('zalo').inputValue()), `${W}: BGL-3 tin Zalo có tên + SĐT`); await esc();
    await pg.evaluate(() => document.querySelector('[data-testid=detail]')?.scrollIntoView()); await kb.press('Alt+p'); await pg.waitForFunction(() => /Kính gửi/.test(document.querySelector('[data-modal]')?.textContent ?? '') || [...document.querySelectorAll('[data-modal] iframe')].some((f) => /Kính gửi/.test(f.contentDocument?.body?.textContent ?? '')), null, { timeout: 8000 });
    const pr = await pg.evaluate(() => (document.querySelector('[data-modal]').textContent + [...document.querySelectorAll('[data-modal] iframe')].map((f) => f.contentDocument?.body?.textContent ?? '').join(' ')).replace(/\s+/g, ' '));
    ok(both(pr), `${W}: BGL-3 tờ in có tên + SĐT`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bgl3-in-${W}.png` }); await esc();
    await pg.getByRole('button', { name: /Khách chốt: lập bill ở POS/ }).click(); await pg.locator('#q').waitFor(); await w(600); await cart();
    if (!(await pg.locator('#w-phone').isVisible())) { await pg.click('#c-name'); await w(300); }
    ok(await pg.inputValue('#w-name') === 'Anh Sáu ví dụ' && (await pg.inputValue('#w-phone')).replace(/\D/g, '') === '0912345678', `${W}: BGL-3 nạp báo giá vào giỏ → tên + SĐT theo sang bill`);
    await pg.evaluate((n) => { location.hash = '#/bao-gia?sel=' + n; }, nt.no); await w(1200);
    if (!(await pg.getByTestId('q-tel-void').isVisible().catch(() => false))) { const b = pg.locator(`button:visible`, { hasText: nt.no }).first(); if (await b.count()) { await b.click(); await w(800); } }
    await pg.getByTestId('q-tel-void').click(); await pg.getByTestId('sure-y').click(); await w(1000);
    ok((await doc(nt.no)).status === 'Đã huỷ', `${W}: Huỷ báo giá ĐT ${nt.no}`);
    L = await lay(); ok(!L.length, `${W}: trang Báo giá không tràn ${L.join(' | ')}`);
    st = 'giá cũ mua hộ';
    await pg.goto(BASE + '#/'); await w(1200); await esc();
    await add('keo'); await esc(); await pick(Y); await cart(); await w(600);
    ok((await tx('[data-testid=ln-pm-cho]')).includes('cho ' + X.name), `${W}: ${Y.name} chưa tự mua → nhãn giá cũ "cho ${X.name}"`);
    await pg.locator('[data-testid=ln-pm]').first().click(); await pg.waitForSelector('[data-testid=pm-cho]'); await w(300);
    await pg.locator(`[data-cho="${X.id}"]`).click(); await w(300);
    ok((await tx('[data-testid=pm-for]')).includes('cho ' + X.name), `${W}: bảng hỗ trợ giá lọc "Cho ${X.name}"`);
    L = await lay(); ok(!L.length, `${W}: bảng hỗ trợ giá không tràn ${L.join(' | ')}`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bgl-err-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `BGL: ${fail} FAIL` : 'BGL: tất cả PASS');
process.exit(fail ? 1 : 0);
