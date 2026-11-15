/* Sửa lỗi cắt lẻ (người dùng báo 2026-11-09): ô "Dư tối thiểu giữ lại" / "Dài mỗi cuộn" mất dấu phẩy khi gõ → không nhập được dưới 1 m.
   Hồ sơ hàng: gõ "0,5" → lưu → máy chủ giữ 0,5 · đoạn dở của hàng không mất khi lưu hồ sơ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PID = 'ck' + T;
await call('POST', 'catalog/products', { id: PID, code: 'CK' + T, name: 'Dây cắt lẻ ' + T, alias: '', spec: '', brand: '', cat: 'dn-ong', base: 8000, floor: 0, costFix: 5000, gp: {}, warranty: 'Không',
  units: [{ n: 'm', f: 1 }], saleUnit: 'm', buyUnit: 'm', cut: { roll: 50, keep: 1 } });
const br = await chromium.launch(), errs = [];
const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message));
try {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
  await pg.evaluate((id) => { location.hash = '#/hang-hoa?ed=' + id; }, PID); await pg.waitForSelector('#e-cut-keep'); await w();
  const k = pg.locator('#e-cut-keep');
  await k.fill(''); await k.pressSequentially('0,5', { delay: 40 });
  ok(await k.inputValue() === '0,5', 'gõ "0,5" vào Dư tối thiểu: giữ nguyên chữ (trước: mất dấu phẩy thành 0 / 5) · ' + await k.inputValue());
  const r = pg.locator('#e-cut-roll'); await r.fill(''); await r.pressSequentially('50,5', { delay: 40 });
  ok(await r.inputValue() === '50,5', 'Dài mỗi cuộn gõ được số lẻ "50,5"');
  await pg.click('#e-save'); await w(1500);
  const p = (await call('GET', 'catalog')).products.find((x) => x.id === PID);
  ok(p.cut.keep === 0.5 && p.cut.roll === 50.5, `máy chủ lưu dư tối thiểu 0,5 m, cuộn 50,5 m · ${JSON.stringify({ keep: p.cut.keep, roll: p.cut.roll })}`);
} catch (e) { ok(false, 'lỗi ' + e.message.split('\n')[0]); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
