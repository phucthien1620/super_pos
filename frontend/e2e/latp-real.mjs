/* Lát P với máy chủ THẬT (DUYỆT WIREFRAME Bán hàng · Lát P): Bộ so giá lưu máy chủ, chỉ Chủ (A2), máy chủ kiểm thuộc tính chung;
   chip Thương hiệu bật / tắt ở Thiết lập chung (chỉ Chủ); hộp chọn loại · Cả dòng hàng với dữ liệu thật (mỗi dòng giỏ đúng hàng của hãng);
   ô hàng con trên lưới. Hàng là ví dụ (Co / Tê PVC × 2 hãng); cách làm dùng cho mọi dòng hàng. Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), { call: nha } = await asUser('Cô Hoa');
const P = (o) => ({ alias: '', spec: 'PVC', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, base: 0, cat: 'dn-van', ...o });
const V = (vals, base) => ({ attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: vals }], price: Object.fromEntries(vals.map((v, i) => [v, base + 500 * i])) });
const defs = (await call('GET', 'catalog')).attrDefs;
if (!defs.some((d) => d.key === 'phi')) await call('PUT', 'catalog/settings/attrDefs', [...defs, { key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: [] }]);
for (const p of [
  P({ id: 'cobm', code: 'CO-BM', name: 'Co PVC Bình Minh', line: 'Co PVC', brand: 'Bình Minh', variants: V(['21', '27', '34'], 3000) }),
  P({ id: 'cost', code: 'CO-ST', name: 'Co PVC Stoman', line: 'Co PVC', brand: 'Stoman', variants: V(['21', '27'], 2800) }),
  P({ id: 'tebm', code: 'TE-BM', name: 'Tê PVC Bình Minh', line: 'Tê PVC', brand: 'Bình Minh', variants: V(['21', '27'], 4000) }),
  P({ id: 'test', code: 'TE-ST', name: 'Tê PVC Stoman', line: 'Tê PVC', brand: 'Stoman', variants: V(['21', '27', '34'], 4200) }),
]) await call('POST', 'catalog/products', p).catch(() => call('PUT', 'catalog/products/' + p.id, p));
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: ['cobm', 'cost', 'tebm', 'test'].flatMap((pid) => ['21', '27'].map((v) => ({ pid, vid: v, v: 20 }))) });
/* Lát P2: dòng 3 thuộc tính × 2 hãng (ví dụ bu lông: ren × dài × chất liệu) */
const D3 = [{ key: 'ren', label: 'Cỡ ren', pre: '', values: [] }, { key: 'dai', label: 'Dài (mm)', pre: '', values: [] }, { key: 'cl', label: 'Chất liệu', pre: '', values: [] }];
const defs2 = (await call('GET', 'catalog')).attrDefs;
const miss = D3.filter((d) => !defs2.some((x) => x.key === d.key)); if (miss.length) await call('PUT', 'catalog/settings/attrDefs', [...defs2, ...miss]);
const V3 = (f) => { const vs = [['M6', 'M8'], ['20', '30'], ['Inox', 'Thép mạ']], price = {};
  for (const a of vs[0]) for (const b of vs[1]) for (const c of vs[2]) price[`${a}-${b}-${c}`] = Math.round((a === 'M6' ? 1200 : 1800) * (b === '20' ? 1 : 1.2) * (c === 'Inox' ? 1 : 0.6) * f / 100) * 100;
  return { attrs: D3.map((d, i) => ({ key: d.key, label: d.label, values: vs[i] })), price }; };
for (const p of [P({ id: 'blx1', code: 'BLX-1', name: 'Bu lông thử Hãng A', line: 'Bu lông thử', brand: 'Hãng A', cat: 'dn-van', variants: V3(1) }),
  P({ id: 'blx2', code: 'BLX-2', name: 'Bu lông thử Hãng B', line: 'Bu lông thử', brand: 'Hãng B', cat: 'dn-van', variants: V3(0.95) })]) await call('POST', 'catalog/products', p).catch(() => call('PUT', 'catalog/products/' + p.id, p));
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: ['blx1', 'blx2'].flatMap((pid) => ['M6-20-Inox', 'M6-20-Thép mạ', 'M8-30-Inox'].map((v) => ({ pid, vid: v, v: 10 }))) });

const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t), modal = () => pg.locator('[data-modal]').last();
const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
const login = async (n) => {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
  await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
};
const alt = async (k) => { await pg.locator('#q').click(); await kb.press('Escape'); await pg.locator('body').click({ position: { x: 2, y: 820 } }); await kb.press('Alt+' + k); await w(400); };
await login('Chủ');

/* ---------- Bộ so giá (P-3, A2) ---------- */
await alt('b');
await pg.click('#pr-newset'); await w();
await pg.fill('#ps-n', 'Phụ kiện PVC thử');
for (const l of ['Co PVC', 'Tê PVC']) await pg.getByTestId('ps-lines').getByText(l, { exact: true }).click();
await w();
ok(/Thuộc tính chung: Đường kính/.test(await pg.getByTestId('ps-msg').textContent()), 'tạo bộ: máy kiểm thuộc tính chung (Đường kính)');
await pg.click('#ps-save'); await w(600);
const sets = (await call('GET', 'catalog')).cmpSets;
ok(sets.some((s) => s.n === 'Phụ kiện PVC thử' && s.lines.join() === 'Co PVC,Tê PVC'), 'bộ so giá lưu trên máy chủ');
const t = await modal().getByTestId('pr-table').innerText();
ok(/Co PVC/.test(t) && /Tê PVC/.test(t) && /BÌNH MINH/.test(t) && /STOMAN/.test(t), 'bảng bộ so giá: hàng = Co / Tê × Ø, cột = hãng');
ok((await modal().locator('[data-testid=pr-table] tbody tr').count()) >= 5, 'đủ các hàng Co Ø21 / Ø27 / Ø34, Tê Ø21 / Ø27 / Ø34');
await pg.fill('#pr-f', 'te 27'); await w();
ok((await modal().locator('[data-testid=pr-table] tbody tr').count()) === 1, 'ô tìm: "te 27" → chỉ Tê Ø27');
await pg.locator('#pr-0').fill('3'); await w(); await kb.press('Control+Enter'); await w(500);
ok(/Tê PVC/.test(await pg.locator('#cart-lines').textContent()), 'gõ SL trong bộ so giá → thêm đúng hàng vào giỏ');
ok(await nha('PUT', 'catalog/settings/cmpSets', []).then(() => false, (e) => /403|Chỉ|quyền/i.test(String(e))), 'A2 Người nhà không sửa được bộ so giá (máy chủ chặn)');
ok(await call('PUT', 'catalog/settings/cmpSets', [{ n: 'Một dòng', lines: ['Co PVC'] }]).then(() => false, () => true), 'máy chủ chặn bộ dưới 2 dòng');

/* ---------- Lát P2: thuộc tính 3 trong hàng, tách cột, bản in không tách ---------- */
await alt('b'); /* Ctrl+Enter ở trên đã đóng bảng giá */
if (await pg.locator('#pr-more').count()) { await pg.click('#pr-more'); await w(); await kb.type('bu long thu'); await kb.press('Enter'); } else await pg.click('[data-testid=pr-src] [data-src="line:Bu lông thử"]');
await w(400);
const pp = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=pr-table] thead th.pp')].map((x) => x.textContent).join('|'));
ok(/Bu lông thử/.test(await modal().textContent()) && (await pp()) === 'Cỡ ren|Dài (mm)|Chất liệu' && await pg.locator('[data-testid=pr-f3] [data-f3=""]').evaluate((x) => x.classList.contains('pri')), 'P2 dữ liệu thật: thuộc tính 3 nằm trong hàng ("Tất cả")');
await pg.selectOption('#pr-sp', 'cl'); await w();
ok((await pg.getByTestId('pr-sub').count()) === 1 && (await pp()) === 'Cỡ ren|Dài (mm)', 'P2 tách cột Chất liệu: cột con trong mỗi hãng');
await kb.press('Alt+p'); await w(400);
ok((await pg.evaluate(() => [...document.querySelectorAll('.prt-pl thead th')].map((x) => x.textContent).join('|'))) === 'Cỡ ren|Dài (mm)|Chất liệu|Hãng A|Hãng B', 'P2 bản in không tách cột');
await kb.press('Escape'); await w(); await kb.press('Escape'); await w();

/* ---------- chip Thương hiệu · Thiết lập chung ---------- */
await pg.evaluate(() => { location.hash = '#/'; }); await w(); await pg.evaluate(() => { location.hash = '#/mau-in'; }); await w(500);
await pg.click('nav [data-t=shop]'); await w();
if (!(await pg.inputValue('#s-name'))) await pg.fill('#s-name', 'Ngũ kim thử');
await pg.click('#shop-save'); await w(400); await pg.click('nav [data-t=rule]'); await w(); /* HT-2: chip Hàng ở Quy định bán hàng */
await pg.uncheck('#s-brand'); await pg.click('#shop-save'); await w(600);
ok((await call('GET', 'catalog')).shop.brandChips === false, 'Chủ tắt chip thương hiệu → lưu máy chủ');
ok(await nha('PUT', 'catalog/settings/shop', { ...(await call('GET', 'catalog')).shop, brandChips: true }).then(() => false, () => true), 'Người nhà không đổi được chip thương hiệu');
await pg.check('#s-brand'); await pg.click('#shop-save'); await w(600);
ok((await call('GET', 'catalog')).shop.brandChips === true, 'bật lại chip thương hiệu');

/* ---------- hộp chọn loại · Cả dòng hàng (dữ liệu thật) ---------- */
await pg.evaluate(() => { location.hash = '#/'; }); await w(600);
await pg.locator('#q').click(); await pg.fill('#q', 'co pvc'); await w(400);
ok(/2 hãng/.test(await pg.locator('[data-pid=cobm] [data-testid=t-hx]').textContent()), 'ô hàng có nhãn "⇄ 2 hãng"');
await pg.locator('[data-pid=cobm] [data-testid=t-hx]').click(); await w();
ok(/Co PVC · 2 hãng/.test(await modal().textContent()) && /Hàng/.test(await modal().getByTestId('v-chips').first().textContent()), 'nhãn ⇄ → Cả dòng hàng, có chip Hàng');
await pg.fill('#v-f', 'stoman 21'); await w(); await pg.fill('#vr-0', '2'); await w();
await pg.fill('#v-f', 'binh minh 27'); await w(); await pg.fill('#vr-0', '1'); await w();
await kb.press('Control+Enter'); await w(500);
const cl = await pg.locator('#cart-lines').textContent();
ok(/Co PVC Stoman Ø21/.test(cl) && /Co PVC Bình Minh Ø27/.test(cl), 'THÊM: mỗi dòng giỏ thuộc đúng hàng của hãng');
/* ô hàng con */
await pg.locator('#q').click(); await pg.fill('#q', 'te pvc 34'); await w(400);
ok((await pg.locator('[data-testid=kid]').count()) >= 1 && (await pg.locator('[data-testid=kid]').evaluateAll((xs) => xs.every((x) => x.dataset.vid === '34'))), 'gõ "te pvc 34" → ô hàng con Ø34');
await pg.fill('#q', ''); await w();
await br.close();
await call('PUT', 'catalog/settings/cmpSets', sets.filter((s) => s.n !== 'Phụ kiện PVC thử'));
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
