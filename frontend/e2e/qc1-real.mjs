/* QC-1 · NH-3 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-29, wireframe qc-1.html), 1280 / 390 / 320. Hàng, số là ví dụ.
   W1 hồ sơ hàng: quy cách 20 cái/hộp · 20 hộp/thùng (= 400) → Tạo đơn vị mua → máy chủ lưu qc + đơn vị thùng 400, mua mặc định thùng
   · W2 phiếu nhập: quy cách dưới tên, "= 40 hộp = 800 cái", bảng không cuộn ngang (1280) / dạng thẻ (điện thoại), ⓘ nguồn giá, công nợ gọn mở được
   · W5 đơn mua + phiếu kiểm đếm có quy cách · POS không hiện quy cách · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, base: 5000, ...o });
const one = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = `qc${W}${T}`, N = `Mũi khoan quy cách ${W} ${T}`, SN = `NCC quy cách ${W} ${T}`;
  await call('POST', 'catalog/products', P({ id, code: id.toUpperCase(), name: N }));
  const sid = (await call('POST', 'purchase/suppliers', { name: SN })).id;
  await call('PUT', 'catalog/products/' + id, P({ id, code: id.toUpperCase(), name: N, units: [{ n: 'cái', f: 1 }, { n: 'thùng', f: 400 }] })); /* đơn mua theo thùng (tạo trước khi đăng nhập để máy đã có) */
  const dm = (await call('POST', 'purchase/orders', { orders: [{ sid, lines: [{ pid: id, vid: null, unit: 'thùng', qty: 2, price: 1000000 }] }] })).nos[0];
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    s = 'W1 hồ sơ hàng';
    await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, id); await pg.waitForSelector('#e-save', { timeout: 30000 }); await w(800);
    if (await pg.locator('[data-card="4"] h3 button').getAttribute('aria-expanded') !== 'true') { await pg.locator('[data-card="4"] h3 button').click(); await w(400); }
    await pg.click('#e-qc-add'); await pg.fill('#e-qc-q-0', '20'); await pg.fill('#e-qc-n-0', 'hộp');
    await pg.click('#e-qc-add'); await pg.fill('#e-qc-q-1', '20'); await pg.fill('#e-qc-n-1', 'thùng'); await kb.press('Tab'); await w(300);
    ok((await pg.getByTestId('e-qc-txt').innerText()) === '= 20 cái/hộp · 20 hộp/thùng (400 cái/thùng)', `${W}: hồ sơ hàng: ${await pg.getByTestId('e-qc-txt').innerText()}`);
    await pg.click('#e-qc-unit'); await w(300);
    ok(!(await lay()), `${W}: thẻ Kho & vốn không tràn`);
    await pg.click('#e-save'); await w(1800);
    const p1 = await one(id);
    ok((p1.qc ?? []).map((x) => x.q + ' ' + x.n).join() === '20 hộp,20 thùng' /* PostgreSQL jsonb đổi thứ tự khoá */ && p1.units.find((u) => u.n === 'thùng')?.f === 400 && p1.buyUnit === 'thùng', `${W}: máy chủ: qc + đơn vị thùng 400, mua theo thùng`);
    await esc();
    s = 'POS không quy cách';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(900); await esc();
    await pg.fill('#q', N); await w(700);
    ok(!/hộp\/thùng/.test(await pg.locator(`[data-pid="${id}"]`).first().innerText()), `${W}: POS không hiện quy cách`);
    await pg.fill('#q', '');
    s = 'W2 phiếu nhập';
    await kb.press('Alt+n'); await w(900);
    if (await pg.locator('#pn-cont').count()) { await kb.press('Escape'); await w(300); }
    await pg.fill('#pn-sup', SN); await w(400); await kb.press('Enter'); await w(500);
    await pg.fill('#pn-f', N); await w(600); await kb.press('Enter'); await w(400); await kb.type('2'); await kb.press('Enter'); await w(300); await kb.type('60000'); await kb.press('Enter'); await w(500);
    ok(/20 cái\/hộp · 20 hộp\/thùng/.test(await pg.getByTestId('pn-qc-0').innerText().catch(() => '')), `${W}: dòng phiếu nhập có quy cách`);
    ok((await pg.getByTestId('pn-qcv-0').innerText().catch(() => '')) === '= 40 hộp = 800 cái', `${W}: quy đổi "${await pg.getByTestId('pn-qcv-0').innerText().catch(() => '')}"`);
    const tv = await pg.evaluate(() => { const t = document.querySelector('[data-testid=pn-tw]'); return [t.scrollWidth, t.clientWidth]; }), tw = tv[0] <= tv[1] + 1;
    ok(tw && !(await lay()), `${W}: bảng dòng hàng không cuộn ngang, hộp không tràn (${tv.join('/')})`);
    if (ph) {
      ok(await pg.getByTestId('pn-hd-sum').isVisible(), `${W}: điện thoại: đầu phiếu thành thẻ tóm tắt`);
      const nb = await pg.locator('[data-testid=pn-table] tbody tr').first().locator('b').first().boundingBox();
      ok(nb && nb.x >= 0 && nb.x + nb.width <= W, `${W}: điện thoại: thấy tên hàng (dạng thẻ)`);
    }
    await pg.locator('[data-testid=pn-i-0] summary').click(); await w(300);
    ok(await pg.getByTestId('pn-src').first().isVisible(), `${W}: ⓘ mở nguồn giá`);
    await pg.locator('[data-testid=pn-i-0] summary').click(); await w(200);
    await pg.getByTestId('pn-debt-sum').click(); await w(300);
    ok(await pg.getByTestId('pn-d1').isVisible(), `${W}: công nợ gọn bấm mở bảng`);
    ok(!(await lay()), `${W}: phiếu nhập không tràn sau khi mở`);
    await pg.getByRole('button', { name: 'Lưu tạm' }).click().catch(() => {}); await w(600); await esc();
    s = 'W5 đơn mua + kiểm đếm';
    await pg.evaluate((n) => { location.hash = '#/mua-hang?no=' + n; }, dm); await w(1800);
    ok(/20 cái\/hộp · 20 hộp\/thùng/.test(await pg.getByTestId('qc-sub').first().innerText().catch(() => '')), `${W}: đơn mua có quy cách`);
    await pg.getByTestId('po-recv').click(); await w(1200);
    if (await pg.locator('#pn-cont').count()) { await kb.press('Escape'); await w(300); }
    await pg.getByTestId('pn-kd').click(); await w(800);
    const pv = await pg.locator('[data-modal]').last().innerText();
    ok(/quy cách 20 cái\/hộp/.test(pv) && /800 cái/.test(pv), `${W}: phiếu kiểm đếm có quy cách + quy đổi`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
await new Promise((r) => setTimeout(r, 3000)); /* nháp tự lưu gửi máy chủ có trễ */
for (const d of (await call('GET', 'drafts')).filter((d) => d.kind === 'pn')) await call('DELETE', 'drafts/' + encodeURIComponent(d.id)).catch(() => {}); /* dọn phiếu nhập nháp: bộ chạy sau không gặp "Tiếp tục nháp?" */
process.exit(fail ? 1 : 0);
