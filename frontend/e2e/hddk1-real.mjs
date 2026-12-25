/* HD-GT1 + HD-DK1 trên MÁY CHỦ THẬT (DUYỆT WIREFRAME hd-dk1.html 2026-12-12), 1280 / 390 / 320. Tên, số là ví dụ.
   Hoá đơn (Alt+O): HĐ có hàng gõ tay → nhãn "có gõ tay" ở danh sách + "gõ tay" ở dòng · ⋯ → Đổi khách: tìm khách (↑↓ Enter), lý do, ĐỔI KHÁCH
   → HĐ ra tên khách mới + dòng vết; HĐ bị chặn (đã trả hàng) → hộp báo lý do + cách làm · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, GN = `Kẹp ống inox gõ ${T}`;
const sale = (u, lines, need) => call('POST', 'sales/invoices', { uid: u, cid: 'walk', walk: { name: 'Anh Hai', phone: '0909' + String(T).padStart(6, '0') }, group: 'Lẻ', lines, need, pay: { cash: need }, discount: { type: 'vnd', val: 0 } });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, tag = `${W}-${T}`;
  const A = await call('POST', 'sales/customers', { name: `Chị DK ${tag}`, type: 'than', group: 'Lẻ', member: true, phone: '08' + String(T).padStart(5, '0') + String(W).padStart(3, '0'), limit: 1000000 });
  const hd = (await sale(`dk-${tag}`, [{ pid: 'hang-go', vid: null, unit: 'cái', qty: 4, total: 32000, note: GN }, { pid: 'bang', vid: null, unit: 'cuộn', qty: 1, total: 6000 }], 38000)).no;
  const hr = (await sale(`dkr-${tag}`, [{ pid: 'bang', vid: null, unit: 'cuộn', qty: 2, total: 12000 }], 12000)).no;
  await call('POST', 'sales/returns', { hd: hr, rows: [{ i: 0, qty: 1, refund: 6000 }], back: 'kho', reason: 'thử', how: 'Tiền mặt' });
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const tx = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
  const lay = () => pg.evaluate(() => { const bad = []; if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll('[data-modal] *')) { const b = e.getBoundingClientRect(); if (b.width && b.right > innerWidth + 1 && !e.closest('.overflow-x-auto, .overflow-auto')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
    return [...new Set(bad)].slice(0, 5); });
  const open = async (no) => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.locator('#q').focus(); await kb.press('Alt+o'); await w(700); await pg.getByLabel('Tìm hoá đơn').fill(no); await w(600);
    if (ph) { await pg.locator('[data-testid=h-list] button', { hasText: no }).first().click(); await w(500); } };
  let st = '';
  try {
    st = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    st = 'HD-GT1';
    await open(hd);
    if (!ph) ok(await pg.locator('[data-testid=h-list] [data-testid=h-hgo]').count() >= 1, `${W}: danh sách HĐ: nhãn "có gõ tay"`);
    const go = pg.locator('[data-testid=h-lines] [data-testid=h-go]');
    ok(await go.count() === 1 && /gõ tay/.test(await go.textContent()) && (await tx('[data-testid=h-lines]')).includes(GN), `${W}: dòng "${GN}" có nhãn "gõ tay", dòng thường không`);
    st = 'HD-DK1 đổi khách';
    await pg.getByTestId('h-more').click(); await w(200); await pg.getByTestId('h-cx').click(); await pg.waitForSelector('#cx-q'); await w(300);
    ok(await pg.getByTestId('cx-ok').isDisabled(), `${W}: chưa chọn khách → nút ĐỔI KHÁCH tắt`);
    await kb.type(`DK ${tag}`); await w(400); await kb.press('Enter'); await w(300);
    ok((await tx('[data-testid=cx-new]')) === A.name && await pg.evaluate(() => document.activeElement?.id) === 'cx-why', `${W}: Enter chọn ${A.name} → con trỏ sang ô lý do`);
    let L = await lay(); ok(!L.length, `${W}: hộp Đổi khách không tràn ${L.join(' | ')}`);
    await kb.type('quên chọn khách'); await kb.press('Enter'); await w(1500);
    const h = (await call('GET', 'sales/invoices?no=' + hd)).invoices[0];
    ok(h.cid === A.id && h.cx?.[0]?.why === 'quên chọn khách' && h.cx[0].from.includes('Anh Hai'), `${W}: máy chủ: ${hd} → ${A.name}, vết "${h.cx?.[0]?.from} → ${h.cx?.[0]?.to}"`);
    ok(!(await pg.locator('#cx-q, #cx-why').count()) && (await tx('[data-testid=h-info]')).includes(A.name) && (await tx('[data-testid=h-cxlog]')).includes('quên chọn khách'), `${W}: chi tiết HĐ ra tên mới + dòng vết đổi khách`);
    const pts = (await call('GET', 'sales/customers')).find((c) => c.id === A.id)?.points;
    ok(pts === 3, `${W}: ${A.name} (thành viên) được cộng ${pts} điểm theo tiền thực trả 38.000`);
    st = 'HD-DK1 bị chặn';
    await open(hr);
    await pg.getByTestId('h-more').click(); await w(200); await pg.getByTestId('h-cx').click(); await pg.waitForSelector('#cx-q'); await w(300);
    await kb.type(`DK ${tag}`); await w(400); await kb.press('Enter'); await w(200); await kb.type('thử'); await kb.press('Enter'); await w(1200);
    const e = await tx('[data-testid=cx-err]');
    ok(/không đổi khách được.*đổi \/ trả hàng.*trả hàng HĐ này rồi bán lại/.test(e), `${W}: HĐ đã trả hàng → "${e.slice(0, 90)}…"`);
    L = await lay(); ok(!L.length, `${W}: hộp báo chặn không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hddk1-${W}.png`, fullPage: true }).catch(() => {});
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hddk1-err-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `HDDK1: ${fail} FAIL` : 'HDDK1: tất cả PASS');
process.exit(fail ? 1 : 0);
