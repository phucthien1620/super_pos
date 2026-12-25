/* Hàng hoá lưu thật (bước 3): sửa giá + tồn + thêm hàng → tải lại trang → còn nguyên; tồn đi qua phiếu ở sổ kho. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t);
const login = async (n) => { await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(500); };
const fill = async (sel, v) => { await pg.click(sel); await pg.fill(sel, v); await w(80); };

await pg.goto(BASE + '#/hang-hoa');
await pg.waitForSelector('[data-testid=login]');
await login('Chủ');
await pg.waitForSelector('#c_keo_p_base');
await fill('#c_keo_p_base', '25000');
await fill('#c_keo_p_stock', '30');
await kb.press('Control+Enter'); await w(1500);
await kb.press('Alt+a'); await w(300);
await pg.fill('#e-name', 'Ống PPR Tiền Phong'); await w();
await pg.click('#e-cat'); await w(80); await kb.type('ong nhua'); await w(); await kb.press('Enter'); await w();
await pg.click('#u-n-0'); await w(80); await kb.type('cay'); await w(); await kb.press('Enter'); await w();
await fill('#e-base', '30000'); await kb.press('Control+Enter'); await w(1500);
const { call } = await asUser('Chủ');
const cat = await call('GET', 'catalog');
const keo = cat.products.find((p) => p.id === 'keo'), ppr = cat.products.find((p) => p.name === 'Ống PPR Tiền Phong');
ok(keo.base === 25000 && keo.stock === 30, 'máy chủ: keo giá 25.000, tồn 30 (từ phiếu điều chỉnh)');
ok(!!ppr && ppr.base === 30000 && ppr.cat === 'dn-ong', 'máy chủ: có hàng mới Ống PPR Tiền Phong');
await pg.reload(); await pg.waitForSelector('#c_keo_p_base');
ok((await pg.inputValue('#c_keo_p_base')) === '25.000' && (await pg.inputValue('#c_keo_p_stock')) === '30', 'tải lại trang: giá + tồn còn nguyên');
/* UOM-16: sửa mốc bán lượng nhỏ ở hồ sơ hàng → máy chủ lưu % không làm tròn → tải lại, POS thấy giá mới */
await pg.fill('#q', 'xang thom'); await w(); await pg.press('#q', 'Enter'); await w(400);
/* hồ sơ thẻ gập: lượng nhỏ ở thẻ 6 › Bán lượng nhỏ (như lot3-real) */
if (await pg.getByTestId('card-6').getAttribute('aria-expanded') !== 'true') { await pg.getByTestId('card-6').click(); await w(400); }
if (!(await pg.getByTestId('e-small-box').evaluate((e) => e.open))) { await pg.getByTestId('e-small-box').locator('summary').click(); await w(300); }
await pg.fill('#sm-e-amt-1-0', '22.000'); await pg.press('#sm-e-amt-1-0', 'Tab'); await w(); await kb.press('Control+Enter'); await w(1500);
const xang = (await call('GET', 'catalog')).products.find((p) => p.id === 'xang');
ok(xang.small?.length === 2 && Math.abs(xang.small[1].pct - (22000 / 13500 - 1) * 100) < 1e-6, 'máy chủ: mốc ½ lít = 22.000 lưu dạng % không làm tròn');
await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(500);
if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
await pg.locator('#q').click(); await pg.fill('#q', 'xang'); await w(); await pg.locator('[data-amt=xang]').click(); await w();
ok((await pg.locator('[data-testid=amt-pop] [data-q]').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')).join(' | ') === '1 xị 10.000đ | ½ lít 22.000đ | 1 lít 27.000đ', 'tải lại: POS thấy mốc mới (½ lít 22.000)');
await kb.press('Escape');
/* nhân viên ngoài: không vào Hàng hoá, Nhập / xuất, không nhận vốn */
const nv = await asUser('Lan');
const ps = (await nv.call('GET', 'catalog')).products;
ok(ps.every((p) => !('costFix' in p)), 'nhân viên ngoài: máy chủ không gửi vốn');
await kb.press('Alt+u'); await w(600);
await login('Lan');
await pg.goto(BASE + '#/nhap-xuat'); await w(800);
ok(/chỉ dành cho Chủ và Người nhà/.test(await pg.textContent('body')), 'nhân viên vào #/nhap-xuat: không có quyền');
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
