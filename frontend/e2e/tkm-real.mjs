/* TKM-1 In tem hàng + KM trên MÁY CHỦ THẬT ("đồng ý" 2026-12-01, wireframe tem-km.html W1–W7) · 1280 / 390 / 320. Hàng, số là ví dụ.
   Chủ: hộp In tem (tem kệ) có nhóm "Khuyến mãi" · xem trước có dòng KM + "Từ 10 cái: còn …" · lưu ý 2 bộ giảm · tắt In KM → tem như cũ · bảng giá lớn có khối KM
   · tem SP không có nhóm KM · in → máy chủ nhớ → sửa bộ → Cần in lại tem kệ có lý do "KM thay đổi" · Bộ KM › "In tem KM" (1280)
   Lan: bộ tắt "Tự áp" → hộp thu tiền nhắc "KM chưa áp" → Áp ngay thêm quà. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, D = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10), TO = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
const P = (id, name, base) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const A = `tk${W}${T}`, B = `tb${W}${T}`, G = `tg${W}${T}`, NA = `Quạt TEM ${W} ${T}`, NB = `Nồi TEM ${W} ${T}`, NG = `Ổ cắm TEM ${W} ${T}`;
  await P(A, NA, 450000); await P(B, NB, 300000); await P(G, NG, 45000);
  await call('POST', 'inventory/adjust', { why: 'e2e TKM', lines: [{ pid: A, v: 20 }, { pid: B, v: 20 }, { pid: G, v: 20 }] });
  const old = (await call('GET', 'catalog')).kmSets ?? [];
  const S1 = { id: `a${W}${T}`, n: `Quạt tặng ổ ${W}`, on: true, auto: true, from: D, to: TO, min: 1, per: 'moi', giam: null, pids: [A], gifts: [{ opts: [{ pid: G, vid: null, unit: 'cái', q: 1 }] }] };
  const S2 = { id: `b${W}${T}`, n: `Quạt giảm 5% ${W}`, on: true, auto: true, from: D, to: '', min: 10, per: 'moi', giam: { k: 'pct', x: 5 }, pids: [A], gifts: [] };
  const S3 = { id: `c${W}${T}`, n: `Quạt giảm tiền ${W}`, on: true, auto: true, from: D, to: '', min: 2, per: 'moi', giam: { k: 'vnd', x: 5000 }, pids: [A], gifts: [] };
  const S4 = { id: `d${W}${T}`, n: `Nồi tặng ổ ${W}`, on: true, auto: false, from: D, to: '', min: 1, per: 'moi', giam: null, pids: [B], gifts: [{ opts: [{ pid: G, vid: null, unit: 'cái', q: 1 }] }] };
  await call('PUT', 'catalog/settings/kmSets', [...old, S1, S2, S3, S4]);
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 450) => pg.waitForTimeout(t);
  await pg.addInitScript(() => { try { localStorage.setItem('spos.hh.tem.open', JSON.stringify({ tren: true, giay: true, co: true, ma: true, km: true })); } catch { /* */ } }); /* TEM-5: mở sẵn các mục tuỳ chọn gập */
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const login = async (n) => { await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400); await pg.locator('[role=option]', { hasText: n }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(700); await esc(); };
  const pv = () => pg.getByTestId('tem-prev').innerText().catch(() => '');
  let s = '';
  try {
    s = 'đăng nhập Chủ'; await login('Chủ');
    s = 'W1 hộp In tem';
    await pg.evaluate((a) => { location.hash = `#/hang-hoa?tem=${a}&kind=ke`; }, A); await pg.goto(BASE + `#/hang-hoa?tem=${A}&kind=ke`); await pg.reload(); await pg.waitForSelector('#tem-go'); await w(1200);
    ok(await pg.getByTestId('tm-km').isVisible(), `${W}: tem kệ có nhóm "Khuyến mãi"`);
    let t = await pv();
    ok(/KM/.test(t) && /Mỗi cái: tặng Ổ cắm TEM .+ ×1/.test(t) && /đến \d\d\/\d\d/.test(t), `${W}: xem trước có dòng KM quà + hạn (${t.replace(/\s+/g, ' ').slice(0, 120)})`);
    if (process.env.SHOT) await pg.locator('[data-modal]').last().screenshot({ path: `${process.env.SHOT}/tkm-modal-${W}.png` });
    ok(/2 bộ giảm, POS chỉ áp/.test(await pg.getByTestId('tm-km-warn').innerText().catch(() => '')), `${W}: lưu ý "2 bộ giảm, POS chỉ áp …" (K3)`);
    await pg.click('[data-v="60x40"]'); await w(300); t = await pv();
    ok(/Từ 10 cái: còn 427\.500đ\/cái/.test(t), `${W}: 60×40 in 2 dòng KM, bộ giảm %: "Từ 10 cái: còn 427.500đ/cái" (K1 / K2)`);
    await pg.click('[data-kgia="0"]'); await w(200);
    ok(/Từ 10 cái: giảm 5%/.test(await pv()), `${W}: "Bộ giảm % in: % giảm" → "Từ 10 cái: giảm 5%"`);
    await pg.click('#tm-k-km'); await w(200);
    ok(!/KM|tặng/.test(await pv()) && await pg.locator('#tm-k-qua').isDisabled(), `${W}: tắt In KM → tem như cũ, công tắc con mờ`);
    await pg.click('#tm-k-km'); await pg.click('[data-kgia="1"]'); await w(200);
    const wide = await pg.evaluate(() => [...document.querySelectorAll('[data-modal] *')].filter((e) => { const c = getComputedStyle(e); return /auto|scroll/.test(c.overflowX) && e.scrollWidth > e.clientWidth + 1 && !e.querySelector('table'); }).map((e) => e.className.slice(0, 60) + ' ' + e.scrollWidth + '>' + e.clientWidth));
    const over = await pg.evaluate(() => { const m = document.querySelector('[data-modal]'), r = m.getBoundingClientRect(); return [...m.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && !e.closest('.tm,.tb') /* chữ trong tem: tem tự cắt (báo "không đủ chỗ") */ && (b.left < r.left - 1 || b.right > r.right + 1); }).slice(0, 4).map((e) => (e.id || e.tagName) + ':' + (e.textContent || '').slice(0, 30) + ' ' + Math.round(e.getBoundingClientRect().left) + '..' + Math.round(e.getBoundingClientRect().right)); });
    ok(!(await lay()) && !wide.length && !over.length, `${W}: hộp In tem không tràn ${wide.join(' | ')} ${over.join(' | ')}`);
    s = 'bảng giá lớn';
    await pg.click('[role=radio][data-v="a4"]'); await w(300); await pg.click('[role=radio][data-v="big"]'); await w(300); await pg.click('[role=radio][data-v="4"]'); await w(400); await pg.click('[data-pv=to]'); await w(300); /* TEM-3 */
    const sh = await pg.getByTestId('tem-sheet').innerText().catch(() => '');
    if (process.env.SHOT) await pg.getByTestId('tem-sheet').screenshot({ path: `${process.env.SHOT}/tkm-big-${W}.png` });
    ok(/KHUYẾN MÃI/.test(sh) && /Áp dụng đến/.test(sh), `${W}: bảng giá lớn A4 · 4 tem có khối "KHUYẾN MÃI" + "Áp dụng đến"`);
    await pg.click('[role=radio][data-v="sp"]'); await w(300);
    await pg.click('[role=radio][data-v="tem"]'); await w(300); /* TEM-5: bảng giá lớn không có Máy in tem → đổi mẫu trước */
    ok(await pg.getByTestId('tm-km').count() === 0, `${W}: tem SP không có nhóm KM`);
    await pg.click('[role=radio][data-v="ke"]'); await w(300);
    s = 'in + Cần in lại';
    await pg.click('#tem-go'); await w(1500);
    await call('PUT', 'catalog/settings/kmSets', [...old, { ...S1, min: 2 }, S2, S3, S4]);
    const c = await call('GET', 'catalog');
    ok(c.reprint.includes(A + '|') && c.rpWhy[A + '|'] === 'KM thay đổi', `${W}: in tem KM rồi sửa bộ → Cần in lại tem kệ, lý do "KM thay đổi" (K5)`);
    ok(!c.reprint.includes(B + '|'), `${W}: hàng chưa in tem KM không vào danh sách`);
    if (!ph) {
      await pg.goto(BASE + '#/hang-hoa'); await pg.reload(); await pg.waitForSelector('[data-testid=tk-bar]'); await w(1200);
      await pg.getByTestId('tk-tem').click(); await w(800);
      ok(/KM thay đổi/.test(await pg.locator(`tr[data-id="${A}"]`).innerText().catch(() => '')), `${W}: Hàng hoá › Cần in lại tem kệ: dòng có lý do "KM thay đổi"`);
      if (W === 1280) {
        s = 'Bộ KM › In tem KM';
        await pg.click('#b-more'); await w(300); await pg.click('#b-kms'); await pg.waitForSelector('[data-testid=kms]'); await w(300);
        await pg.click(`[data-kmtem="${S2.id}"]`); await pg.waitForSelector('#tem-go'); await w(1200);
        ok(await pg.locator('#tm-k-km').isChecked() && /KM/.test(await pv()), `${W}: Bộ KM › "In tem KM" mở In tem, tem kệ, In KM bật`);
      }
      await esc();
    }
    s = 'đăng nhập Lan'; await pg.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await ctx.clearCookies(); await pg.goto(BASE + '#/'); await pg.reload(); await login('Lan');
    s = 'K6 hộp thu tiền';
    await pg.fill('#q', NB); await w(800); await pg.locator(`[data-pid="${B}"]`).first().click({ position: { x: 20, y: 20 } }); await w();
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    ok(/KM chưa áp:[\s\S]*Nồi TEM/.test(await pg.getByTestId('pay-kmno').innerText().catch(() => '')), `${W}: bộ tắt "Tự áp" → hộp thu tiền nhắc "KM chưa áp" (K6)`);
    await pg.click(`[data-kmno="${S4.id}"]`); await w(600);
    ok(await pg.getByTestId('pay-kmno').count() === 0, `${W}: Áp ngay → hết nhắc`);
    const md = await pg.locator('[data-modal]').innerText();
    ok(/KM \/ tặng −45\.000/.test(md), `${W}: Áp ngay → bill có "KM / tặng −45.000" (quà ổ cắm) (${(md.match(/KM[^\n]*/) ?? [''])[0]})`);
    ok(!(await lay()), `${W}: hộp thu tiền không tràn`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tkm-${W}.png`, fullPage: true }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
