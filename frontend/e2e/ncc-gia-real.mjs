/* L4 · L5 · nhớ giá NCC trên MÁY CHỦ THẬT, Chủ · 1440: lần trước mua KEO giá 50.000 CK 10% → phiếu mới cùng NCC điền sẵn 50.000 + CK 10% (không phải giá nhập thực 45.000 / CK 0) ·
   "+ Tạo hàng mới" trong phiếu mở hộp Hàng mới, lưu xong hàng vào phiếu · hàng chưa có giá bán → bảng gợi ý giá sau khi nhập. Tên / số là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, NCC = 'Thước Đại Phát ' + T;
const NP = 'np' + T;
await call('POST', 'catalog/products', { id: NP, code: 'NP' + T, name: 'Thước cuộn 5m chưa giá ' + T, cat: 'son', base: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
const kf = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo'), kb0 = kf.units.find((u) => u.n === kf.buyUnit)?.f ?? 1;
const sid = (await call('POST', 'purchase/suppliers', { name: NCC, phone: '0918' + String(T).padStart(6, '0'), term: 30 })).id;
await call('POST', 'purchase/receipts', { uid: 'ncg' + T, sid, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 2, price: 50000, dT: '%', dV: 10, upd: true }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
const br = await chromium.launch(), errs = [];
const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message));
try {
  await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[role=tab]'); await w(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await kb.press('n'); await pg.waitForSelector('#pn-sup, [data-testid=pn-pick]'); if (await pg.getByTestId('pn-pick').count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await pg.waitForSelector('#pn-sup'); } /* phiếu nháp bộ trước */
  await kb.type(NCC); await w(); await kb.press('Enter'); await pg.waitForSelector('[data-testid=pn-sup-on]');
  await kb.type('keo'); await w(); await kb.press('Enter'); await w();
  const p0 = await pg.locator('#pn-p-0').inputValue(), d0 = await pg.locator('#pn-d-0').inputValue();
  ok(p0 === (50000 * kb0).toLocaleString('vi-VN') && d0 === '10', `nhớ giá NCC: lần trước 50.000/lon CK 10% → điền ${p0}/${kf.buyUnit} CK ${d0} (không phải giá nhập thực, CK 0)`);
  /* L5 tạo hàng mới ngay trong phiếu */
  const NM = 'Thước lá inox 30cm ' + T;
  await pg.fill('#pn-f', NM); await w(400); await pg.click('#pn-new'); await w(400);
  ok(await pg.inputValue('#np-name') === NM, 'L5 "+ Tạo hàng mới" mở hộp Hàng mới, tên điền sẵn');
  await pg.fill('#np-price', '35000'); if (await pg.locator('#np-buy').count()) await pg.fill('#np-buy', '20000'); /* MH-14: Chủ nhập giá nhập */ await pg.getByTestId('np-save').click(); await w(800);
  ok(/Thước lá inox 30cm/.test(await pg.locator('[data-modal]').first().innerText()), 'L5 lưu xong hàng mới vào thẳng phiếu');
  /* L4 hàng chưa có giá bán → bảng đặt giá sau khi nhập */
  await pg.fill('#pn-f', 'Thước cuộn 5m chưa giá ' + T); await w(400); await kb.press('Enter'); await w(300);
  await pg.fill('#pn-p-2', '40000'); await kb.press('Control+Enter'); await w(2000);
  const sg = await pg.getByTestId('pn-sug').innerText().catch(() => '');
  ok(/Thước cuộn 5m chưa giá/.test(sg) && /chưa có/.test(sg), 'L4 hàng chưa có giá bán vào bảng gợi ý giá (giá cũ "chưa có")');
  await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/ncg-sug.png' }).catch(() => {});
} catch (e) { ok(false, 'lỗi ' + e.message.split('\n')[0]); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/ncg-err.png' }).catch(() => {}); }
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
process.exit(fail ? 1 : 0);
