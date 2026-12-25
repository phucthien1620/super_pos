/* TKA-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-23, wireframe tka-1.html), 1280 / 390 / 320. Hộp In tem › In ra Giấy A4 / A5:
   giấy thường (36 tem / tờ A4 50×30, bắt đầu từ ô số → sang tờ 2) · decal 65 ô · bảng giá lớn 4 tem / tờ (Hiện giá bật / tắt) · In thử 1 trang ·
   IN → lệnh in máy in thường ("a4") trong hàng đợi · máy nhớ lựa chọn · không tràn. Không cần máy in thật (chỉ kiểm lệnh vào hàng đợi). */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const jobs = async () => (await call('GET', 'print/jobs')).jobs;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 300) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 300)); } return null; };
const br = await chromium.launch(), errs = [];
for (const W of (process.env.TKA_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500;
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), w = (t = 400) => pg.waitForTimeout(t);
  await pg.addInitScript(() => { try { localStorage.setItem('spos.hh.tem.open', JSON.stringify({ tren: true, giay: true, co: true, ma: true, km: true })); } catch { /* */ } }); /* TEM-5: mở sẵn các mục tuỳ chọn gập */
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll('[data-modal] *')) { const b = e.getBoundingClientRect(); if (b.width && b.right > innerWidth + 1 && !e.closest('.overflow-auto,.overflow-hidden,[data-testid=tem-sheet]')) bad.push(e.tagName + '.' + String(e.className).slice(0, 30)); }
    return [...new Set(bad)].slice(0, 5);
  });
  const tx = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
  const open = async () => { await pg.goto(BASE + '#/hang-hoa?tem=keo*30&kind=ke'); await pg.reload(); await pg.waitForSelector('#tem-go'); await w(800); };
  let st = '';
  try {
    st = 'đăng nhập';
    await pg.goto(BASE + '#/hang-hoa?tem=keo*30&kind=ke'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('#tem-go'); await w(800);
    st = 'giấy thường A4';
    ok(await pg.locator('[data-v=tem]').getAttribute('aria-checked') === 'true' && !(await pg.locator('#tem-test').count()), `${W}: mặc định In ra máy in tem (như cũ)`);
    await pg.locator('[data-v=a4]').click(); await pg.locator('[data-v="50x30"]').click(); await w(300); await pg.locator('[data-pv=to]').click(); await w(300); /* TEM-3: mặc định xem 1 tem lớn */
    ok((await tx('[data-testid=tm-per]')).includes('36 tem / tờ A4 (4 × 9)') && (await tx('[data-testid=tem-pages]')).includes('/ 1'), `${W}: A4 50×30 → 36 tem / tờ · 30 tem = 1 tờ`);
    await pg.fill('#tm-start', '10'); await w(300);
    ok((await tx('[data-testid=tem-pages]')).includes('/ 2'), `${W}: bắt đầu từ ô số 10 → sang tờ 2`);
    let L = await lay(); ok(!L.length, `${W}: hộp In tem (A4) không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tka-a4-${W}.png`, fullPage: true }).catch(() => {});
    st = 'decal';
    await pg.locator('[data-v=decal]').click(); await pg.selectOption('#tm-dk', '65'); await w(300);
    ok((await tx('[data-testid=tem-pages]')).includes('/ 1') && await pg.locator('[data-testid=tem-sheet] .tc').count() === 30, `${W}: decal 65 ô: 30 tem từ ô 10 → 1 tờ`);
    st = 'bảng giá lớn';
    await pg.locator('[data-v=big]').click(); await pg.locator('[data-v="4"]').click(); await w(300);
    ok((await tx('[data-testid=tem-pages]')).includes('/ 8') && /đ \/ /.test(await tx('[data-testid=tem-sheet]')), `${W}: bảng giá lớn A4 · 4 tem / tờ → 8 tờ, có giá`);
    await pg.locator('#tm-o-price').uncheck(); await w(300);
    ok(!/đ \/ /.test(await tx('[data-testid=tem-sheet]')), `${W}: tắt Hiện giá → tem bảng giá lớn không có giá`);
    await pg.locator('#tm-o-price').check(); await w(200);
    L = await lay(); ok(!L.length, `${W}: bảng giá lớn không tràn ${L.join(' | ')}`);
    st = 'in';
    const n0 = (await jobs()).length;
    await pg.click('#tem-test'); const jt = await until(async () => (await jobs()).slice(0, Math.max(1, (await jobs()).length - n0)).find((j) => j.dev === 'a4' && /In thử 1 trang/.test(j.title ?? '')));
    ok(!!jt, `${W}: In thử 1 trang → lệnh in máy in thường`);
    await pg.click('#tem-go'); const jg = await until(async () => (await jobs()).find((j) => j.dev === 'a4' && /30 tem kệ · A4 · 8 tờ/.test(j.title ?? '')));
    ok(!!jg && !(await pg.locator('[data-modal]').count()), `${W}: IN → lệnh "30 tem kệ · A4 · 8 tờ" máy in thường, đóng hộp`);
    st = 'máy nhớ';
    await open();
    ok(await pg.locator('[data-v=a4]').getAttribute('aria-checked') === 'true' && await pg.locator('[data-v=big]').getAttribute('aria-checked') === 'true', `${W}: mở lại: máy nhớ In ra A4 · Bảng giá lớn`);
    await pg.locator('[data-v=ke]').click(); await pg.locator('[data-v=tem]').click(); await pg.click('#tem-go'); await w(600); /* trả lại máy in tem cho lần chạy sau (TEM-5: bảng giá lớn chỉ A4 / A5 → về Tem kệ trước) */
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tka-err-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `TKA: ${fail} FAIL` : 'TKA: tất cả PASS');
process.exit(fail ? 1 : 0);
