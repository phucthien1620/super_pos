/* POS-2 trên MÁY CHỦ THẬT ("đồng ý POS-2C1…C6", wireframe pos-2.html · t116):
   C1 ô hàng nút xếp dọc + nhãn BH (bấm nhãn đọc điều kiện, không thêm giỏ) + cỡ Gọn gom ảnh / thương lượng vào ⋯ · C2 thẻ khách sửa địa chỉ, đổi nhóm giá
   (chỉ bill này / lưu hồ sơ, nhân viên cần PIN Chủ) · C3 thu nợ tick HĐ tự điền, bỏ tick không nhảy sang HĐ cũ · C4 vốn / lãi từng HĐ theo vốn lúc bán,
   nhân viên không nhận · C6 hộp thông tin hàng: ngày đổi giá + Lịch sử giá. Hàng / khách là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, CID = 'p2k' + T, KN = 'Khách POS hai ' + T;
const P = (o) => ({ alias: '', spec: '', brand: '', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, cat: 'dn-van', costFix: 30000, ...o });
await call('POST', 'catalog/products', P({ id: 'p2bh' + T, code: 'P2BH' + T, name: 'Ổ cắm bảo hành ' + T, base: 50000, warranty: '6 tháng', warrantyOwn: true, warNote: 'đổi mới nếu lỗi nhà sản xuất', warNoteOwn: true }));
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: 'p2bh' + T, v: 10 }] });
await call('POST', 'sales/customers', { id: CID, name: KN, type: 'than', member: false, group: 'Thợ', phone: '0904 2' + String(T).padStart(5, '0'), limit: 1000000 });
const sell = (uid, q) => call('POST', 'sales/invoices', { uid, cid: CID, group: 'Lẻ', lines: [{ pid: 'p2bh' + T, vid: null, unit: 'cái', qty: q, total: 50000 * q }], need: 50000 * q, pay: { debt: 50000 * q }, discount: { type: 'vnd', val: 0 } });
const h1 = (await sell('p2a' + T, 1)).no, h2 = (await sell('p2b' + T, 2)).no;
const cust = async () => (await call('GET', 'sales/customers')).find((x) => x.id === CID);

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const txt = (s) => pg.locator(s).first().innerText().catch(() => '');
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const tile = () => pg.locator(`[data-pid="p2bh${T}"]`).first();
  const find = async (q) => { await pg.locator('#q').click(); await pg.fill('#q', q); await w(500); };
  const login = async (n) => {
    await pg.goto(BASE + '#/'); await w(1200);
    if (!(await pg.locator('[data-testid=login]').count())) { await esc(); await pg.locator('body').click({ position: { x: 2, y: H - 10 } }); await kb.press('Alt+u'); await w(600); } /* đổi người (như latd-real) */
    await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
    await pg.waitForSelector('[data-pid]'); await w(500); await esc();
  };
  try {
    await login('Chủ');
    /* C1 ô hàng */
    await find('o cam bao hanh ' + T);
    const ic = await tile().evaluate((t) => { const b = t.querySelector('[data-icons]'), r = t.getBoundingClientRect(); return { dir: getComputedStyle(b).flexDirection, inside: [...b.querySelectorAll('button')].every((x) => { const q = x.getBoundingClientRect(); return !q.height || (q.bottom <= r.bottom + 0.5 && q.right <= r.right + 0.5); }) }; });
    ok(ic.dir === 'column' && ic.inside, `${W}: nút trên ô xếp dọc, nằm trong ô`);
    const bh = tile().getByTestId('t-bh');
    ok(await bh.innerText() === 'BH 6 th' && /đổi mới nếu lỗi/.test(await bh.getAttribute('title')), `${W}: nhãn "BH 6 th" sau giá, rê chuột đọc điều kiện BH`);
    await bh.click(); await w();
    ok(/Bảo hành 6 tháng: đổi mới/.test(await toast()) && !(await pg.locator('[data-testid=line]').count()), `${W}: bấm nhãn BH: đọc điều kiện, không thêm vào giỏ`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: lưới không tràn ngang`);
    if (!ph) {
      await pg.evaluate(() => localStorage.setItem('spos.grid.v1', 'gon')); await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(500); await esc(); await find('o cam bao hanh ' + T);
      ok(await tile().getByTestId('t-more').isVisible() && !(await tile().getByLabel('Thương lượng giá', { exact: true }).count()), `${W}: nút ⋯ thay ảnh / thương lượng (POS-15: mọi cỡ)`);
      await tile().getByTestId('t-more').click(); await w();
      ok(/Thương lượng giá/.test(await txt('[data-testid=tmenu]')), `${W}: ⋯ mở menu (Thông tin · ảnh, Thương lượng giá…)`);
      await kb.press('Escape'); await w();
      ok(!(await pg.getByTestId('tmenu').count()) && await pg.evaluate((id) => document.activeElement?.closest('[data-pid]')?.getAttribute('data-pid') === id, 'p2bh' + T), `${W}: Esc đóng menu, con trỏ về ô`);
      await pg.evaluate(() => localStorage.setItem('spos.grid.v1', 'vua')); await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(500); await esc();
      /* C6 hộp thông tin hàng: ngày đổi giá + Lịch sử giá */
      await find('o cam bao hanh ' + T); await tile().hover(); await tile().getByTestId('t-more').click(); await w(300); await pg.getByRole('menuitem', { name: /Thông tin · ảnh/ }).click(); await w(800);
      ok(/Giá đổi \d\d\/\d\d\/\d{4}/.test(await txt('[data-testid=if-gd]')), `${W}: hộp thông tin hàng: "Giá đổi dd/mm/yyyy"`);
      await pg.click('#if-gd-ls'); await w(800);
      ok(/Lịch sử giá/.test(await pg.locator('[data-modal]').last().innerText()) && /mới → 50\.000/.test(await txt('[data-testid=ls-t]')), `${W}: Lịch sử giá: mới → 50.000`);
      await esc();
      /* C2 thẻ khách */
      await kb.press('F4'); await w(); await kb.type('khach pos hai ' + T); await w(500); await pg.locator('[data-testid=cust-list] button').first().click(); await w(500);
      await kb.press('Shift+F4'); await w(500);
      await pg.getByTestId('cc-ad-ed').click(); await w();
      await pg.fill('#ae-a0', 'Kho P2 ' + T); await pg.click('#ae-add'); await w(); await kb.press('Control+Enter'); await w();
      ok(/Địa chỉ trống/.test(await txt('[data-testid=ae-err]')), `${W}: thêm dòng địa chỉ trống → báo, không lưu`);
      await pg.fill('#ae-a1', 'Công trình P2 ' + T); await kb.press('Control+Enter'); await w(800);
      const c1 = await cust();
      ok(c1.addrs.map((a) => a.addr).join('|') === `Kho P2 ${T}|Công trình P2 ${T}` && /\(\+1 địa chỉ giao\)/.test(await txt('[data-testid=cc-ad]')), `${W}: sửa địa chỉ lưu máy chủ, thẻ hiện "+1 địa chỉ giao"`);
      await pg.getByTestId('cc-g-ed').click(); await w();
      await pg.selectOption('#ge-g', 'Đại lý'); await pg.locator('#ge-g').focus(); await kb.press('Enter'); await w(600);
      ok(/bill này: Đại lý/.test(await txt('[data-testid=cc-g]')) && (await cust()).group === 'Thợ' && /tính lại theo nhóm Đại lý · chỉ bill này/.test(await toast()), `${W}: Chỉ bill này: bill theo Đại lý, hồ sơ giữ Thợ`);
      await esc();
      /* C4 vốn / lãi từng HĐ (Chủ) */
      await pg.getByLabel('Xem vốn lãi').click(); await w();
      await kb.press('Alt+o'); await w(800);
      await pg.getByTestId('h-list').getByText('HĐ ' + h2).click(); await w();
      /* vốn hiện theo cách hiện vốn của cửa hàng (số hoặc mã vốn chữ) → so % lãi + đúng chữ như cột vốn */
      const vc = await txt('[data-testid=h-lines] [data-c]');
      ok(!!vc && vc !== (await txt('[data-testid=h-lines] [data-p]')) && (await txt('[data-testid=h-cost]')).includes('Vốn HĐ ' + vc), `${W}: dòng HĐ có cột Vốn / Lãi, Vốn HĐ = vốn dòng (một dòng): ` + await txt('[data-testid=h-lines]'));
      ok(/Lãi HĐ .* \(40%\)/.test(await txt('[data-testid=h-cost]')) && /theo vốn lúc bán/.test(await txt('[data-testid=h-day]')), `${W}: Vốn HĐ · Lãi HĐ (%) · Hôm nay theo vốn lúc bán: ` + await txt('[data-testid=h-cost]') + ' / ' + await txt('[data-testid=h-day]'));
      await esc(); await pg.getByLabel('Xem vốn lãi').click(); await w();
      /* C3 thu nợ tick HĐ */
      await kb.press('Alt+d'); await w(400); await pg.getByTestId('debt-list').getByText(KN).click(); await w(900);
      const rows = await pg.getByTestId('debt-inv').locator('input[type=checkbox]').count(), i2 = rows - 1; /* cũ trước: h1 rồi h2 */
      await pg.check('#dk-' + i2); await w();
      ok(await pg.inputValue('#da-' + i2) === '100.000' && await pg.inputValue('#dp-cash') === '100.000' && await pg.getByTestId('dp-auto').isVisible(), `${W}: tick HĐ ${h2} → thu đủ 100.000, tiền mặt tự điền`);
      await pg.uncheck('#dk-' + i2); await w();
      ok(await pg.inputValue('#dp-cash') === '' && await pg.inputValue('#da-0') === '' && /chưa tick/.test(await txt('[data-testid=debt-mode]')), `${W}: bỏ tick → tiền tự điền xoá, không nhảy sang HĐ cũ nhất`);
      await pg.check('#dk-' + i2); await pg.fill('#da-' + i2, '70000'); await kb.press('Tab'); await w();
      ok(await pg.isChecked('#dk-' + i2) && await pg.inputValue('#dp-cash') === '70.000', `${W}: thu một phần 70.000: giữ tick, tiền mặt theo`);
      await pg.locator('#dk-' + i2).focus(); await kb.press('Control+Enter'); await pg.waitForSelector('[data-testid=debt-rcp]'); await w();
      ok((await cust()).debt === 80000, `${W}: máy chủ gạch 70.000 vào HĐ ${h2}, còn nợ 80.000 (HĐ ${h1} giữ nguyên)`);
      await esc();
      /* C2 nhân viên lưu nhóm giá vào hồ sơ: PIN Chủ */
      await login('Lan');
      await kb.press('F4'); await w(); await kb.type('khach pos hai ' + T); await w(500); await pg.locator('[data-testid=cust-list] button').first().click(); await w(500);
      await kb.press('Shift+F4'); await w(500); await pg.getByTestId('cc-g-ed').click(); await w();
      await pg.selectOption('#ge-g', 'Đại lý'); await pg.check('#ge-save'); await pg.click('#ge-ok'); await w(500);
      ok(await pg.locator('#pin-in').count() === 1, `${W}: nhân viên lưu nhóm giá vào hồ sơ → hỏi PIN Chủ`);
      if (await pg.locator('[data-modal]').last().getByRole('radio', { name: 'Chủ' }).count()) await pg.locator('[data-modal]').last().getByRole('radio', { name: 'Chủ' }).click();
      await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(1000);
      ok((await cust()).group === 'Đại lý' && /^Đại lý$/.test((await txt('[data-testid=cc-g]')).trim()), `${W}: có PIN Chủ: máy chủ lưu nhóm Đại lý vào hồ sơ`);
      await esc();
      await kb.press('Alt+o'); await w(800); await pg.getByTestId('h-list').getByText('HĐ ' + h2).click(); await w();
      ok(!(await pg.getByTestId('h-cost').count()) && !(await pg.locator('[data-testid=h-lines] [data-c]').count()), `${W}: nhân viên: không cột / ô vốn`);
      const { call: lan } = await asUser('Lan');
      ok(!(await lan('GET', 'sales/invoices')).invoices.some((h) => h.lines.some((l) => 'c' in l)), `${W}: máy chủ không gửi vốn cho nhân viên ngoài`);
      await esc();
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAIL ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
