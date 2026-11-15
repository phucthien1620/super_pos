/* Bảng giá theo dòng hàng (PRL, Alt+B) với dữ liệu THẬT có dòng hàng chỉ 1 thuộc tính (dây xích: Đường kính; bơm hồ / bơm chìm: Công suất),
   dòng hàng không có loại và dòng hàng rỗng: mọi dòng phải mở được, không trắng màn, không lỗi JS. Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const P = (o) => ({ alias: '', spec: '', brand: '', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, base: 0, ...o });
const V = (key, label, pre, vals, price) => ({ attrs: [{ key, label, pre, values: vals }], price: Object.fromEntries(vals.map((v) => [v, price + 1000 * +v])), stock: Object.fromEntries(vals.map((v) => [v, 5])) });
await call('PUT', 'catalog/settings/attrDefs', [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: [] }, { key: 'cs', label: 'Công suất (W)', values: [] }]);
for (const p of [
  P({ id: 'xich1', code: 'XICH-A', name: 'Dây xích mạ kẽm', cat: 'dn-van', line: 'Dây xích', brand: 'A', variants: V('phi', 'Đường kính (Ø)', 'Ø', ['3', '4', '5', '12'], 8000) }),
  P({ id: 'xich2', code: 'XICH-B', name: 'Dây xích inox', cat: 'dn-van', line: 'Dây xích', brand: 'B', variants: V('phi', 'Đường kính (Ø)', 'Ø', ['3', '4', '6'], 9000) }),
  P({ id: 'bho1', code: 'BHO-1', name: 'Bơm hồ Resun', cat: 'dn-van', line: 'Bơm hồ', brand: 'Resun', variants: V('cs', 'Công suất (W)', undefined, ['5', '8', '12', '200'], 90000) }),
  P({ id: 'bchim1', code: 'BCH-1', name: 'Bơm chìm Lifetech', cat: 'dn-van', line: 'Bơm chìm', brand: 'Lifetech', variants: V('cs', 'Công suất (W)', undefined, ['370', '750', '1500'], 900000) }),
  P({ id: 'khoan', code: 'KHO-1', name: 'Máy khoan (hàng một loại, có dòng hàng)', cat: 'dn-van', line: 'Máy khoan', base: 450000 }),
]) await call('POST', 'catalog/products', p);

const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const w = (t = 250) => pg.waitForTimeout(t), modal = () => pg.locator('[data-modal]').last();
const blank = () => pg.evaluate(() => (document.getElementById('root')?.innerText ?? '').trim().length < 5 || !!document.querySelector('[data-testid=crash]')); /* trắng hoặc khung lỗi */
await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await w(); }

const open = async () => { await pg.locator('#q').click(); await pg.keyboard.press('Escape'); await pg.locator('body').click({ position: { x: 2, y: 820 } }); await pg.keyboard.press('Alt+b'); await w(); };
await open();
/* Lát P: Alt+B mở thẳng bảng của nguồn đầu / lần dùng cuối; đổi dòng bằng chip nguồn ① */
const lines = await modal().getByTestId('pr-src').locator('button[data-src]').allInnerTexts();
console.log('Các nguồn trong thanh chip:', lines.join(' | '));
ok(!errs.length && ['Dây xích', 'Bơm hồ', 'Bơm chìm'].every((x) => lines.includes(x)) && !lines.includes('Máy khoan'), 'Alt+B: chip nguồn có dòng có hàng nhiều loại, KHÔNG có dòng chỉ gồm hàng một loại (Máy khoan)');
for (const l of ['Dây xích', 'Bơm hồ', 'Bơm chìm', 'Ống nước PVC']) {
  errs.length = 0;
  if (!(await pg.locator('[data-modal]').count())) await open();
  const b = modal().getByTestId('pr-src').locator('button[data-src]', { hasText: new RegExp('^' + l + '$') });
  if (!(await b.count())) { console.log('  (dòng ' + l + ' không có: được phép nếu không có bảng giá cho dòng đó)'); continue; }
  await b.click(); await w(400);
  ok(!errs.length && !(await blank()), `bảng giá dòng "${l}": mở được, không trắng màn, không lỗi JS ${errs.join(' | ')}`);
  await pg.screenshot({ path: '/tmp/spos-shots/prl8-' + l.replace(/\s/g, '_') + '.png' });
  if (l === 'Dây xích') { const t = await modal().innerText(); ok(/Ø3/.test(t) && /11\.000/.test(t) && /Ø12/.test(t) && /Đường kính/.test(t), 'dây xích (1 thuộc tính): hàng Ø3 … Ø12, giá 11.000, nhãn Đường kính (không "Phi / Dày")'); }
  if (l === 'Bơm hồ') { await pg.fill('#pr-f', '200w'); await w(); ok((await modal().locator('[data-testid=pr-table] tbody tr').count()) === 1, 'bơm hồ: gõ "200w" khớp công suất 200'); }
}
await pg.keyboard.press('Escape'); await w(500);
ok(!errs.length && !(await blank()), `đóng bảng giá: không trắng màn, không lỗi JS ${errs.join(' | ')}`);
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
