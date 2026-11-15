/* FX-2 trên MÁY CHỦ THẬT: đổi hạn mức nợ không cần tải lại trang · cùng máy: bill đang mở nhận hạn mức mới ngay · máy quầy khác đổi: mở Thanh toán lấy số mới từ máy chủ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, cid = 'cfx2' + T, NM = 'Khách FX2 ' + T;
await call('POST', 'sales/customers', { id: cid, name: NM, type: 'than', member: false, group: 'Lẻ', phone: '0907 23' + String(T).padStart(5, '0').slice(-4), limit: 100000 });
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const body = () => pg.evaluate(() => document.querySelector('[data-modal]')?.innerText ?? '');
  const pay = async () => { await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(900); await kb.press('Alt+4'); await w(300); };
  const lim = W * 1000 + 111000, txt = lim.toLocaleString('vi-VN');
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    await pg.fill('#q', 'KEO-100'); await kb.press('Enter'); await w(400);
    await kb.press('F4'); await w(); await kb.type(NM); await w(); await pg.locator('[data-testid=cust-list] button').first().click(); await w();
    await w(2500); await pg.reload(); await w(1800); await esc(); /* bill khôi phục sau tải lại giữ bản sao khách */
    await pg.evaluate((c) => { location.hash = '#/doi-tac?kh=' + c; }, cid); await w(1200);
    await pg.fill('#dt-lim', String(lim)); await kb.press('Tab'); await kb.press('Control+Enter'); await w(1000);
    ok((await call('GET', 'sales/customers')).find((c) => c.id === cid).limit === lim, `${W}: máy chủ lưu hạn mức mới`);
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1000); await esc();
    await pay();
    ok((await body()).includes('hạn mức ' + txt), `${W}: cùng máy, không tải lại sau khi sửa: bill đang mở dùng hạn mức ${txt}`);
    await esc();
    /* máy khác đổi: trang này không tải lại */
    const c = (await call('GET', 'sales/customers')).find((x) => x.id === cid), l2 = lim + 5000;
    await call('PUT', 'sales/customers/' + cid, { ...c, limit: l2 });
    await pay();
    ok((await body()).includes('hạn mức ' + l2.toLocaleString('vi-VN')), `${W}: máy khác đổi: mở Thanh toán thấy hạn mức mới`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n').slice(0, 5).join(' | ')}`); }
  await pg.context().close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `fx2-real: ${fail} FAIL` : 'fx2-real: ALL PASS');
process.exit(fail ? 1 : 0);
