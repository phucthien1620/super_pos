/* DD-1 + PS-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-23, wireframe dd-1.html), 1280 / 390 / 320. Tên, số là ví dụ.
   Trang đơn: In phiếu soạn (số DH, chỉ tên khách, người soạn, chia theo kệ → mỗi người một phiếu) · Giao hàng: soạn thiếu → lệch tồn, Bỏ phần thiếu,
   In tổng hợp soạn → Lập bill ngay → POS In phiếu đặt → thanh toán: đơn tự Chốt thiếu, HĐ ghi người soạn · lệch tồn → Cần mua.
   1280: lập đơn từ giỏ POS + "Giao ngay phần có sẵn" → in phiếu đặt trước rồi mới mở bill đợt 1 · trang Báo giá không còn chữ "href=". */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const cat = (await call('GET', 'catalog')).products;
const keo = cat.find((p) => p.id === 'keo');
const p2 = cat.find((p) => p.id !== 'keo' && p.stock >= 20 && !p.arch && p.st !== 'tam' && p.saleUnit && p.base > 0 && p.shelf && p.shelf !== keo.shelf)
  ?? cat.find((p) => p.id !== 'keo' && p.stock >= 20 && p.base > 0 && p.saleUnit);
const doc = async (no) => (await call('GET', 'docs')).find((d) => d.no === no);
const need = async () => (await call('GET', 'purchase')).need;
const br = await chromium.launch(), errs = [];
for (const W of (process.env.DD_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500;
  const c = await call('POST', 'sales/customers', { name: `Anh Đặt DD ${W} ${T}`, type: 'than', member: false, group: 'Lẻ', phone: '08' + String(T).padStart(5, '0') + String(W).slice(0, 3), limit: 90000000 });
  const d = (await call('POST', 'docs', { kind: 'order', cid: c.id, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 10, price: keo.base }, { pid: p2.id, vid: null, unit: p2.saleUnit, qty: 2, price: p2.base }], dep: 50000, depM: 'Tiền mặt' })).doc;
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, jobs = [];
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (x) => x.accept());
  pg.on('request', (r) => { if (r.method() === 'POST' && /print\/jobs$/.test(r.url())) { try { jobs.push(JSON.parse(r.postData() ?? '{}')); } catch { /* bỏ qua */ } } });
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const wait = async (n0, k = 1) => { for (let i = 0; i < 40 && jobs.length < n0 + k; i++) await w(200); return jobs.slice(n0); };
  const lay = () => pg.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll('[data-modal] *')) { const b = e.getBoundingClientRect(); if (b.width && b.right > innerWidth + 1 && !e.closest('.overflow-x-auto, .overflow-auto')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
    return [...new Set(bad)].slice(0, 5);
  });
  const t = (s) => pg.locator(s).first().innerText().then((x) => x.replace(/\s+/g, ' '));
  let st = '';
  try {
    st = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    st = 'trang đơn';
    await pg.evaluate((n) => { location.hash = '#/bao-gia?sel=' + n; }, d.no); await pg.waitForSelector('[data-testid=detail]', { state: 'attached' }).catch(() => {}); await w(800);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dd1-doc-${W}.png`, fullPage: true }).catch(() => {});
    if (!(await pg.locator('#o-pick').isVisible().catch(() => false))) { if (await pg.getByRole('tab', { name: /Đơn đặt/ }).count())  await pg.getByRole('tab', { name: /Đơn đặt/ }).click(); await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: d.no }).click(); await pg.waitForSelector('#o-pick'); await w(400); }
    ok(!(await pg.locator('body').innerText()).includes('href='), `${W}: trang Báo giá · Đặt hàng không còn chữ thừa "href="`);
    st = 'In phiếu soạn từ đơn';
    await pg.click('#o-pick'); await pg.waitForSelector('#ps-who'); await w(300);
    await pg.fill('#ps-who', 'Tuấn'); await pg.check('#ps-multi'); await pg.fill('#ps-sh', 'Tuấn, Tú'); await pg.click('#ps-shelf'); await w(300);
    await pg.locator('[data-pkl] input').nth(1).fill('Tú'); await w(300); /* dòng 2 giao người khác → 2 phiếu */
    const n2 = await pg.locator('[data-testid=pick-slip] > *').count(), sl = await t('[data-testid=pick-slip]');
    ok(sl.includes(d.no) && sl.includes(c.name) && !sl.includes(c.phone) && /Người soạn/.test(sl) && /thực soạn/i.test(sl) && n2 === 2 && /phần 1\/2/.test(sl) && /phần 2\/2/.test(sl),
      `${W}: phiếu soạn số ${d.no}, chỉ tên khách (không SĐT), người soạn, cột Thực soạn · ${n2} phiếu`);
    let L = await lay(); ok(!L.length, `${W}: hộp In soạn không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dd1-pick-${W}.png`, fullPage: true }).catch(() => {});
    let n0 = jobs.length; await pg.click('#pk-ok'); const js = await wait(n0, n2);
    ok(js.length === n2 && js.every((j) => String(j.html).includes(d.no) && !String(j.html).includes(c.phone)), `${W}: gửi ${n2} lệnh in phiếu soạn`);
    ok(await pg.evaluate((n) => !!localStorage.getItem('spos.soan.doc.' + n), d.no), `${W}: nhớ người soạn theo số đơn`);
    await pg.waitForSelector('#ps-who', { state: 'detached' }); await w(300);
    st = 'Giao hàng: soạn thiếu';
    await pg.click('#o-ship'); await pg.waitForSelector('#bq-0'); await w(300);
    await pg.fill('#bq-0', '6'); await kb.press('Tab'); await w(300);
    ok(await pg.locator('[data-lech="0"]').count() === 1 && await pg.getByTestId('ship-short').isVisible(), `${W}: keo máy báo đủ mà giao 6 → "lệch tồn"; hiện Phần còn thiếu`);
    ok(!(await t('[data-testid=ship]')).includes('Tuấn'), `${W}: hộp Giao hàng không hiện người soạn`);
    n0 = jobs.length; await pg.click('#b-sum'); const sj = await wait(n0);
    ok(/TỔNG HỢP SOẠN HÀNG/.test(String(sj[0]?.html)) && /Tuấn/.test(String(sj[0]?.html)), `${W}: In tổng hợp soạn có người soạn từng dòng`);
    await pg.check('#b-drop'); await w(200);
    L = await lay(); ok(!L.length, `${W}: hộp Giao hàng không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dd1-ship-${W}.png`, fullPage: true }).catch(() => {});
    st = 'lập bill ngay';
    await pg.click('#b-now'); await pg.waitForSelector('[data-testid=bill-src]', { state: 'attached' }); await w(800);
    ok((await pg.locator('[data-testid=bill-src]').first().textContent()).includes(d.no), `${W}: lập bill ngay → giỏ từ ${d.no}`);
    await w(1800);
    const nb = await pg.getByRole('button', { name: 'Ghi Cần mua + nhắc kiểm kho' });
    if (await nb.count()) { await nb.click(); await w(1200); }
    ok((await need()).some((x) => x.pid === 'keo' && /thiếu khi soạn/.test(x.note ?? '')), `${W}: lệch tồn → Cần mua "thiếu khi soạn ${d.no}"`);
    st = 'POS In phiếu đặt';
    await pg.waitForFunction(() => !document.querySelector('[data-modal]'), null, { timeout: 5000 }).catch(() => {});
    if (!(await pg.getByTestId('b-more').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(500); }
    await pg.getByTestId('b-more').click(); await pg.getByTestId('b-dpr').click(); await pg.waitForSelector('[data-modal]'); await w(500);
    const pv = (await pg.locator('[data-modal]').last().innerText()).replace(/\s+/g, ' ');
    ok(pv.includes('PHIẾU ĐẶT HÀNG') && pv.includes('Người lập') && pv.includes('CÒN PHẢI TRẢ') && pv.includes('Đã cọc'), `${W}: POS In phiếu đặt: người lập, đã cọc, còn phải trả`);
    await esc();
    st = 'thanh toán';
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(400);
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(800);
    const o = await doc(d.no);
    ok(o.status === 'Đã chốt thiếu' && o.hold === false && /Bỏ phần thiếu sau soạn/.test(o.why ?? '') && o.lines[0].dq === 6, `${W}: thu tiền xong → đơn tự Chốt thiếu, bỏ giữ hàng (${o.status})`);
    const inv = (await call('GET', 'sales/invoices?no=' + encodeURIComponent(o.batches[0].bill))).invoices?.[0];
    ok(inv?.soan?.who.some((x) => x.n === 'Tuấn'), `${W}: HĐ ${o.batches[0].bill} ghi người soạn (nội bộ) ${JSON.stringify(inv?.soan?.who)}`);
    await esc(); await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w(400);
    if (W === 1280) {
      st = 'lập đơn từ giỏ + giao ngay';
      await kb.press('F4'); await w(); await kb.type(c.name.slice(0, 14)); await w(500); await pg.locator('[data-testid=cust-list] button').first().click(); await w();
      await pg.locator('[data-pid=keo]').first().getByText(keo.name).click(); await w(300);
      await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); await pg.waitForSelector('#qe-save'); await w(300);
      await pg.click('#qe-k-order'); await w(200);
      ok(await pg.locator('#qe-s-in').getAttribute('aria-checked') === 'true', `${W}: đơn đặt: "Sau khi lưu" mặc định In phiếu đặt`);
      await pg.click('#qe-take-yes'); await w(200); await pg.click('#qe-save'); await w(1500);
      const pm = await pg.locator('[data-modal]').last().innerText().catch(() => '');
      ok(/PHIẾU ĐẶT HÀNG/.test(pm) && !(await pg.locator('[data-testid=bill-src]').count()), `${W}: giao ngay: hộp in phiếu đặt hiện trước, chưa mở bill đợt 1`);
      await pg.locator('[data-modal] .btn.pri.xl').last().click(); await w(1500);
      ok((await t('[data-testid=bill-src]').catch(() => '')).includes('DH'), `${W}: in xong → mở bill đợt 1`);
    }
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dd1-err-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `DD1: ${fail} FAIL` : 'DD1: tất cả PASS');
process.exit(fail ? 1 : 0);
