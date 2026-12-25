/* Bước 3a với MÁY CHỦ THẬT: P15 sửa giá / tồn / kệ / tối thiểu ngay trong hộp thông tin → lưu máy chủ (tồn qua phiếu điều chỉnh);
   H11 hàng mới trên POS có tồn đầu → máy chủ có hàng + tồn; P23 mã chữ giá vốn: Chủ đổi bảng → nhân viên ngoài chỉ nhận chuỗi chữ. Chạy qua e2e/real.sh */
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
const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } };
const { call } = await asUser('Chủ');
const P = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);

await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await login('Chủ');
await pg.waitForSelector('[data-pid]'); await esc();

/* P15: sửa ngay tại ô */
if (!(await pg.locator('[data-pid=keo]').isVisible())) { await pg.fill('#q', 'keo'); await pg.waitForSelector('[data-pid=keo]', { timeout: 5000 }).catch(() => {}); }
await pg.locator('[data-pid=keo]').click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w();
await pg.locator('#if-p').fill('26000'); await kb.press('Enter'); await w();
await pg.locator('#if-s').fill('40'); await kb.press('Tab'); await w(); await pg.locator('#if-adj-0').click(); await w();
await pg.locator('#if-k').fill('Kệ B2'); await kb.press('Enter'); await w(1500);
let keo = await P('keo');
for (let i = 0; i < 20 && !(keo.base === 26000 && keo.stock === 40 && keo.shelf === 'Kệ B2'); i++) { await w(300); keo = await P('keo'); } /* lần ghi máy chủ gom 400ms: máy bận thì chờ thêm */
ok(keo.base === 26000 && keo.stock === 40 && keo.shelf === 'Kệ B2', 'máy chủ: keo giá 26.000, tồn 40 (phiếu điều chỉnh), kệ B2 — sửa ngay trong hộp thông tin POS');
await esc();
/* LT-1C6: bộ trước (pos3b-real) có thể để lại bộ lọc / ghim → tìm đúng hàng rồi chờ ô hiện (không phụ thuộc thứ tự chạy) */
if (!(await pg.locator('[data-pid=ong]').isVisible())) { await pg.fill('#q', 'ong pvc'); await pg.waitForSelector('[data-pid=ong]', { timeout: 5000 }).catch(() => {}); }
await pg.locator('[data-pid=ong]').click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w();
await pg.locator('[data-testid=if-list] [role=option]', { hasText: 'Ø21' }).click(); await w();
await pg.locator('#if-m').fill('50'); await kb.press('Tab'); await w(1500);
ok((await P('ong')).variants.min?.['21'] === 50, 'máy chủ: tối thiểu riêng loại Ø21 = 50 (VAR-09)');
await esc();

/* H11: hàng mới trên POS có tồn đầu */
await pg.getByRole('button', { name: 'Hàng mới' }).click(); await w();
await pg.locator('#np-name').fill('Van góc inox'); await pg.locator('#np-price').fill('55000'); await pg.locator('#np-stock').fill('5');
await pg.fill('#np-cat', 'van phu kien'); await pg.waitForTimeout(300); await pg.keyboard.press('Enter'); /* 2026-12-02 gõ tìm nhóm */ await pg.getByLabel('Thêm 1 vào giỏ ngay sau khi tạo').uncheck();
await kb.press('Control+Enter'); await w(2000);
const vg = (await call('GET', 'catalog')).products.find((p) => p.name === 'Van góc inox');
ok(!!vg && vg.base === 55000 && vg.stock === 5 && vg.cat === 'dn-van', 'máy chủ: hàng mới tạo trên POS, tồn đầu 5 (phiếu điều chỉnh)');

/* P23: Chủ chọn bảng mã 2 + cho nhân viên ngoài xem dạng chữ */
await pg.evaluate(() => { location.hash = '#/cai-dat?m=cc'; }); await w(1000); await pg.getByTestId('open-cc').click(); await w();
await pg.getByRole('radio', { name: 'Bảng 2' }).check(); await pg.getByLabel(/Nhân viên ngoài được xem vốn/).check(); await w(1500);
await esc(); await w(800); await pg.evaluate(() => { location.hash = '#/'; }); await w(1200);
const shop = (await call('GET', 'catalog')).shop;
ok(shop.cc?.use === 1 && shop.cc?.nv === true && shop.cc.codes[1] === 'FLKBVREGPZ', 'máy chủ: bảng mã 2 đang dùng, nhân viên ngoài được xem chữ');
const nv = await asUser('Lan'), nc = await nv.call('GET', 'catalog'), nk = nc.products.find((p) => p.id === 'keo');
ok(!('cc' in nc.shop) && !('costFix' in nk) && nk.costCode?.[''] === 'FE.K', 'nhân viên ngoài: không nhận bảng mã, không nhận số; vốn keo 17.300 → "FE.K"');
const nha = await asUser('Cô Hoa');
let forbid = false; try { await nha.call('PUT', 'catalog/settings/shop', { ...shop, cc: { ...shop.cc, use: 0 } }); } catch { forbid = true; }
ok(forbid, 'Người nhà không đổi được bảng mã (chỉ Chủ)');

/* nhân viên ngoài trên POS: giữ F3 thấy vốn dạng chữ */
await kb.press('Alt+u'); await w(600); await login('Lan'); await pg.waitForSelector('[data-pid]'); await esc();
await kb.down('F3'); await w(200);
const cb = await pg.locator('[data-pid=keo] .costbox').innerText().catch(() => '');
await kb.up('F3');
ok(/FE\.K/.test(cb) && !/17\.300/.test(cb) && !/Lãi/.test(cb), 'nhân viên ngoài giữ F3: ô hàng hiện "Vốn FE.K", không có số, không có lãi (' + cb.replace(/\s+/g, ' ') + ')');
await pg.locator('[data-pid=keo]').click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w();
ok(!(await pg.locator('#if-p').count()) && /26\.000/.test(await pg.getByTestId('if-card').innerText()), 'nhân viên ngoài: hộp thông tin chỉ xem (không có ô sửa)');

ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
