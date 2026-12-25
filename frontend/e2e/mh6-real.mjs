/* MH-6 Trả NCC qua nhà xe trên MÁY CHỦ THẬT ("đồng ý MH-C6"): Đã giao NCC › Gửi nhà xe (nhà xe mới, biên nhận, cước cửa hàng trả) → phiếu chi cước,
   Đã gửi xe → NCC ĐÃ LẤY Ở NHÀ XE → Hoàn tất; nhà xe vào danh sách chung Giao nhận; chống tràn 1440 + 390. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC Tỉnh MH6 ' + T, phone: '0270' + String(T).padStart(6, '0'), term: 30 })).id;
await call('POST', 'purchase/receipts', { uid: 'mh6-' + T, sid, lines: [{ pid: 'bang', vid: null, unit: 'cuộn', qty: 4, price: 4000, dT: '%', dV: 0 }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
const no = (await call('POST', 'purchase/tns', { sid, items: [{ pid: 'bang', vid: null, unit: 'cuộn', qty: 2 }], why: 'Hàng lỗi' })).tn.no;
await call('POST', 'purchase/tns/' + no, { do: 'goi' });
const br = await chromium.launch(), errs = [];
const ctx = await br.newContext({ viewport: { width: 390, height: 844 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal] *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1));
try {
  await pg.goto(BASE + '#/mua-hang?no=' + no); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  if (!(await pg.getByTestId('tn-detail').count())) { await pg.locator('[role=tab]', { hasText: 'Trả NCC' }).click(); await w(400); await pg.locator('button', { hasText: no }).first().click(); await w(400); }
  await pg.getByTestId('tn-next').click(); await w(400);
  await pg.click('#tg-how-xe'); await w(300);
  ok(await pg.locator('#tg-xe').count() === 1 && await pg.locator('#tg-cb-ch').count() === 1, 'MH-6: Gửi nhà xe → chọn nhà xe, biên nhận, cước, ai trả cước');
  ok(await noX(), '390: hộp Đã giao NCC không tràn ngang');
  await pg.selectOption('#tg-xe', 'new'); await w(200);
  await pg.click('#tg-ok'); await w(400);
  ok(/tên nhà xe/.test(await pg.locator('[data-modal] [role=alert]').innerText()), 'MH-6: nhà xe mới chưa có tên → chặn');
  await pg.fill('#tg-nx', 'Xe Thành Bưởi ' + T); await pg.fill('#tg-np', '1900 6079'); await pg.fill('#tg-nb', 'Bến xe Miền Tây');
  await pg.fill('#tg-bn', 'BN-' + T); await pg.fill('#tg-cuoc', '30000'); await pg.press('#tg-cuoc', 'Tab');
  await pg.click('#tg-ok'); await w(1500);
  const t = (await call('GET', 'purchase')).tn.find((x) => x.no === no);
  ok(t.st === 'giao' && t.ship.how === 'xe' && t.ship.xeName === 'Xe Thành Bưởi ' + T && t.ship.cuoc === 30000 && /phiếu chi cước 30\.000/.test(await toast()), `MH-6: đã gửi xe → ${t.ship.xeName}, cước 30.000 cửa hàng trả · ${await toast()}`);
  const drv = (await call('GET', 'sales/ships?days=1')).drivers.find((x) => x.name === 'Xe Thành Bưởi ' + T);
  ok(drv?.kind === 'nx' && drv.ben === 'Bến xe Miền Tây', 'MH-6: nhà xe mới vào danh sách chung Giao nhận (loại nhà xe, bến)');
  ok(/Đã gửi xe/.test(await pg.getByTestId('tn-st').first().innerText()) && /Đã gửi xe/.test(await pg.getByTestId('tn-steps').innerText()) && await pg.getByTestId('tn-call').count() === 1, 'MH-6: nhãn "Đã gửi xe", dãy bước riêng, nút gọi nhà xe / NCC');
  ok(await pg.evaluate(() => [...document.querySelectorAll('[data-testid=tn-call] .num, [data-testid=tn-ship] .whitespace-nowrap')].every((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1)), 'chống tràn: SĐT / biên nhận / cước không ngắt giữa chừng');
  ok(await noX(), '390: chi tiết phiếu không tràn ngang');
  await pg.getByTestId('tn-next').click(); await w(1200);
  ok((await call('GET', 'purchase')).tn.find((x) => x.no === no).ship.lay === true && /HOÀN TẤT/.test(await pg.getByTestId('tn-next').innerText()), 'MH-6: NCC ĐÃ LẤY Ở NHÀ XE → nút chính thành NCC xác nhận → Hoàn tất');
  await pg.getByTestId('tn-next').click(); await w(400); await pg.click('#tx-ok'); await w(1500);
  ok((await call('GET', 'purchase')).tn.find((x) => x.no === no).st === 'xong', 'MH-6: Hoàn tất');
} catch (e) { ok(false, 'lỗi: ' + e.message); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
