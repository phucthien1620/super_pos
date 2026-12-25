/* Bước 5 Hàng hoá với MÁY CHỦ THẬT: VAR-09 tối thiểu từng loại (trống = mức chung, 0 = không theo dõi) + Tồn tối thiểu hàng loạt (H3) lưu máy chủ,
   tải lại còn nguyên; P23 vốn hiện mã chữ. Bổ sung (duyệt lần 2): ô giá "—" lưu máy chủ; sửa tồn trong hồ sơ → phiếu điều chỉnh / tồn đầu ghi sổ kho.
   Chạy qua e2e/real.sh (SUITES=items5-real) */
import { chromium } from 'playwright';
import { asUser, BASE, selAct } from './seed.mjs';
import { OLDCOLS } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const pg = await br.newPage({ viewport: { width: 1440, height: 900 } }); await pg.addInitScript(OLDCOLS);
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t);
const login = async (n) => { await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(500); };
const { call } = await asUser('Chủ');
const P = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);

await pg.goto(BASE + '#/hang-hoa');
await pg.waitForSelector('[data-testid=login]');
await login('Chủ');
await pg.waitForSelector('#sp-t');

/* H3: Sửa khác ▾ › Tồn tối thiểu… */
await pg.check('#sp-t tr[data-id="keo"] input[type=checkbox]'); await selAct(pg, 'sel-min'); await w();
await pg.fill('#mn-v', '12'); await kb.press('Enter'); await w(1500);
ok((await P('keo')).min === 12, 'máy chủ: Tồn tối thiểu hàng loạt → keo tối thiểu 12');

/* VAR-09: mức chung + mức riêng loại + 0 */
await pg.fill('#c_ong_p_min', '5'); await w();
await pg.click('#sp-t tr[data-id="ong"] [data-testid=vsum]'); await w();
await pg.fill('#sp-t tr.vc[data-vid="21"] input[data-f=min]', '8'); await pg.fill('#sp-t tr.vc[data-vid="27"] input[data-f=min]', '0'); await w();
await kb.press('Control+Enter'); await w(1500);
let ong = await P('ong');
ok(ong.min === 5 && ong.variants.min?.['21'] === 8 && ong.variants.min?.['27'] === 0, `máy chủ: ong mức chung 5, Ø21 = 8, Ø27 = 0 (${JSON.stringify(ong.variants.min)})`);
await pg.reload(); await pg.waitForSelector('#sp-t'); await w(500);
await pg.click('#sp-t tr[data-id="ong"] [data-testid=vsum]'); await w();
ok(await pg.inputValue('#sp-t tr.vc[data-vid="21"] input[data-f=min]') === '8' && await pg.inputValue('#sp-t tr.vc[data-vid="27"] input[data-f=min]') === '0' && await pg.inputValue('#c_keo_p_min') === '12', 'tải lại trang: mức riêng 8 / 0 + keo 12 còn nguyên');
await pg.fill('#sp-t tr.vc[data-vid="21"] input[data-f=min]', ''); await w(); await kb.press('Control+Enter'); await w(1500);
ong = await P('ong');
ok(!('21' in (ong.variants.min ?? {})) && ong.variants.min?.['27'] === 0, 'xoá ô Ø21 → máy chủ bỏ mức riêng (về mức chung), Ø27 vẫn 0');
ok(await pg.getAttribute('#sp-t tr.vc[data-vid="21"] input[data-f=min]', 'placeholder') === 'chung 5', 'ô Ø21 ghi mờ "chung 5"');

/* P23: vốn ở bảng hiện mã chữ */
const v = (await pg.locator('#sp-t tr[data-id="keo"] td[data-l="Vốn"]').textContent()).trim();
ok(/^[A-Z.]+\s*(BQ|CĐ)(\d|$)/.test(v), 'vốn keo hiện mã chữ: ' + v);

/* ---- bước 5 bổ sung: ô "—" + mục 4 · Kho ---- */
const open = async (id, nm) => { await pg.locator(`#sp-t tr[data-id="${id}"]`).hover(); await pg.click(`[aria-label="Mở hồ sơ ${nm}"]`); await pg.waitForSelector('[data-testid=ed]'); await w(300); };
await open('keo', 'Keo dán ống');
await pg.fill('[aria-label="Giá Thợ 1 thùng"]', '-'); await w();
if (!(await pg.locator('#e-stk').isVisible().catch(() => false))) { await pg.locator('[data-card="4"] h3 button').click(); await w(300); } /* thẻ Kho & vốn mặc định đóng */
await pg.fill('#e-stk', '1 thùng 2'); await w();
await kb.press('Control+Enter'); await w(2000);
let keo = await P('keo');
ok(JSON.stringify(keo.units[1].no) === '["Thợ"]', 'máy chủ: thùng × Thợ = "—" (' + JSON.stringify(keo.units[1]) + ')');
ok(keo.stock === 26, 'máy chủ: sửa tồn trong hồ sơ "1 thùng 2" → sổ kho 26 lon (' + keo.stock + ')');
await pg.reload(); await pg.waitForSelector('#sp-t'); await w(500);
await open('keo', 'Keo dán ống');
ok(await pg.inputValue('[aria-label="Giá Thợ 1 thùng"]') === '—' && /26 \(= 1 thùng 2 lon\)/.test(await pg.locator('[data-testid=e-kho]').textContent()), 'tải lại trang: "—" + tồn 26 còn nguyên');
await kb.press('Escape'); await w(300);
await open('ong', 'Ống PVC Bình Minh');
const ex = await pg.evaluate(() => document.querySelector('[data-testid=v-t] tr[data-k="27"] [id^=ex-]').id); await pg.click('#' + ex); await w(300); /* Hồ sơ v3: tồn loại sửa trong chi tiết ▸ */
await pg.fill('#d' + ex.split('-')[1] + '-st', '5'); await w();
await kb.press('Control+Enter'); await w(2000);
ok((await P('ong')).variants.stock['27'] === 5, 'máy chủ: tồn loại sửa trong chi tiết ▸ → Ø27 = 5');
await kb.press('Alt+a'); await w(300);
await pg.fill('#e-name', 'Đinh e2e máy chủ'); await pg.click('#e-cat'); await w(80); await kb.type('van'); await w(); await kb.press('Enter'); await w();
await pg.fill('#e-base', '500'); await pg.fill('#e-stk', '12'); await w();
await kb.press('Control+Enter'); await w(2500);
const nw = (await call('GET', 'catalog')).products.find((p) => p.name === 'Đinh e2e máy chủ');
ok(nw && nw.stock === 12, 'máy chủ: hàng mới gõ Tồn đầu 12 → sổ kho 12 (' + (nw && nw.stock) + ')');

ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
