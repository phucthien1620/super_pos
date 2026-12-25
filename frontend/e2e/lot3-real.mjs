/* Đợt 28/11 · Lượt 3 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-28, wireframe dot-1128.html NV-6 + HHU-1 + ANH-2), 1280 / 390 / 320. Hàng, tên là ví dụ.
   NV-6 Người dùng › "+ Người làm (không đăng nhập)" → tag không đăng nhập, không có ở màn đăng nhập, có trong người làm (giao / soạn / thợ)
   HHU-1 hàng 100g còn tồn 35 → "Đặt kg làm chính" → khung quy đổi 3,5 kg · đơn vị phụ giá cố định → theo giá chính · lưu: tồn 3,5, vốn ×10
   ANH-2 hồ sơ hàng nhiều loại: khung "Ảnh riêng từng loại" · thêm ảnh riêng một loại · POS rê chip loại → ảnh loại đó. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const jpg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDl6KKK8c/Rz//Z', 'base64'); /* JPEG 16×16 */
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, base: 50000, ...o });
const one = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = (c) => `l3${c}${W}${T}`, N = (c) => `Lượt ba ${c} ${W} ${T}`;
  const nl = 'Người làm ' + W + T;
  await call('POST', 'catalog/products', P({ id: id('g'), code: id('g').toUpperCase(), name: N('g'), units: [{ n: '100g', f: 1 }, { n: 'kg', f: 10 }, { n: 'bao', f: 250, fixed: 2600000 }], saleUnit: '100g', buyUnit: 'kg', base: 12000, costMode: 'cd', costFix: 10000 }));
  await call('POST', 'catalog/products', P({ id: id('u'), code: id('u').toUpperCase(), name: N('u'), units: [{ n: 'cái', f: 1 }, { n: 'thùng', f: 10 }], buyUnit: 'thùng',
    variants: { attrs: [{ key: 'mau', label: 'Màu', values: ['Đỏ', 'Xanh'] }], price: { 'Đỏ': 5000, 'Xanh': 5000 }, stock: { 'Đỏ': 0, 'Xanh': 0 }, ov: { 'Đỏ': { u: { 'thùng': 12 }, ugp: { 'thùng': { 'Lẻ': 55000 } } } } } }));
  await call('POST', 'inventory/adjust', { why: 'e2e lượt 3', lines: [{ pid: id('g'), v: 35 }] });
  await call('POST', 'catalog/products', P({ id: id('v'), code: id('v').toUpperCase(), name: N('v'), variants: { attrs: [{ key: 'phi', label: 'Đường kính', pre: 'Ø', values: ['20', '25'] }], price: { 20: 4500, 25: 6500 }, stock: { 20: 5, 25: 5 } } }));
  await call('POST', 'catalog/products', P({ id: id('o'), code: id('o').toUpperCase(), name: N('o'), variants: { attrs: [{ key: 'phi', label: 'Đường kính', pre: 'Ø', values: ['34', '21', '27'] }], price: { 34: 9000, 21: 4500, 27: 6500 }, stock: { 34: 1, 21: 1, 27: 1 } } }));
  await call('POST', 'catalog/products', P({ id: id('k'), code: id('k').toUpperCase(), name: N('k'), units: [{ n: 'kg', f: 1 }], saleUnit: 'kg', buyUnit: 'kg', base: 18000, small: [{ at: 0.1, pct: 10 }],
    variants: { attrs: [{ key: 'mau', label: 'Màu', values: ['Trắng', 'Vàng'] }], price: { 'Trắng': 160000, 'Vàng': 180000 }, cost: { 'Trắng': 140000 }, stock: { 'Trắng': 1, 'Vàng': 1 } } }));
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    s = 'NV-6';
    await pg.click('[aria-label="Mở menu chức năng"]'); await w(300); await pg.click('#d-users'); await w(800);
    await pg.fill('#u-name', nl); await pg.click('#u-add-nl'); await w(1200);
    ok(/Đã lưu người làm/.test(await pg.getByTestId('u-msg').innerText()) && !(await pg.locator('#new-pin').count()), `${W}: thêm người làm không đăng nhập: không PIN`);
    const us = await call('GET', 'auth/users'), pp = await call('GET', 'sales/partners'), nid = us.find((u) => u.name === nl)?.id;
    ok(/không đăng nhập/.test(await pg.locator(`[data-nl="${nid}"]`).innerText().catch(() => '')), `${W}: dòng có tag "không đăng nhập"`);
    ok(!(await lay()), `${W}: màn Người dùng không tràn`);
    ok(us.find((u) => u.name === nl)?.nl === true && pp.users.some((u) => u.name === nl), `${W}: có trong người làm (giao / soạn / thợ)`);
    s = 'NV-6b';
    const nm2 = 'Đang dùng ' + W + T, u2 = (await call('POST', 'auth/staff', { name: nm2, role: 'nv' })).user;
    await esc(); await pg.click('[aria-label="Mở menu chức năng"]'); await w(300); await pg.click('#d-users'); await w(800);
    pg.once('dialog', (dg) => void dg.accept());
    await pg.click(`[data-tonl="${u2.id}"]`); await pg.getByTestId('sure-y').click(); await w(1200);
    const u2b = (await call('GET', 'auth/users')).find((u) => u.id === u2.id);
    ok(u2b?.nl === true && /không đăng nhập/.test(await pg.locator(`[data-nl="${u2.id}"]`).innerText().catch(() => '')), `${W}: "Thôi đăng nhập" → người làm không đăng nhập`);
    ok(!(await lay()), `${W}: màn Người dùng không tràn (có nút Thôi đăng nhập)`);
    await esc();
    s = 'HHU-1';
    await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, id('g')); await pg.waitForSelector('#e-save', { timeout: 30000 }); await w(800);
    await pg.click('[data-main=kg]'); await w(500);
    const cv = await pg.getByTestId('hhu-conv').innerText();
    ok(/100g → kg/.test(cv) && /3,5 kg/.test(cv), `${W}: Đặt kg làm chính → "${cv.replace(/\s+/g, ' ').slice(0, 80)}"`);
    ok(await pg.getByTestId('hhu-fix').count() === 1, `${W}: đơn vị phụ bao giá cố định → hỏi theo giá chính`);
    await pg.click('[data-hhu=mul]'); await w(300);
    ok(!(await pg.getByTestId('hhu-fix').count()), `${W}: chọn theo giá chính → hết nhắc`);
    ok(!(await lay()), `${W}: hồ sơ hàng không tràn`);
    await pg.click('#e-save'); await w(2500);
    const g = await one(id('g'));
    ok(g.units[0].n === 'kg' && Math.abs(g.stock - 3.5) < 1e-6 && g.costFix === 100000 && !g.units.find((u) => u.n === 'bao').fixed, `${W}: máy chủ: tồn ${g.stock} kg, vốn ${g.costFix}, bao theo giá chính`);
    await esc();
    s = 'chip thứ tự';
    if (W >= 768) { /* chip lọc bảng loại ẩn trên màn hẹp */
      await pg.evaluate(() => { location.hash = '#/'; }); await w(800);
      await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, id('o')); await pg.waitForSelector('#e-save', { timeout: 30000 }); await w(800);
      const cs = (await pg.locator('[data-testid=vals-0] button').allInnerTexts()).map((x) => x.trim());
      ok(JSON.stringify(cs) === JSON.stringify(['Ø21', 'Ø27', 'Ø34']), `${W}: chip loại trong hồ sơ hàng theo thứ tự: ${cs.join(' ')}`);
      ok(/Ø21 · Ø27 · Ø34/.test(await pg.getByTestId('k-sum').innerText()), `${W}: tóm tắt thuộc tính theo thứ tự`);
      await pg.click('#v-khai'); await w(400);
      const kv = (await pg.locator('[data-testid=v1-vals] [id^=v1-]').allInnerTexts()).map((x) => x.trim());
      ok(JSON.stringify(kv) === JSON.stringify(['Ø21', 'Ø27', 'Ø34']), `${W}: Khai loại: giá trị theo thứ tự: ${kv.join(' ')}`);
      await esc();
    }
    s = 'lượng nhỏ hàng nhiều loại';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(800);
    await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, id('k')); await pg.waitForSelector('#e-save', { timeout: 30000 }); await w(800);
    if (await pg.getByTestId('card-6').getAttribute('aria-expanded') !== 'true') { await pg.getByTestId('card-6').click(); await w(400); }
    if (!(await pg.getByTestId('e-small-box').evaluate((e) => e.open))) await pg.getByTestId('e-small-box').locator('summary').click();
    await w(300);
    const fx = await pg.getByTestId('sm-fixed').innerText(), a1 = await pg.locator('#sm-e-amt-0-0').inputValue();
    ok(/160\.000/.test(fx) && /loại Trắng/.test(fx) && a1.replace(/\D/g, '') === '18000', `${W}: lượng nhỏ hàng nhiều loại theo giá loại: "${fx.replace(/\s+/g, ' ')}", 100 g = ${a1}`);
    /* LN-1 C1–C3: xem theo loại · mọi loại · dưới vốn */
    await pg.selectOption('#sm-vk', 'Vàng'); await w(300);
    const fv = await pg.getByTestId('sm-fixed').innerText(), av = await pg.locator('#sm-e-amt-0-0').inputValue(), al = await pg.getByTestId('sm-all').innerText();
    ok(/180\.000/.test(fv) && /loại Vàng/.test(fv) && av.replace(/\D/g, '') === '20000', `${W}: LN-1 xem theo loại Vàng: 100 g = ${av}`);
    ok(/Trắng 18\.000/.test(al) && /Vàng 20\.000/.test(al), `${W}: LN-1 khung Mọi loại: "${al.replace(/\s+/g, ' ')}"`);
    await pg.selectOption('#sm-vk', 'Trắng'); await w(300);
    await pg.fill('#sm-e-amt-0-0', '3000'); await kb.press('Tab'); await w(400);
    ok(/dưới vốn/.test(await pg.getByTestId('sm-low').innerText().catch(() => '')) && await pg.locator('[data-low]').count() === 1, `${W}: LN-1 mốc 3.000 dưới vốn → cảnh báo`);
    ok(!(await lay()), `${W}: LN-1 bảng lượng nhỏ không tràn`);
    await esc();
    /* LN-1 C4–C5: POS ◔ hàng nhiều loại → chọn loại → mốc; giỏ gõ 300g */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(900); await esc();
    await pg.fill('#q', N('k')); await w(700);
    const tk = pg.locator(`[data-pid="${id('k')}"]`).first();
    await tk.locator('[data-amt]').click(); await w(400);
    ok(await pg.getByTestId('amt-vk').isVisible(), `${W}: LN-1 ◔ có chip chọn loại`);
    ok(!(await lay()), `${W}: LN-1 khung ◔ không tràn`);
    await pg.locator('[data-vk="Vàng"]').click(); await w(200); await pg.locator('[data-q="100 g"]').click(); await w(600);
    const ln = pg.locator('[data-testid=line]').last();
    ok((await ln.getByTestId('ln-tot').inputValue()).replace(/\D/g, '') === '20000', `${W}: LN-1 giỏ: Vàng 100 g = ${await ln.getByTestId('ln-tot').inputValue()}`);
    if (W > 800) {
      const qi = ln.locator('[data-testid=qbox] input').first(); await qi.fill('3'); await kb.press('Tab'); await w(500); /* dòng theo mốc: gõ số = số mốc (như hàng thường) */
      ok((await ln.getByTestId('ln-tot').inputValue()).replace(/\D/g, '') === '60000', `${W}: LN-1 giỏ 3 × 100 g Vàng = ${await ln.getByTestId('ln-tot').inputValue()}`);
    }
    await pg.fill('#q', ''); await esc();
    s = 'bỏ đơn vị thứ 2 hàng nhiều loại';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(800);
    await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, id('u')); await pg.waitForSelector('#e-save', { timeout: 30000 }); await w(800);
    if (await pg.getByTestId('card-2').getAttribute('aria-expanded') !== 'true') { await pg.getByTestId('card-2').click(); await w(400); }
    s = 'bỏ đơn vị: nút ✕'; const xb = pg.locator('[aria-label="Bỏ đơn vị thùng"]');
    if (!(await xb.first().isVisible()) || W < 500) { await pg.getByText('Chung cho mọi loại', { exact: false }).first().click(); await w(500); }
    await xb.locator('visible=true').first().click({ timeout: 8000 }); await w(300);
    s = 'bỏ đơn vị: lưu'; await pg.click('#e-save'); await w(1800);
    const pu = await one(id('u')), er = await pg.locator('[role=alert]').allInnerTexts();
    ok(pu.units.length === 1 && !pu.variants.ov?.['Đỏ']?.ugp?.['thùng'] && !er.some((x) => /đơn vị/.test(x)), `${W}: bỏ đơn vị thùng → lưu được: ${pu.units.map((u) => u.n).join(',')} ${er.join(' | ').slice(0, 80)}`);
    await esc();
    s = 'ANH-2';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(800);
    await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, id('v')); await pg.waitForSelector('#e-save', { timeout: 30000 }); await w(800);
    const vb = pg.getByTestId('vimg-box');
    if (!(await vb.evaluate((e) => e.open))) await vb.locator('summary').click();
    ok(/0\/2 loại có ảnh riêng/.test(await vb.innerText()) && /dùng ảnh chung/.test(await vb.innerText()), `${W}: khung Ảnh riêng từng loại: 0/2, "dùng ảnh chung"`);
    await pg.setInputFiles('[data-testid=img-file]', { name: 'c.jpg', mimeType: 'image/jpeg', buffer: jpg }); await w(1500);
    await pg.setInputFiles('[data-vk="25"] [data-testid=vimg-file-25]', { name: 'v.jpg', mimeType: 'image/jpeg', buffer: jpg }); await w(1500);
    const im = (await one(id('v'))).imgs ?? [];
    ok(im.some((x) => !x.v) && im.some((x) => x.v === '25'), `${W}: ảnh chung + ảnh riêng Ø25 lưu ở máy chủ`);
    ok(/1\/2 loại có ảnh riêng/.test(await vb.innerText()), `${W}: khung hiện 1/2 loại có ảnh riêng`);
    ok(!(await lay()), `${W}: khung ảnh không tràn`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
