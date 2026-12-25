/* CN-1 cân nặng hàng trên MÁY CHỦ THẬT ("đồng ý" 2026-12-01, wireframe can-nang.html W1–W7) · 1280 / 390 / 320. Hàng, số là ví dụ.
   Hồ sơ: hàng kg tự 1 kg (khoá) · can cân cả bì 30,8 → "30 kg hàng + bì 0,8 kg" · xăng lít tịnh 0,74 + can 24,8 → bì 2,6 · gõ 2.000 kg → hỏi lại
   · Hàng hoá: lọc "Chưa có cân nặng" (#/hang-hoa?st=nokg) · Tách cân nặng từ Thông số (1280) · Cài đặt › Hiển thị cân nặng (tỉ lệ, công tắc)
   · bật → giỏ POS "~ 5,2 kg · 1 dòng chưa có cân nặng"; tắt → không hiện. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => call('POST', 'catalog/products', { alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', cat: 'son', gp: {}, saleUnit: o.units[0].n, buyUnit: o.units[0].n, ...o });
const shop0 = (await call('GET', 'catalog')).shop;
const setKs = (ks) => call('PUT', 'catalog/settings/shop', { ...shop0, kgShow: ks });
const prod = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const A = `ka${W}${T}`, X = `kx${W}${T}`, B = `kb${W}${T}`, V = `kv${W}${T}`;
  const NA = `Bóng PU can ${W}${T}`, NX = `Xăng can ${W}${T}`, NB = `Máy bơm ${W}${T}`, NV = `Van khoá ${W}${T}`;
  await P({ id: A, code: A.toUpperCase(), name: NA, base: 80000, units: [{ n: 'kg', f: 1 }, { n: 'can', f: 30 }] });
  await P({ id: X, code: X.toUpperCase(), name: NX, base: 26000, units: [{ n: 'lít', f: 1 }, { n: 'can', f: 30 }] });
  await P({ id: B, code: B.toUpperCase(), name: NB, base: 900000, spec: 'Trọng lượng: 5,2 kg', units: [{ n: 'cái', f: 1 }] });
  await P({ id: V, code: V.toUpperCase(), name: NV, base: 65000, units: [{ n: 'cái', f: 1 }] });
  await call('POST', 'inventory/adjust', { why: 'e2e CN', lines: [{ pid: B, v: 5 }, { pid: V, v: 5 }] });
  await setKs({});
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 450) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const find = async (n) => { await pg.fill('#q', n); await w(900); };
  const open = async (id, n) => { await find(n); if (ph) await pg.locator(`#sp-l [data-id="${id}"]`).first().click(); else { await pg.locator(`#sp-t tr[data-id="${id}"]`).hover(); await pg.click(`[aria-label="Mở hồ sơ ${n}"]`); } await pg.waitForSelector('#e-save'); await w(500); };
  const save = async () => { await pg.click('#e-save'); await w(1800); await esc(); };
  const cartOpen = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  let s = '';
  try {
    s = 'đăng nhập Chủ';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400); await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(700); await esc();
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#q'); await w(1200);
    s = 'W1 hàng kg + can cả bì'; await open(A, NA);
    ok(/1 kg \(tự\)/.test(await pg.getByTestId('u-kg').innerText()) && await pg.locator('#u-kg-0').count() === 0, `${W}: đơn vị chính kg → tịnh tự 1 kg, không có ô gõ`);
    await pg.fill('#u-kgb-1', '30,8'); await kb.press('Tab'); await w(300);
    ok(/= 30 kg hàng \+ bì 800 g · chỉ để chở/.test(await pg.getByTestId('u-kgb-1').innerText()), `${W}: can cả bì 30,8 → "= 30 kg hàng + bì 800 g · chỉ để chở" (${(await pg.getByTestId('u-kgb-1').innerText()).replace(/\s+/g, ' ')})`);
    ok(!(await lay()), `${W}: hồ sơ không tràn`);
    await save();
    let p = await prod(A);
    ok(p.units[1].kgb === 30.8 && p.units[0].kg === undefined, `${W}: máy chủ lưu can kgb 30,8 (số bán vẫn 30 kg)`);
    s = 'W1 xăng lít'; await open(X, NX);
    await pg.fill('#u-kg-0', '2000'); await kb.press('Tab'); await pg.getByTestId('sure-n').click(); /* HHO-2 B: hộp hỏi của app */ await w(400);
    ok(await pg.inputValue('#u-kg-0') === '', `${W}: gõ 2.000 kg → hỏi lại, bấm Huỷ thì không nhận`);
    await pg.fill('#u-kg-0', '740g'); await kb.press('Tab'); await w(200);
    await pg.fill('#u-kgb-1', '24,8'); await kb.press('Tab'); await w(300);
    ok(/tỷ trọng/.test(await pg.getByTestId('u-kg').innerText()) && /= 22,2 kg hàng \+ bì 2,6 kg/.test(await pg.getByTestId('u-kgb-1').innerText()), `${W}: xăng 740g / lít + can 24,8 → "22,2 kg hàng + bì 2,6 kg"`);
    await save();
    p = await prod(X);
    ok(p.units[0].kg === 0.74 && p.units[1].kgb === 24.8, `${W}: máy chủ lưu tịnh 0,74 kg / lít, can cả bì 24,8`);
    s = 'W2 lọc chưa có cân nặng';
    await pg.evaluate(() => { location.hash = '#/hang-hoa?st=nokg'; location.reload(); }); await pg.waitForSelector('#q'); await w(1500);
    await find(`${W}${T}`);
    const sel = ph ? '#sp-l [data-id]' : '#sp-t tr[data-id]';
    const ids = await pg.locator(sel).evaluateAll((es) => es.map((e) => e.getAttribute('data-id')));
    ok(ids.includes(B) && ids.includes(V) && !ids.includes(A) && !ids.includes(X), `${W}: lọc "Chưa có cân nặng" có máy bơm, van; không có PU (tự), xăng (đã gõ)`);
    if (!ph) {
      s = 'W3 tách cân nặng';
      await pg.click('#b-more'); await w(300); await pg.click('#b-kgt'); await pg.waitForSelector('[data-testid=kg-tach]'); await w(300);
      const rows = await pg.locator('[data-testid=kg-tach] tr[data-pid]').evaluateAll((es) => es.map((e) => e.getAttribute('data-pid')));
      ok(rows.includes(B) && !rows.includes(V), `${W}: Tách gợi ý máy bơm (Thông số "Trọng lượng: 5,2 kg"), không gợi ý van`);
      for (const id of rows.filter((x) => x !== B)) await pg.getByLabel('Áp ' + (await pg.locator(`tr[data-pid="${id}"] td`).nth(1).innerText())).uncheck();
      await pg.click('#kt-ok'); await w(2500);
      ok((await prod(B))?.units[0].kg === 5.2, `${W}: áp → máy chủ có máy bơm 5,2 kg / cái`);
    } else await call('PUT', `catalog/products/${B}`, { ...(await prod(B)), units: [{ n: 'cái', f: 1, kg: 5.2 }] });
    s = 'W4 cài đặt';
    await pg.evaluate(() => { location.hash = '#/cai-dat?m=rule'; }); await pg.waitForSelector('[data-testid=kg-show]'); await w(800);
    ok(/Hàng cần gõ đã có cân nặng: \d+ \/ \d+ \(\d+%\)/.test(await pg.getByTestId('kg-cover').innerText()), `${W}: Cài đặt hiện tỉ lệ hàng cần gõ đã có cân nặng`);
    ok(!(await pg.isChecked('#kg-on')) && await pg.isDisabled('#kg-pos'), `${W}: mặc định tắt, công tắc từng nơi khoá`);
    await pg.check('#kg-on'); await w(1200);
    ok((await call('GET', 'catalog')).shop.kgShow?.on === true, `${W}: bật → máy chủ lưu (mọi máy)`);
    ok(!(await lay()), `${W}: Cài đặt không tràn`);
    s = 'giỏ POS';
    await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForSelector('[data-pid]'); await w(800);
    for (const n of [NB, NV]) { await pg.fill('#q', n); await w(800); await pg.locator('[data-pid]').filter({ hasText: n }).first().click({ position: { x: 20, y: 20 } }); await w(); }
    await cartOpen();
    const t = await pg.getByTestId('c-kg').innerText().catch(() => '');
    await pg.getByTestId('c-sum').click(); await w(300); const dt = await pg.getByTestId('c-det').innerText().catch(() => ''); await pg.keyboard.press('Escape'); await w(200);
    ok(/~ 5,2 kg/.test(t) && /5,2 kg/.test(dt) && /1 dòng chưa có/.test(dt), `${W}: giỏ tóm tắt "${t}" · chi tiết "${dt.split('\n').find((x) => /kg/.test(x))}" (GIO-1)`);
    ok(!(await lay()), `${W}: giỏ không tràn`);
    await setKs({ on: true, pos: false }); await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(1200); await esc();
    if (ph) await pg.getByLabel('Xem giỏ').click({ timeout: 4000 }).catch(() => {}); await w();
    ok(await pg.getByTestId('c-kg').count() === 0, `${W}: tắt "Giỏ POS" → giỏ không hiện cân nặng`);
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
await setKs(shop0.kgShow ?? {});
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `KG1: ${fail} lỗi` : 'KG1: tất cả đạt');
process.exit(fail ? 1 : 0);
