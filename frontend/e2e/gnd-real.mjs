/* Lỗi 2026-12-05 trên MÁY CHỦ THẬT (giá lẻ mới sau phiếu nhập bị máy khác đè về giá cũ) · 1280: máy này mở POS sẵn, "máy khác" (lệnh API) nhập phiếu đầu tiên rồi đổi giá 2 lần
   → máy này nhận đủ 2 lần (thấy giá mới nhất) và KHÔNG gửi hồ sơ hàng đó lên máy chủ (trước: tưởng sửa dở, gửi bản cũ đè mỗi ~3 giây). Tên / giá là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, A = `gd${T}`, NM = `Bec GND ${T}`;
await call('POST', 'catalog/products', { id: A, code: A.toUpperCase(), name: NM, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 40000, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
await call('POST', 'inventory/adjust', { why: 'e2e GND', lines: [{ pid: A, vid: '', v: 5 }] });
const br = await chromium.launch(), errs = [], puts = [];
const pg = await (await br.newContext({ viewport: { width: 1280, height: 900 } })).newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message));
pg.on('request', (r) => { if (r.method() === 'PUT' && r.url().includes('/catalog/products/' + A)) puts.push(r.url()); });
const price = async (v) => { const p = (await call('GET', 'catalog/products?ids=' + A))[0]; await call('PUT', 'catalog/products/' + A, { ...p, base: v }); };
const card = () => pg.locator(`[data-pid="${A}"]`).first().innerText().then((x) => x.replace(/\s+/g, ' ')).catch(() => '');
try {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1500);
  const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC GND ' + T, phone: '0282' + String(T).padStart(6, '0').slice(-6), term: 30 })).id;
  await call('POST', 'purchase/receipts', { uid: 'gnd-' + T, sid, lines: [{ pid: A, vid: null, unit: 'cái', qty: 10, price: 30000, dT: '%', dV: 0, upd: true }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
  await w(5000); /* phiếu nhập đầu tiên của hàng → máy chủ trả thêm ô inAt (ngày nhập) mà máy này chưa có */
  await price(50000); await w(5000);
  await pg.fill('#q', NM); await w(800);
  ok(/50\.000/.test(await card()), `máy khác đổi giá 40.000 → 50.000: POS thấy "${(await card()).slice(0, 60)}"`);
  await pg.fill('#q', ''); await price(55000); await w(5000);
  await pg.fill('#q', NM); await w(800);
  ok(/55\.000/.test(await card()), `đổi tiếp → 55.000: POS thấy "${(await card()).slice(0, 60)}" (trước: kẹt giá cũ)`);
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(2500); await pg.evaluate(() => { location.hash = '#/'; }); await w(4000);
  ok(!puts.length, `máy này không gửi hồ sơ hàng đó lên máy chủ (${puts.length} lần PUT)`);
  ok((await call('GET', 'catalog/products?ids=' + A))[0].base === 55000, 'giá trên máy chủ vẫn 55.000');
} catch (e) { ok(false, 'lỗi ' + String(e.message).split('\n').slice(0, 3).join(' ')); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'GND: tất cả đạt');
process.exit(fail ? 1 : 0);
