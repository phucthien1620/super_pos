/* HH-9 trên MÁY CHỦ THẬT ("đồng ý HH-9", wireframe hh-9.html · t146), Chủ · 1440 (+ 390 tab Thương hiệu): C1 Sắp hết → Cần mua (SL gợi ý tối thiểu × 2 − tồn,
   làm tròn ĐV nhập, không thêm trùng) · C2 Bỏ qua tem tất cả (hỏi lại) · C3 tab Thương hiệu: đổi tên trùng → Gộp, xoá · C4 gộp B chọn thuộc tính dùng chung, đoán giá trị ·
   C5 nhập Excel: nhóm mới (2 cấp) trùng tên nhóm có sẵn chỗ khác → chọn sẵn Đưa vào; đổi tên trùng cùng cấp → báo. Hàng / nhóm là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE, selAct } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, U = [{ n: 'lon', f: 1 }, { n: 'thùng', f: 24 }];
const mk = (id, name, x = {}) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', cat: 'dn-van', base: 10000, floor: 0, gp: {}, warranty: 'Không', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...x });
const LOW = 'low' + T, B1 = 'Nano ' + T, B2 = 'Tiền Phong ' + T;
await mk(LOW, 'Keo sắp hết ' + T, { units: U, saleUnit: 'lon', buyUnit: 'thùng', min: 20 });
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: LOW, v: 6 }] });
await mk('b1' + T, 'Băng keo A ' + T, { brand: B1 }); await mk('b2' + T, 'Băng keo B ' + T, { brand: B1 }); await mk('b3' + T, 'Ống keo ' + T, { brand: B2 });
await mk('m1' + T, `Ống thử ${T} Ø21`); await mk('m2' + T, `Ống thử ${T} Ø27`);
const pr = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = await chromium.launch(), errs = [];
const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
const txt = (s) => pg.locator(s).first().innerText().then((x) => x.replace(/\s+/g, ' ')).catch(() => '');
const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
try {
  await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
  /* C1 */
  await pg.getByTestId('tk-low').click(); await w();
  await pg.fill('[aria-label^="Tìm hàng"], #q', 'Keo sắp hết ' + T).catch(() => {}); await w(500);
  await pg.click('[data-testid=low-need]'); await w(2500);
  const nd = ((await call('GET', 'purchase')).need ?? []).find((x) => x.pid === LOW);
  ok(nd && nd.qty === 34 && nd.buy === 2, `C1 Sắp hết → Cần mua: 20 × 2 − 6 = 34 lon → 2 thùng · ${JSON.stringify(nd && { q: nd.qty, b: nd.buy })}`);
  await pg.click('[data-testid=low-need]'); await w(600);
  const body = await pg.evaluate(() => document.body.innerText);
  ok(/đã có trong Cần mua/.test(body) && ((await call('GET', 'purchase')).need ?? []).filter((x) => x.pid === LOW).length === 1, 'C1 bấm lại: không thêm trùng');
  /* C2: đổi giá → Cần in lại tem → Bỏ qua tất cả */
  const p0 = await pr('b3' + T); await call('PUT', 'catalog/products/b3' + T, { ...p0, base: 12000 });
  await pg.reload(); await w(2000); await esc();
  await pg.getByTestId('tk-tem').click(); await w();
  const n0 = await pg.locator('[data-testid=tem-skip-all]').count();
  await pg.click('[data-testid=tem-skip-all]'); await w(300); const hoi = await pg.getByTestId('sure-y').isVisible(); if (hoi) await pg.getByTestId('sure-y').click(); await w(1500);
  ok(n0 === 1 && hoi && /Bỏ qua tem \d+ hàng/.test(await txt('[role=status], [data-testid=toast-err]')) && !(await pg.getByRole('button', { name: /Cần in lại tem kệ \d/ }).count()), 'C2 Bỏ qua tất cả (hỏi lại) → hết hàng cần in lại tem');
  /* C3 tab Thương hiệu */
  await (await pg.getByTestId('tab-dm').isVisible() ? pg.getByTestId('tab-dm') : pg.getByTestId('tab-ph')).click(); await pg.getByTestId('tab-th').click(); await w();
  await pg.fill('#br-q', String(T)); await w(); await kb.press('Enter'); await w();
  ok(await pg.locator('[data-testid=br-ed]').count() === 1 && await pg.evaluate(() => document.activeElement.id) === 'br-n', 'C3 Enter mở sửa thương hiệu, focus ô tên');
  const ed = (await txt('[data-testid=br-ed] b')).trim(), other = ed === B1 ? B2 : B1;
  await pg.fill('#br-n', other.toUpperCase()); await kb.press('Enter'); await w();
  ok(/đã có: chọn Gộp/.test(await txt('[data-testid=br-err]')) && await pg.evaluate(() => document.activeElement.id) === 'br-g', 'C3 đổi tên trùng (khác hoa thường) → báo, focus nút Gộp');
  await kb.press('Enter'); await w(3000);
  const bs = await Promise.all(['b1', 'b2', 'b3'].map((x) => pr(x + T)));
  ok(bs.every((p) => p.brand === other), `C3 Gộp: 3 hàng thành ${other} (máy chủ) · ${bs.map((p) => p.brand).join(' | ')}`);
  await pg.click(`[data-br="${other}"]`); await w(); await pg.click('#br-del'); await w(300); await pg.getByTestId('sure-y').click(); await w(3000);
  ok((await Promise.all(['b1', 'b2', 'b3'].map((x) => pr(x + T)))).every((p) => !p.brand), 'C3 Xoá thương hiệu (hỏi lại): gỡ khỏi hàng, hàng giữ nguyên');
  ok(await noH(), 'C3 không tràn ngang');
  /* C4 gộp B chọn thuộc tính dùng chung */
  await pg.getByRole('tab', { name: 'Sản phẩm' }).click(); await w();
  await pg.getByRole('button', { name: /^Đang bán/ }).click().catch(() => {}); await w();
  await pg.fill('#q', `Ống thử ${T}`).catch(async () => { await pg.fill('[aria-label^="Tìm"]', `Ống thử ${T}`); }); await w(700);
  for (const id of ['m1', 'm2']) await pg.locator(`tr[data-id="${id + T}"] input[type=checkbox], [data-row="${id + T}"] input[type=checkbox]`).first().check().catch(() => {});
  await w(); await selAct(pg, 'sel-gop'); await w(500);
  if (await pg.locator('[data-kind=B]').count()) { await pg.click('[data-kind=B]'); await w(); }
  await pg.fill('#g-attr', 'đường'); await w(300); await kb.press('Enter'); await w(400);
  ok(/Dùng chung có sẵn/.test(await txt('[data-testid=g-attr-st]')), `C4 chọn thuộc tính dùng chung "Đường kính (Ø)" · ${await txt('[data-testid=g-attr-st]')}`);
  await pg.click('#g-next'); await w(800);
  const vs = await pg.locator('[data-f=b]').evaluateAll((xs) => xs.map((x) => x.value));
  ok(vs.join(',') === '21,27', `C4 giá trị đoán theo tên hàng: ${vs.join(',')}`);
  await esc();
  /* C5 nhập Excel: nhóm mới "Ống nhựa" (cấp 1) trùng tên Điện nước › Ống nhựa → chọn sẵn Đưa vào; đổi tên nhóm mới thành "Sơn" (trùng cùng cấp) → báo */
  await pg.evaluate(() => { location.hash = '#/nhap-xuat'; }); await w(900); await esc();
  await pg.click('#t-dm').catch(() => {}); await w(); await pg.click('#st-2').catch(() => {}); await w();
  const csv = (h, rs) => Buffer.from('﻿' + [h, ...rs].map((r) => r.map((x) => `"${x}"`).join(',')).join('\n'));
  await pg.setInputFiles('#file', { name: 'nhom.csv', mimeType: 'text/csv', buffer: csv(['Mã SP', 'Tên hàng', 'Nhóm hàng', 'ĐV gốc', 'Giá lẻ'], [['C5A' + T, 'Vòi sen tắm ' + T, 'Khác ' + T + ' > Ống nhựa', 'm', 5000], ['C5B' + T, 'Cọ lăn ' + T, 'Dụng cụ sơn ' + T, 'cái', 20000]]) });
  await pg.waitForSelector('[data-testid=newcat]', { timeout: 20000 }); await w(2500);
  const pa = pg.locator(`[data-path="Khác ${T} > Ống nhựa"]`);
  ok(await pa.locator('input[value=co]').isChecked() && await pa.locator('select').inputValue() === 'dn-ong', 'C5 nhóm mới "Khác › Ống nhựa" trùng tên Điện nước › Ống nhựa → chọn sẵn Đưa vào nhóm có sẵn');
  const nb = pg.locator(`[data-path="Dụng cụ sơn ${T}"] input[data-nn]`);
  await nb.fill('sơn'); await kb.press('Tab'); await w(400);
  ok(/đã có ở cùng cấp/.test(await txt('[data-testid=nc-err]')), 'C5 đổi tên nhóm mới trùng nhóm có sẵn cùng cấp (Sơn) → báo, không gửi');
  ok(await noH(), 'C5 không tràn ngang');
  await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/hh9-c5.png' }).catch(() => {});
} catch (e) { ok(false, 'lỗi ' + e.message.split('\n')[0]); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/hh9-err.png' }).catch(() => {}); }
await ctx.close();
/* 390: tab Thương hiệu không tràn */
const c2 = await br.newContext({ viewport: { width: 390, height: 844 } }), p2 = await c2.newPage();
p2.on('pageerror', (e) => errs.push(e.message));
try {
  await p2.goto(BASE + '#/hang-hoa'); await p2.waitForSelector('[data-testid=login]'); await p2.waitForTimeout(400);
  await p2.locator('[role=option]', { hasText: 'Chủ' }).click(); await p2.keyboard.type('204816', { delay: 20 }); await p2.waitForSelector('[data-testid=login]', { state: 'detached' }); await p2.waitForTimeout(1500);
  while (await p2.locator('[data-modal]').count()) { await p2.keyboard.press('Escape'); await p2.waitForTimeout(200); }
  await (await p2.getByTestId('tab-dm').isVisible() ? p2.getByTestId('tab-dm') : p2.getByTestId('tab-ph')).click(); await p2.getByTestId('tab-th').click(); await p2.waitForTimeout(400);
  ok(await p2.locator('[data-testid=br-tab]').count() === 1 && await p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '390: tab Thương hiệu không tràn ngang');
  await p2.screenshot({ path: (process.env.SHOT || '/tmp') + '/hh9-390.png' }).catch(() => {});
} catch (e) { ok(false, '390 lỗi ' + e.message.split('\n')[0]); }
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
process.exit(fail ? 1 : 0);
