/* TEM-5 In tem trên MÁY CHỦ THẬT ("đồng ý" 2026-12-06, wireframe tem-5.html W1–W4) · 1280 / 390 / 320. Hàng, giá là ví dụ.
   4 mẫu một bấm (← → đổi mẫu) · mặc định có Mã số đóng khung ở cả 4 mẫu · tem kệ kho không giá · bảng giá lớn tên to + dải đáy [Mã số] + mã vạch ·
   máy đã lưu bản cũ: bảng giá lớn giữ, Mã số tự bật · tuỳ chọn gập có dòng tóm tắt · cỡ chữ có "Mã số" · Phóng to (Esc chỉ đóng phóng to) ·
   IN bảng giá lớn → lệnh in A4. Không tràn, nút ≥ 44px trên điện thoại, không lỗi JS. */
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
  const A = `t5a${W}${T}`, NA = `Keo dán ống T5 ${W}`;
  await P(A, NA, 45000);
  const NO = (await call('GET', 'catalog')).products.find((p) => p.id === A)?.no ?? '';
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const pv = () => pg.locator('[data-testid=tem-prev], [data-testid=tem-one]').first();
  const open = async () => { await pg.goto(BASE + `#/hang-hoa?tem=${A}*3`); await pg.reload(); await pg.waitForSelector('#tem-go'); await w(1200); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(800);
    /* máy đã lưu bản cũ: bảng giá lớn A4 · Mã số tắt */
    await pg.evaluate(() => { localStorage.setItem('spos.hh.tem.v1', JSON.stringify({ kind: 'ke', out: 'a4', paper: 'big', big: 2, ke: { price: 1, no: 0 }, sp: { no: 0 }, bg: { no: 0, code: 0 } })); localStorage.removeItem('spos.hh.tem.open'); });
    await open();

    s = 'mở lại máy đã lưu bản cũ';
    ok(await pg.locator('[data-mau=big]').getAttribute('aria-checked') === 'true' && await pg.locator('[data-v=a4]').getAttribute('aria-checked') === 'true', `${W}: máy đang dùng bảng giá lớn A4 → mở đúng mẫu Bảng giá lớn`);
    ok((await pv().innerText()).includes(NO), `${W}: Mã số ${NO} tự bật (trước: tắt)`);
    ok(await pg.locator('[data-testid=tm-sec-tren]').getAttribute('open') !== null && await pg.locator('[data-testid=tm-sec-co]').getAttribute('open') === null, `${W}: chỉ mở "Trên tem", mục khác gập`);
    const sum = await pg.getByTestId('tm-sum-tren').innerText();
    ok(/Tên · Mã số · Giá · Mã vạch/.test(sum), `${W}: tóm tắt "Trên tem: ${sum}"`);

    s = 'bảng giá lớn';
    const big = await pv().evaluate((d) => { const n = d.querySelector('[data-f=n]'), no = d.querySelector('[data-no]'), box = d.querySelector('.tc');
      return { n: parseFloat(getComputedStyle(n).fontSize), no: parseFloat(getComputedStyle(no).fontSize), bd: getComputedStyle(no).borderTopStyle, ov: box.scrollHeight > box.clientHeight + 1, foot: !!d.querySelector('[data-foot] svg') }; });
    ok(big.n > 28 * 96 / 72 && big.no >= big.n * 0.4 && big.bd === 'solid' && big.foot && !big.ov, `${W}: A4 2 tem: tên ${big.n.toFixed(0)}px (> 28pt cũ), Mã số ${big.no.toFixed(0)}px đóng khung + mã vạch ở đáy, không tràn`);
    await pg.locator('[data-testid=tm-sec-co] summary').click(); await w(300);
    ok(await pg.locator('#tm-fz-m-l').count() === 1, `${W}: Cỡ chữ có dòng "Mã số"`);
    await pg.click('#tm-fz-m-s'); await w(500); /* TEM-4: chỉnh tay = cỡ cố định; Nhỏ luôn nhỏ hơn Tự động */
    const no2 = await pv().evaluate((d) => parseFloat(getComputedStyle(d.querySelector('[data-no]')).fontSize));
    ok(no2 < big.no && /Mã số Nhỏ/.test(await pg.getByTestId('tm-sum-co').innerText()), `${W}: Mã số Nhỏ → ${no2.toFixed(0)}px, tóm tắt "${await pg.getByTestId('tm-sum-co').innerText()}"`);
    await pg.click('#tm-fz-m-a'); await w(300);

    s = 'Phóng to';
    await pg.click('#tem-zoom'); await pg.waitForSelector('[data-testid=tem-zoom]'); await w(400);
    const zw = await pg.locator('[data-testid=tem-zoom] .tc').first().evaluate((e) => e.getBoundingClientRect().width);
    ok(zw > Math.min(W - 80, 500) * 0.6 && (await pg.getByTestId('tem-zoom').innerText()).includes(NO), `${W}: Phóng to: tem rộng ${Math.round(zw)}px, có Mã số`);
    await kb.press('Escape'); await w(400);
    ok(!(await pg.getByTestId('tem-zoom').count()) && await pg.locator('#tem-go').isVisible(), `${W}: Esc chỉ đóng phóng to, hộp In tem còn`);

    s = 'đổi mẫu bằng phím';
    await pg.locator('[data-mau=big]').focus(); await kb.press('ArrowRight'); await w(500);
    ok(await pg.locator('[data-mau=sp]').getAttribute('aria-checked') === 'true' && await pg.evaluate(() => document.activeElement?.getAttribute('data-mau')) === 'sp', `${W}: → (vòng) sang Tem dán hàng, focus theo`);
    const fo = await pg.evaluate(() => getComputedStyle(document.activeElement).outlineStyle + '/' + getComputedStyle(document.activeElement).boxShadow);
    ok(!/^none\/none$/.test(fo), `${W}: nút mẫu có viền focus (${fo.slice(0, 40)})`);
    const sp = await pv().innerText();
    ok(sp.includes(NO) && !/45\.000/.test(sp) && await pv().locator('.tm-no').count() === 1, `${W}: Tem dán hàng: Mã số đóng khung, không giá`);
    await kb.press('ArrowRight'); await w(500);
    const ke = await pv().innerText();
    ok(await pg.locator('[data-mau=ke]').getAttribute('aria-checked') === 'true' && ke.includes(NO) && /45\.000/.test(ke), `${W}: Tem kệ trưng bày: Mã số + giá`);
    await kb.press('ArrowRight'); await w(500);
    const kho = await pv().innerText();
    ok(await pg.locator('[data-mau=kho]').getAttribute('aria-checked') === 'true' && kho.includes(NO) && !/45\.000/.test(kho) && await pv().locator('.tm.kho').count() === 1, `${W}: Tem kệ kho: Mã số, không giá`);

    s = 'giao diện';
    ok(!(await lay()), `${W}: không tràn ngang`);
    if (ph) {
      const small = await pg.evaluate(() => [...document.querySelectorAll('[data-modal] [data-mau], [data-modal] summary, #tem-go, #tem-zoom')].filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.id || e.textContent.slice(0, 20)));
      ok(!small.length, `${W}: nút mẫu / mục gập / IN / Phóng to cao ≥ 44px ${small.join(', ')}`);
      const t1 = await pg.locator('[data-testid=tem-pv]').boundingBox(), t2 = await pg.locator('[data-testid=tem-rows]').boundingBox(), t3 = await pg.locator('[data-testid=tm-sec-tren]').boundingBox();
      ok(t1.y < t2.y && t2.y < t3.y, `${W}: điện thoại: xem trước → danh sách → tuỳ chọn`);
    }
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tem5-${W}.png` });

    s = 'in';
    await pg.click('[data-mau=big]'); await w(600);
    const id0 = new Set((await jobs()).map((x) => x.id)); await pg.click('#tem-go'); /* danh sách lệnh in có giới hạn → so theo id, không đếm */
    const j = await until(async () => (await jobs()).find((x) => !id0.has(x.id) && x.dev === 'a4' && /^3 tem kệ · A4/.test(x.title ?? '')));
    ok(!!j, `${W}: IN bảng giá lớn → lệnh in A4 "${j?.title ?? '—'}"`);
    await open(); await pg.click('[data-mau=ke]'); await w(300); await pg.click('[data-v=tem]'); await pg.click('#tem-go'); await w(600); /* trả lại máy in tem cho bộ sau */
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 4).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tem5-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `TEM-5: ${fail} FAIL` : 'TEM-5: tất cả đạt'); process.exit(fail ? 1 : 0);
