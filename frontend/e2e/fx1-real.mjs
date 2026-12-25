/* Sửa lỗi FX-1 trên MÁY CHỦ THẬT: báo giá có hàng tự do → in thấy hàng tự do → lập bill ở POS → giỏ có hàng tự do → thanh toán được ·
   linh kiện sửa: chỉ hàng đang bán, có giá; bill trả sửa thanh toán được. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
await call('POST', 'sales/customers', { id: 'cfx' + T, name: 'Khách FX ' + T, type: 'than', member: false, group: 'Lẻ', phone: '0907 1' + String(T).padStart(5, '0').slice(-4), limit: 0 });
const q = (await call('POST', 'docs', { uid: 'fx' + T, kind: 'quote', cid: 'cfx' + T, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, price: 24000 }],
  free: [{ name: 'Bóng RĐ 15W ' + T, unit: 'cái', qty: 2, price: 60000 }], days: 7 })).doc;
const mk = async (k) => (await call('POST', 'docs', { uid: 'fx' + k + T, kind: 'quote', cid: 'cfx' + T, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, price: 24000 }],
  free: [{ name: `Bóng ${k} ${T}`, unit: 'cái', qty: 2, price: 60000 }], days: 7 })).doc;
const q2 = await mk('Q2'), q3 = await mk('Q3');
await call('POST', `docs/${q2.no}/act`, { a: 'result', cq: [1, 2], why: '' });
await call('POST', `docs/${q3.no}/act`, { a: 'result', cq: [1, 2], why: '' });
const o3 = (await call('POST', 'docs', { uid: 'fxo' + T, kind: 'order', cid: 'cfx' + T, from: q3.no, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, price: 24000 }], free: [{ name: `Bóng Q3 ${T}`, unit: 'cái', qty: 2, price: 60000 }], dep: 0, b1: 'none' })).doc;
/* linh kiện: một hàng đang bán, một hàng lưu trữ (tên chung "Ron FX") */
const LK = (id, name) => ({ id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', cat: 'dn-van', base: 15000, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
await call('POST', 'catalog/products', LK('ronb' + T, 'Ron FX bán ' + T));
await call('POST', 'catalog/products', LK('ronl' + T, 'Ron FX lưu ' + T));
await call('PUT', 'catalog/products/ronl' + T, { ...LK('ronl' + T, 'Ron FX lưu ' + T), st: 'luu' });
const sc = await call('POST', 'svc/sc', { name: 'Khách FX ' + T, phone: '0907 1' + String(T).padStart(5, '0').slice(-4), hen: new Date(Date.now() + 864e5).toLocaleDateString('sv'),
  items: [{ name: 'Máy bơm FX', kind: 'sc', tt: 'Trầy' }, { name: 'Quạt FX', kind: 'sc', tt: 'Cũ' }] });
for (const i of [0, 1]) await call('POST', `svc/sc/${sc.no}/step`, { i, a: 'kiem' });
await call('PUT', 'catalog/products/ronb' + T, { ...LK('ronb' + T, 'Ron FX bán ' + T), st: 'ban' });
const br = await chromium.launch(), errs = [];
const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message));
try {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[aria-label="Danh sách phiếu"]');
  await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: q.no }).click(); await w(600);
  await pg.getByTestId('q-more').click(); await pg.click('#q-print'); await w(800);
  ok((await pg.locator('.prt').first().innerText()).includes('Bóng RĐ 15W ' + T), 'in báo giá: có hàng tự do');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await pg.getByRole('button', { name: /Khách chốt: lập bill ở POS/ }).click(); await w(2000);
  const cart = await pg.locator('main').innerText();
  ok(cart.includes('Bóng RĐ 15W ' + T), 'lập bill: giỏ có hàng tự do · ' + cart.replace(/\s+/g, ' ').slice(0, 200));
  await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await w(2500);
  ok(await pg.getByTestId('rcp-saved').count() > 0, 'thanh toán bill có hàng tự do');
  /* báo giá đã chốt (có hàng tự do) → lập bill */
  const pick = async (no, tab) => { await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[aria-label="Danh sách phiếu"]'); await w(800);
    if (tab) await pg.getByRole('tab', { name: tab }).click(); await w(400);
    await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: no }).click(); await w(600); };
  await pick(q2.no);
  await pg.getByRole('button', { name: 'Lập bill phần chốt ở POS' }).click(); await w(700);
  await w(1300);
  ok((await pg.locator('main').innerText()).includes('Bóng Q2 ' + T), 'báo giá đã chốt → lập bill: giỏ có hàng tự do');
  await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await w(2500);
  ok(await pg.getByTestId('rcp-saved').count() > 0, 'thanh toán bill báo giá đã chốt');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  /* đơn đặt từ báo giá (hàng tự do → mã tạm): in + lập bill */
  await pg.reload(); await w(2000); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await pick(o3.no, /Đơn đặt/);
  await pg.click('#o-more'); await pg.getByRole('menuitem', { name: 'In phiếu đặt' }).click(); await w(800);
  ok((await pg.locator('.prt').first().innerText()).includes('Bóng Q3 ' + T), 'in phiếu đặt: có hàng tự do');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/fx1-order.png' });
  /* in tạm: hàng thường không có dòng "- " rỗng dưới tên */
  await pg.evaluate(() => { location.hash = '#/'; }); await w(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await pg.locator('[data-pid="keo"]').first().click(); await w(400);
  await kb.press('Alt+p'); await w(900);
  const tp = await pg.locator('.prt').first().innerText().catch(() => '');
  ok(/TẠM TÍNH/.test(tp) && !/^\s*-\s*$/m.test(tp), 'in tạm: không còn dòng "-" rỗng dưới tên hàng · ' + tp.replace(/\s+/g, ' ').slice(0, 120));
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  /* báo giá sửa: linh kiện có giá, không có hàng lưu trữ, tổng khách trả */
  await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, sc.no); await w(1500);
  const card = (i) => pg.locator(`[data-it="${sc.no}-${i + 1}"]`);
  await card(0).locator('[data-go=bg]').click(); await w(300);
  await pg.fill('#bg-kt', 'mòn ron'); await pg.fill('#bg-c', '50000'); await pg.fill('#bg-l', 'Ron FX'); await w(500);
  const opts = await pg.locator('[role=option]').allInnerTexts();
  ok(opts.some((t) => t.includes('Ron FX bán') && /15\.000đ\/cái/.test(t)) && !opts.some((t) => t.includes('Ron FX lưu')), 'linh kiện: có giá trong danh sách, không có hàng lưu trữ · ' + opts.join(' | ').slice(0, 120));
  await kb.press('Enter'); await w(300);
  await pg.fill('#bg-q-0', '2'); await kb.press('Tab'); await w(200);
  ok(/công 50\.000đ \+ linh kiện 30\.000đ = 80\.000đ/.test(await pg.getByTestId('bg-sum').innerText()), 'báo giá: công + linh kiện = tổng khách trả');
  await pg.click('#bg-ok'); await w(900);
  ok(/Ron FX bán[^\n]*\s2\s+cái\s+30\.000/.test(await card(0).getByTestId('it-bg').innerText()) && /Tổng khách trả\s+80\.000đ/.test(await card(0).getByTestId('it-bg').innerText()), 'thẻ món: bảng linh kiện thẳng cột (SL · ĐVT · tiền) + tổng (DV-9C5)');
  /* linh kiện bị lưu trữ sau khi báo giá → trả khách báo trước, không vào giỏ */
  for (const a of ['dong', 'xong']) await call('POST', `svc/sc/${sc.no}/step`, { i: 0, a, ...(a === 'dong' ? { who: '' } : {}) });
  await call('PUT', 'catalog/products/ronb' + T, { ...LK('ronb' + T, 'Ron FX bán ' + T), st: 'luu' });
  await pg.reload(); await w(2000); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, sc.no); await w(1500);
  ok(/đã ngừng bán \/ lưu trữ/.test(await card(0).getByTestId('it-bg').innerText()), 'thẻ món: linh kiện đã lưu trữ có nhãn');
  await pg.getByTestId('sc-tra').click(); await w(400);
  await pg.fill('#tr-sc', sc.no); await pg.fill('#tr-q', `${sc.no}-1`); await kb.press('Enter'); await w(200);
  await pg.click('#tr-ok'); await w(800);
  ok(/Ron FX bán .* đã ngừng bán \/ lưu trữ/.test(await pg.locator('body').innerText()) && await pg.evaluate(() => location.hash !== '#/'), 'trả khách: linh kiện lưu trữ → báo trước, chưa đưa vào giỏ');
  await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/fx1-sc.png' });
} catch (e) { ok(false, 'lỗi ' + e.message.split('\n').slice(0, 4).join(' | ')); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/fx1-err.png' }); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `fx1-real: ${fail} FAIL` : 'fx1-real: ALL PASS');
process.exit(fail ? 1 : 0);
