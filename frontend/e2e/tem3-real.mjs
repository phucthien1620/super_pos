/* TEM-3 In tem trên MÁY CHỦ THẬT ("đồng ý" 2026-12-02, wireframe tem-3.html W1–W4) · 1280 / 390 / 320. Hàng, quà, quy cách là ví dụ.
   Xem trước ở đầu cột phải · Dòng KM Gọn ("+N KM khác") / Đủ hết (mỗi quà một dòng) · tem không đủ chỗ → cảnh báo, bấm IN hỏi "Vẫn in" / Đổi 60×40
   · tick Quy cách (Tem kệ, Bảng giá lớn; Tem SP không có) · quy cách dài → báo cắt · giấy A4: 1 tem lớn mặc định, Cả tờ bấm / Enter ô → xem ô đó. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, D = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10), TO = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
const P = (id, name, base, spec = '') => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec, brand: '', barcode: '', cat: 'dn-van', base, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const old = (await call('GET', 'catalog')).kmSets ?? [], sets = [];
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const A = `t3a${W}${T}`, B = `t3b${W}${T}`, NA = `Máy khoan T3 ${W}`, NB = `Máy mài T3 ${W}`, QB = 'Đá 100 mm · 220 V';
  const QA = 'Mũi 13 ly, đảo chiều, chỉnh tốc, khoá cò, tay phụ xoay 360°, kèm hộp nhựa, dây 2 m, chổi than dự phòng, công tắc chống bụi, vỏ nhựa chịu va đập, hộp số kim loại';
  const GS = ['Hộp mũi T3', 'Kính T3', 'Găng T3', 'Thước T3'].map((n, i) => ({ id: `t3g${i}${W}${T}`, n: `${n} ${W}` }));
  await P(A, NA, 890000, QA); await P(B, NB, 650000, QB); for (const g of GS) await P(g.id, g.n, 30000);
  await call('POST', 'inventory/adjust', { why: 'e2e TEM-3', lines: [A, B, ...GS.map((g) => g.id)].map((pid) => ({ pid, v: 20 })) });
  sets.push({ id: `q${W}${T}`, n: `Khoan tặng quà ${W}`, on: true, auto: true, from: D, to: TO, min: 1, per: 'moi', giam: null, pids: [A], gifts: [{ opts: GS.map((g) => ({ pid: g.id, vid: null, unit: 'cái', q: 1 })) }] },
    { id: `g${W}${T}`, n: `Khoan giảm ${W}`, on: true, auto: true, from: D, to: '', min: 3, per: 'moi', giam: { k: 'pct', x: 5 }, pids: [A], gifts: [] });
  await call('PUT', 'catalog/settings/kmSets', [...old, ...sets]);
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  await pg.addInitScript(() => { try { localStorage.setItem('spos.hh.tem.open', JSON.stringify({ tren: true, giay: true, co: true, ma: true, km: true })); } catch { /* */ } }); /* TEM-5: mở sẵn các mục tuỳ chọn gập */
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const pvT = () => pg.locator('[data-testid=tem-prev], [data-testid=tem-one]').first().innerText().catch(() => '');
  const pvN = () => pg.getByTestId('tem-pv-n').innerText();
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(800);
    await pg.evaluate(() => { try { localStorage.removeItem('spos.hh.tem.v1'); localStorage.removeItem('spos.hh.tem.pv'); } catch { /* */ } });
    await pg.goto(BASE + `#/hang-hoa?tem=${A}*3,${B}*2&kind=ke`); await pg.reload(); await pg.waitForSelector('#tem-go'); await w(1500);
    s = 'W1 bố cục';
    const top = async (sel) => (await pg.locator(sel).first().boundingBox())?.y ?? 1e9;
    ok(await top('[data-testid=tm-mau]') < await top('[data-testid=tem-pv]') && await top('[data-testid=tem-pv]') < await top('[data-testid=tm-km]'), `${W}: Mẫu tem (đầu) → Xem trước → Khuyến mãi`);
    ok(/Đủ hết|Gọn/.test(await pg.getByTestId('tm-km-sum').innerText()), `${W}: khối KM có dòng tóm tắt "${(await pg.getByTestId('tm-km-sum').innerText()).trim()}"`);
    s = 'W3 KM Gọn / Đủ hết';
    await pg.click('[data-v="50x30"]'); await w(300);
    let t = await pvT();
    ok(/KM khác/.test(t) && !/– /.test(t), `${W}: Gọn (50×30): 1 dòng KM + "+N KM khác"`);
    await pg.click('[data-kdu="1"]'); await w(600); t = await pvT();
    if (process.env.SHOT) await pg.locator('[data-modal]').last().screenshot({ path: `${process.env.SHOT}/tem3-du-${W}.png` });
    ok(GS.every((g) => t.includes('– ' + g.n)) && !/KM khác/.test(t), `${W}: Đủ hết: mỗi quà một dòng "– …", không còn "+N KM khác"`);
    ok(/Đủ hết/.test(await pg.getByTestId('tm-km-sum').innerText()), `${W}: tóm tắt KM ghi "Đủ hết"`);
    /* TEM-4 (5a): cỡ chữ Tự động co tên / giá cho vừa — chữ không dưới 5pt */
    const fit = await pg.locator('[data-testid=tem-prev]').evaluate((d) => { const b = d.querySelector('.tm'); return { ov: b.scrollHeight > b.clientHeight + 1, min: Math.min(...[...b.querySelectorAll('*')].filter((x) => x.textContent.trim()).map((x) => parseFloat(getComputedStyle(x).fontSize))) }; });
    ok(!(await pg.getByTestId('tm-ov').count()) && !fit.ov && fit.min >= 6.6, `${W}: TEM-4 Tự động: 50×30 Đủ hết tự co chữ vừa tem (chữ nhỏ nhất ${fit.min.toFixed(1)}px ≥ 5pt)`);
    for (const k of ['u2', 'code', 'shelf', 'day']) await pg.check('#tm-o-' + k); /* TEM-5: bật lại các ô phụ (mặc định cũ) cho tem chật như trước */
    await pg.click('#tm-fz-n-l'); await pg.click('#tm-fz-p-l'); await w(600); /* người dùng 2026-12-07 (tem tràn giá): cỡ đặt tay là tối đa, không đủ chỗ thì co chung → không còn tem tràn */
    const fl = await pg.locator('[data-testid=tem-prev]').evaluate((d) => { const b = d.querySelector('.tm'); return b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1; });
    ok(!(await pg.getByTestId('tm-ov').count()) && !fl, `${W}: 50×30 Đủ hết + Tên / Giá Lớn: cỡ tay co cho vừa, không tràn, không báo "không đủ chỗ"`);
    await pg.click('[data-v="60x40"]'); await w(600);
    ok(await pg.locator('[data-v="60x40"]').getAttribute('aria-checked') === 'true', `${W}: đổi khổ 60×40`);
    s = 'W4 quy cách';
    await pg.click('[data-v=sp]'); await w(300);
    ok(await pg.locator('#tm-o-spec').count() === 0, `${W}: Tem SP không có tick Quy cách`);
    await pg.click('[data-v=ke]'); await w(300);
    ok(!(await pg.isChecked('#tm-o-spec')), `${W}: Tem kệ: Quy cách mặc định tắt`);
    await pg.check('#tm-o-spec'); await w(600);
    ok((await pg.locator('[data-testid=tem-prev] .tm-qc').innerText()).startsWith('Mũi 13 ly') && /3 tem bị cắt bớt quy cách/.test(await pg.getByTestId('tm-qc').innerText().catch(() => '')), `${W}: bật Quy cách → in dưới tên; quy cách dài → báo "3 tem bị cắt bớt"`);
    while (!(await pvN()).includes(NB)) { await pg.click('[data-testid=pv-next]'); await w(200); }
    ok((await pg.locator('[data-testid=tem-prev] .tm-qc').innerText()) === QB, `${W}: ‹ › đổi dòng → ${NB}: quy cách "${QB}"`);
    s = 'W2 giấy A4';
    await pg.click('[data-v=a4]'); await w(500);
    ok(await pg.locator('[data-pv="1"]').getAttribute('aria-checked') === 'true' && await pg.getByTestId('tem-one').isVisible() && await pg.getByTestId('tem-sheet').count() === 0, `${W}: giấy A4 mặc định xem 1 tem lớn`);
    const bw = (await pg.locator('[data-testid=tem-one] > div').last().boundingBox())?.width ?? 0;
    ok(bw > 200, `${W}: 1 tem phóng to (${Math.round(bw)} px rộng)`);
    await pg.click('[data-pv=to]'); await w(400);
    await pg.locator('[data-testid=tem-sheet] .tc[data-i="3"]').click(); await w(400);
    ok(await pg.getByTestId('tem-one').isVisible() && (await pvN()).includes(NB), `${W}: Cả tờ: bấm ô 4 → xem 1 tem ${NB}`);
    await pg.click('[data-pv=to]'); await w(400);
    await pg.locator('[data-testid=tem-sheet] .tc[data-i="0"]').focus(); await kb.press('Enter'); await w(400);
    ok((await pvN()).includes(NA), `${W}: Cả tờ: Tab tới ô 1 + Enter → xem ${NA}`);
    await pg.click('[data-v=big]'); await pg.click('[data-v="2"]'); await pg.check('#tm-o-spec'); await w(600); /* TEM-5: bảng giá lớn nhớ ô in riêng */
    t = await pvT();
    if (process.env.SHOT) await pg.locator('[data-modal]').last().screenshot({ path: `${process.env.SHOT}/tem3-big-${W}.png` });
    ok(/KHUYẾN MÃI/.test(t) && t.includes('Mũi 13 ly') && GS.every((g) => t.includes(g.n)), `${W}: bảng giá lớn A4 · 2 tem: quy cách + đủ quà`);
    await pg.click('[data-pv=to]'); await w(300);
    await pg.reload(); await pg.waitForSelector('#tem-go'); await w(1200); await pg.click('[data-v=a4]'); await w(400);
    ok(await pg.locator('[data-pv=to]').getAttribute('aria-checked') === 'true' && await pg.getByTestId('tem-sheet').isVisible(), `${W}: tải lại → máy nhớ kiểu xem "Cả tờ"`);
    const over = await pg.evaluate(() => { const m = document.querySelector('[data-modal]'), r = m.getBoundingClientRect(); return [...m.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && !e.closest('[aria-hidden=true]') && !e.closest('.tm,.tb') /* chữ trong tem: tem tự cắt */ && (b.left < r.left - 1 || b.right > r.right + 1); }).map((e) => e.className).slice(0, 3); });
    ok(!(await lay()) && !over.length, `${W}: hộp In tem không tràn ${over.join(' | ')}`);
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.slice(0, 500).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
await call('PUT', 'catalog/settings/kmSets', old);
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `TEM3: ${fail} lỗi` : 'TEM3: tất cả đạt');
process.exit(fail ? 1 : 0);
