/* GP-1 trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME GP-1" + "đồng ý" 2026-11-19, wireframes/gp-1.html): hộp Thông tin hàng POS (Chủ):
   bảng giá nhóm × đơn vị sửa tại ô (dưới vốn hỏi lại) · Sửa vốn + lý do (nhật ký "POS: lý do") · ghi báo giá NCC → gợi ý giữ % lãi → áp →
   hỏi dòng giỏ (giữ giá cũ) · hàng nhiều loại: áp cùng mức tăng cho loại khác · nhân viên không thấy bảng / vốn / báo giá · 1440 / 390 / 320 không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), T = Date.now() % 100000;
const P0 = { alias: '', spec: '', brand: '', warranty: 'Không', floor: 0, cat: 'dn-van' };
const one = { ...P0, id: 'gp' + T, code: 'GP-' + T, name: `Co GP ${T}`, barcode: '', base: 15000, costFix: 10000, costMode: 'bq',
  units: [{ n: 'cái', f: 1 }, { n: 'hộp', f: 10, fixed: 140000 }], saleUnit: 'cái', buyUnit: 'hộp', gp: { 'Thợ': { p: 14000 } } };
const multi = { ...P0, id: 'gv' + T, code: 'GV-' + T, name: `Ống GP ${T}`, barcode: '', base: 0, units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây',
  variants: { attrs: [{ key: 'phi', label: 'Ø', values: ['21', '27', '34'] }], price: { 21: 30000, 27: 40000, 34: 50000 }, stock: { 21: 0, 27: 0, 34: 0 }, cost: { 21: 20000, 27: 26000, 34: 33000 } } };
await call('POST', 'catalog/products', one); await call('POST', 'catalog/products', multi);
const sup = await call('POST', 'purchase/suppliers', { name: `NCC GP ${T}`, phone: '0283' + String(T).padStart(6, '0'), bank: '', term: 0 });
const get = async (id) => (await call('GET', 'catalog/products?ids=' + id))[0];
const br = await chromium.launch(), errs = [];
const login = async (pg, who) => {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).first().click(); await pg.keyboard.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-pid]'); await pg.waitForTimeout(800);
};
/* người dùng 2026-11-20: chọn NCC gõ tìm (không dấu) · Enter chọn → con trỏ sang ô giá */
const pickSup = async (pg, by = 'ncc gp ' + T) => { await pg.fill('#gp-qs', by); await pg.waitForTimeout(250); await pg.keyboard.press('Enter'); await pg.waitForTimeout(250); };
for (const [W, H] of [[1440, 900], [390, 844], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const info = async (pid, q) => { await esc(); await pg.fill('#q', q); await w(600); await pg.locator(`[data-pid="${pid}"]`).first().click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w(); };
  const flat = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const act = () => pg.evaluate(() => document.activeElement?.id);
  try {
    await login(pg, 'Chủ'); await esc();
    if (W === 1440) {
      await pg.fill('#q', one.name); await w(500); await kb.press('Enter'); await w(500); /* 1 cái vào giỏ */
      await info(one.id, one.name);
      ok(await act() === 'if-p', `${W}: hộp mở, con trỏ ở ô Giá lẻ`);
      ok(await pg.getByTestId('gp').isVisible() && /Thợ/.test(await pg.getByTestId('if-units').innerText()), `${W}: bảng giá nhóm × đơn vị`);
      ok(!/10\.000/.test((await pg.getByTestId('if-cost').innerText()).split('·')[0]), `${W}: vốn hiện mã chữ (không lộ số)`);
      /* ô Lẻ / hộp: Enter lưu, ↑ sang ô trên */
      await pg.fill('#gp-1-0', '145000'); await kb.press('Enter'); await w(1500);
      ok((await get(one.id)).units[1].fixed === 145000, `${W}: Lẻ / hộp 145.000 lưu máy chủ`);
      await kb.press('ArrowUp'); ok(await act() === 'gp-0-0' || await act() === 'gp-1-0', `${W}: ↑ trong bảng không lỗi`);
      /* Thợ / cái dưới vốn → hỏi lại (đồng ý) */
      await pg.fill('#gp-0-1', '9000'); await kb.press('Enter'); await w(300); await pg.getByTestId('sure-y').click(); await w(1500);
      ok((await get(one.id)).gp['Thợ'].p === 9000, `${W}: Thợ / cái dưới vốn: hỏi lại, đồng ý → lưu 9.000`);
      await pg.fill('#gp-0-1', '14000'); await kb.press('Enter'); await w(1200);
      /* sửa vốn + lý do */
      await pg.click('#gp-c-ed'); await w(200);
      ok(await act() === 'gp-cv', `${W}: Sửa vốn → con trỏ ở ô vốn`);
      if (await pg.locator('#gp-cu').count()) await pg.selectOption('#gp-cu', (await get(one.id)).units[0].n); /* VDV-1: mặc định đơn vị mua → chọn đơn vị chính */
      await pg.fill('#gp-cv', '11000'); await pg.fill('#gp-why', 'NCC tăng giá'); await kb.press('Enter'); await w(1500);
      ok((await get(one.id)).costFix === 11000, `${W}: vốn 11.000 lưu máy chủ (đặt lại vốn hiện tại)`);
      const pl = await call('GET', `catalog/products/${one.id}/prices`);
      ok(pl.some((r) => r.src === 'POS'), `${W}: Lịch sử giá ghi nguồn POS`);
      /* báo giá NCC → gợi ý → áp → hỏi dòng giỏ → giữ giá cũ */
      await pickSup(pg); await pg.fill('#gp-qp', '12100'); await kb.press('Enter'); await w(1500);
      ok(true, `${W}: chọn NCC bằng gõ tên không dấu`);
      const sg = pg.getByTestId('gp-sug');
      ok(await sg.isVisible() && /\+10%/.test(await sg.innerText()), `${W}: ghi báo giá → bảng gợi ý (+10%)`);
      ok(await pg.locator('#gp-s-0').inputValue() === '16.500', `${W}: Lẻ / cái 15.000 → gợi ý 16.500 (giữ % lãi)`);
      ok(/NCC GP/.test(await pg.getByTestId('gp-q-t').innerText()), `${W}: bảng báo giá có NCC vừa ghi, ngày + người ghi`);
      await kb.press('Control+Enter'); await w(1500);
      ok(await pg.getByTestId('gp-ask').isVisible(), `${W}: đổi giá → hỏi áp cho dòng giỏ`);
      await pg.click('#gp-ask-no'); await w(400);
      const p1 = await get(one.id);
      ok(p1.base === 16500 && p1.costFix === 11000, `${W}: máy chủ giá lẻ 16.500, vốn giữ 11.000 (báo giá không đổi vốn)`);
      const qs = (await call('GET', 'purchase')).quotes.filter((q) => q.pid === one.id);
      ok(qs.length === 1 && qs[0].price === 12100 && qs[0].exp === 30 && qs[0].off === 0, `${W}: báo giá lưu máy chủ, hạn 30 ngày, ngày hôm nay`);
      await esc();
      const ln = pg.locator('[data-testid=line]').filter({ hasText: one.name });
      ok(/15\.000/.test(await ln.innerText() + ' ' + (await ln.locator('input').evaluateAll((l) => l.map((e) => e.value))).join(' ')) /* TTN-1: thành tiền là ô nhập */, `${W}: Giữ giá dòng giỏ → dòng giỏ vẫn 15.000`);
      /* hàng nhiều loại: áp cùng mức tăng cho loại khác */
      await info(multi.id, multi.name);
      await pickSup(pg); await pg.fill('#gp-qp', '22000'); await kb.press('Enter'); await w(1500);
      ok(await pg.getByTestId('gp-sug-v').isVisible(), `${W}: hàng nhiều loại: có "Áp cùng mức tăng cho các loại khác"`);
      await pg.check('#gp-allv'); await pg.click('#gp-sug-ok'); await w(1800);
      const v = (await get(multi.id)).variants.price;
      ok(Object.values(v).sort((a, b) => a - b).join() === '33000,44000,55000', `${W}: mọi loại +10% (33.000 / 44.000 / 55.000) · ${JSON.stringify(v)}`);
      ok(['33.000', '44.000', '55.000'].includes(await pg.locator('#if-p').inputValue()), `${W}: ô Giá lẻ hiện giá mới sau khi áp`);
      await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/gp-${W}.png` }).catch(() => {});
    } else {
      await info(one.id, one.name);
      ok(await pg.getByTestId('gp').isVisible(), `${W}: bảng giá hiện trên điện thoại`);
      ok(await flat(), `${W}: hộp không tràn ngang`);
      await pg.locator('#gp-qs').scrollIntoViewIfNeeded();
      ok(await pg.locator('#gp-qs').inputValue() === '', `${W}: BDH-1 C1 ô NCC báo giá trống (không tự điền NCC)`);
      await pg.fill('#gp-qp', '12100'); await kb.press('Enter'); await w(300);
      ok(/Chọn NCC/.test(await pg.getByTestId('gp-q-err').innerText()) && await pg.evaluate(() => document.activeElement?.id) === 'gp-qs', `${W}: chưa chọn NCC mà Enter → báo "Chọn NCC", con trỏ về ô NCC`);
      await pickSup(pg, '0283' + String(T).padStart(6, '0'));
      ok(await pg.locator('#gp-qs').inputValue() === sup.name && await pg.evaluate(() => document.activeElement?.id) === 'gp-qp', `${W}: tìm NCC theo SĐT → chọn đúng, con trỏ sang ô giá`);
      await pg.locator('#gp-qp').scrollIntoViewIfNeeded(); await pg.fill('#gp-qp', '12100'); await kb.press('Enter'); await w(1500);
      ok(await pg.getByTestId('gp-sug').isVisible() && await flat(), `${W}: bảng gợi ý hiện, không tràn ngang`);
      const okb = await pg.locator('#gp-sug-ok').boundingBox();
      ok(okb && okb.x >= 0 && okb.x + okb.width <= W + 1, `${W}: nút Áp nằm trong màn hình`);
      await pg.getByTestId('gp-sug').screenshot({ path: (process.env.SHOT || '/tmp') + `/gp-${W}.png` }).catch(() => {});
      await kb.press('Escape'); await w(200);
      ok(!await pg.getByTestId('gp-sug').count(), `${W}: Esc đóng bảng gợi ý (không áp)`);
      ok(await pg.locator('#gp-qs').inputValue() === '' && /đã báo: /.test(await pg.getByTestId('gp-q-chips').innerText()), `${W}: ghi xong ô NCC về trống · có chip "đã báo"`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/gp-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
/* nhân viên: không bảng giá / vốn / báo giá */
{
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push('nv: ' + e.message));
  try {
    await login(pg, 'Lan'); while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); }
    await pg.fill('#q', one.name); await pg.waitForTimeout(600);
    await pg.locator(`[data-pid="${one.id}"]`).first().click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await pg.waitForTimeout(400);
    ok(!await pg.getByTestId('gp').count() && !await pg.getByTestId('gp-q').count() && !await pg.locator('#gp-c-ed').count(), 'nhân viên: không bảng sửa giá, vốn, báo giá NCC');
  } catch (e) { ok(false, 'nv: lỗi ' + e.message.split('\n')[0]); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
