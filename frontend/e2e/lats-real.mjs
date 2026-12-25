/* Lát S với máy chủ THẬT: A3 POS đổi nhóm giá theo danh sách nhóm giá của cửa hàng (máy chủ) · B9 vốn mặc định lưu máy chủ, chỉ Chủ
   · A6 nhóm "Chưa phân loại" luôn có · B5 khách mới = thân thiết. Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const g0 = (await call('GET', 'catalog')).groups;
await call('PUT', 'catalog/settings/groups', [...g0, { n: 'Công trình', k: 0.92 }]);

const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t);
const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
const go = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(); await pg.evaluate((x) => { location.hash = x; }, h); await w(500); };
await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(600);
while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }

/* A3 */
const names = ['Lẻ', ...g0.map((g) => g.n).filter((n) => n !== 'Lẻ'), 'Công trình'], seen = [];
const last = async () => [...(await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ').matchAll(/Nhóm giá: (.+?)(?=Nhóm giá:|$)/g)].map((x) => x[1].trim()).at(-1);
await pg.locator('body').click({ position: { x: 5, y: 5 } }); await w(500);
for (let i = 0; i <= names.length; i++) { await kb.press('F6'); await w(300); seen.push(await last()); }
const s = seen.filter(Boolean), nx = (a) => names[(names.indexOf(a) + 1) % names.length];
ok(s.length >= names.length && s.includes('Công trình') && s.every((x, i) => !i || x === nx(s[i - 1])), 'A3 F6 đi vòng đúng thứ tự nhóm giá của máy chủ, có nhóm mới "Công trình": ' + seen.join('|'));

/* A6 */
const cat = await call('GET', 'catalog');
ok(JSON.stringify(cat.cats).includes('"id":"khac"'), 'A6 máy chủ có nhóm khac (Chưa phân loại)');

/* B9 */
await go('#/mau-in'); await pg.click('nav [data-t=shop]'); await w();
if (!(await pg.inputValue('#s-name'))) await pg.fill('#s-name', 'Ngũ kim thử');
await pg.click('#shop-save'); await w(600); /* ô vốn mặc định đã bỏ khỏi Mẫu in (TEM-5) → đặt qua API */
await call('PUT', 'catalog/settings/shop', { ...(await call('GET', 'catalog')).shop, cost: 'cd' });
ok((await call('GET', 'catalog')).shop.cost === 'cd', 'B9 vốn mặc định Cố định lưu trên máy chủ');
const { call: nha } = await asUser('Cô Hoa');
ok(await nha('PUT', 'catalog/settings/shop', { ...(await call('GET', 'catalog')).shop, cost: 'bq' }).then(() => false, () => true), 'B9 Người nhà không đổi được vốn mặc định');
await call('PUT', 'catalog/settings/shop', { ...(await call('GET', 'catalog')).shop, cost: 'bq' });

/* A1 lỗi 2026-10-17: "day xich 4" phải gõ "44" mới ra Ø4 (chữ số 4 nằm trong mã vạch hàng cha) */
const V = (vals, pre, unit = '') => ({ attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre, values: vals.map((v) => v + unit) }], price: Object.fromEntries(vals.map((v) => [v + unit, 10000 + 1000 * v])), stock: Object.fromEntries(vals.map((v) => [v + unit, 5])) });
const P = (o) => ({ alias: '', spec: '', brand: '', units: [{ n: 'mét', f: 1 }], saleUnit: 'mét', buyUnit: 'mét', warranty: 'Không', gp: {}, floor: 0, base: 0, cat: 'khac', ...o });
await call('POST', 'catalog/products', P({ id: 'xs1', code: 'XICH-S', name: 'Dây xích mạ', barcode: '8934000000412', variants: V([3, 4, 5, 14], 'Ø') }));
await call('POST', 'catalog/products', P({ id: 'mk1', code: 'MK-S', name: 'Mũi khoan sắt', barcode: '8935000000515', variants: V([5, 15, 55], '', 'mm') }));
await go('#/hang-hoa'); await pg.reload(); await pg.waitForSelector('#q'); await w(600);
const vrs = async (q) => { await pg.fill('#q', q); await w(400); return pg.evaluate(() => [...document.querySelectorAll('#sp-t tr.vc')].map((r) => r.dataset.vid).join(',')); };
let v = await vrs('day xich 4'); ok(v.split(',').every((x) => x === '4') && await pg.locator('#sp-t tr.vc[data-id=xs1][data-vid="4"]').count() === 1, 'A1 "day xich 4" → chỉ các loại Ø4 (không lẫn Ø14), gõ 1 lần: ' + v);
v = await vrs('mui khoan 5'); ok(v === '5mm', 'A1 "mui khoan 5" → 5mm (không lẫn 15mm, 55mm): ' + v);
v = await vrs('day xich ma 44'); ok(v === '', 'A1 "day xich 44" → không loại nào: ' + v);
await pg.fill('#q', '');

/* B5 */
const c = await call('POST', 'sales/customers', { name: 'Khách Lát S', phone: '0900 000 555' });
ok(c.type === 'than' && c.limit === 0, 'B5 khách mới mặc định thân thiết, hạn mức 0');

await call('PUT', 'catalog/settings/groups', g0);
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
