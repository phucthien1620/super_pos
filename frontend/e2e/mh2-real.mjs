/* MH-2 Trả NCC theo bước trên MÁY CHỦ THẬT ("đồng ý MH-C2"): ＋ Trả NCC → Lưu · Đang gom → Đã đóng gói (POS giữ hàng) → Đã giao NCC (trừ kho) →
   NCC xác nhận (nhận 0: hàng về kho, không tính tiền). Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC Trả MH2 ' + T, phone: '0280000' + String(T).padStart(5, '0').slice(-3), term: 30 })).id;
await call('POST', 'purchase/receipts', { uid: 'mh2-' + T, sid, lines: [{ pid: 'bang', vid: null, unit: 'cuộn', qty: 10, price: 4000, dT: '%', dV: 0 }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
const stk = async () => (await call('GET', 'catalog')).products.find((p) => p.id === 'bang').stock;
const debt = async () => (await call('GET', 'purchase')).rc.filter((r) => r.sid === sid).reduce((a, r) => a + r.payable - r.paid, 0);
const s0 = await stk(), d0 = await debt();
const br = await chromium.launch(), errs = [];
const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
try {
  await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await pg.locator('[role=tab]', { hasText: 'Trả NCC' }).click(); await w(500);
  await pg.getByTestId('pn-ret').click(); await w(400);
  await pg.fill('#rf-s', 'NCC Trả MH2 ' + T); await w(200); await pg.click(`[data-sid="${sid}"]`); await w(200); /* MH-15: ô NCC gõ tìm */ await pg.fill('#rf-q', 'bang keo'); await w(200); await pg.press('#rf-q', 'Enter'); await w(300);
  await pg.fill('#rf-n-0', '2'); await pg.press('#rf-n-0', 'Tab');
  ok(/LƯU · ĐANG GOM/.test(await pg.locator('#rf-ok').innerText()) && await pg.locator('#rf-now').count() === 1, 'MH-2: hộp Trả NCC: Lưu · Đang gom (chính) + Trả ngay');
  await pg.click('#rf-ok'); await w(1200);
  const no = (/TN\d+/.exec(await toast()) ?? [''])[0];
  ok(!!no && /đang gom/.test(await toast()) && (await stk()) === s0, `MH-2: ${no} Đang gom · chưa trừ kho · ${await toast()}`);
  ok(/Đang gom/.test(await pg.getByTestId('tn-st').first().innerText()) && /1 Đang gom/.test(await pg.getByTestId('tn-steps').innerText()), 'MH-2: chi tiết có dãy bước, đang ở bước 1');
  await pg.getByTestId('tn-next').click(); await w(1200);
  const hold = (await call('GET', 'catalog')).hold;
  ok(await pg.getByTestId('tn-hold').count() === 1 && hold['bang|'] === 2, 'MH-2: Đã đóng gói → hàng giữ chờ trả NCC (POS trừ tồn bán được) ' + JSON.stringify(hold));
  await pg.getByTestId('tn-next').click(); await w(400); await pg.fill('#tg-by', 'Hùng'); await pg.click('#tg-ok'); await w(1500);
  const s2 = await stk();
  ok(s2 === s0 - 2 && (await debt()) === d0 && /chờ NCC xác nhận/.test(await pg.getByTestId('tn-val').innerText()), `MH-2: Đã giao NCC → trừ kho ${s0} → ${s2}, nợ chưa đổi, chờ NCC xác nhận`);
  await pg.getByTestId('tn-next').click(); await w(400);
  await pg.fill('#tx-0', '1'); await pg.press('#tx-0', 'Tab'); await w(200);
  ok(await pg.getByTestId('tx-kho').count() === 1, 'MH-2: NCC nhận ít hơn → hỏi phần không nhận (cộng lại kho / xuất huỷ)');
  await pg.click('#tx-ok'); await w(1500);
  const t = (await call('GET', 'purchase')).tn.find((x) => x.no === no);
  ok(t.st === 'xong' && t.val === 4000 && (await stk()) === s0 - 1 && (await debt()) === d0, `MH-2: Hoàn tất → NCC nhận 1 (4.000đ trừ nợ), 1 cuộn về kho · ${await toast()}`);
  ok(/Hoàn tất/.test(await pg.getByTestId('tn-st').first().innerText()), 'MH-2: danh sách / chi tiết ghi Hoàn tất');
} catch (e) { ok(false, 'lỗi: ' + e.message); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
