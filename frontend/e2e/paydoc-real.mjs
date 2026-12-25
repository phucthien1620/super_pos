/* Trả nợ NCC theo phiếu nhập trên máy chủ thật ("đồng ý TN-1…TN-4", 2026-10-25). Chạy qua e2e/real.sh.
   NCC mới + 2 phiếu nhập còn nợ (API) → tab NCC › Công nợ tick phiếu MỚI hơn → "Trả 1 phiếu đã chọn" → Ctrl+Enter → máy chủ gạch đúng phiếu đó
   (phiếu cũ không bị gạch dù "gạch nợ cũ trước" sẽ gạch nó); phiếu chi có bảng Gạch nợ; Sổ nợ ghi rõ phiếu; gọi thẳng API trả quá còn nợ → 400 */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, NAME = 'NCC trả theo phiếu ' + T;
const sid = (await call('POST', 'purchase/suppliers', { name: NAME, phone: '0283' + String(T).padStart(6, '0'), term: 30 })).id;
const L = { pid: 'keo', vid: null, unit: 'lon', qty: 2, price: 20000, dT: '%', dV: 0, upd: false };
const D = (uid) => ({ uid, sid, lines: [L], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
const n1 = (await call('POST', 'purchase/receipts', D('pd1-' + T))).no, n2 = (await call('POST', 'purchase/receipts', D('pd2-' + T))).no;
const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
const rc = async () => Object.fromEntries((await call('GET', 'purchase')).rc.filter((r) => r.sid === sid).map((r) => [r.no, r]));
try {
  await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(800);
  await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w();
  await pg.fill('#sup-q', NAME); await w(); await pg.click(`[data-sid="${sid}"]`); await w(600);
  await pg.locator('[data-testid=owe-ck][aria-label="Chọn ' + n2 + ' để trả"]').check(); await w();
  await pg.click('[data-testid=owe-pay]'); await w(400);
  ok((await pg.getAttribute('#pm-doc', 'aria-checked')) === 'true' && /1 PHIẾU · 40\.000đ/.test(await pg.textContent('[data-testid=pay-ok]')), 'Công nợ: tick phiếu mới hơn → hộp Theo phiếu, 1 PHIẾU · 40.000đ');
  await kb.press('Control+Enter');
  /* chờ theo điều kiện (thông báo tự tắt, bảng in vẽ sau): trước đây chờ cố định 2,5 giây thỉnh thoảng hụt */
  const seen = await pg.waitForFunction(() => /gạch 1 phiếu/.test([...document.querySelectorAll('[role=status], [data-testid=toast-err]')].map((x) => x.textContent).join(' ')), null, { timeout: 8000 }).then(() => true, () => false);
  const inGach = await pg.waitForFunction(() => /Gạch nợ/.test(document.body.innerText), null, { timeout: 8000 }).then(() => true, () => false);
  const r = await rc();
  ok(r[n2].paid === 40000 && r[n1].paid === 0, `máy chủ gạch đúng ${n2}, ${n1} (cũ hơn) không bị gạch`);
  ok(seen && inGach, 'báo "gạch 1 phiếu" + phiếu chi in bảng Gạch nợ');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  const pc = (await call('GET', 'purchase')).pc.find((x) => x.sid === sid);
  ok(pc && JSON.stringify(pc.al) === JSON.stringify([{ no: n2, amt: 40000 }]) && pc.why.includes(n2), 'phiếu chi lưu danh sách gạch nợ + nội dung ghi số phiếu (Sổ nợ đọc được)');
  let e = ''; try { await call('POST', 'purchase/pays', { sid, docs: [{ no: n1, amt: 40001 }] }); } catch (x) { e = String(x); }
  ok(/400/.test(e) && /còn nợ 40\.000đ/.test(e), 'gọi thẳng API trả quá còn nợ một phiếu → máy chủ chặn');
  e = ''; try { await call('POST', 'purchase/pays', { sid, docs: [{ no: n2, amt: 1 }] }); } catch (x) { e = String(x); }
  ok(/400/.test(e), 'phiếu đã trả đủ → máy chủ chặn trả thêm');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} finally { await br.close(); }
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
