/* KMX-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-02, wireframe kmx-1.html W1–W2) · 1280 / 390 / 320. Hàng, quà là ví dụ.
   Hộp sửa bộ KM: 4 khối (Bộ · Hàng áp dụng · Điều kiện & ưu đãi · Xem trước) · công tắc Bật / Tự áp · chip "30 ngày" · lỗi ngay dưới ô
   · lọc hàng đã gắn (> 30) · "Danh sách (n)…" lọc + tick bỏ 2 hàng · Lưu → máy chủ. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, D = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const P = (id, name) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 50000, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const old = (await call('GET', 'catalog')).kmSets ?? [], mine = [];
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ids = Array.from({ length: 32 }, (_, i) => `kx${i}w${W}${T}`), G = `kxg${W}${T}`, SN = `Bộ KMX ${W} ${T}`, SID = `kx${W}${T}`;
  for (const [i, id] of ids.entries()) await P(id, `Hàng KMX ${String(i).padStart(2, '0')} ${W} ${T}`);
  await P(G, `Quà KMX ${W} ${T}`);
  mine.push({ id: SID, n: SN, on: true, auto: true, from: D, to: '', min: 2, per: 'moi', giam: null, pids: ids, gifts: [{ opts: [{ pid: G, vid: null, unit: 'cái', q: 1 }] }] });
  await call('PUT', 'catalog/settings/kmSets', [...old, ...mine]);
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 450) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(800);
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); }
    if (await pg.locator('#b-more').isVisible().catch(() => false)) { await pg.click('#b-more'); await w(300); await pg.click('#b-kms'); }
    else { await pg.locator('#b-tools, [aria-label="Công cụ khác"]').first().click(); await w(400); await pg.locator('[data-modal] button', { hasText: 'Bộ KM…' }).first().click(); } /* điện thoại: ngăn Công cụ khác */
    await pg.waitForSelector('[data-testid=kms]'); await w(300);
    await pg.locator(`[data-kms="${SID}"] button`).first().click(); await pg.waitForSelector('[data-testid=kms-ed]'); await w(400);
    s = 'W1 bố cục';
    const top = async (sel) => (await pg.locator(sel).first().boundingBox())?.y ?? 1e9;
    ok(await top('[data-ksec="1"]') < await top('[data-ksec="2"]') && await top('[data-ksec="2"]') < await top('[data-ksec="3"]') && await top('[data-ksec="3"]') < await top('[data-ksec="4"]'), `${W}: 4 khối theo thứ tự Bộ → Hàng áp dụng → Điều kiện & ưu đãi → Xem trước`);
    ok(await pg.locator('#kms-on').getAttribute('aria-checked') === 'true' && await pg.locator('#kms-auto').getAttribute('aria-checked') === 'true', `${W}: công tắc Bật + Tự áp ở khối Bộ`);
    ok(/Mỗi 2 cái: tặng Quà KMX/.test(await pg.getByTestId('kms-pv').innerText()), `${W}: Xem trước: "${(await pg.getByTestId('kms-pv').innerText()).replace(/\s+/g, ' ').slice(0, 80)}"`);
    await pg.click('[data-kto="30 ngày"]'); await w(200);
    ok(/đến \d\d\/\d\d\/\d{4}/.test(await pg.getByTestId('kms-pv').innerText()), `${W}: chip "30 ngày" → có hạn, xem trước ghi "đến …"`);
    await pg.fill('#kms-n', ''); await pg.getByTestId('kms-save').click(); await w(300);
    ok(/Gõ tên bộ/.test(await pg.locator('[data-ksec="1"] [data-testid=kms-err]').innerText().catch(() => '')) && await pg.evaluate(() => document.activeElement?.id) === 'kms-n', `${W}: thiếu tên → lỗi ngay dưới ô Tên, con trỏ về ô`);
    await pg.fill('#kms-n', SN);
    s = 'W1 hàng áp dụng';
    await pg.fill('#kms-pq', 'KMX 05'); await w(300);
    ok(await pg.locator('[data-testid=kms-chips] .tag').count() === 1, `${W}: > 30 hàng có ô lọc: "KMX 05" → 1 chip`);
    await pg.fill('#kms-pq', ''); await w(200);
    ok(!(await lay()), `${W}: hộp sửa bộ KM không tràn`);
    s = 'W2 danh sách';
    await pg.getByTestId('kms-list').click(); await pg.waitForSelector('[data-testid=kms-ls]'); await w(400);
    ok(await pg.locator('[data-kl]').count() === 32, `${W}: Danh sách (32): đủ 32 dòng`);
    await pg.fill('#kl-q', 'KMX 0'); await w(300);
    const n0 = await pg.locator('[data-kl]').count();
    await pg.locator('[data-kl] input[type=checkbox]').nth(0).check(); await pg.locator('[data-kl] input[type=checkbox]').nth(1).check(); await w(200);
    ok(n0 === 10 && /Đã chọn 2/.test(await pg.getByTestId('kl-n').innerText()), `${W}: lọc "KMX 0" → ${n0} dòng · tick 2`);
    ok(!(await lay()), `${W}: hộp Danh sách không tràn`);
    await pg.getByTestId('kl-drop').click(); await w(300);
    await pg.getByRole('button', { name: 'Xong' }).click(); await w(400);
    ok((await pg.getByTestId('kms-pn').innerText()) === '30', `${W}: bỏ 2 hàng → Hàng áp dụng (30)`);
    await pg.getByTestId('kms-save').click(); await w(1500);
    const sv = (await call('GET', 'catalog')).kmSets.find((x) => x.id === SID);
    ok(sv?.pids.length === 30 && !!sv.to, `${W}: Lưu → máy chủ: 30 hàng, có hạn ${sv?.to}`);
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.slice(0, 500).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
await call('PUT', 'catalog/settings/kmSets', old);
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `KMX1: ${fail} lỗi` : 'KMX1: tất cả đạt');
process.exit(fail ? 1 : 0);
