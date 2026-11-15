/* Dòng hàng với MÁY CHỦ THẬT ("đồng ý DH-1…DH-4"). Chạy qua e2e/real.sh. Chủ 1440 · 390.
   2 hàng nhiều loại mới (Co … Bình Minh / Stoman) → Alt+A dòng mới → gợi ý theo tên dòng → Enter thêm 2 hàng → máy chủ lưu line · Đổi tên → máy chủ · tải lại vẫn đúng · Bỏ khỏi dòng → máy chủ. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, L0 = 'z' + String(T).replace(/\d/g, (d) => 'abcdefghij'[d]);
const V = { attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: ['20', '25'] }], price: { 20: 4500, 25: 6500 }, stock: { 20: 0, 25: 0 } };
const P = (o) => ({ alias: '', spec: '', cat: 'dn-van', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, base: 0, variants: V, ...o });
const prod = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = bang(await chromium.launch()), errs = [];
const login = async (pg, who, hash) => {
  const kb = pg.keyboard;
  await pg.goto(BASE + hash); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
};
for (const [i, [W, H]] of [[1440, 900], [390, 844]].entries()) {
  const L = L0 + 'abc'[i], A1 = `dh1-${i}-${T}`, A2 = `dh2-${i}-${T}`, LN = `Co ${L}`;
  await call('POST', 'catalog/products', P({ id: A1, code: `DH1${i}-${T}`, name: `Co ${L} Bình Minh`, brand: 'Bình Minh' }));
  await call('POST', 'catalog/products', P({ id: A2, code: `DH2${i}-${T}`, name: `Co ${L} Stoman`, brand: 'Stoman' }));
  const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t), txt = (s) => pg.locator(s).first().innerText();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const tab = async () => { await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+3'); await w(800); };
  try {
    await login(pg, 'Chủ', '#/hang-hoa'); await tab();
    await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+a'); await w(400); await pg.fill('#nl-n', LN); await kb.press('Enter'); await w(800);
    ok((await txt('#ln-title')) === LN && (await pg.locator(`#ln-dd [data-cand="${A1}"]`).count()) === 1 && (await pg.locator(`#ln-dd [data-cand="${A2}"]`).count()) === 1, W + ` Alt+A dòng mới "${LN}" → gợi ý theo tên dòng: 2 hàng`);
    await pg.locator('#ln-add').press('Enter'); await w(600); await pg.locator('#ln-add').press('Enter'); await w(2500);
    ok((await prod(A1)).line === LN && (await prod(A2)).line === LN, W + ' Enter × 2 → máy chủ: 2 hàng thuộc dòng mới');
    await pg.click('#ln-renb'); await w(300); await kb.press('Control+a'); await kb.type(LN + ' mới'); await kb.press('Enter'); await w(2500);
    ok((await prod(A1)).line === LN + ' mới' && (await prod(A2)).line === LN + ' mới', W + ' Đổi tên → máy chủ: mọi hàng theo tên mới');
    await pg.reload(); await w(2000); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } await tab();
    await pg.fill('#ln-q', L); await w(400); await pg.locator('#ln-q').press('Enter'); await w(600);
    ok((await txt('#ln-title')) === LN + ' mới' && (await pg.locator('[data-testid=l-cov] tbody tr').count()) === 2, W + ' tải lại → tìm dòng: vẫn đúng tên + 2 hàng');
    await pg.locator(`[data-testid=l-cov] tr[data-p="${A2}"] button`, { hasText: 'Bỏ khỏi dòng' }).click(); await w(2500);
    ok(!(await prod(A2)).line && (await prod(A1)).line === LN + ' mới', W + ' Bỏ khỏi dòng → máy chủ');
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), W + ' không tràn ngang');
  } catch (e) { ok(false, W + ' lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/dong-real-${W}.png` }).catch(() => {}); }
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
