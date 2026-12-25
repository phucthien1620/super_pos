/* Lỗi người dùng 2026-12-06 trên MÁY CHỦ THẬT · 1280 / 390: POS gõ "30820-02" không ra (bị hiểu là khoảng kích thước 2–30820).
   Gõ đủ mã SP hàng nhiều loại → ô từng loại; gõ thêm "-02" → đúng loại đó; gõ dở "-0" → các loại -0…; Mã số loại vẫn ra; mẫu kích thước "a-b" vẫn lọc kích thước.
   Trang Hàng hoá: gõ dở mã loại → dòng loại khớp. Hàng, mã là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, CODE = String(300000 + T), A = 'tm' + T, KS = ['Đỏ', 'Xanh', 'Vàng'];
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van',
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...o });
await call('POST', 'catalog/products', P({ id: A, code: CODE, name: 'Vòi sen thử ' + T, base: 50000,
  variants: { attrs: [{ key: 'mau', label: 'Màu', values: KS, codes: { 'Đỏ': '01', Xanh: '02', 'Vàng': '03' } }], price: Object.fromEntries(KS.map((k) => [k, 50000])), stock: Object.fromEntries(KS.map((k) => [k, 0])) } }));
await call('POST', 'inventory/adjust', { why: 'e2e timma', lines: KS.map((k) => ({ pid: A, vid: k, v: 5 })) });
const NO = (await call('GET', 'catalog')).products.find((p) => p.id === A)?.no ?? '';
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const kids = async (q) => { await pg.fill('#q', q); await w(900); return pg.locator(`[data-testid=kid][data-pid="${A}"]`).evaluateAll((l) => l.map((x) => x.dataset.vid)); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
    s = 'POS';
    let k = await kids(CODE); ok(k.length === 3, `${W}: gõ "${CODE}" → ${k.length} ô loại (${k.join()})`);
    k = await kids(CODE + '-02'); ok(k.join() === 'Xanh', `${W}: gõ "${CODE}-02" → đúng loại Xanh (${k.join() || 'không ra'})`);
    k = await kids(CODE + '-0'); ok(k.length === 3, `${W}: gõ dở "${CODE}-0" → ${k.length} loại`);
    k = await kids(NO + '-03'); ok(k.join() === 'Vàng', `${W}: Mã số loại "${NO}-03" → Vàng (${k.join()})`);
    const NB = NO.replace(/^[A-Z]+/, ''); /* người dùng 2026-12-06: gõ Mã số bỏ "HH" */
    k = await kids(NB); ok(k.length === 3, `${W}: gõ "${NB}" (Mã số bỏ HH) → ${k.length} ô loại`);
    k = await kids(NB + '-02'); ok(k.join() === 'Xanh', `${W}: gõ "${NB}-02" → đúng loại Xanh (${k.join() || 'không ra'})`);
    k = await kids(NB + '-0'); ok(k.length === 3, `${W}: gõ dở "${NB}-0" → ${k.length} loại`);
    await pg.fill('#q', NB + '-03'); await w(900); await kb.press('Enter'); await w(800);
    ok(/Vàng/.test((await pg.locator('[data-testid=line]').allInnerTexts()).join(' ')), `${W}: "${NB}-03" + Enter → giỏ có loại Vàng`);
    await pg.fill('#q', '30-40'); await w(900);
    ok(!(await pg.locator(`[data-pid="${A}"]`).count()), `${W}: "30-40" vẫn là mẫu kích thước (không ra hàng mã ${CODE})`);
    if (!ph) {
      s = 'Hàng hoá';
      await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1500);
      await pg.fill('#q', CODE + '-0'); await w(900);
      const r = await pg.locator(`tr.vc[data-id="${A}"]`).evaluateAll((l) => l.map((x) => x.dataset.vid));
      ok(r.length === 3, `${W}: Hàng hoá gõ dở "${CODE}-0" → ${r.length} dòng loại`);
      await pg.fill('#q', CODE + '-02'); await w(900);
      const r2 = await pg.locator(`tr.vc[data-id="${A}"]`).evaluateAll((l) => l.map((x) => x.dataset.vid));
      ok(r2.join() === 'Xanh', `${W}: Hàng hoá "${CODE}-02" → dòng Xanh (${r2.join() || 'không ra'})`);
      await pg.fill('#q', NO.replace(/^[A-Z]+/, '') + '-02'); await w(900);
      const r3 = await pg.locator(`tr.vc[data-id="${A}"]`).evaluateAll((l) => l.map((x) => x.dataset.vid));
      ok(r3.join() === 'Xanh', `${W}: Hàng hoá Mã số bỏ HH "-02" → dòng Xanh (${r3.join() || 'không ra'})`);
    }
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `TIMMA: ${fail} FAIL` : 'TIMMA: tất cả đạt'); process.exit(fail ? 1 : 0);
