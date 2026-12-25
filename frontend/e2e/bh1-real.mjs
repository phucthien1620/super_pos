/* BH-1 khách báo giao thiếu trên MÁY CHỦ THẬT ("đồng ý BH-C1"): Hoá đơn › Khách báo thiếu (bàn phím) → Việc cần làm › Xử lý → Giao bù ·
   HĐ › Xử lý → Hoàn tiền + thất lạc (bắt buộc ai chịu). Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const hd = (await call('POST', 'sales/invoices', { uid: 'bh1-' + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'bang', vid: null, unit: 'cuộn', qty: 3, total: 18000 }], need: 18000, pay: { cash: 18000 }, discount: { type: 'vnd', val: 0 } })).no;
const br = await chromium.launch(), errs = [];
const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
const hist = async () => { await kb.press('Alt+o'); await w(600); await pg.getByLabel('Tìm hoá đơn').fill(hd); await w(500); };
try {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await hist();
  await pg.getByTestId('h-more').click(); await w(200); await pg.getByTestId('bth-open').click(); await w(400);
  ok(await pg.locator('#bth-ok').isDisabled(), 'BH-1: chưa nhập SL thiếu → nút Lưu tắt');
  await kb.type('1'); await kb.press('Enter'); await w(200);
  ok(await pg.evaluate(() => document.activeElement?.id) === 'bth-note', 'BH-1: Enter ở SL thiếu → sang ô Ghi chú');
  await kb.type('khách gọi 9h'); await kb.press('Enter'); await w(1200);
  const s1 = (await call('GET', 'sales/shorts')).find((x) => x.hd === hd);
  ok(s1?.st === 'kiem' && /thiếu 1 cuộn/.test(s1.what) && /đã ghi nhận/i.test(await toast()), `BH-1: lưu bằng bàn phím → máy chủ ghi "${s1?.what}" · ${await toast()}`);
  await w(800);
  ok(/Báo thiếu · đang kiểm/.test(await pg.getByTestId('bth-chip').first().innerText()), 'BH-1: HĐ có nhãn "Báo thiếu · đang kiểm"');
  await kb.press('Escape'); await w(300);
  await kb.press('Alt+j'); await w(800);
  const row = pg.locator(`[data-rid="bt${s1.id}"]`);
  ok(await row.count() === 1 && /Báo thiếu/.test(await row.innerText()), 'BH-1: Việc cần làm có "Báo thiếu" (nút Xử lý)');
  await row.getByTestId('rem-go').click(); await w(500);
  ok(await pg.locator('#bth-how-bu').isChecked(), 'BH-1: Xử lý mở bước 2, mặc định Giao bù');
  await pg.locator('#bth-how-bu').press('Enter'); await w(1500);
  const pgNo = (/PG\d+/.exec(await toast()) ?? [''])[0], sh = (await call('GET', 'sales/ships')).ships.find((x) => x.no === pgNo);
  ok(!!sh && sh.hd === hd && /giao bù/.test(sh.src) && sh.cod === 0 && sh.n === 1, `BH-1: Giao bù (Enter) → ${pgNo} cùng HĐ, không thu tiền, chỉ dòng thiếu · ${await toast()}`);
  ok((await call('GET', 'sales/shorts')).find((x) => x.id === s1.id).st === 'bu', 'BH-1: báo thiếu đóng (giao bù)');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  /* hoàn tiền + thất lạc */
  const s2 = await call('POST', 'sales/shorts', { hd, rows: [{ i: 0, qty: 1 }] });
  await hist();
  await pg.locator('[data-testid=bth-box]', { hasText: 'đang kiểm' }).getByRole('button', { name: 'Xử lý' }).click(); await w(400);
  await pg.locator('#bth-how-tra').check(); await w(200); await pg.getByTestId('bth-back-mat').click(); await pg.click('#bth-done'); await w(400);
  ok(/ai chịu/.test(await pg.locator('[data-testid=bth] [role=alert]').innerText()), 'BH-1: thất lạc chưa ghi ai chịu → chặn');
  const st0 = (await call('GET', 'catalog')).products.find((p) => p.id === 'bang').stock;
  await pg.fill('#bth-who', 'Hùng'); await pg.click('#bth-done'); await w(400);
  ok(/Hoàn [\d.]+đ HĐ .* do giao thiếu/.test(await pg.getByTestId('self-msg').innerText()), 'RS-3: Chủ hoàn tiền giao thiếu → hộp Duyệt (không PIN)'); await kb.press('Enter'); await w(1500);
  const x2 = (await call('GET', 'sales/shorts')).find((x) => x.id === s2.id);
  ok(x2.st === 'tra' && /thất lạc: Hùng chịu/.test(x2.end) && (await call('GET', 'catalog')).products.find((p) => p.id === 'bang').stock === st0, `BH-1: hoàn tiền, thất lạc → không cộng kho · ${x2.end}`);
} catch (e) { ok(false, 'lỗi: ' + e.message); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
