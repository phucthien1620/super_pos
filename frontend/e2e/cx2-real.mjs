/* CX-2 ("duyệt CX-2 code thẳng" 2026-12-15) trên MÁY CHỦ THẬT, 1280 / 390 / 320: khách lẻ bị chọn nhầm khách có hồ sơ → Hoá đơn › ⋯ › Đổi khách ›
   "Khách mua nhanh" (gõ "mua nhanh" Enter) → tên / SĐT tuỳ chọn → lý do → ĐỔI KHÁCH: HĐ về khách mua nhanh, điểm trừ khỏi khách nhầm;
   HĐ có ghi nợ → báo đỏ, nút tắt · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, tag = `${W}-${T}`;
  const A = await call('POST', 'sales/customers', { name: `Chị CX ${tag}`, type: 'than', group: 'Lẻ', member: true, phone: '07' + String(T).padStart(5, '0') + String(W).padStart(3, '0'), limit: 1000000 });
  const sale = (u, pay, need) => call('POST', 'sales/invoices', { uid: u, cid: A.id, group: 'Lẻ', lines: [{ pid: 'bang', vid: null, unit: 'cuộn', qty: 6, total: need }], need, pay, discount: { type: 'vnd', val: 0 } });
  const hd = (await sale(`cx-${tag}`, { cash: 36000 }, 36000)).no, hn = (await sale(`cxn-${tag}`, { cash: 10000, debt: 26000 }, 36000)).no;
  const pts0 = (await call('GET', 'sales/customers')).find((c) => c.id === A.id)?.points ?? 0;
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const tx = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
  const lay = () => pg.evaluate(() => { const bad = []; if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng');
    for (const e of document.querySelectorAll('[data-modal] *')) { const b = e.getBoundingClientRect(); if (b.width && b.right > innerWidth + 1 && !e.closest('.overflow-x-auto, .overflow-auto')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
    return [...new Set(bad)].slice(0, 5); });
  const open = async (no) => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.locator('#q').focus(); await kb.press('Alt+o'); await w(700); await pg.getByLabel('Tìm hoá đơn').fill(no); await w(600);
    if (ph) { await pg.locator('[data-testid=h-list] button', { hasText: no }).first().click(); await w(500); }
    await pg.getByTestId('h-more').click(); await w(200); await pg.getByTestId('h-cx').click(); await pg.waitForSelector('#cx-q'); await w(300); };
  let st = '';
  try {
    st = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    st = 'đổi về khách mua nhanh';
    await open(hd);
    ok(/Khách mua nhanh/.test(await tx('[data-testid=cx-list] [data-cx="0"]')), `${W}: danh sách khách mới: "Khách mua nhanh" đứng đầu`);
    await kb.type('mua nhanh'); await w(300); await kb.press('Enter'); await w(300);
    ok((await tx('[data-testid=cx-new]')) === 'Khách mua nhanh' && await pg.evaluate(() => document.activeElement?.id) === 'cx-wn', `${W}: Enter chọn Khách mua nhanh → con trỏ ô Tên (tuỳ chọn)`);
    await kb.type('Chú Năm'); await pg.fill('#cx-wp', '0909 123 456');
    ok(/trừ khỏi Chị CX/.test(await tx('[data-testid=cx-wnote]')) && /không cộng/.test(await tx('[data-testid=cx-cmp]')), `${W}: ghi rõ điểm trừ khỏi khách nhầm, không cộng ai`);
    let L = await lay(); ok(!L.length, `${W}: hộp không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/cx2-${W}.png` });
    await pg.fill('#cx-why', 'khách lẻ chọn nhầm'); await pg.locator('#cx-why').press('Enter'); await w(1500);
    const h = (await call('GET', 'sales/invoices?no=' + hd)).invoices[0], pts = (await call('GET', 'sales/customers')).find((c) => c.id === A.id)?.points;
    ok(h.cid === 'walk' && h.cx?.at(-1)?.to === 'Khách mua nhanh · Chú Năm · 0909 123 456' && h.lines[0].total === 36000, `${W}: máy chủ: ${hd} → "${h.cx?.at(-1)?.to}", giá giữ nguyên`);
    ok(pts === pts0 - 3, `${W}: điểm ${A.name}: ${pts0} → ${pts} (trừ 3 điểm của HĐ)`);
    ok(!(await pg.locator('#cx-q, #cx-why').count()) && (await tx('[data-testid=h-cxlog]')).includes('khách lẻ chọn nhầm'), `${W}: chi tiết HĐ có dòng vết đổi khách`);
    st = 'HĐ ghi nợ';
    await open(hn);
    await kb.type('mua nhanh'); await w(300); await kb.press('Enter'); await w(300); await pg.fill('#cx-why', 'thử');
    ok(/ghi nợ\s*26\.000.*không ghi nợ được/.test(await tx('[data-testid=cx-wbad]')) && await pg.getByTestId('cx-ok').isDisabled(), `${W}: HĐ ghi nợ 26.000 → báo đỏ, nút ĐỔI KHÁCH tắt`);
    L = await lay(); ok(!L.length, `${W}: hộp báo chặn không tràn ${L.join(' | ')}`);
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/cx2-err-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang' + (errs.length ? ': ' + errs[0] : ''));
await br.close();
console.log(fail ? `CX2 FAIL ${fail}` : 'CX2 ALL PASS');
process.exit(fail ? 1 : 0);
