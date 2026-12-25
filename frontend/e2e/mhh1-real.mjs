/* MHH-1 đợt 1 trên MÁY CHỦ THẬT ("đồng ý", wireframe mhh-1.html), Chủ · 1280 / 768 / 360 / 320 (điện thoại: chế độ di động thật):
   A1 hồ sơ người mua hộ tab "Mua hộ / Giới thiệu" gom theo người (Mua cho chính mình · Mua hộ từng khách · Giới thiệu), Enter mở HĐ, ↓ chuyển dòng, kỳ ·
   A2 hồ sơ khách: chip Tất cả / Tự mua / người mua hộ (máy chủ lọc), nhãn "Mua hộ bởi" · A3 Sổ chứng từ lọc người mua hộ ·
   không tràn ngang / chồng đè / cắt chữ · CPU chậm 4× mở dòng không treo. Tên / số tiền là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, mk = (n, o = {}) => call('POST', 'sales/customers', { name: n + ' ' + T, type: 'than', phone: '08' + String(T).padStart(5, '0') + (globalThis.sdtN = (globalThis.sdtN || 500) + 1), limit: 0, ...o });
const B = await mk('Thầu MHH Nguyễn Văn Trường Giang', { limit: 9000000 }), K1 = await mk('Khách MHH một'), K2 = await mk('Khách MHH hai');
const kp = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').base;
let u = 0;
const sell = (o) => call('POST', 'sales/invoices', { uid: `mhh${T}-${u++}`, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: kp }], need: kp, discount: { type: 'vnd', val: 0 }, ...o });
const s1 = await sell({ cid: B.id, pay: { cash: kp } });
const s2 = await sell({ cid: K1.id, buyer: B.id, payer: 'buyer', pay: { debt: kp } });
const s3 = await sell({ cid: K1.id, buyer: B.id, pay: { cash: kp } });
const s4 = await sell({ cid: K2.id, buyer: B.id, pay: { cash: kp } });
const s5 = await sell({ cid: K2.id, ref: B.id, pay: { cash: kp } });
const s6 = await sell({ cid: K1.id, pay: { cash: kp } }); /* K1 tự mua */
const br = await chromium.launch(), errs = [];
for (const W of (process.env.MHH_W || '1280,768,360,320').split(',').map(Number)) {
  const ph = W < 500, ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 780 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const txt = (s) => pg.locator(s).first().innerText();
  /* trang không rộng hơn màn · trong vùng s: không phần tử con nào lòi ra phải, chữ trong nút không tràn, các ô trên một dòng không đè nhau */
  const lay = (s) => pg.evaluate((s) => {
    const z = document.querySelector(s); if (!z) return ['không thấy ' + s];
    const bad = [], R = innerWidth;
    if (innerWidth > screen.width + 1 || document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of z.querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right > R + 1) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
    for (const e of z.querySelectorAll('button, .tag')) if (e.scrollWidth > e.clientWidth + 2) bad.push('tràn: ' + e.innerText.slice(0, 30));
    for (const r of z.querySelectorAll('button[data-row], [data-testid=role-sum], [data-row]')) {
      const ks = [...r.children].filter((c) => c.getBoundingClientRect().width > 0).map((c) => c.getBoundingClientRect());
      for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const a = ks[i], b = ks[j];
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) bad.push('chồng: ' + r.innerText.slice(0, 30)); }
    }
    return [...new Set(bad)].slice(0, 5);
  }, s);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    /* A1 */
    await pg.evaluate((id) => { location.hash = '#/doi-tac?kh=' + encodeURIComponent(id) + '&sub=role'; }, B.id); await w(1500);
    await pg.waitForSelector('[data-testid=role-grps] [data-g]');
    const gs = await pg.locator('[data-testid=role-grps] button[data-g]').evaluateAll((bs) => bs.map((b) => b.dataset.g));
    ok(gs[0] === 'self' && gs.includes('buyer:' + K1.id) && gs.includes('buyer:' + K2.id) && gs.includes('ref:' + K2.id) && gs.indexOf('ref:' + K2.id) > gs.indexOf('buyer:' + K2.id),
      `${W}: A1 gom theo người: Mua cho chính mình → Mua hộ từng khách → Giới thiệu (${gs.length} dòng)`);
    const g1 = pg.locator(`[data-g="buyer:${K1.id}"]`);
    ok(/chịu nợ 1/.test(await g1.innerText()) && (await g1.innerText()).includes((2 * kp).toLocaleString('vi-VN')), `${W}: dòng Mua hộ khách một: 2 HĐ, chịu nợ 1, tiền hàng ${2 * kp}`);
    ok(!(await lay('[data-testid=dt-role]')).length, `${W}: A1 không tràn / chồng ${(await lay('[data-testid=dt-role]')).join(' | ')}`);
    await g1.focus(); await kb.press('Enter'); await pg.waitForSelector('[data-testid=role-invs] [data-hd]'); await w(300);
    const nos = await pg.locator('[data-testid=role-invs] [data-hd]').evaluateAll((bs) => bs.map((b) => b.dataset.hd));
    ok(nos.length === 2 && nos.includes(s2.no) && nos.includes(s3.no) && await g1.getAttribute('aria-expanded') === 'true', `${W}: Enter mở HĐ của dòng (${nos.join(', ')})`);
    ok((await txt(`[data-hd="${s2.no}"]`)).includes('còn nợ'), `${W}: HĐ chịu nợ có nhãn chịu nợ / còn nợ`);
    await kb.press('ArrowDown'); await w(100);
    ok(await pg.evaluate(() => document.activeElement?.dataset.hd != null && getComputedStyle(document.activeElement).outlineStyle !== 'none'), `${W}: ↓ sang HĐ, có viền focus`);
    await kb.press('Enter'); await w(900);
    ok(await pg.locator('[data-modal]').count() > 0, `${W}: Enter HĐ → mở Xem lại HĐ`);
    await esc();
    ok(!(await lay('[data-testid=dt-role]')).length, `${W}: A1 mở dòng không tràn / chồng ${(await lay('[data-testid=dt-role]')).join(' | ')}`);
    await pg.selectOption('#role-ky', 'c'); await pg.fill('#role-f', '2000-01-01'); await pg.fill('#role-t', '2000-01-02'); await w(900);
    const em = await txt('[data-testid=dt-role]');
    ok(/Không có HĐ trong kỳ/.test(em), `${W}: kỳ tự chọn không có HĐ → báo trống ${/Không có/.test(em) ? '' : em.slice(-300).replace(/\n/g, ' / ')}`);
    await pg.selectOption('#role-ky', 'm'); await w(900);
    /* CPU chậm 4×: mở / đóng dòng không có lượt treo > 200ms */
    const cdp = await ctx.newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await pg.evaluate(() => { window.__lt = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt = Math.max(window.__lt, e.duration); }).observe({ type: 'longtask', buffered: false }); });
    for (const g of ['self', 'buyer:' + K2.id, 'ref:' + K2.id]) { await pg.click(`[data-g="${g}"]`); await w(700); }
    const lt = await pg.evaluate(() => window.__lt); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    ok(lt < 200, `${W}: CPU chậm 4× mở dòng: lượt dài nhất ${Math.round(lt)}ms`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mhh1-a1-${W}.png`, fullPage: true }).catch(() => {});
    /* A2 */
    await pg.evaluate((id) => { location.hash = '#/doi-tac?kh=' + encodeURIComponent(id); }, K1.id); await w(1500);
    await pg.click('[data-sub=hd]'); await pg.waitForSelector('[data-testid=hd-by]'); await w(300);
    const chips = await pg.locator('[data-testid=hd-by] button').allInnerTexts();
    ok(chips.length === 3 && /Tất cả · 3/.test(chips[0]) && chips.some((c) => /Tự mua · 1/.test(c)) && chips.some((c) => c.includes(B.name) && /· 2$/.test(c)), `${W}: A2 chip ${chips.join(' / ')}`);
    ok((await txt(`[data-dt-hd] [data-hd="${s3.no}"], [data-testid=dt-hd] [data-hd="${s3.no}"]`)).includes('Mua hộ bởi: ' + B.name), `${W}: A2 nhãn "Mua hộ bởi"`);
    await pg.focus('[data-testid=hd-by] [data-by=all]'); await kb.press('ArrowRight'); await w(100); await kb.press('ArrowRight'); await w(900);
    const sel = await pg.locator('[data-testid=hd-by] [aria-pressed=true]').innerText();
    const shown = await pg.locator('[data-testid=dt-hd] button[data-hd]').evaluateAll((bs) => bs.map((b) => b.dataset.hd));
    const want = sel.includes(B.name) ? [s2.no, s3.no] : [s6.no];
    ok(want.every((x) => shown.includes(x)) && shown.length === want.length + (await pg.locator('[data-testid=dt-walk] [data-hd]').count()), `${W}: ← → đổi chip "${sel}" → máy chủ lọc đúng HĐ`);
    ok(!(await lay('[data-testid=dt-hd]')).length, `${W}: A2 không tràn / chồng ${(await lay('[data-testid=dt-hd]')).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mhh1-a2-${W}.png`, fullPage: true }).catch(() => {});
    /* A3 */
    await pg.evaluate(() => { location.hash = '#/so-chung-tu'; }); await w(1500);
    if (ph) { await pg.click('#sc-more'); await w(200); }
    await pg.click('#sc-mh'); await kb.type(B.name.slice(0, 12)); await w(300); await kb.press('Enter'); await w(1200);
    const rs = await pg.locator('[data-testid=sc-table] tbody tr').evaluateAll((t) => t.map((r) => [r.dataset.no, r.dataset.ty, r.innerText]));
    ok(rs.length >= 3 && rs.every(([, ty]) => ty === 'ban' || ty === 'tra') && [s2.no, s3.no, s4.no].every((n) => rs.some(([x]) => x === n)) && !rs.some(([x]) => x === s1.no || x === s5.no),
      `${W}: A3 lọc người mua hộ: ${rs.length} dòng, chỉ HĐ mua hộ`);
    ok(rs.find(([x]) => x === s2.no)?.[2].includes('Mua hộ: ' + B.name + ' · chịu nợ') && rs.find(([x]) => x === s2.no)?.[2].includes(K1.name), `${W}: A3 dòng ghi khách dùng hàng + "Mua hộ: … · chịu nợ"`);
    ok(!(await lay('[data-testid=sc-flt]')).length && !(await lay('[data-testid=sc-table]')).length, `${W}: A3 không tràn / chồng ${(await lay('[data-testid=sc-flt]')).concat(await lay('[data-testid=sc-table]')).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mhh1-a3-${W}.png` }).catch(() => {});
    await pg.getByLabel('Bỏ lọc người mua hộ').click(); await w(1000);
    ok(await pg.evaluate(() => document.activeElement?.id === 'sc-mh') && await pg.locator(`[data-no="${s1.no}"]`).count() === 1, `${W}: × bỏ lọc → về ô, hiện lại mọi HĐ`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/mhh1-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
