/* Hỗ trợ giá v2 với máy chủ THẬT ("đồng ý HG-1…HG-5", 2026-10-25). Chạy qua e2e/real.sh.
   Bán qua POS: sửa tay giá + giảm cả bill → máy chủ lưu khung "Sửa tay" (niêm yết lúc đó), % giảm, ngày đủ năm, số HĐ; mở lại Hỗ trợ giá thấy đúng.
   Bán Giá Thợ hai lần cùng vốn (hàng riêng của bộ này) → Vốn "không đổi từ"; Alt+→ hai lần mua. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const ph = '0903' + String(Date.now()).slice(-6), c = await call('POST', 'sales/customers', { name: 'Khách HG thử', type: 'than', group: 'Thợ', phone: ph, limit: 5000000 });
const day = new Date(), today = `${String(day.getDate()).padStart(2, '0')}/${String(day.getMonth() + 1).padStart(2, '0')}/${day.getFullYear()}`;
const hx = { id: 'hgx', code: 'HG-X', name: 'Kẹp ống HG thử', alias: '', spec: '', brand: '', cat: 'dn-van', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không',
  base: 6000, floor: 0, costFix: 3700, gp: { 'Thợ': { p: 5700 } } };
await call('POST', 'catalog/products', hx).catch(() => call('PUT', 'catalog/products/hgx', hx));
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: 'hgx', v: 100 }] });
for (const uid of ['hg-a', 'hg-b'])
  await call('POST', 'sales/invoices', { uid: uid + Date.now(), cid: c.id, group: 'Thợ', lines: [{ pid: 'hgx', vid: null, unit: 'cái', qty: 10, total: 57000, kh: { t: 'nhom' } }], need: 57000, pay: { cash: 57000 }, discount: { type: 'vnd', val: 0 } });

const br = await chromium.launch(), errs = [];
let pg;
const w = (t = 300) => pg.waitForTimeout(t), kb = () => pg.keyboard;
const login = async () => {
  pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb().type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await kb().press('Escape'); await w(); }
  await pg.locator('#q').focus(); await kb().press('F4'); await w(); await pg.getByLabel('Tìm khách').fill(ph.slice(-6)); await w(500); await kb().press('Enter'); /* hộp F4: Enter chọn khách khớp đầu (text= còn khớp dòng bill gần đây) */ await w(500);
  while (await pg.locator('[data-modal]').count()) { await kb().press('Escape'); await w(); }
};
const q = async (t) => { await pg.locator('#q').click(); await pg.fill('#q', t); await w(400); await kb().press('Enter'); await w(); };
try {
  /* bán qua POS: keo Giá Thợ 22.800 → sửa tay 22.000; giảm cả bill 2.200 (5% của 44.000) */
  await login();
  await q('2*keo');
  const price = pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first();
  await price.fill('22.000'); await price.press('Enter'); await w();
  if (!(await pg.getByLabel('Giảm giá', { exact: true }).count())) { await pg.getByTestId('c-disc').click(); await w(300); } const dc = pg.getByLabel('Giảm giá', { exact: true }).first(); await dc.fill('2.200'); await dc.press('Enter'); await w();
  await pg.locator('#q').focus(); await kb().press('F9'); await pg.waitForSelector('#py-ok'); await pg.click('#py-ok'); await w(2000);
  while (await pg.locator('[data-modal]').count()) { await kb().press('Escape'); await w(); }
  const pm = (await call('GET', 'sales/customers')).find((x) => x.id === c.id).pm;
  const k0 = pm['keo||lon'][0];
  ok(k0.p === 22000 && k0.k?.t === 'tay' && k0.k.lp === 22800 && k0.k.g === 'Thợ' && k0.bd === 5 && /^HD|^\d/.test(k0.hd) && k0.at.length === 10, 'máy chủ lưu khung Sửa tay (niêm yết 22.800), nhóm Thợ, bill giảm 5%, số HĐ, ngày đủ năm: ' + JSON.stringify(k0));
  /* mở lại Hỗ trợ giá (trang mới, như quầy khác) */
  await login();
  await q('2*keo'); await q('2*kep ong hg');
  await pg.locator('body').click({ position: { x: 2, y: 840 } }); await kb().press('Alt+s'); await w(500);
  const row = (i) => pg.evaluate((i) => (document.querySelector(`[data-testid=pmt] tr[data-row="${i}"]`)?.innerText || '').replace(/\s+/g, ' '), i);
  const r0 = await row(0), r1 = await row(1);
  ok(/22\.000 · Sửa tay \(−3,5% so với niêm yết 22\.800\)/.test(r0) && new RegExp(today.replace(/\//g, '\\/') + ' \\(0 ngày trước\\) · 2 lon').test(r0) && /bill giảm 5%/.test(r0), 'Lần trước: 22.000 · Sửa tay −3,5% · hôm nay đủ năm (0 ngày trước) · bill giảm 5%: ' + r0.slice(0, 160));
  ok(/Giá Thợ nay 22\.800/.test(r0), 'Nay: Giá Thợ nay 22.800 (nhóm lúc đó, giá hiện tại)');
  ok(/Kẹp ống HG thử/.test(r1) && /5\.700 · Giá Thợ/.test(r1) && /không đổi từ \d\d\/\d\d/.test(r1), 'bán Giá Thợ cùng vốn → Vốn "không đổi từ": ' + r1.slice(0, 160));
  await pg.locator('#pm-p-1').focus(); await kb().press('Alt+ArrowRight'); await w();
  ok((await pg.getByTestId('pm-sub').count()) === 2 && /HĐ /.test(await pg.getByTestId('pm-sub').first().innerText()), 'Alt+→: 2 lần mua kẹp ống, có số HĐ');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} finally {
  await br.close();
}
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
