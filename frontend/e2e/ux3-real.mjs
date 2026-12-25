/* UX-3 · NV-3 trên MÁY CHỦ THẬT ("đồng ý UX-3 NV-3" 2026-11-18), 1440 / 390 / 320:
   thông báo xong tự tắt · LỖI không tự tắt, khung đỏ có lý do + "Chưa ghi gì vào dữ liệu" + "Làm tiếp" · mất kết nối giữa chừng: "Chưa rõ đã ghi hay chưa"
   · lỗi đang hiện vẫn có thông báo xong ở trên · Esc / nút Đóng tắt khung lỗi · "Thông báo vừa rồi" (nút + Ctrl+K) xem lại · không tràn ngang. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1000);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.evaluate(() => { location.hash = '#/du-lieu'; }); await pg.waitForSelector('#bk-now'); await w(600);
    /* 1 · máy chủ từ chối lệnh ghi → khung lỗi đủ 3 ý, không tự tắt */
    await pg.route('**/api/v1/system/backups', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'invalid', message: 'Ổ đĩa sao lưu đầy (thử)' }) }) : r.continue()));
    await pg.click('#bk-now'); await pg.waitForSelector('[data-testid=toast-err]', { timeout: 8000 }).catch(() => {}); await w(4000);
    const e1 = await pg.getByTestId('toast-err').innerText().catch(() => '');
    ok(/Ổ đĩa sao lưu đầy/.test(e1) && /Chưa ghi gì vào dữ liệu/.test(e1) && /Làm tiếp:.*Sửa theo lý do/.test(e1.replace(/\n/g, ' ')), `${W}: lỗi máy chủ: lý do + chưa ghi gì + làm tiếp, còn sau 4 giây — ${e1.replace(/\s+/g, ' ').slice(0, 110)}`);
    ok(await pg.getByTestId('toast-err').getAttribute('role') === 'alert' && await noH(), `${W}: khung lỗi role=alert, không tràn ngang`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/ux3-${W}.png` }).catch(() => {});
    /* 2 · đang có lỗi, thao tác thành công vẫn báo (ở trên), tự tắt; lỗi vẫn đứng */
    await pg.unroute('**/api/v1/system/backups');
    await pg.click('#bk-now'); await pg.waitForSelector('[data-testid=toast][data-kind=ok]', { timeout: 8000 }).catch(() => {});
    const t2 = await pg.getByTestId('toast').innerText().catch(() => '');
    ok(/Đã sao lưu/.test(t2) && await pg.getByTestId('toast-err').count() === 1, `${W}: thông báo xong vẫn hiện khi đang có khung lỗi — ${t2.slice(0, 60)}`);
    await w(3200);
    ok(!(await pg.getByTestId('toast').count()) && await pg.getByTestId('toast-err').count() === 1, `${W}: thông báo xong tự tắt (2,5 giây), khung lỗi vẫn còn`);
    /* 3 · Esc tắt khung lỗi (không có hộp nào mở) */
    await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Escape'); await w(300);
    ok(!(await pg.getByTestId('toast-err').count()), `${W}: Esc tắt khung lỗi`);
    /* 4 · mất kết nối giữa lệnh ghi → chưa rõ đã ghi hay chưa */
    await pg.route('**/api/v1/system/backups', (r) => (r.request().method() === 'POST' ? r.abort('connectionreset') : r.continue()));
    await pg.click('#bk-now'); await pg.waitForSelector('[data-testid=toast-err]', { timeout: 8000 }).catch(() => {});
    const e4 = (await pg.getByTestId('toast-err').innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(/Chưa rõ đã ghi hay chưa/.test(e4) && /mạng/.test(e4), `${W}: mất kết nối: "chưa rõ đã ghi hay chưa" + kiểm mạng — ${e4.slice(0, 110)}`);
    await pg.unroute('**/api/v1/system/backups');
    /* 5 · Thông báo vừa rồi: nút trên khung lỗi, mở hộp xem lại; nút Đóng tắt khung */
    await pg.getByTestId('toast-hist').click(); await pg.waitForSelector('[data-testid=notes]');
    const nl = await pg.getByTestId('notes').innerText();
    ok(/Ổ đĩa sao lưu đầy/.test(nl) && /Đã sao lưu/.test(nl) && /Không kết nối được/.test(nl), `${W}: "Thông báo vừa rồi" có đủ lỗi + thông báo xong đã tắt`);
    await kb.press('Escape'); await w(300);
    ok(await pg.getByTestId('toast-err').count() === 1, `${W}: Esc đóng hộp Thông báo vừa rồi trước, khung lỗi còn`);
    await pg.getByTestId('toast-close').click(); await w(200);
    ok(!(await pg.getByTestId('toast-err').count()), `${W}: nút Đóng tắt khung lỗi`);
    if (W === 1440) { /* Ctrl+K "thông báo" */
      await kb.press('Control+k'); await w(); await kb.type('thong bao'); await w(); await kb.press('Enter'); await w(400);
      ok(await pg.getByTestId('notes').count() === 1, '1440: Ctrl+K "thong bao" mở Thông báo vừa rồi');
      await kb.press('Escape'); await w();
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/ux3-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
