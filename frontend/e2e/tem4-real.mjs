/* TEM-4 In tem trên MÁY CHỦ THẬT ("đồng ý" 2026-12-05, wireframe tem-4.html W1–W3) · 1280 / 390 / 320. Hàng, giá là ví dụ.
   W1 cỡ chữ Tự động (mặc định): tên ngắn → chữ to lấp khổ, tên dài → không tràn / không cắt · chỉnh tay Nhỏ → nhỏ hơn · máy nhớ theo mẫu tem
   W2 bảng giá lớn: tick Mã số / Mã SP → dòng nhỏ góc dưới · W3 nhiều trang: "Trang n/N" trên tờ, In trang "1,3,9" (trang 9 không có), gõ sai chặn IN, ← → lật trang,
   IN 2 TRANG → lệnh in ghi "trang 1, 3". Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const jobs = async () => (await call('GET', 'print/jobs')).jobs;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 300) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 300)); } return null; };
const T = Date.now() % 100000;
const P = (id, name, base) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const A = `t4a${W}${T}`, B = `t4b${W}${T}`, NA = `Co T4 ${W}`, NB = `Sơn lót chống thấm ngoại thất cao cấp T4 ${W} loại thùng lớn màu trắng sữa`;
  await P(A, NA, 3500); await P(B, NB, 1450000);
  const noA = (await call('GET', 'catalog')).products.find((p) => p.id === A)?.no ?? '';
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  await pg.addInitScript(() => { try { localStorage.setItem('spos.hh.tem.open', JSON.stringify({ tren: true, giay: true, co: true, ma: true, km: true })); } catch { /* */ } }); /* TEM-5: mở sẵn các mục tuỳ chọn gập */
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const pvN = () => pg.getByTestId('tem-pv-n').innerText();
  /* cỡ chữ tên ở tem xem trước + tem có tràn / tên bị cắt không */
  const nm = () => pg.locator('[data-testid=tem-prev], [data-testid=tem-one]').first().evaluate((d) => {
    const n = d.querySelector('[data-f=n]'), box = d.querySelector('.tc') ?? d.querySelector('.tm');
    return { px: parseFloat(getComputedStyle(n).fontSize), cut: n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1, ov: box.scrollHeight > box.clientHeight + 1 };
  });
  const go = async (sel) => { await pg.click(sel); await w(500); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(800);
    await pg.evaluate(() => { try { localStorage.removeItem('spos.hh.tem.v1'); localStorage.removeItem('spos.hh.tem.pv'); } catch { /* */ } });
    await pg.goto(BASE + `#/hang-hoa?tem=${A}*60,${B}*60&kind=ke`); await pg.reload(); await pg.waitForSelector('#tem-go'); await w(1500);

    s = 'W1 Tự động';
    await go('[data-v=tem]'); await go('[data-v="60x40"]');
    while (!(await pvN()).includes(NA)) { await pg.click('[data-testid=pv-next]'); await w(200); }
    ok(await pg.locator('#tm-fz-n-a').getAttribute('aria-checked') === 'true' && await pg.locator('#tm-fz-p-a').getAttribute('aria-checked') === 'true', `${W}: cỡ chữ mặc định Tự động (Tên, Giá)`);
    const a1 = await nm();
    ok(a1.px > 13.4 && !a1.ov && !a1.cut, `${W}: tên ngắn → chữ tên to hơn cỡ gốc 10pt (${a1.px.toFixed(1)}px), tem không tràn`);
    while (!(await pvN()).includes('Sơn lót')) { await pg.click('[data-testid=pv-next]'); await w(200); }
    const b1 = await nm();
    ok(!b1.ov && !b1.cut && b1.px < a1.px, `${W}: tên dài → nhỏ hơn (${b1.px.toFixed(1)}px), không tràn, không cắt chữ`);
    while (!(await pvN()).includes(NA)) { await pg.click('[data-testid=pv-next]'); await w(200); }
    await go('#tm-fz-n-s'); const a3 = await nm(); /* Nhỏ / Vừa / Lớn = cỡ cố định (0,8 / 1 / 1,25 × cỡ gốc) */
    ok(a3.px < a1.px && Math.abs(a3.px - 10.67) < 0.2 && await pg.locator('#tm-fz-n-s').getAttribute('aria-checked') === 'true', `${W}: chỉnh tay Tên = Nhỏ → cỡ cố định ${a3.px.toFixed(1)}px (Tự động ${a1.px.toFixed(1)}px)`);
    await go('[data-v="50x30"]');
    ok(await pg.locator('#tm-fz-n-a').getAttribute('aria-checked') === 'true', `${W}: mẫu 50×30 có cỡ chữ riêng (vẫn Tự động)`);
    await go('[data-v="60x40"]');
    ok(await pg.locator('#tm-fz-n-s').getAttribute('aria-checked') === 'true', `${W}: quay lại 60×40 → máy nhớ Tên = Nhỏ`);
    await go('#tm-fz-n-a');
    ok(!(await lay()), `${W}: khối Cỡ chữ không tràn`);

    s = 'W2 bảng giá lớn';
    await go('[data-v=a4]'); await go('[data-v=big]');
    ok(await pg.isChecked('#tm-o-no') && !(await pg.isChecked('#tm-o-code')), `${W}: bảng giá lớn: Mã số mặc định bật, Mã SP tắt (TEM-5)`);
    await pg.check('#tm-o-code'); await w(500);
    while (!(await pvN()).includes(NA)) { await pg.click('[data-testid=pv-next]'); await w(200); }
    const cd = await pg.locator('[data-testid=tem-one] [data-foot]').innerText().catch(() => '');
    ok(cd.includes(A.toUpperCase()) && (!noA || cd.includes(noA)), `${W}: bảng giá lớn dải đáy "${cd.replace(/\s+/g, ' ')}"`);
    const a2 = await nm();
    ok(!a2.ov && !a2.cut, `${W}: bảng giá lớn tự co chữ không tràn`);

    s = 'W3 nhiều trang';
    await go('[data-v=ke]'); await go('[data-v=thuong]'); await go('[data-v="50x30"]'); /* TEM-5: giấy thường = mẫu Tem kệ */
    const pn = await pg.getByTestId('tm-pgs-n').innerText();
    const N = +(/(\d+) trang/.exec(pn)?.[1] ?? 0);
    ok(N >= 4 && /120 tem/.test(pn), `${W}: "${pn}"`);
    await pg.fill('#tm-pages', `1,3,${N + 2}`); await w(300);
    const h = await pg.getByTestId('tm-pages-h').innerText();
    ok(new RegExp(`Trang ${N + 2} không có \\(chỉ ${N} trang\\) → in trang 1, 3`).test(h) && /IN 2 TRANG/.test(await pg.locator('#tem-go').innerText()), `${W}: "${h}" · nút "${await pg.locator('#tem-go').innerText()}"`);
    await pg.fill('#tm-pages', '2-x'); await w(300);
    ok(await pg.locator('#tem-go').isDisabled() && /không hiểu/.test(await pg.getByTestId('tm-pages-h').innerText()), `${W}: gõ sai "2-x" → báo dưới ô, nút IN tắt`);
    await pg.fill('#tm-pages', `1,3,${N + 2}`); await w(300);
    await go('[data-pv=to]');
    ok(/Trang 1\/\d+/.test(await pg.getByTestId('tem-sheet').innerText()), `${W}: tờ xem trước có "Trang 1/${N}" ở lề`);
    await pg.locator('[data-testid=tem-sheet] .tc[data-i]').first().focus(); await kb.press('ArrowRight'); await w(300);
    ok(/Trang 2 \/ /.test(await pg.getByTestId('tem-pages').innerText()), `${W}: phím → lật sang trang 2`);
    ok(!(await lay()), `${W}: không tràn`);
    await pg.click('#tem-go');
    const j = await until(async () => (await jobs()).find((x) => x.dev === 'a4' && /trang 1, 3$/.test(x.title ?? '')));
    ok(!!j, `${W}: IN → lệnh in "${j?.title ?? '—'}"`);
    await pg.goto(BASE + `#/hang-hoa?tem=${A}*1&kind=ke`); await pg.reload(); await pg.waitForSelector('#tem-go'); await w(800);
    await go('[data-v=tem]'); await pg.click('#tem-go'); await w(600); /* trả lại máy in tem cho bộ sau */
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 4).join(' ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'TEM-4: tất cả đạt');
process.exit(fail ? 1 : 0);
