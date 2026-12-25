/* CL-A (người dùng chọn A, 2026-11-09): hàng cắt lẻ bán theo đơn vị khác mét (VD "đoạn 5 m") → kế hoạch cắt quy ra mét, máy chủ lưu được
   (trước: "kế hoạch cắt không khớp số mét") · hồ sơ hàng cắt lẻ có đơn vị hệ số < 1 (gốc kg, bán mét) → báo lỗi, không lưu. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PID = 'cu' + T, NM = 'Ống cắt đoạn ' + T;
await call('POST', 'catalog/products', { id: PID, code: 'CU' + T, name: NM, alias: '', spec: '', brand: '', cat: 'dn-ong', base: 8000, floor: 0, costFix: 5000, gp: {}, warranty: 'Không',
  units: [{ n: 'm', f: 1 }, { n: 'đoạn', f: 5, mul: true }], saleUnit: 'm', buyUnit: 'm', cut: { roll: 50, keep: 1 } });
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: PID, v: 120 }] });
const cutOf = async () => (await call('GET', 'catalog')).products.find((p) => p.id === PID);
const br = await chromium.launch(), errs = [];
const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message));
try {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await pg.fill('#q', NM); await w(400); await pg.locator(`[data-pid="${PID}"]`).first().click(); await w();
  await pg.getByLabel('Số mét khách cần').fill('1'); await pg.getByLabel('Số mét khách cần').press('Enter'); await w();
  await pg.getByRole('button', { name: /THÊM VÀO GIỎ/ }).click(); await w();
  await pg.locator('[data-testid=line] select[aria-label="Đơn vị"]').first().selectOption('đoạn'); await w(600);
  const tag = await pg.locator('[data-testid=line] button.tag').first().innerText().catch(() => '');
  ok(/#R-ĐK \(20 m\) → dư 15 m/.test(tag), 'dòng 1 đoạn (= 5 m): kế hoạch cắt 5 m từ #R-ĐK 20 m → dư 15 m · ' + tag);
  await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
  await pg.locator('#py-ok').click(); await w(1500);
  ok(await pg.locator('[data-testid=rcp-saved]').count() === 1, 'lưu hoá đơn được (trước: "kế hoạch cắt không khớp số mét") · ' + (await pg.getByTestId('pay-err').innerText().catch(() => '')));
  const p = await cutOf();
  ok(p.stock === 115 && p.cut.rem.length === 1 && p.cut.rem[0].len === 15 && p.cut.rolls === 2, `máy chủ: tồn 115 m, #R-ĐK còn 15 m, 2 cuộn · ${p.stock} ${JSON.stringify(p.cut.rem)}`);
} catch (e) { ok(false, 'lỗi ' + e.message.split('\n')[0]); }
const r = await call('POST', 'catalog/products', { id: 'kg' + T, code: 'KG' + T, name: 'Ống mua kg ' + T, cat: 'dn-ong', base: 8000, floor: 0, gp: {}, warranty: 'Không',
  units: [{ n: 'kg', f: 1 }, { n: 'm', f: 0.2 }], saleUnit: 'm', buyUnit: 'kg', cut: { roll: 50, keep: 1 } }).catch((e) => e);
ok(/đơn vị đầu tiên/.test(String(r?.message ?? JSON.stringify(r))), 'máy chủ chặn hàng cắt lẻ gốc kg, bán mét hệ số 0,2');
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
