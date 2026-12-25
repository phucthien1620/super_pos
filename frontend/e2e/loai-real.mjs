/* Lát V với máy chủ THẬT: phần riêng từng loại sửa trên hồ sơ → máy chủ lưu (variants.ov); POS bán 1 hộp mũi khoan 1mm (hộp riêng 20 cái)
   → máy chủ trừ 20 cái; phiếu nhập dây xích mạ 10 kg → tồn +48 m (hệ số riêng cỡ 3mm). Hàng là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', warranty: 'Không', gp: {}, floor: 0, base: 0, cat: 'khac', ...o });
await call('POST', 'catalog/products', P({ id: 'mkv', code: 'MKV', name: 'Mũi khoan inox Lát V', units: [{ n: 'cái', f: 1 }, { n: 'hộp', f: 10 }], saleUnit: 'cái', buyUnit: 'cái',
  variants: { attrs: [{ key: 'co', label: 'Cỡ', values: ['1mm', '8mm', '14mm'] }], price: { '1mm': 5000, '8mm': 18000, '14mm': 45000 } } }));
/* Hồ sơ v3 U-1…U-4: dây xích mạ đặt đơn vị riêng từng loại (đơn vị chính mét chung; 3mm: kg + cuộn, 8mm: kg; mua theo kg) */
await call('POST', 'catalog/products', P({ id: 'xmv', code: 'XMV', name: 'Dây xích mạ Lát V', units: [{ n: 'mét', f: 1 }], saleUnit: 'mét', buyUnit: 'mét', ch: { u: false },
  variants: { attrs: [{ key: 'co', label: 'Cỡ', values: ['3mm', '8mm'] }], price: { '3mm': 12000, '8mm': 70000 },
    ov: { '3mm': { us: [{ n: 'kg', f: 4.8 }, { n: 'cuộn', f: 50, disc: 5 }], bu: 'kg' }, '8mm': { us: [{ n: 'kg', f: 0.6 }], bu: 'kg' } } } }));
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: ['1mm', '8mm', '14mm'].map((k) => ({ pid: 'mkv', vid: k, v: 100 })) });
await call('POST', 'catalog/products', P({ id: 'bak', code: 'BAK', name: 'Băng keo Lát V', base: 9000, costFix: 6000, units: [{ n: 'cuộn', f: 1 }, { n: 'cây', f: 10, fixed: 85000 }], saleUnit: 'cuộn', buyUnit: 'cuộn' }));
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: 'bak', vid: null, v: 55 }] }); /* GĐ4: hàng thường để chuyển thành nhiều loại */
const prod = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const stock = async (id, k) => (await prod(id)).variants.stock[k];

const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t);
const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } };
await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(600); await esc();

/* hồ sơ: 1mm hộp = 20 (riêng), 14mm không bán hộp, 8mm giá bậc riêng; lưu → máy chủ */
await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(600);
await pg.fill('#q', 'mui khoan inox lat v'); await w(); await pg.press('#q', 'Enter'); await w(600);
/* Hồ sơ v3: phần riêng sửa trong chi tiết ▸ của loại (khối Giá · kho) */
const det = async (k) => { const id = await pg.evaluate((k) => document.querySelector(`[data-testid=v-t] tr[data-k="${k}"] [id^=ex-]`).id, k); const i = id.split('-')[1];
  /* chi tiết loại dạng 2 cột: đang mở một loại thì bảng ẩn → chọn loại ở danh sách trái (#vl-i) */
  await pg.click(await pg.locator('#vl-' + i).isVisible() ? '#vl-' + i : '#' + id); await w(300); return [`d${i}-`, i]; };
let [pf, i] = await det('1mm'); await pg.fill(`#${pf}cu1-${i}`, '20'); await w();
[pf, i] = await det('14mm'); await pg.fill(`#${pf}cu1-${i}`, '-'); await w();
[pf, i] = await det('8mm'); await pg.click(`#${pf}tier`); await w(300); await pg.click('#tr-add-0'); await w(); await pg.fill('#tr-min-0-0', '5'); await kb.press('Control+Enter'); await w(300);
await kb.press('Control+Enter'); await w(1200);
const ov = (await prod('mkv')).variants.ov;
ok(ov?.['1mm']?.u?.['hộp'] === 20 && ov?.['14mm']?.u?.['hộp'] === 0 && ov?.['8mm']?.tiers?.['Lẻ']?.['cái']?.[0]?.min === 5, 'máy chủ lưu phần riêng: 1mm hộp 20 · 14mm không hộp · 8mm bậc thang riêng: ' + JSON.stringify(ov));

/* POS: bán 1 hộp 1mm → máy chủ trừ 20 cái */
await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await esc();
await pg.fill('#q', 'mui khoan inox lat v'); await w(); await kb.press('Enter'); await w(500);
const m = pg.locator('[data-modal]').last();
const sel = m.locator('select[aria-label^="Đơn vị"]');
ok(/hộp \(20\)/.test(await sel.nth(0).innerText()) && (await sel.count()) === 2, 'POS hộp chọn loại: 1mm hộp (20) · 14mm không có ô đơn vị (chỉ cái)');
await sel.nth(0).selectOption('hộp'); await w(); await pg.fill('#vr-0', '1'); await w(); await kb.press('Control+Enter'); await w(500);
const s0 = await stock('mkv', '1mm');
/* HHM-1 B2: hộp chưa đặt giá riêng → dòng giỏ "Chưa có giá hộp · gõ giá", chưa thanh toán được → gõ giá hộp */
{ const pr = pg.locator('[aria-label="Đơn giá"][aria-invalid=true]').first(); if (await pr.count()) { await pr.fill('100000'); await pr.press('Enter'); await w(400); } }
await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(600);
ok(s0 - (await stock('mkv', '1mm')) === 20, `bán 1 hộp 1mm: máy chủ trừ 20 cái (${s0} → ${await stock('mkv', '1mm')})`);
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();

/* phiếu nhập dây xích mạ theo kg: hệ số riêng từng cỡ */
const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC xích', phone: '0909', term: 0, lim: 0 })).id;
const L = (vid, qty) => ({ pid: 'xmv', vid, unit: 'kg', qty, price: 50000, dT: '%', dV: 0, upd: false });
await call('POST', 'purchase/receipts', { uid: 'lv1', sid, lines: [L('3mm', 10), L('8mm', 10)], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
ok(await stock('xmv', '3mm') === 48 && await stock('xmv', '8mm') === 6, 'phiếu nhập 10 kg: Ø3 → +48 mét, Ø8 → +6 mét');
await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await esc();
await pg.fill('#q', 'day xich ma lat v'); await w(); await kb.press('Enter'); await w(600);
const xo = await pg.evaluate(() => { const m = [...document.querySelectorAll('[data-modal]')].pop(); return [...m.querySelectorAll('select[aria-label^="Đơn vị"]')].slice(0, 2).map((x) => [...x.options].map((o) => o.value).join('|')); });
ok(xo[0] === 'mét|kg|cuộn' && xo[1] === 'mét|kg', 'POS hộp chọn loại: đơn vị riêng từng loại (3mm mét|kg|cuộn · 8mm mét|kg): ' + xo.join(' / '));
await esc();

/* ---------- Hồ sơ v3 · GĐ4 với máy chủ thật: Tách ra hàng riêng + Hoàn tác · Chuyển hàng thường thành nhiều loại ---------- */
const openH = async (q) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(400); await esc(); await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(600); await pg.fill('#q', q); await w(); await pg.press('#q', 'Enter'); await w(800); };
await openH('mui khoan inox lat v');
[pf, i] = await det('14mm'); await pg.click(`#${pf}split`); await w(800);
await pg.focus('[data-testid=split-box]'); await kb.press('Control+Enter'); await w(2000);
const all = (await call('GET', 'catalog')).products, nw = all.find((p) => p.name === 'Mũi khoan inox Lát V 14mm');
ok(nw && nw.stock === 100 && !('14mm' in ((await prod('mkv')).variants.price)), 'máy chủ: tách 14mm → hàng mới tồn 100 (phiếu Rã hàng), loại 14mm không còn ở hàng cũ');
await pg.getByRole('button', { name: 'Hoàn tác' }).click(); await w(2000);
ok((await prod('mkv')).variants.stock['14mm'] === 100 && (await call('GET', 'catalog')).products.find((p) => p.id === nw?.id)?.st === 'luu', 'Hoàn tác: 14mm về hàng cũ đủ tồn 100, hàng mới thành Lưu trữ');
await openH('bang keo lat v');
if (await pg.getByTestId('card-6').getAttribute('aria-expanded') !== 'true') { await pg.getByTestId('card-6').click(); await w(400); } /* hồ sơ thẻ gập: + Thêm loại ở thẻ 6 */
await pg.click('#e-addv'); await w(500);
await pg.click('#on-a'); await w(200); await kb.press('ArrowDown'); await kb.press('Enter'); await w();
await pg.fill('#on-v', 'Xanh'); await kb.press('Control+Enter'); await w(2500);
const bak = await prod('bak');
ok(bak.variants && bak.variants.stock.Xanh === 55 && bak.stock === 0 && bak.variants.cost?.Xanh === 6000, 'máy chủ: chuyển Băng keo thành nhiều loại → loại Xanh tồn 55, vốn 6.000 (phiếu Chuyển loại): ' + JSON.stringify(bak.variants?.stock));

ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
