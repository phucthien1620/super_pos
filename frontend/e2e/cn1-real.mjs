/* CN-1 trên MÁY CHỦ THẬT ("đồng ý CN-1"), Chủ · 1440 / 390: máy này mở sẵn, "máy khác" (lệnh API của Lan) sửa → tự thấy trong vài giây, không F5:
   C1/C2 phiếu Sửa chữa đổi bước · tồn hàng trên POS sau khi máy khác bán · C3 đang mở hộp + gõ dở → không tải đè, hiện "… Tải lại (Alt+R)", chữ đang gõ giữ nguyên
   · mất kết nối → chip "Mất kết nối · đang thử lại", có lại thì tự tắt. Tên / số là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), { call: lan } = await asUser('Lan');
const T = Date.now() % 100000, hen = new Date(Date.now() + 3 * 864e5).toLocaleDateString('sv');
const kp = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').base;
const sell = (u) => lan('POST', 'sales/invoices', { uid: 'cn1' + u + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: kp }], need: kp, pay: { cash: kp }, discount: { type: 'vnd', val: 0 } });
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844], [320, 700]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const until = async (f, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f().catch(() => false)) return (Date.now() - t0) / 1000; await w(250); } return 0; };
  try {
    const s = await lan('POST', 'svc/sc', { name: `Chị Mai CN1 ${W} ${T}`, phone: '0912 ' + String(T).slice(-3) + ' ' + String(W).slice(-3), hen, items: [{ name: 'Máy khoan CN1', kind: 'sc', tt: 'Không chạy' }] });
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    /* tồn POS */
    const tile = pg.locator('[data-pid=keo]').first();
    if (!(await tile.isVisible())) { await pg.fill('#q', 'keo'); await w(500); }
    const t0 = await tile.innerText(); await sell('a' + W);
    const sec = await until(async () => (await tile.innerText()) !== t0);
    ok(sec > 0, `${W}: máy khác bán keo → ô hàng POS đổi tồn sau ${sec}s, không F5`);
    /* phiếu Sửa chữa */
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, s.no); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${s.no}"]`); await w(); }
    const card = pg.locator(`[data-it="${s.no}-1"]`), c0 = await card.innerText();
    await lan('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'kiem' });
    const s2 = await until(async () => (await card.innerText()) !== c0);
    ok(s2 > 0, `${W}: máy khác chuyển phiếu sang kiểm tra → máy này thấy sau ${s2}s, không F5`);
    /* C3 đang gõ dở trong hộp */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type('đang gõ dở');
    await sell('b' + W);
    const s3 = await until(() => pg.getByTestId('live-wait').isVisible());
    ok(s3 > 0 && /Hoá đơn.*vừa được Lan cập nhật · Tải lại \(Alt\+R\)/.test(await pg.getByTestId('live-wait').getAttribute('aria-label')), `${W}: C3 đang mở hộp → không tải đè, hiện "… vừa được Lan cập nhật · Tải lại (Alt+R)"`);
    { /* LB-1: chip không che nút của hộp; điện thoại: nằm trên thanh tiêu đề (cao 48px), một dòng, không tràn */
      const r = await pg.getByTestId('live-wait').boundingBox(), btns = await pg.locator('[data-modal] button:visible:not([data-testid=live-wait])').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().toJSON())) /* UX-1: chip ở trong hộp: không tính chính nó */;
      const hit = btns.filter((b) => !(b.right <= r.x || b.left >= r.x + r.width || b.bottom <= r.y || b.top >= r.y + r.height) && !(b.width <= 44 && b.top < 48)).length; /* nút Đóng X ở tiêu đề: chip đặt bên trái nó */
      ok(!hit && (W >= 1024 || (r.y + r.height <= 48 && r.height < 34)) && r.x + r.width <= W, `${W}: LB-1 chip "Tải lại" không che nút trong hộp${W < 1024 ? ', nằm trên thanh tiêu đề, một dòng' : ''} (y ${Math.round(r.y)}, cao ${Math.round(r.height)})`);
      /* UX-1: chip nằm trong thanh tiêu đề của hộp, không đè chữ tiêu đề */
      const ux = await pg.getByTestId('live-wait').evaluate((b) => { const m = b.closest('[data-modal]'), t = m?.querySelector('b'); const x = b.getBoundingClientRect(), y = t?.getBoundingClientRect();
        return { inHead: !!b.closest('[data-live-slot]'), clear: !!y && (y.right <= x.left + 1 || y.left >= x.right - 1 || y.bottom <= x.top || y.top >= x.bottom) }; });
      ok(ux.inHead && ux.clear, `${W}: UX-1 chip ở trong thanh tiêu đề hộp, không đè tiêu đề`);
      await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lb1-${W}.png` }).catch(() => {}); }
    { const nt = pg.getByTestId('walk-note'), fi = pg.locator('[data-modal] input[aria-label="Tìm khách"]'); /* LB-2: dòng mô tả khách mua nhanh không bị bóp (≤ 2 dòng, rộng ≥ 200px) */
      if (W < 640) { ok(!(await nt.isVisible()), `${W}: đang gõ tìm khách → khung Khách mua nhanh nhường chỗ cho kết quả`); await fi.fill(''); await nt.waitFor(); }
      const n = await nt.boundingBox(); if (W < 640) await fi.fill('đang gõ dở');
      ok(n && n.height <= 36 && n.width >= 200, `${W}: LB-2 "không lưu hồ sơ · không nợ · không điểm" không bị bóp (rộng ${Math.round(n?.width)}, cao ${Math.round(n?.height)})`); }
    await kb.press('Alt+r'); await w(800);
    ok(!(await pg.getByTestId('live-wait').count()) && await pg.inputValue('[aria-label="Tìm khách"]') === 'đang gõ dở', `${W}: C3 Alt+R tải lại, chữ đang gõ giữ nguyên`);
    const fit = await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    ok(fit, `${W}: không tràn ngang`);
    await esc();
    /* mất kết nối */
    await pg.route('**/api/v1/mm/sync', (r) => r.abort());
    const s4 = await until(() => pg.getByTestId('live-lost').isVisible());
    ok(s4 > 0 && /Mất kết nối · đang thử lại/.test(await pg.getByTestId('live-lost').innerText()), `${W}: C2 mất kết nối → chip "Mất kết nối · đang thử lại"`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/cn1-${W}.png` }).catch(() => {});
    await pg.unroute('**/api/v1/mm/sync');
    ok(await until(async () => !(await pg.getByTestId('live-lost').count())) > 0, `${W}: có kết nối lại → chip tự tắt`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/cn1-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
