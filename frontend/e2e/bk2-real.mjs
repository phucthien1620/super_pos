/* Lỗi (người dùng 2026-12-05): Hàng hoá › chọn vài hàng › "Đổi giá lẻ…" hàng loạt → có hàng không đổi giá. MÁY CHỦ THẬT · 1280 / 390 / 320. Hàng, giá là ví dụ.
   (1) hàng giá nhỏ (2.000 +5%) không bị làm tròn 500 về giá cũ · (2) hộp có giá riêng (lẻ + nhóm) đổi cùng tỷ lệ · (3) hàng nhiều loại đổi mọi loại
   (4) đổi lần 2 ngay khi lần 1 còn đang gửi → máy chủ có đủ cả hai lần (trước: hàng đang gửi dở bị bỏ lần sửa sau). Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE, selAct } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, units: [{ n: 'cái', f: 1 }], ...o });
const all = async () => new Map((await call('GET', 'catalog')).products.map((p) => [p.id, p]));
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const tag = `BKG ${W} ${T}`, ids = [], nm = (i) => `Hàng ${tag} ${String(i).padStart(2, '0')}`;
  /* 0: giá nhỏ · 1: có hộp giá riêng · 2: nhiều loại · 3…9: thường */
  await call('POST', 'catalog/products', P({ id: `b${W}${T}0`, code: `B${W}${T}0`, name: nm(0), base: 2000 }));
  await call('POST', 'catalog/products', P({ id: `b${W}${T}1`, code: `B${W}${T}1`, name: nm(1), base: 30000, floor: 28000, units: [{ n: 'cái', f: 1 }, { n: 'hộp', f: 10, fixed: 280000, gp: { 'Thợ': 270000 } }] }));
  await call('POST', 'catalog/products', P({ id: `b${W}${T}2`, code: `B${W}${T}2`, name: nm(2), base: 0, variants: { attrs: [{ key: 'mau', label: 'Màu', values: ['Trắng', 'Đen'] }], price: { 'Trắng': 45000, 'Đen': 47000 } } }));
  for (let i = 3; i < 10; i++) await call('POST', 'catalog/products', P({ id: `b${W}${T}${i}`, code: `B${W}${T}${i}`, name: nm(i), base: 10000 * i }));
  for (let i = 0; i < 10; i++) ids.push(`b${W}${T}${i}`);
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();

    s = 'chọn 10 hàng';
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1600); await esc();
    await pg.fill('#q', tag); await w(900);
    if (ph) {
      await pg.click('#b-pick'); await w(300);
      for (let i = 0; i < 10; i++) { /* danh sách điện thoại chỉ dựng dòng đang thấy → gõ tìm từng hàng (thử lại nếu ô tìm chưa kịp lọc) */
        const r = pg.locator('#sp-l button', { hasText: nm(i) }).first();
        for (let t = 0; t < 4 && !(await r.isVisible().catch(() => false)); t++) { await pg.fill('#q', ''); await w(200); await pg.fill('#q', nm(i)); await w(900); }
        await r.click({ timeout: 5000 });
      }
      await pg.fill('#q', tag); await w(600);
    }
    else for (let i = 0; i < 10; i++) await pg.getByLabel('Chọn ' + nm(i), { exact: true }).check();
    await w(300);

    s = 'đổi giá lần 1 (+5%)';
    await selAct(pg, 'sel-price'); await pg.waitForSelector('#bk-val'); await pg.fill('#bk-val', '5'); await w(300);
    const go1 = await pg.locator('#bk-go').innerText();
    const ku = await pg.getByTestId('bk-u').allInnerTexts();
    ok(/11 DÒNG/.test(go1), `${W}: hộp đổi giá: "${go1}" (10 hàng, 11 dòng kể cả loại — hàng giá 2.000 không bị bỏ)`);
    ok(ku.some((x) => /hộp/.test(x)), `${W}: dòng có hộp giá riêng ghi "${ku.join(' · ')}"`);
    ok(!(await lay()), `${W}: hộp đổi giá không tràn`);
    await pg.click('#bk-go'); await w(150);

    s = 'đổi giá lần 2 ngay (+1000đ)';
    await selAct(pg, 'sel-price'); await pg.waitForSelector('#bk-val'); await pg.click('#bk-how-1');
    await pg.fill('#bk-val', '1000'); await pg.click('#bk-rnd-0'); await w(150);
    await pg.click('#bk-go'); await w(5000);

    s = 'kiểm máy chủ';
    const m = await all(), b = (i) => m.get(ids[i]);
    const exp = { 0: 2100 + 1000, 1: 31500 + 1000, 3: 31500 + 1000, 9: 94500 + 1000 };
    const bad = Object.entries(exp).filter(([i, v]) => b(+i).base !== v).map(([i, v]) => `${i}: ${b(+i).base} ≠ ${v}`);
    ok(!bad.length, `${W}: máy chủ có đủ hai lần đổi (giá nhỏ, hộp, thường) ${bad.join(' · ') || ''}`);
    const all9 = ids.filter((id, i) => i !== 2).every((id) => m.get(id).base > 0) && [3, 4, 5, 6, 7, 8].every((i) => b(i).base === Math.round(10000 * i * 1.05 / 500) * 500 + 1000);
    ok(all9, `${W}: cả 10 hàng đều đổi giá (${ids.map((id, i) => i === 2 ? '' : b(i).base).filter(Boolean).join(', ')})`);
    const h = b(1).units[1];
    ok(h.fixed > 294000, `${W}: hộp giá riêng đổi theo: ${h.fixed} (Thợ ${h.gp?.['Thợ']}), sàn ${b(1).floor}`);
    ok(h.gp?.['Thợ'] > 270000 && b(1).floor > 28000, `${W}: giá nhóm hộp + giá sàn cũng đổi`);
    const vp = b(2).variants.price;
    ok(vp['Trắng'] === 47500 + 1000 && vp['Đen'] === 49500 + 1000, `${W}: hàng nhiều loại đổi mọi loại: Trắng ${vp['Trắng']}, Đen ${vp['Đen']}`);
    ok(!(await lay()), `${W}: không tràn`);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 12).join(' ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'BKG: tất cả đạt');
process.exit(fail ? 1 : 0);
