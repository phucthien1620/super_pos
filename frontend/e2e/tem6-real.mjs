/* TEM-6 tem giấy A4 / A5 nhiều khổ trên MÁY CHỦ THẬT ("đồng ý" 2026-12-07, wireframe tem-6.html W1–W4) · 1280 / 390 / 320. Hàng, giá là ví dụ.
   W1 khổ chung 40×25 · 50×30 · 60×40 · 70×50 · 100×70 · Tự chỉnh (sai → viền đỏ, không in; 66×50 → 15 tem / tờ) · gợi ý 70×50 A4 · ←/→ ·
   W2 cột Khổ tem từng dòng, máy nhớ theo hàng (F5), gom theo khổ mỗi khổ trang mới, "Áp khổ cho dòng đang hiện" · W3 điện thoại ô khổ dưới tên ≥ 44px ·
   W4 bảng giá lớn KM ≈ 70% cỡ tên · máy in tem cuộn chỉ 50×30 / 60×40 · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, D = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10), TO = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
const P = (id, name, base) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const A = `t6a${W}${T}`, B = `t6b${W}${T}`, G = `t6g${W}${T}`;
  await P(A, `Băng keo điện T6 ${W}`, 6000); await P(B, `Chậu chén inox 304 hai hộc T6 ${W}`, 1650000); await P(G, `Bộ mũi khoan T6 ${W}`, 90000);
  await call('POST', 'inventory/adjust', { why: 'e2e TEM-6', lines: [{ pid: G, v: 20 }] });
  const old = (await call('GET', 'catalog')).kmSets ?? [];
  await call('PUT', 'catalog/settings/kmSets', [...old, { id: `t6${W}${T}`, n: `Chậu tặng mũi khoan ${W} ${T}`, on: true, auto: true, from: D, to: TO, min: 1, per: 'moi', giam: null, pids: [B], gifts: [{ opts: [{ pid: G, vid: null, unit: 'cái', q: 1 }] }] }]);
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const open = async () => { await pg.goto(BASE + `#/hang-hoa?tem=${A}*3,${B}*2&kind=ke`); await pg.reload(); await pg.waitForSelector('#tem-go'); await w(1200); };
  const giay = async () => { const d = pg.getByTestId('tm-sec-giay'); if (await d.getAttribute('open') === null) { await d.locator('summary').click(); await w(300); } };
  const ske = (v) => pg.locator(`[data-testid=tm-ske] [data-v="${v}"]`);
  const per = () => pg.getByTestId('tm-per').innerText().catch(() => '');
  const szB = () => pg.locator(`tr[data-key="${B}|"] [data-testid=tem-sz]:visible`);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(800);
    await pg.evaluate(() => { localStorage.setItem('spos.hh.tem.v1', JSON.stringify({ v: 5, kind: 'ke', out: 'a4', paper: 'thuong', ske: '50x30' })); localStorage.removeItem('spos.hh.tem.sz'); localStorage.removeItem('spos.hh.tem.open'); });
    await open(); await giay();

    s = 'W1 khổ chung';
    ok(await pg.locator('[data-testid=tm-ske] [role=radio]').count() === 6 && await ske('50x30').getAttribute('aria-checked') === 'true', `${W}: 6 lựa chọn khổ (5 khổ + Tự chỉnh), đang 50×30`);
    if (ph) ok((await ske('40x25').boundingBox()).height >= 44, `${W}: nút khổ cao ≥ 44px`);
    await ske('100x70').click(); await w(400);
    ok(/8 tem \/ tờ A4 \(2 × 4\)/.test(await per()), `${W}: 100×70 → ${await per()}`);
    await ske('70x50').click(); await w(400);
    ok(/10 tem/.test(await per()) && await pg.getByTestId('tm-70').isVisible(), `${W}: 70×50 → 10 tem / tờ + gợi ý Tự chỉnh 66×50`);
    if (!ph) { await ske('70x50').focus(); await kb.press('ArrowLeft'); await w(300); ok(await ske('60x40').getAttribute('aria-checked') === 'true' && await pg.evaluate(() => document.activeElement?.dataset.v) === '60x40', `${W}: ← đổi khổ, focus theo`); }
    await ske('tu').click(); await w(300);
    await pg.fill('#tm-cu-w', '20'); await w(300);
    ok(await pg.locator('#tm-cu-w').getAttribute('aria-invalid') === 'true' && await pg.locator('#tm-cu-h[role=alert]').isVisible() && await pg.locator('#tem-go').isDisabled(), `${W}: Tự chỉnh rộng 20 → viền đỏ + lời nhắc, không in được`);
    await pg.fill('#tm-cu-w', '66'); await pg.fill('#tm-cu-ht', '50'); await w(400);
    ok(/15 tem \/ tờ A4 \(3 × 5\)/.test(await per()) && await pg.locator('#tem-go').isEnabled(), `${W}: Tự chỉnh 66×50 → ${await per()}`);
    await ske('50x30').click(); await w(400);
    ok(!(await pg.getByTestId('tm-cu').count()), `${W}: chọn lại 50×30 → ẩn ô Tự chỉnh`);

    s = 'W2 khổ từng dòng';
    ok(await szB().isVisible() && (!ph || (await szB().boundingBox()).height >= 44), `${W}: ô Khổ tem ở dòng${ph ? ' (dưới tên, ≥ 44px)' : ''}`);
    await szB().selectOption('100x70'); await w(600);
    ok(await pg.locator(`tr[data-key="${B}|"] .tag:visible`, { hasText: "nhớ" }).count() === 1, `${W}: chọn 100×70 → tag "nhớ"`);
    const szg = await pg.getByTestId('tm-szg').innerText().catch(() => '');
    ok(/50×30: 3 tem · trang 1/.test(szg) && /100×70: 2 tem · trang 2/.test(szg) && /2 trang/.test(await pg.getByTestId('tm-pgs-n').innerText()), `${W}: gom theo khổ "${szg}"`);
    await pg.locator('[data-pv=to]').click(); await w(500);
    ok(/Trang 1 \/ 2 · 50×30/.test(await pg.getByTestId('tem-pages').innerText()), `${W}: xem cả tờ ghi khổ: ${await pg.getByTestId('tem-pages').innerText()}`);
    await pg.getByRole('button', { name: 'Trang sau' }).click(); await w(400);
    ok(await pg.locator('[data-testid=tem-sheet] .tc[data-i]').count() === 2 && /Trang 2 \/ 2 · 100×70/.test(await pg.getByTestId('tem-pages').innerText()), `${W}: trang 2 chỉ có 2 tem 100×70`);
    await pg.locator('[data-pv="1"]').click(); await w(300);
    ok(!(await lay()), `${W}: không tràn ngang`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tem6-${W}.png`, fullPage: true });

    s = 'W2 nhớ sau F5';
    await open(); await giay();
    ok(await szB().inputValue() === '100x70', `${W}: mở lại → dòng chậu vẫn 100×70 (máy nhớ)`);
    await pg.selectOption('#tem-asz', '40x25'); await pg.click('#tem-asz-go'); await w(500);
    const vs = await pg.locator('[data-testid=tem-sz]:visible').evaluateAll((es) => es.map((e) => e.value));
    ok(vs.length === 2 && vs.every((v) => v === '40x25'), `${W}: "Áp khổ cho dòng đang hiện" 40×25 → mọi dòng (${vs.join(', ')})`);
    await pg.selectOption('#tem-asz', ''); await pg.click('#tem-asz-go'); await w(400);

    s = 'máy in tem cuộn';
    await pg.locator('[data-testid=tm-out] [data-v=tem]').click(); await w(400);
    ok(!(await pg.getByTestId('tm-ske').count()) && !(await pg.locator('[data-testid=tem-sz]:visible').count()) && await pg.locator('[aria-label="Khổ tem kệ"] [role=radio]').count() === 2, `${W}: máy in tem → chỉ 50×30 / 60×40, không cột khổ`);

    s = 'W4 bảng giá lớn KM';
    await pg.locator('[data-mau=big]').click(); await w(400);
    await pg.locator('[data-testid=tm-out] [data-v=a4]').click(); await w(300);
    await pg.locator('[aria-label="Số tem bảng giá mỗi tờ"] [data-v="4"]').click(); await w(400);
    if (await pg.locator('[data-pv="1"]').count()) await pg.locator('[data-pv="1"]').click();
    await pg.locator(`tr[data-key="${B}|"]`).click(); await w(600);
    const r = await pg.locator('[data-testid=tem-one], [data-testid=tem-prev]').first().evaluate((d) => { const n = d.querySelector('[data-f=n]'), k = d.querySelector('[data-f=k]'); return n && k ? parseFloat(getComputedStyle(k).fontSize) / parseFloat(getComputedStyle(n).fontSize) : 0; });
    ok(r >= 0.6, `${W}: bảng giá lớn có KM: chữ KM ≈ ${Math.round(r * 100)}% cỡ tên (trước 50%)`);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tem6-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `TEM-6: ${fail} FAIL` : 'TEM-6: tất cả đạt'); process.exit(fail ? 1 : 0);
