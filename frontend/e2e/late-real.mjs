/* Lát E với máy chủ THẬT ("đồng ý T-1…T-6"): chốt đối chiếu NCC (lệch → điều chỉnh, máy chủ tự tính), khoá kỳ đã chốt khi ghi sổ nợ
   (Chủ: hộp xác nhận "VẪN GHI" rồi gửi lại · Người nhà: PIN Chủ), lệch sau chốt vào kỳ sau, sổ nợ khách + chốt, Sổ chứng từ có biên bản.
   NCC, khách là ví dụ. Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const { call } = await asUser('Chủ');
const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC Lát E thử', phone: '0280000888', term: 30 })).id;
const L = { pid: 'keo', vid: null, unit: 'thùng', qty: 1, price: 480000, dT: '%', dV: 0, upd: false };
await call('POST', 'purchase/receipts', { uid: 'le1', sid, lines: [L], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt', invD: iso(-10) });

const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t), modal = () => pg.locator('[data-modal]').last();
const txt = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
let first = true;
const login = async (n) => {
  if (first) { first = false; await pg.goto(BASE + '#/'); } else { await pg.evaluate(() => { location.hash = '#/'; }); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } await pg.locator('body').click({ position: { x: 2, y: 890 } }); await kb.press('Alt+u'); await w(600); }
  await pg.waitForSelector('[data-testid=login]');
  await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
};
const ncc = async () => { await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(600); await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w(); await pg.fill('#sup-q', 'lat e thu'); await w(); await pg.click(`[data-sid="${sid}"]`); await w(600); };
const st = () => call('GET', `books/recons/ncc/${sid}`);
await login('Chủ');
await ncc();
/* E-1 chốt: số NCC xác nhận lệch → ghi điều chỉnh rồi chốt */
await kb.press('Alt+r'); await w(800);
ok(/Chưa chốt lần nào/.test(await txt('[data-testid=rcn-last]')) && await pg.inputValue('#rcn-t') === iso(-1), 'hộp chốt: sổ máy chủ, đến hôm qua');
await pg.fill('#rcn-amt', '500000'); await w();
await pg.click('[data-testid=rcn-adj]'); await w(); await pg.click('[data-testid=adj-ok]'); await w(1200);
await pg.fill('#rcn-who', 'Chị Thảo'); await kb.press('Enter'); await kb.press('Enter'); await w(1200);
let s = await st();
ok(s.list.length === 1 && s.list[0].no === 'BB000001' && s.list[0].amt === 500000 && s.list[0].to === iso(-1) && s.rows.some((r) => r.k === 'dc' && r.inc === 20000 && r.d === iso(-1)), 'chốt BB000001 500.000 sau phiếu điều chỉnh lệch +20.000 ngày cuối kỳ: ' + JSON.stringify(s.list[0]?.amt));
/* E-4 Chủ: trả nợ ngày trong kỳ đã chốt → hộp xác nhận → VẪN GHI → máy chủ nhận */
await pg.click('[data-nt=no]'); await w();
await pg.getByRole('button', { name: /Trả nợ/ }).first().click(); await w();
await pg.fill('#pay-a', '100000'); await pg.fill('#pay-d', iso(-3)); await w();
await pg.getByTestId('pay-ok').click(); await w(800);
ok(/kỳ đã chốt BB000001/.test(await txt('[data-testid=lock-msg]')), 'Chủ trả nợ ngày trong kỳ đã chốt → máy chủ chặn, hỏi xác nhận');
await pg.getByTestId('lock-ok').click(); await w(1200);
s = await st();
ok(s.rows.some((r) => r.k === 'tt' && r.dec === 100000 && r.d === iso(-3)), 'VẪN GHI → gửi lại kèm xác nhận, máy chủ ghi phiếu trả nợ');
while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
/* E-4 Người nhà: PIN Chủ */
await login('Cô Hoa');
await ncc(); await pg.click('[data-nt=no]'); await w();
await pg.getByRole('button', { name: /Trả nợ/ }).first().click(); await w();
await pg.fill('#pay-a', '10000'); await pg.fill('#pay-d', iso(-2)); await w();
await pg.getByTestId('pay-ok').click(); await w(800);
ok(/PIN Chủ/.test(await txt('[data-modal]:last-of-type')) || /PIN Chủ/.test(await modal().textContent()), 'Người nhà → hộp PIN Chủ');
if (await modal().getByRole('radio', { name: 'Chủ' }).count()) await modal().getByRole('radio', { name: 'Chủ' }).click();
await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(1500);
s = await st();
ok(s.rows.some((r) => r.k === 'tt' && r.dec === 10000), 'PIN Chủ → máy chủ nhận phiếu trả nợ của Người nhà trong kỳ đã chốt');
const { call: hoa } = await asUser('Cô Hoa');
ok(await hoa('POST', 'purchase/pays', { sid, amt: 1000, m: 'Tiền mặt', d: iso(-2) }).then(() => false, (e) => /409/.test(String(e))), 'máy chủ chặn Người nhà ghi vào kỳ đã chốt khi không có mã Chủ');
while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
/* E-3 lệch sau chốt → Sổ nợ cảnh báo, chứng từ vào kỳ sau */
await login('Chủ'); await ncc(); await pg.click('[data-nt=so]'); await w(800);
ok(/Lệch biên bản chốt BB000001/.test(await txt('[data-testid=rcn-drift]')) && (await pg.locator('[data-testid=led] tr[data-late="1"]').count()) === 2, 'Sổ nợ: cảnh báo lệch biên bản, 2 phiếu "ghi sau chốt" ở kỳ sau');
ok(Number((await txt('[data-testid=led-end]')).replace(/\D/g, '')) === 390000, 'nợ cuối kỳ = nợ hiện tại (500.000 − 110.000)');
/* khách: sổ nợ + chốt qua máy chủ; Sổ chứng từ có biên bản */
const c = await call('POST', 'sales/customers', { name: 'Khách Lát E thử', type: 'than', phone: '0903000888', limit: 1000000 });
await call('POST', 'sales/adjs', { cid: c.id, amt: 300000, why: 'Nợ đầu kỳ', dau: true });
const ks = await call('GET', `books/recons/kh/${c.id}`), kend = ks.rows.reduce((a, r) => a + r.inc - r.dec, 0);
const bb = await call('POST', 'books/recons', { kind: 'kh', id: c.id, to: iso(-1), amt: kend, who: 'Khách thử' });
ok(bb.no === 'BB000002' && bb.amt === 300000 && kend === 300000, 'chốt khách qua máy chủ: ' + bb.no);
const bk = await call('GET', 'books?types=bb');
ok(bk.rows.map((x) => x.no).join() === 'BB000002,BB000001', 'Sổ chứng từ: 2 biên bản đối chiếu');
const { call: lan } = await asUser('Lan');
ok(await lan('GET', `books/recons/ncc/${sid}`).then(() => false, (e) => /403/.test(String(e))), 'nhân viên ngoài không xem / chốt đối chiếu');
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
