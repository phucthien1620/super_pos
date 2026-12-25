/* MHH-1 đợt 2 trên MÁY CHỦ THẬT ("làm đợt 2", wireframe mhh-1.html B1–B4), 1280 / 390 / 320 (điện thoại: di động thật):
   B2 POS: giỏ có người mua hộ → dòng "Hưởng x% · số tiền" (Chủ), sửa % tại chỗ · hộp Thanh toán Hưởng sau / Trừ ngay (chỉ khi người mua hộ chịu nợ), cần thu trừ tiền hưởng,
   HĐ đủ giá · nhân viên: không thấy số hưởng sau · B1 hộp Mức hưởng · B3 mở dòng HĐ, + Hưởng cho dòng (2%), sổ còn tăng · Báo cáo › Tiền hưởng.
   Không tràn / chồng / cắt chữ. Tên / số tiền là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, mk = (n, o = {}) => call('POST', 'sales/customers', { name: n + ' ' + T, type: 'than', phone: '07' + String(T).padStart(5, '0') + (globalThis.sdtN = (globalThis.sdtN || 500) + 1), limit: 0, ...o });
const B = await mk('Thầu MHH2', { limit: 50000000 }), K = await mk('Khách MHH2');
await call('PUT', `sales/customers/${B.id}/hhr`, { how: 'sau', pct: 2, items: { keo: 8 } });
const kp = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').base, h8 = Math.round(kp * 0.08);
const br = await chromium.launch(), errs = [];
const vn = (n) => n.toLocaleString('vi-VN');
for (const W of (process.env.MHH_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500;
  let ctx, pg, kb;
  const open = async () => {
    ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
    pg = await ctx.newPage(); kb = pg.keyboard;
    pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  };
  await open();
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const txt = (s) => pg.locator(s).first().innerText();
  const lay = (s) => pg.evaluate((s) => {
    const bad = [], R = innerWidth;
    if (innerWidth > screen.width + 1 || document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const z of document.querySelectorAll(s)) {
      for (const e of z.querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right > R + 1 && !e.closest('.overflow-x-auto,[class*=overflow-auto]')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
      for (const e of z.querySelectorAll('button, .tag, label')) if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow !== 'ellipsis') bad.push('tràn: ' + e.innerText.slice(0, 30));
      if (z.matches('[data-modal]') && z.scrollWidth > z.clientWidth + 1) bad.push('hộp tràn ngang');
    }
    return [...new Set(bad)].slice(0, 5);
  }, s);
  const cart = async () => { if (W < 1024 && !(await pg.locator('#c-name').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); } };
  const login = async (who) => {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
  };
  const fill = async (buyerPays) => {
    st = 'thêm hàng';
    await pg.locator('#q').click(); await pg.fill('#q', 'keo dan'); await w(600); await kb.press('Enter'); await w(600); await esc();
    st = 'chọn khách'; await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(K.name); await w(300);
    await pg.locator('[data-testid=cust-list] button', { hasText: K.name }).click(); await w(400);
    await cart();
    st = 'người mua hộ'; await pg.getByTestId('c-more').click(); await w(200); await pg.getByRole('menuitem', { name: 'Người mua hộ' }).click(); await w(400);
    await pg.fill('[aria-label="Tìm khách"]', B.name); await w(300); await pg.locator('[data-testid=cust-list] button', { hasText: B.name }).click(); await w(300);
    if (buyerPays) { await pg.click('#cm-pay-buyer'); await w(200); }
    await pg.click('#cm-ok'); await w(1200);
  };
  let st = '';
  try {
    await login('Chủ');
    await fill(false);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mhh2-cart-${W}.png` }).catch(() => {});
    ok((await txt('[data-testid=c-buyer]')).includes('hưởng ' + vn(h8)), `${W}: nhãn giỏ "Mua hộ: … · hưởng ${vn(h8)}" (riêng hàng 8%)`);
    const hl = pg.locator('[data-testid=ln-hh]').first();
    ok(await hl.isVisible() && (await hl.innerText()).includes(vn(h8)) && await hl.locator('input').inputValue() === '8', `${W}: dòng giỏ "Hưởng 8% · ${vn(h8)}"`);
    await hl.locator('input').fill('5'); await kb.press('Enter'); await w(1200);
    ok((await hl.innerText()).includes(vn(Math.round(kp * 0.05))) && await pg.getByRole('button', { name: 'theo mức đặt' }).count() === 1, `${W}: sửa % = 5 → số hưởng đổi, có nút "theo mức đặt"`);
    await pg.getByRole('button', { name: 'theo mức đặt' }).click(); await w(1200);
    ok(await hl.locator('input').inputValue() === '8', `${W}: "theo mức đặt" trả về 8%`);
    ok(!(await lay('#cart-lines')).length, `${W}: giỏ không tràn ${(await lay('#cart-lines')).join(' | ')}`);
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(900);
    ok(await pg.locator('[data-testid=py-hh]').isVisible() && await pg.isDisabled('#py-hh-ngay') && await pg.isChecked('#py-hh-sau'), `${W}: hộp Thanh toán: khách trả tiền → Trừ ngay khoá, mặc định Hưởng sau`);
    await esc(); await cart();
    await pg.getByTestId('c-buyer').click(); await w(400); await pg.click('#cm-pay-buyer'); await w(200); await pg.click('#cm-ok'); await w(1200);
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(900);
    const need0 = +(await txt('[data-testid=pay-need]')).replace(/\D/g, '');
    await pg.check('#py-hh-ngay'); await w(1200);
    const need1 = +(await txt('[data-testid=pay-need]')).replace(/\D/g, '');
    ok(need0 - need1 === h8 && (await txt('[data-testid=py-hh-now]')).includes(vn(h8)), `${W}: Trừ ngay → cần thu ${vn(need0)} − ${vn(h8)} = ${vn(need1)}`);
    ok(!(await lay('[data-modal]')).length, `${W}: hộp Thanh toán không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mhh2-pay-${W}.png` }).catch(() => {});
    await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-go]', { timeout: 15000 }); await pg.getByTestId('rcp-go').click(); await w(1500); await esc();
    const inv = (await call('GET', 'sales/invoices')).invoices.filter((x) => x.roles?.buyer === B.name).pop();
    ok(inv && inv.t.total === need0 && inv.pays?.hh === undefined, `${W}: HĐ ${inv?.no} đủ giá ${vn(inv?.t.total ?? 0)} (bản in không có dòng hưởng)`);
    /* B1 · B3 hồ sơ */
    await pg.evaluate((id) => { location.hash = '#/doi-tac?kh=' + encodeURIComponent(id) + '&sub=role'; }, B.id); await w(1500);
    await pg.waitForSelector('[data-testid=role-hh]');
    const left0 = +(await txt('[data-testid=role-left]')).replace(/\D/g, '');
    await pg.click('#role-hhr'); await w(500);
    ok(await pg.locator('[data-modal]').count() === 1 && await pg.inputValue('#hr-pct') === '2' && (await txt('[data-testid=hr-item]')).includes('Keo'), `${W}: B1 hộp Mức hưởng: % chung 2, riêng hàng Keo`);
    ok(!(await lay('[data-modal]')).length, `${W}: hộp Mức hưởng không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    await esc(); await w(200);
    ok(await pg.evaluate(() => document.activeElement?.id === 'role-hhr'), `${W}: Esc → về nút Mức hưởng`);
    await pg.click(`[data-g="buyer:${K.id}"]`); await pg.waitForSelector(`[data-lns="${inv.no}"]`);
    await pg.click(`[data-lns="${inv.no}"]`); await pg.waitForSelector('[data-testid=hh-lines] [data-ln]');
    ok((await txt('[data-testid=hh-lines]')).includes('8% = ' + vn(h8)), `${W}: B3 dòng HĐ: 8% = ${vn(h8)}`);
    ok(!(await lay('[data-testid=dt-role]')).length, `${W}: tab Mua hộ / Giới thiệu (mở dòng) không tràn ${(await lay('[data-testid=dt-role]')).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mhh2-role-${W}.png`, fullPage: true }).catch(() => {});
    st = 'thêm hưởng dòng'; await pg.click('[data-testid=hh-lines] [data-add-ln="0"]'); await w(400);
    await pg.fill('#ha-v', '2%'); await pg.fill('#ha-why', 'thưởng e2e'); await kb.press('Enter'); await w(1500);
    const left1 = +(await txt('[data-testid=role-left]')).replace(/\D/g, '');
    ok(left1 > left0 && await pg.locator('[data-testid=role-addrow]').count() >= 1, `${W}: + Hưởng 2% cho dòng → còn ${vn(left0)} → ${vn(left1)}, có dòng "Hưởng thêm"`);
    /* Báo cáo */
    st = 'báo cáo';
    await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await pg.waitForSelector(`[data-hh="${B.id}"]`, { timeout: 10000 }).catch(() => {});
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mhh2-rp-${W}.png` }).catch(() => {});
    ok(await pg.locator(`[data-hh="${B.id}"]`).count() === 1 && (await txt('[data-testid=rp-hh]')).includes('Tiền hưởng'), `${W}: Báo cáo › Tiền hưởng có dòng người mua hộ`);
    /* nhân viên: hưởng sau không thấy số */
    st = 'nhân viên'; await ctx.close(); await open(); await login('Lan');
    await fill(false);
    ok(!(await txt('[data-testid=c-buyer]')).includes('hưởng') && await pg.locator('[data-testid=ln-hh]').count() === 0, `${W}: nhân viên không thấy số hưởng trên giỏ`);
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(900);
    ok(await pg.locator('[data-testid=py-hh]').isVisible() && !/\d\.\d{3}đ/.test(await txt('[data-testid=py-hh]')), `${W}: nhân viên: hộp Thanh toán có lựa chọn, không có số hưởng sau`);
    await esc(); await cart(); await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Xoá bill|Huỷ bill/.test(x.innerText)); b?.click(); });
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/mhh2-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
