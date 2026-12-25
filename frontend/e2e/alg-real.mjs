/* ALG-1 trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME ALG-1" 2026-11-24, wireframe alg-1.html) · 1280 / 390 / 320:
   gõ tìm (≤ 60 kết quả) → nút "Ảnh lớn" (chưa bật) · Alt+U / bấm → thẻ ảnh rộng hết ô, chữ to; hàng chưa có ảnh giữ ô thường ·
   xoá chữ tìm → ô thường, tìm lại vẫn bật (máy nhớ) · Hiển thị › Tắt (không có nút) / Luôn (cả lưới) · điện thoại 1 cột · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const jpg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDl6KKK8c/Rz//Z', 'base64'); /* JPEG 16×16 */
const T = Date.now() % 100000, Q = 'ALG ' + T, chu = await asUser('Chủ'), { call } = chu;
const P = (id, name) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', cat: 'dn-van', base: 15000, floor: 0, gp: {}, warranty: 'Không', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
await P('ag1' + T, `Vòi sen ${Q}`); await P('ag2' + T, `Van khoá ${Q}`); await P('ag3' + T, `Ống ruột gà ${Q} chưa có ảnh`);
for (const id of ['ag1', 'ag2']) {
  const r = await chu.rq.post(`api/v1/catalog/products/${id}${T}/imgs`, { multipart: { v: '', files: { name: 'a.jpg', mimeType: 'image/jpeg', buffer: jpg } }, headers: { Authorization: 'Bearer ' + chu.tok } });
  ok(r.ok(), `tải ảnh ${id} (${r.status()})`);
}
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-testid=grid] [data-pid] *')].some((e) => { const r = e.getBoundingClientRect(), t = e.closest('[data-pid]').getBoundingClientRect(); return r.width && r.right > t.right + 1; }));
  const esc = async () => { for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const imgW = (id) => pg.locator(`[data-pid="${id}${T}"] img.aspect-\\[4\\/3\\]`).first().evaluate((e) => e.getBoundingClientRect().width).catch(() => 0);
  const dsp = async (v) => { await pg.getByTestId('dsp').click(); await w(200); await pg.locator(`[data-testid=dsp-img] [data-v=${v}]`).click(); await kb.press('Escape'); await w(400); };
  let st = '';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1000); await esc();
    if (await pg.getByRole('button', { name: 'LẬP MỚI' }).count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(300); await esc(); }
    st = 'nút';
    ok(!(await pg.locator('#p-big').count()), `${W}: chưa gõ tìm → không có nút Ảnh lớn`);
    await pg.fill('#q', Q); await w(800);
    if (ph) { /* POS-15: điện thoại nút Ảnh lớn trong Thêm ▾ (đang bật thì hiện ngoài thanh) */
      await pg.getByTestId('p-more').click(); await w(300);
      ok(await pg.getByTestId('p-big-m').isVisible() && (await imgW('ag1')) === 0, `${W}: gõ tìm (3 kết quả) → Thêm ▾ có Ảnh lớn, chưa bật (R1 a)`);
      await pg.getByTestId('p-big-m').click();
    } else {
      ok(await pg.locator('#p-big').isVisible() && await pg.locator('#p-big').getAttribute('aria-pressed') === 'false' && (await imgW('ag1')) === 0, `${W}: gõ tìm (3 kết quả) → nút Ảnh lớn, chưa bật (R1 a)`);
      await pg.click('#p-big');
    }
    await w(600); await pg.locator(`[data-pid="ag1${T}"]`).scrollIntoViewIfNeeded(); await w(1200); /* ảnh tải khi ô cuộn tới */
    const iw = await imgW('ag1'), tw = await pg.locator(`[data-pid="ag1${T}"]`).evaluate((e) => e.getBoundingClientRect().width);
    ok(await pg.locator('#p-big').getAttribute('aria-pressed') === 'true' && iw > tw * 0.85 && iw >= (ph ? 250 : 180), `${W}: bấm → thẻ ảnh rộng hết ô (ảnh ${Math.round(iw)}px / ô ${Math.round(tw)}px)`);
    ok(await pg.locator(`[data-pid="ag3${T}"] img.aspect-\\[4\\/3\\], [data-pid="ag3${T}"] span.aspect-\\[4\\/3\\]`).count() === 0, `${W}: hàng chưa có ảnh giữ ô thường (R3 a)`);
    const fs = await pg.locator(`[data-pid="ag1${T}"] [data-testid=t-name]`).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    ok(fs >= 16, `${W}: tên chữ to (${fs}px)`);
    if (ph) ok(await pg.locator('[data-testid=grid]').evaluate((g) => getComputedStyle(g).gridTemplateColumns.split(' ').length) === 1, `${W}: điện thoại 1 cột`);
    ok(!(await over()), `${W}: thẻ ảnh không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/alg-${W}.png` }).catch(() => {});
    st = 'xoá tìm';
    await pg.fill('#q', ''); await w(600);
    ok(!(await pg.locator('#p-big').count()) && !(await pg.locator('[data-testid=grid][data-big]').count()), `${W}: xoá chữ tìm → ô thường`);
    await pg.fill('#q', Q); await w(800);
    ok(await pg.locator('#p-big').getAttribute('aria-pressed') === 'true', `${W}: tìm lại → vẫn bật (máy nhớ)`);
    if (!ph) {
      st = 'Hiển thị';
      await dsp('off'); ok(!(await pg.locator('#p-big').count()) && (await imgW('ag1')) === 0, `${W}: Hiển thị › Tắt → không có nút, ô thường`);
      await dsp('all'); await pg.fill('#q', ''); await w(600);
      ok(await pg.locator('[data-testid=grid][data-big]').count() === 1, `${W}: Hiển thị › Luôn → cả lưới chưa tìm cũng ảnh lớn`);
      await dsp('tim');
    }
    await pg.fill('#q', Q); await w(600); if (await pg.locator('#p-big[aria-pressed=true]').count()) await pg.click('#p-big');
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/alg-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `alg-real: ${fail} FAIL` : 'alg-real: ALL PASS'); process.exit(fail ? 1 : 0);
