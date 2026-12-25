/* Lỗi người dùng 2026-11-21: thuộc tính / giá trị tạo trong hộp thêm hàng không hiện ở tab Thuộc tính dùng chung.
   (1) Hàng hoá › Hàng mới + Thuộc tính mới (đường này vốn đúng) · (2) hàng có thuộc tính / giá trị chưa nằm trong danh sách chung
   (như POS thêm thành loại, gộp hàng — ghi thẳng vào hàng): tab vẫn hiện, kể cả nhân viên. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';
import { OLDCOLS } from './seed.mjs';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T0 = Date.now() % 100000, AK = 'mapi' + T0, AL = 'Màu API ' + T0;
await call('POST', 'catalog/products', { id: 'tp' + T0, code: 'TP' + T0, name: 'Hàng thử TT ' + T0, cat: 'dn-van', base: 1000, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái',
  alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban',
  variants: { attrs: [{ key: AK, label: AL, values: ['Cam', 'Hồng'] }], price: { Cam: 1000, Hồng: 1000 }, stock: { Cam: 0, Hồng: 0 } } });
const defs = async () => (await call('GET', 'catalog')).attrDefs;
const T = Date.now() % 100000, AN = 'Màu thử ' + T;
const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [], kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
await pg.addInitScript(OLDCOLS); await pg.addInitScript(() => localStorage.setItem('spos.ed.all', 'true'));
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(500); await esc();
const hh = async () => { await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(900); };
await hh(); await kb.press('Alt+1'); await w(); await kb.press('Alt+a'); await w(400);
await pg.fill('#e-name', 'Ống thử TT ' + T); await pg.fill('#e-code', 'OTT' + T); await w();
await pg.evaluate(() => document.getElementById('e-addv').click()); await w();
await pg.click('[data-testid=e-newattr]'); await w();
await pg.fill('#na-lb', AN); await pg.fill('#na-v', 'Đỏ, Xanh'); await pg.click('#na-ok'); await w();
await pg.fill('#v1-add', 'Đỏ Xanh Tím'); await kb.press('Enter'); await w();
/* thêm giá trị mới cho thuộc tính có sẵn ở hàng khác? → thêm thuộc tính phi qua ô a-new */
await pg.evaluate(() => document.querySelector('button[data-k="f"]')?.click()); await w(); await pg.fill('input[placeholder="giá trị / -"]', '10000'); await pg.getByRole('button', { name: 'Điền', exact: true }).click(); await w(); await kb.press('Control+Enter'); await w(2000);
const d = (await defs()).find((x) => x.label === AN);
const pr = (await call('GET', 'catalog')).products.find((x) => x.name.startsWith('Ống thử TT ' + T));
ok(pr && Object.keys(pr.variants.stock).length === 3, 'hàng mới lưu 3 loại');
ok(!!d, 'máy chủ có thuộc tính ' + AN + ' ' + JSON.stringify(d?.values));
ok(d && ['Đỏ', 'Tím', 'Xanh'].every((v) => d.values.includes(v)), 'máy chủ có giá trị Tím (gõ ở hộp hàng)');
await esc(); await kb.press('Alt+2'); await w();
const tab = await pg.locator('body').innerText();
ok(tab.includes(AN), 'tab Thuộc tính (cùng phiên) có ' + AN);
await pg.reload(); await w(1500); await esc(); await hh(); await kb.press('Alt+2'); await w();
ok((await pg.locator('body').innerText()).includes(AN), 'tab Thuộc tính sau tải lại có ' + AN);
const row = pg.locator(`tr:has-text("${AN}")`).first(); await row.click().catch(() => {}); await w();
const vals = await pg.locator('[data-testid=a-vals]').innerText().catch(() => '');
ok(/Tím/.test(vals), 'bảng giá trị có Tím: ' + vals.replace(/\s+/g, ' ').slice(0, 120));
const ra = pg.locator(`tr:has-text("${AL}")`).first(); await ra.click().catch(() => {}); await w();
ok(/Cam/.test(await pg.locator('[data-testid=a-vals]').innerText().catch(() => '')) , 'thuộc tính chỉ có ở hàng (' + AL + ') hiện ở tab, có giá trị Cam');
ok(!errs.length, 'không lỗi JS ' + errs.join('|'));
await br.close(); console.log(fail ? 'FAILS: ' + fail : 'ALL PASS'); process.exit(fail ? 1 : 0);
