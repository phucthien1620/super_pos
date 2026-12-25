/* HH-5b Dịch vụ · công thợ trên MÁY CHỦ THẬT ("đồng ý HH-C5b", wireframe dich-vu-cong.html): Hàng hoá nhãn Dịch vụ / tồn "—" / ＋ Dịch vụ mới ·
   POS: ô Dịch vụ, nút ＋ công gợi ý trên dòng hàng, ô Người làm (đối tác ngoài tìm theo SĐT, sửa tiền trả), Giao hàng 2 ô thu khách / trả xe (hỗ trợ phí giao),
   lập HĐ → sổ công + phiếu giao trả xe · Việc cần làm "Chưa giao thợ" → giao nhân viên (phím 1) · Dịch vụ › Công thợ / xe: Phải trả, Trả công trừ nợ (DCK),
   xe trả ở Giao nhận, Công theo người + hỗ trợ phí giao · chống tràn / số không ngắt dòng ở 1440 + 390. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, X = 'sx' + T, CL = 'sv' + T, PH = '0977' + String(T).padStart(6, '0');
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van', ...o });
await call('POST', 'catalog/products', P({ id: CL, code: 'DV-' + T, name: 'Công ráp thử ' + T, base: 70000, costFix: 50000, units: [{ n: 'lần', f: 1 }], saleUnit: 'lần', buyUnit: 'lần', svc: true }));
await call('POST', 'catalog/products', P({ id: X, code: 'SX-' + T, name: 'Máy bơm thử ' + T, base: 900000, costFix: 700000, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', sug: CL }));
await call('POST', 'inventory/adjust', { why: 'e2e hh5b', lines: [{ pid: X, v: 10 }] });
const c = await call('POST', 'sales/customers', { name: 'Thợ thử ' + T, group: 'Thợ', phone: PH });
await call('POST', 'sales/adjs', { cid: c.id, amt: 500000, dau: true, why: 'Nợ đầu kỳ e2e' });
const TH = (await call('POST', 'sales/partners', { cid: c.id })).id;
const XE = (await call('POST', 'sales/drivers', { name: 'Xe thử ' + T })).id;
/* việc chưa giao thợ (để sau) */
const h0 = await call('POST', 'sales/invoices', { uid: 'hh5b' + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: CL, unit: 'lần', qty: 1, total: 70000 }], need: 70000, pay: { cash: 70000 }, discount: { type: 'vnd', val: 0 } });
const work = async () => call('GET', 'sales/work');
const br = bang(await chromium.launch()), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (sel) => pg.evaluate((s) => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(s)].every((e) => e.scrollWidth <= e.clientWidth + 1), sel);
  const oneLine = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent).every((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1), sel);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/hh5b-${W}-${n}.png` }) : null); /* SHOT=thư mục: chụp để xem bố cục */
  const row = (n) => pg.locator('tr', { has: pg.locator(`[aria-label="Chọn ${n}"]`) }).first();
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    /* 1 · Hàng hoá */
    await pg.fill('#q', 'thử ' + T); await w(800);
    ok(!(await row('Công ráp thử ' + T).count()), `${W}: DV-12C1 dịch vụ không còn trong bảng Sản phẩm`);
    await kb.press('Alt+6'); await w(400); await pg.fill('#dv-q', 'thử ' + T); await w(300);
    ok(/Công ráp thử/.test(await pg.locator(`[data-dv="${CL}"]`).innerText()), `${W}: DV-12C1 dịch vụ ở tab Dịch vụ (Alt+6)`);
    ok(await noX('main'), `${W}: tab Dịch vụ không tràn`);
    await kb.press('Alt+1'); await w(300);
    if (W === 1440) {
      await pg.getByTestId('b-new-more').click(); await pg.getByTestId('b-svc').click(); await w();
      await pg.fill('#sv-n', 'Phí gửi chành thử ' + T); await pg.fill('#sv-u', 'chuyến'); await pg.fill('#sv-p', '35000'); await pg.click('[data-vm=ng]'); await pg.fill('#sv-c', '20000'); await pg.focus('#sv-n'); await kb.press('Enter'); await w(1500);
      const nv = (await call('GET', 'catalog')).products.find((p) => p.name === 'Phí gửi chành thử ' + T);
      ok(nv?.svc && nv.base === 35000 && nv.costFix === 20000 && nv.sv?.vm === 'ng', '＋ Dịch vụ mới: lưu kiểu Dịch vụ, giá 35.000, trả thợ ngoài mặc định 20.000');
    }
    /* 2 · POS */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await pg.fill('[aria-label="Tìm hàng"]', 'thử ' + T); await w(600);
    ok(!(await pg.locator(`[data-pid="${CL}"]`).count()), `${W}: DV-12C3 công không lẫn trong lưới hàng POS`);
    await pg.locator(`[data-pid="${X}"]`).first().click(); await w();
    if (W < 1024) { await pg.getByRole('button', { name: 'Xem giỏ' }).first().click(); await w(); } /* điện thoại: giỏ thu gọn */
    await pg.locator(`[data-sug="${CL}"]`).first().click(); await w();
    ok(await pg.locator('[data-testid=line]').count() === 2, `${W}: nút ＋ công gợi ý trên dòng máy bơm → thêm dòng công`);
    await pg.locator('[data-who$=":"]').first().click(); await w();
    await kb.press('Alt+T'); await w(); await pg.fill('#who-q', PH.slice(-6)); await w(500);
    ok(await pg.locator(`[data-pk="${TH}"]`).count() === 1, `${W}: Đối tác ngoài: tìm theo SĐT ra thợ (khách nhóm Thợ đã gắn)`);
    ok(await noX('[data-modal] [data-testid=who]'), `${W}: hộp Người làm không tràn`);
    await pg.locator(`[data-pk="${TH}"]`).click(); await pg.fill('#who-pay', '60000'); await pg.press('#who-pay', 'Tab'); await pg.click('#who-ok'); await w();
    await shot('gio');
    ok(/Làm: Thợ thử/.test(await pg.locator('[data-who$=":"]').first().innerText()), `${W}: ô ghi "Làm: Thợ thử…"`);
    await kb.press('F8'); await w();
    await pg.fill('#sh-p', '0909000111'); await pg.fill('#sh-a', '12 Lê Lợi');
    await pg.selectOption('#sh-d', XE); await w(); await pg.fill('#sh-f', '30000'); await pg.press('#sh-f', 'Tab'); await w();
    ok(await pg.inputValue('#sh-x') === '30.000', `${W}: Trả xe tự điền = phí thu khách`);
    await pg.fill('#sh-x', '50000'); await pg.press('#sh-x', 'Tab'); await w();
    await shot('giao');
    ok(/Hỗ trợ phí giao −20\.000/.test(await pg.getByTestId('sh-fee').innerText()), `${W}: thu 30.000 / trả xe 50.000 → "Hỗ trợ phí giao −20.000"`);
    ok(await noX('[data-modal] .grid') && await oneLine('[data-testid=sh-fee] .whitespace-nowrap'), `${W}: hộp Giao hàng 2 ô không tràn, số không ngắt dòng`);
    if (W === 1440) {
      await pg.click('#sh-ok'); await w();
      await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]');
      const inv = (await call('GET', 'sales/invoices')).invoices.at(-1), ws = (await work()).rows.filter((x) => x.no === inv.no);
      ok(ws.some((x) => x.who === TH && x.pay === 60000 && x.thu === 70000) && ws.some((x) => x.src === 'giao' && x.pay === 50000 && x.thu === 30000),
        `HĐ ${inv.no}: sổ công thợ trả 60.000 thu 70.000 · phiếu giao trả xe 50.000 thu 30.000`);
      await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();
      /* 3 · Việc cần làm: chưa giao thợ → nhân viên (phím 1) */
      await kb.press('Alt+J'); await w(800);
      const rr = pg.locator(`[data-rid="wk${(await work()).rows.find((x) => x.no === h0.no).id}"]`);
      ok(/Chưa giao thợ/.test(await rr.innerText()), `Việc cần làm có "Chưa giao thợ · ${h0.no}"`);
      await rr.getByTestId('rem-go').click(); await w(); await kb.press('1'); await kb.press('Enter'); await w(1200);
      ok((await work()).rows.find((x) => x.no === h0.no).who.startsWith('u:'), 'phím 1 + Enter → giao nhân viên đầu danh sách');
      await esc();
    } else { await esc(); }
    /* 4 · Dịch vụ › Công thợ / xe */
    await pg.evaluate(() => { location.hash = '#/dich-vu?cong'; }); await w(1500);
    if (W === 1440) {
      const tr = pg.locator(`tr[data-tho="${TH}"]`);
      ok(/60\.000/.test(await tr.innerText()) && /500\.000/.test(await tr.innerText()), 'Phải trả: thợ 60.000, đang nợ cửa hàng 500.000');
      ok(/trả ở Giao nhận/.test(await pg.locator(`tr[data-tho="${XE}"]`).innerText()) && !(await pg.locator(`[data-trac="${XE}"]`).count()), 'xe ngoài: trả ở Giao nhận › Nộp tiền, không có nút Trả công');
      await pg.locator(`[data-trac="${TH}"]`).click(); await w();
      ok(await pg.locator('[data-how=no][aria-checked=true]').count() === 1, 'Trả công thợ đang nợ: mặc định Trừ vào nợ');
      await kb.press('Enter'); await w(1500);
      const cu = (await call('GET', 'sales/customers')).find((x) => x.id === c.id);
      ok(cu.debt === 440000 && /Còn/.test(await pg.getByTestId('w-tra').innerText()) && !(await pg.locator(`[data-trac="${TH}"]`).count()), 'trừ nợ: phiếu DCK, nợ thợ 500.000 → 440.000, hết phải trả');
    }
    ok(await noX('header') && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: màn Công thợ / xe không tràn ngang trang (bảng cuộn trong khung)`);
    await shot('tra');
    if (W === 390) ok(/Còn/.test(await pg.locator(`[data-tho-m="${XE}"]`).innerText()) && await oneLine('[data-testid=w-tra-m] .num'), '390: Phải trả dạng thẻ (thấy Còn, không cuộn ngang), số không ngắt dòng');
    await pg.click('[data-t=cong]'); await w();
    ok(+((await pg.getByTestId('w-sup').innerText().catch(() => '')).match(/-[\d.]+/)?.[0].replace(/\./g, '') ?? 0) <= -20000, `${W}: Công theo người: hỗ trợ phí giao có −20.000 của phiếu này (cộng cả kỳ)`);
    await shot('cong');
    ok(await oneLine('[data-testid=w-cong] .num, [data-testid=w-cong-m] .num, [data-testid=w-sup] .num'), `${W}: số trong bảng công không ngắt dòng`);
  } catch (e) { ok(false, W + ' lỗi: ' + e.message); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
