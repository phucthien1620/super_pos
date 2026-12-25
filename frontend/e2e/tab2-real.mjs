/* Lỗi người dùng báo 2026-11-30: cùng máy, tab A thanh toán, tab B còn mở giỏ → tải lại trang dòng hàng đã bán vẫn còn trong giỏ.
   Sửa: mỗi máy một tab giữ giỏ (lib/tablock). Trên MÁY CHỦ THẬT, 1280, hai tab cùng trình duyệt (cùng máy):
   A đang bán → mở B ở Bán hàng → B báo "Giỏ hàng đang dùng ở tab khác" · B "Dùng giỏ ở tab này" → B có giỏ của A, A tạm dừng · B thanh toán
   → A "Dùng giỏ ở tab này" → giỏ trống · tải lại A / B: không hiện lại dòng đã bán · mở tab Hàng hoá không khoá tab đang bán · không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, A = `tb${T}`, NA = `Keo hai tab ${T}`;
await call('POST', 'catalog/products', { id: A, code: A.toUpperCase(), name: NA, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 24000, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
await call('POST', 'inventory/adjust', { why: 'e2e 2 tab', lines: [{ pid: A, v: 20 }] });
const br = await chromium.launch(), errs = [], ctx = await br.newContext({ viewport: { width: 1280, height: 900 } });
const w = (p, t = 500) => p.waitForTimeout(t);
const open = async (h = '#/') => {
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + h); await w(p, 1500);
  if (await p.locator('[data-testid=login]').count()) { await p.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await p.keyboard.type('204816', { delay: 20 }); }
  if (h === '#/') await p.waitForSelector('[data-pid]', { timeout: 20000 }); await w(p, 2000);
  while (await p.locator('[data-modal]').count()) { await p.keyboard.press('Escape'); await w(p, 250); }
  return p;
};
const has = (p) => p.locator('[data-testid=line]').filter({ hasText: NA }).count();
const lock = (p) => p.getByTestId('tab-lock').count();
let s = '';
try {
  s = 'tab A bán';
  const pa = await open();
  await pa.fill('#q', NA); await w(pa, 700); await pa.locator(`[data-pid="${A}"]`).first().click({ position: { x: 20, y: 20 } }); await w(pa, 2000);
  ok(await has(pa) === 1 && !(await lock(pa)), 'tab A: giỏ có hàng, không bị khoá');
  s = 'tab Hàng hoá';
  const pc = await open('#/hang-hoa'); await w(pa, 800);
  ok(!(await lock(pa)), 'mở tab Hàng hoá: tab đang bán không bị khoá');
  await pc.close(); await w(pa, 500);
  s = 'tab B';
  const pb = await open(); await w(pb, 800);
  ok(await lock(pb) === 1 && /Giỏ hàng đang dùng ở tab khác/.test(await pb.getByTestId('tab-lock').innerText()), 'tab B mở Bán hàng: báo "Giỏ hàng đang dùng ở tab khác"');
  await pb.getByTestId('tab-take').click(); await w(pb, 2000);
  ok(!(await lock(pb)) && await has(pb) === 1 && await lock(pa) === 1, 'B "Dùng giỏ ở tab này": B có giỏ của A, A tạm dừng');
  s = 'B thanh toán';
  await pb.keyboard.press('F9'); await pb.waitForSelector('#py-ok'); await w(pb); await pb.locator('#py-ok').click(); await pb.waitForSelector('[data-testid=rcp-saved]'); await w(pb, 700);
  await pb.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w(pb, 2000);
  s = 'A nhận lại';
  await pa.getByTestId('tab-take').click(); await w(pa, 2000);
  ok(!(await lock(pa)) && await has(pa) === 0, 'A "Dùng giỏ ở tab này": giỏ trống (bill đã bán ở B không còn)');
  await pa.reload(); await w(pa, 3000);
  ok(await has(pa) === 0, 'tải lại A: không hiện lại dòng đã bán');
  await pb.reload(); await w(pb, 3000);
  ok(await has(pb) === 0, 'tải lại B: không hiện lại dòng đã bán');
} catch (e) { ok(false, `lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
