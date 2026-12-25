/* Điện thoại nhỏ (360 · 320) trên MÁY CHỦ THẬT: các màn KH-1 · HM-1C4 · LT-1 · DT-2 không tràn ngang, không có ô bị bóp mất chữ.
   Đo: trang + mọi hộp không tràn; liệt kê phần tử bị cắt chữ (không phải ô cuộn / chữ "…" cố ý). Ảnh chụp từng màn (SHOT). */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, SH = process.env.SHOT || '/tmp';
const mk = (n, o = {}) => call('POST', 'sales/customers', { name: n + ' ' + T, type: 'than', phone: '09' + String(T).padStart(5, '0') + (globalThis.sdtN = (globalThis.sdtN || 500) + 1), limit: 0, ...o });
const K = await mk('Khách hàng tên khá dài để thử KH1', { member: true }), B = await mk('Anh Hùng thầu xây dựng Phường 7'), R = await mk('Chú Ba giới thiệu khách');
const shop = (await call('GET', 'catalog')).shop; await call('PUT', 'catalog/settings/shop', { ...shop, hh: 5 });
await call('POST', 'sales/invoices', { uid: 'sm' + T, cid: K.id, ref: R.id, buyer: B.id, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').base }],
  need: (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').base, pay: { cash: (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').base }, discount: { type: 'vnd', val: 0 } });
await call('POST', 'catalog/products', { id: 'sm' + T, code: 'SM' + T, name: 'Vít nở inox đầu dù M8 × 80 thử màn nhỏ', alias: '', spec: '', brand: '', cat: 'dn-ong', floor: 0, gp: {}, warranty: 'Không', base: 10000,
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
await call('POST', 'sales/invoices', { uid: 'sm2' + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'sm' + T, vid: null, unit: 'cái', qty: 3, total: 30000 }], need: 30000, pay: { cash: 30000 }, discount: { type: 'vnd', val: 0 } });
const br = await chromium.launch(), errs = [];
for (const W of [360, 320]) {
  const ctx = await br.newContext({ viewport: { width: W, height: 740 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  /* tràn: trang / hộp; cắt chữ: phần tử có chữ, rộng nội dung > rộng hiện, không cuộn được, không phải "…" cố ý */
  const chk = async (name) => {
    const r = await pg.evaluate(() => {
      const vis = (e) => e.offsetParent || getComputedStyle(e).position === 'fixed';
      const page = document.documentElement.scrollWidth - innerWidth;
      const box = [...document.querySelectorAll('[data-modal]')].filter((m) => m.scrollWidth > m.clientWidth + 1).length;
      const cut = [...document.querySelectorAll('main *, [data-modal] *, section *')].filter((e) => {
        if (!vis(e) || !e.textContent.trim() || e.children.length > 3) return false;
        const s = getComputedStyle(e); if (s.position === 'absolute' && e.clientWidth <= 1) return false; /* sr-only: nhãn cho trình đọc màn hình, cố ý ẩn */
        if (['auto', 'scroll'].includes(s.overflowX) || s.textOverflow === 'ellipsis' || e.tagName === 'INPUT') return false;
        return e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0;
      }).map((e) => `${e.tagName}${e.id ? '#' + e.id : ''} "${e.textContent.trim().slice(0, 30)}" ${e.scrollWidth}>${e.clientWidth}`);
      return { page, box, cut: [...new Set(cut)].slice(0, 6) };
    });
    ok(r.page <= 1 && !r.box && !r.cut.length, `${W} · ${name}: không tràn, không cắt chữ${r.cut.length || r.page > 1 || r.box ? ' → ' + JSON.stringify(r) : ''}`);
    await pg.screenshot({ path: `${SH}/sm-${W}-${name.replace(/\W+/g, '-')}.png` }).catch(() => {});
  };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    await chk('POS');
    await pg.locator('#q').click(); await pg.fill('#q', 'keo'); await w(500); await kb.press('Enter'); await w(600); await esc();
    await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(K.name); await w(300); await pg.locator('[data-testid=cust-list] button', { hasText: K.name }).click(); await w(400);
    if (!(await pg.locator('#c-name').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); }
    await pg.getByTestId('c-more').click(); await w(200); await pg.getByRole('menuitem', { name: 'Người mua hộ' }).click(); await w(400);
    await kb.type(B.name); await w(300); await pg.locator('[data-testid=cust-list] button', { hasText: B.name }).click(); await w(300); await pg.click('#cm-pay-buyer'); await w(200);
    await chk('hop Khach hang tab Mua ho');
    await pg.click('#cm-t-ref'); await w(200); await pg.fill('[aria-label="Tìm khách"]', R.name); await w(300); await pg.locator('[data-testid=cust-list] button', { hasText: R.name }).click(); await w(300);
    await pg.click('#cm-ok'); await w(300);
    await chk('gio co Mua ho Gioi thieu');
    /* bỏ vai trò: nút × trên nhãn giỏ · nút "Bỏ người mua hộ" trong hộp thấy ngay (không phải cuộn xuống cuối danh sách) */
    await pg.getByTestId('c-rm-ref').click(); await w(300);
    ok(!(await pg.getByTestId('c-ref').count()) && await pg.getByTestId('c-buyer').count() === 1, `${W}: × trên nhãn "Giới thiệu" bỏ người giới thiệu, giữ người mua hộ`);
    await pg.getByTestId('c-buyer').click(); await w(400);
    ok(await pg.locator('#cm-clear').isVisible() && await pg.locator('#cm-clear').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), `${W}: hộp mở tab Mua hộ, nút "Bỏ người mua hộ" thấy ngay không cần cuộn`);
    await pg.click('#cm-clear'); await w(200); await pg.click('#cm-ok'); await w(300);
    ok(!(await pg.getByTestId('c-roles').count()), `${W}: bỏ người mua hộ → giỏ không còn nhãn vai trò`);
    await esc(); if (await pg.getByLabel('Thu giỏ').first().isVisible()) { await pg.getByLabel('Thu giỏ').first().click(); await w(); }
    await pg.locator('#q').focus(); await pg.fill('#q', 'khong co hang nay'); await w(500);
    if (await pg.getByTestId('p-more').isVisible()) { await pg.getByTestId('p-more').click(); await pg.waitForTimeout(200); await pg.getByTestId('p-adhoc').click(); } else await pg.click('#p-adhoc2'); /* PSX-1 */ await w(300);
    await chk('hop Them cong (chon)'); await pg.press('#tc-q', 'End'); await kb.press('ArrowUp'); await kb.press('Enter'); await w(250); /* ↑ từ đầu = mục cuối: Công ngoài danh mục */
    await pg.fill('#tc-ad', 'Công đục tường đi ống âm tường phòng khách'); await pg.fill('#tc-pr', '150000'); await w(100);
    await chk('hop Them cong (ngoai danh muc)'); await esc();
    await pg.evaluate((id) => { location.hash = '#/doi-tac?kh=' + encodeURIComponent(id) + '&sub=role'; }, R.id); await w(1500);
    await chk('ho so tab Mua ho Gioi thieu');
    if (await pg.locator('#role-pay').count()) { await pg.click('#role-pay'); await w(300); await chk('hop Tra hoa hong'); await esc(); }
    await pg.click('#dt-gop'); await w(300); await kb.type('Khách hàng tên'); await w(200); await kb.press('Enter'); await w(800);
    await chk('hop Gop ho so'); await esc();
    await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(1500);
    await chk('Bao cao Doanh thu');
    if (await pg.getByTestId('rp-sup').count()) { await pg.getByTestId('rp-sup').click(); await w(800); await chk('hop Bo sung von'); await esc(); }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: `${SH}/sm-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
await call('PUT', 'catalog/settings/shop', { ...shop, hh: 0 });
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
