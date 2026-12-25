/* TAB-T1 trên MÁY CHỦ THẬT (DUYỆT WIREFRAME tab-t1.html) · 1280 / 390 / 320. Hàng là ví dụ.
   Tab Bán hôm nay gõ tìm: trong tab có → "Tìm … trong Bán hôm nay: 1 kết quả · Tất cả hàng có 3" + nút Tìm trong tất cả hàng (Alt+W) → kết quả cả kho + Về Bán hôm nay ·
   trong tab không có → tự tìm tất cả hàng, chữ "Không có … trong Bán hôm nay" · tab bộ ghim gõ tìm → "trong tất cả hàng (không chỉ bộ ghim)", ô thuộc bộ có dấu ghim ·
   không tràn, nút ≥ 44px trên điện thoại, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, base: 20000, ...o });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const K = `TT${W}x${T}`, [a, b, c] = ['a', 'b', 'c'].map((x) => `tt${x}${W}${T}`);
  await call('POST', 'catalog/products', P({ id: a, code: a.toUpperCase(), name: `Ống ${K} bán` }));
  await call('POST', 'catalog/products', P({ id: b, code: b.toUpperCase(), name: `Ống ${K} ghim` }));
  await call('POST', 'catalog/products', P({ id: c, code: c.toUpperCase(), name: `Keo ${K} lạ` }));
  await call('POST', 'inventory/adjust', { why: 'e2e TAB-T1', lines: [a, b, c].map((pid) => ({ pid, v: 20 })) });
  await call('POST', 'sales/invoices', { uid: 'tt' + W + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: a, vid: null, unit: 'cái', qty: 1, total: 20000 }], need: 20000, pay: { cash: 20000 }, discount: { type: 'vnd', val: 0 } });
  await call('PUT', 'catalog/settings/pinned', [{ id: 'g' + W, name: 'Bộ ' + W, enabled: true, items: ['p:' + b], from: '', to: '', lunar: false }]);
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: 860 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const tile = (id) => pg.locator(`#pp-grid [data-pid="${id}"], [data-pid="${id}"]`).first();
  const crumbs = async () => (await pg.getByTestId('crumbs').innerText().catch(() => '')).replace(/\s+/g, ' ');
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1200); await esc();

    s = 'tab Bán hôm nay';
    await pg.locator('[data-tab=td]').click(); await w(400);
    await pg.fill('#q', K); await w(900);
    let t = await crumbs();
    ok(new RegExp(`Tìm "${K}" trong Bán hôm nay: 1 kết quả · Tất cả hàng có 3`).test(t) && await tile(a).isVisible() && !(await tile(c).count()), `${W}: trong tab có: "${t.slice(0, 80)}"`);
    const hb = await pg.locator('#t-all').boundingBox();
    ok(!ph || hb.height >= 44, `${W}: nút "Tìm trong tất cả hàng" cao ${Math.round(hb?.height ?? 0)}px`);
    ok(!(await lay()), `${W}: không tràn ngang`);
    await pg.locator('#q').focus(); await kb.press('Alt+w'); await w(700);
    t = await crumbs();
    ok(/Tìm ".*": 3 kết quả/.test(t) && await pg.locator('#t-back').isVisible() && await tile(c).isVisible(), `${W}: Alt+W → tìm tất cả hàng (3 kết quả) · nút Về Bán hôm nay: "${t.slice(0, 120)}" c=${await tile(c).isVisible()}`);
    await pg.locator('#t-back').click(); await w(600);
    ok(await pg.locator('#t-all').isVisible(), `${W}: Về Bán hôm nay → lọc lại trong tab`);
    await pg.fill('#q', `Keo ${K}`); await w(900);
    t = await crumbs();
    ok(await pg.getByTestId('t-miss').isVisible() && await tile(c).isVisible(), `${W}: trong tab không có → tự tìm tất cả hàng: "${t.slice(0, 70)}"`);
    await pg.fill('#q', ''); await w(500);
    ok(!(await pg.getByTestId('t-miss').count()) && await tile(a).isVisible(), `${W}: xoá ô tìm → về hàng bán hôm nay`);

    s = 'tab bộ ghim';
    await pg.locator(`[data-tab="g${W}"]`).click(); await w(400);
    await pg.fill('#q', K); await w(900);
    ok(await pg.getByTestId('pin-all').isVisible() && await tile(b).getByTestId('t-pin').count() === 1 && !(await tile(a).getByTestId('t-pin').count()), `${W}: bộ ghim: "trong tất cả hàng (không chỉ bộ ghim)", ô thuộc bộ có dấu ghim`);
    ok(!(await lay()), `${W}: không tràn ngang (tab ghim)`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tab1-${W}.png` });
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/tab1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `TAB-T1: ${fail} FAIL` : 'TAB-T1: tất cả đạt'); process.exit(fail ? 1 : 0);
