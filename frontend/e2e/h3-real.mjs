/* KK-2 chân trang Kiểm kho dính đáy · MH-3 lọc ngày Mua hàng · HH-3 tìm một phần mã vạch trên MÁY CHỦ THẬT ("đồng ý HH-C3, KK-C2, BH-C2, MH-C3"). Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const ps = (await call('GET', 'catalog')).products, chu = (await call('GET', 'auth/staff')).find((u) => u.name === 'Chủ');
/* đợt kiểm dài: mọi hàng (để danh sách dài hơn màn hình) */
const kk = await call('POST', 'stock/audits', { sc: { picks: ps.slice(0, 40).map((p) => [p.id, '']) }, who: [chu.id], blind: false, note: 'KK-2' });
const NO = kk.no ?? kk.audit?.no ?? (await call('GET', 'stock/audits')).audits?.[0]?.no;
const br = await chromium.launch(), errs = [];
const pg = await (await br.newContext({ viewport: { width: 390, height: 460 } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
const foot = () => pg.evaluate(() => { const f = document.querySelector('[data-testid=kk-foot]'); if (!f) return null; const r = f.getBoundingClientRect(); return { pos: getComputedStyle(f).position, vis: r.top >= 0 && r.bottom <= innerHeight + 1, t: f.textContent }; });
try {
  await pg.goto(BASE + '#/kho'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await pg.locator('[data-tab=kk]').click(); await w(400); /* KHO-2: Kho mở Tổng quan mặc định */
  await pg.locator(`[data-testid=kk-list] [data-no="${NO}"] button`, { hasText: 'Mở' }).click(); await w(800);
  let f = await foot();
  ok(f?.pos === 'sticky' && f.vis && /Đã đếm 0 \/ \d+/.test(f.t) && /Xong đếm/.test(f.t), `KK-2 màn đếm ${NO}: chân trang dính đáy, thấy ngay khi mở (${f?.t?.slice(0, 40)})`);
  const sc = await pg.locator('main').evaluate((m) => { const r = m.scrollHeight > m.clientHeight + 50; m.scrollTo(0, (m.scrollHeight - m.clientHeight) / 2); return r; }); await w(300);
  f = await foot();
  ok(sc && f?.vis, 'KK-2: danh sách dài hơn màn hình, cuộn giữa vẫn thấy Xong đếm');
  await pg.locator('[data-testid=kk-rows] input').first().fill('1'); await pg.locator('[data-testid=kk-rows] input').first().press('Tab'); await w(800);
  ok(/Đã đếm 1 \//.test((await foot())?.t ?? ''), 'KK-2: đếm 1 món → chân trang "Đã đếm 1 / n"');
  await kb.press('Alt+d'); await w(1500);
  f = await foot();
  ok(f?.vis && /Tổng lệch tiền/.test(f.t) && /Duyệt/.test(f.t), 'KK-2 màn duyệt: Tổng lệch + Duyệt dính đáy');
  /* MH-3 */
  await pg.setViewportSize({ width: 1440, height: 900 });
  await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(1500);
  ok(/30 ngày/.test(await pg.getByTestId('mr-btn').innerText()), 'MH-3 Phiếu nhập: mặc định 30 ngày (máy chủ thật) · MH-13 nút gọn "30 ngày ▾"');
  await pg.getByRole('radio', { name: 'Còn nợ' }).click(); await w();
  ok(await pg.getByTestId('mr-off').isVisible() && !(await pg.locator('[data-testid=mr-bar]').count()), 'MH-3 Còn nợ: hiện đủ mọi ngày, không có thanh lọc ngày');
  await pg.getByRole('radio', { name: 'Tất cả' }).click(); await w();
  await pg.getByTestId('mr-btn').click(); await w(200); await pg.click('#mr-hn'); await w();
  ok(/Hôm nay/.test(await pg.getByTestId('mr-btn').innerText()), 'MH-3 chọn Hôm nay');
  await pg.getByTestId('mr-btn').click(); await w(200); await pg.click('#mr-30'); await w();
  /* HH-3 */
  await pg.evaluate(() => { location.hash = '#/'; }); await w(1200);
  const keo = ps.find((p) => p.id === 'keo'), bc = (keo?.bars ?? []).map((b) => b.c).find((c) => /^\d{8,}$/.test(c)) ?? '';
  await pg.fill('#q', bc.slice(-5)); await w(600);
  ok(!!bc && (await pg.locator('[data-pid=keo] [data-testid=bc-hit]').count()) > 0, `HH-3: gõ 5 số cuối mã vạch keo (${bc.slice(-5)}) → ra Keo, có dòng mã`);
} catch (e) { ok(false, 'lỗi: ' + e.message); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
try { await call('POST', `stock/audits/${NO}/act`, { a: 'huy' }); } catch { /* bỏ qua */ }
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
