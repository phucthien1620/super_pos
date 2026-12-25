/* ANH-1 Thêm ảnh nhanh trên MÁY CHỦ THẬT ("đồng ý", wireframe anh-1.html). Chạy qua e2e/real.sh.
   Hàng hoá › Thêm ảnh nhanh: danh sách Chưa có ảnh xếp bán nhiều trước · chọn file → tải nền, tự sang hàng kế · Ctrl+V dán · kéo thả · tối đa 3 ảnh ·
   mạng lỗi → "n ảnh lỗi · Thử lại" · lọc nhóm (nhớ trên máy) · số "hôm nay đã thêm" · POS thấy ảnh ngay · 1440 / 360 / 320 không tràn. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), T = Date.now() % 100000, K = 'Ảnh thử ' + T;
const P = (id, name, cat) => ({ id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', cat, base: 10000, floor: 0, costFix: 6000, gp: {}, warranty: 'Không', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
const ids = ['a', 'b', 'c', 'd'].map((x) => 'an' + x + T);
await call('POST', 'catalog/products', P(ids[0], K + ' Áo mưa', 'dn-van'));
await call('POST', 'catalog/products', P(ids[1], K + ' Bình xịt', 'dn-van'));
await call('POST', 'catalog/products', P(ids[2], K + ' Cọ sơn', 'son'));
await call('POST', 'catalog/products', P(ids[3], K + ' Dao rọc', 'dn-van'));
await call('POST', 'inventory/adjust', { why: 'x', lines: ids.map((pid) => ({ pid, v: 10 })) });
await call('POST', 'sales/invoices', { uid: 'an' + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: ids[1], vid: null, unit: 'cái', qty: 1, total: 10000 }], need: 10000, pay: { cash: 10000 }, discount: { type: 'vnd', val: 0 } });
const jpg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDl6KKK8c/Rz//Z', 'base64'); /* JPEG 16×16 */
const nImg = async (pid) => ((await call('GET', 'catalog/products?ids=' + pid))[0].imgs ?? []).length;

const br = await chromium.launch(), errs = [];
const open = async (W, H, cat) => {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  if (cat != null) await ctx.addInitScript((c) => localStorage.setItem('spos.anh.v1', JSON.stringify({ cat: c, auto: true })), cat);
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(300);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(600);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  return { ctx, pg, kb, w };
};
const flat = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const order = (pg) => pg.locator('[data-testid=anh-list] [data-pid]').evaluateAll((l) => l.sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top)).map((e) => e.dataset.pid));
const idle = async (pg) => { for (let i = 0; i < 40 && await pg.getByTestId('anh-up').count(); i++) await pg.waitForTimeout(250); };
try {
  const { ctx, pg, w } = await open(1440, 900, '');
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('[data-testid=b-anh]'); await pg.getByTestId('b-anh').click();
  await pg.waitForSelector('[data-testid=anh]'); await w(800);
  await pg.fill('#pq', K); await pg.waitForFunction(() => /^4 hàng/.test(document.querySelector('[data-testid=anh-total]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {}); await w(300);
  const o0 = await order(pg);
  ok(o0.length === 4 && o0[0] === ids[1], `danh sách Chưa có ảnh: 4 hàng, hàng đã bán lên đầu · ${o0.join(',')}`);
  const today0 = +(await pg.getByTestId('anh-cnt').innerText()).match(/đã thêm\s+(\d+)/)[1];
  /* chọn file → tự sang hàng kế */
  await pg.setInputFiles('#anh-file', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: jpg }); await w(300);
  ok((await pg.getByTestId('anh-name').innerText()).includes('Áo mưa') || (await pg.getByTestId('anh-name').innerText()) !== K + ' Bình xịt', 'chọn file → tự sang hàng kế');
  await idle(pg); await w(400);
  ok(await nImg(ids[1]) === 1, 'máy chủ: hàng đầu có 1 ảnh');
  /* Ctrl+V dán vào hàng đang chọn (hàng 2) */
  const cur = async () => (await pg.locator('[data-testid=anh-list] [aria-selected=true]').getAttribute('data-pid'));
  const p2 = await cur();
  await pg.evaluate((b64) => { const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer(); dt.items.add(new File([bin], 'dan.jpg', { type: 'image/jpeg' })); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); }, jpg.toString('base64'));
  await idle(pg); await w(400);
  ok(await nImg(p2) === 1, 'Ctrl+V dán ảnh → vào hàng đang chọn');
  /* kéo thả 4 ảnh vào hàng kế: lấy 3, bỏ 1; tắt tự sang hàng để ở lại */
  await pg.getByTestId('anh-auto').uncheck();
  const p3 = await cur();
  await pg.evaluate((b64) => { const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer(); for (let i = 0; i < 4; i++) dt.items.add(new File([bin], `k${i}.jpg`, { type: 'image/jpeg' }));
    document.querySelector('[data-testid=anh-drop]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, jpg.toString('base64'));
  await w(300);
  ok(await cur() === p3, 'tắt "tự sang hàng kế": ở lại hàng đang chọn');
  await idle(pg); await w(500);
  ok(await nImg(p3) === 3 && await pg.getByTestId('anh-pics').locator('img').count() === 3, 'kéo thả 4 ảnh → lấy 3 (tối đa 3), ô ảnh hiện đủ 3');
  /* mạng lỗi → Thử lại */
  await pg.getByTestId('anh-next').click(); await w(300);
  const p4 = await cur();
  let n = 0; await pg.route('**/imgs', (r) => (r.request().method() === 'POST' && n++ === 0 ? r.abort() : r.continue()));
  await pg.setInputFiles('#anh-file', { name: 'e.jpg', mimeType: 'image/jpeg', buffer: jpg }); await w(1500);
  ok(await pg.getByTestId('anh-retry').count() === 1, 'mạng lỗi → nút "1 ảnh lỗi · Thử lại"');
  await pg.getByTestId('anh-retry').click(); await idle(pg); await w(500);
  ok(await nImg(p4) === 1 && !(await pg.getByTestId('anh-retry').count()), 'Thử lại → ảnh lên máy chủ');
  const today1 = +(await pg.getByTestId('anh-cnt').innerText()).match(/đã thêm\s+(\d+)/)[1];
  ok(today1 - today0 === 6, `"hôm nay đã thêm" tăng 6 · ${today0} → ${today1}`);
  ok(await flat(pg), '1440: không tràn');
  await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/anh1-1440.png' }).catch(() => {});
  /* POS thấy ảnh ngay (không tải lại) */
  await pg.evaluate(() => { location.hash = '#/'; }); await w(800); await pg.fill('#q', K + ' Bình xịt'); await w(700);
  ok(await pg.locator(`[data-pid="${ids[1]}"] img`).count() >= 1, 'POS: ô hàng có ảnh vừa thêm');
  await ctx.close();
  /* đo giật (chạy sau perf20k-real: 20.000 mã): gõ tìm từng chữ, cuộn danh sách tới cuối · CPU chậm 4× */
  { const x = await open(1440, 900, ''), cdp = await x.ctx.newCDPSession(x.pg);
    await x.pg.evaluate(() => { location.hash = '#/hang-hoa/anh'; }); await x.pg.waitForSelector('[data-testid=anh-list] [data-pid]', { timeout: 30000 }); await x.w(800);
    await x.pg.getByTestId('anh-f-all').click(); await x.w(1500);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await x.pg.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ type: 'longtask' }); });
    for (const ch of 'ong nhua') { await x.kb.type(ch); await x.w(120); }
    await x.w(1500);
    for (let i = 0; i < 15; i++) { await x.pg.locator('[data-testid=anh-list]').evaluate((e) => { e.scrollTop += 1500; }); await x.w(150); }
    await x.w(1000);
    const lt = await x.pg.evaluate(() => window.__lt), tot = (await x.pg.getByTestId('anh-total').innerText());
    console.log('đo giật (CPU 4×): lượt treo ' + JSON.stringify(lt) + ' · ' + tot);
    ok(Math.max(0, ...lt) < 400, `CPU chậm 4×: gõ tìm + cuộn không treo ≥ 400ms (≈100ms máy thường) · lớn nhất ${Math.max(0, ...lt)}ms · ${tot}`);
    await x.ctx.close(); }
  /* lọc nhóm nhớ trên máy · 360 / 320 */
  for (const W of [360, 320]) {
    const x = await open(W, 760, 'son');
    await x.pg.evaluate(() => { location.hash = '#/hang-hoa/anh'; }); await x.pg.waitForSelector('[data-testid=anh]'); await x.w(600);
    await x.pg.getByTestId('anh-f-all').click(); await x.pg.fill('#pq', K); await x.pg.waitForFunction(() => /^1 hàng/.test(document.querySelector('[data-testid=anh-total]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {}); await x.w(300);
    const o = await order(x.pg);
    ok(o.length === 1 && o[0] === ids[2], `${W}: lọc nhóm Sơn (nhớ trên máy): chỉ "Cọ sơn" · ${o.join(',')}`);
    ok(await flat(x.pg), `${W}: không tràn`);
    await x.pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/anh1-${W}.png` }).catch(() => {});
    await x.ctx.close();
  }
} catch (e) { ok(false, 'lỗi ' + e.message.split('\n')[0]); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
