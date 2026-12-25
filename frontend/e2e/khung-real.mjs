/* Đợt 2 · K-6 trên máy chủ thật ("đồng ý K-1…K-6", 2026-10-25). Chạy qua e2e/real.sh.
   Tạo hàng mới có thuộc tính kiểu Số ở Hàng hoá → khai nhánh, gõ Khung & giá, áp, sửa tay một giá (● riêng), gõ tồn đầu ở bảng loại → LƯU:
   máy chủ có đủ loại theo khung + đúng giá, giá riêng giữ, tồn vào sổ qua phiếu điều chỉnh "Tồn khi tạo hàng" (V2-3); tải lại trang khung vẫn còn. */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const D = (await call('GET', 'catalog')).attrDefs;
for (const a of [{ key: 'loai', label: 'Loại', values: ['Trơn', 'Răng'] }, { key: 'ban', label: 'Bản', values: ['A', 'B'] }, { key: 'soin', label: 'Số (inch)', kind: 'so', unit: 'inch', step: 1, values: [] }])
  if (!D.some((x) => x.key === a.key)) D.push(a);
await call('PUT', 'catalog/settings/attrDefs', D);
const NAME = 'Dây cuaro e2e ' + (Date.now() % 100000);
const br = await chromium.launch(), pg = await edPg(br, { viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
const login = async () => {
  await pg.goto(BASE + '#/hang-hoa'); await w(2000);
  if (await pg.locator('[data-testid=login]').count()) {
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
  }
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(800);
};
const attr = async (t) => { await pg.click('#a-new'); await w(80); await kb.type(t); await w(); await kb.press('Enter'); await w(); };
try {
  await login();
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+a'); await w(500);
  await pg.fill('#e-name', NAME); await pg.click('#e-cat'); await w(80); await kb.type('ong'); await w(); await kb.press('Enter'); await w();
  await pg.evaluate(() => document.getElementById('e-addv').click()); await w();
  await attr('Loại'); await attr('Bản'); await attr('Số (inch)');
  await pg.fill('#v1-add', 'Trơn'); await pg.press('#v1-add', 'Enter'); await w(); await kb.press('Escape');
  await pg.fill('#v2-add-0', 'A B'); await pg.press('#v2-add-0', 'Enter'); await w(); await kb.press('Escape');
  const b0 = await pg.inputValue('#kh-b-0'), rA = b0 === 'Trơn|A' ? 0 : 1, rB = 1 - rA;
  await pg.fill(`#kh-f-${rA}`, '20'); await pg.fill(`#kh-t-${rA}`, '30'); await pg.fill(`#kh-a-${rA}`, '25000');
  await pg.fill(`#kh-f-${rB}`, '20'); await pg.fill(`#kh-t-${rB}`, '29'); await pg.fill(`#kh-a-${rB}`, '30000');
  await pg.click('#kh-add'); await w(); const nn = (await pg.evaluate(() => document.activeElement?.id ?? '')).split('-').pop(); /* KX: dòng mới vào ngay dưới nhánh của nó */
  await pg.selectOption('#kh-b-' + nn, 'Trơn|A'); await pg.fill('#kh-f-' + nn, '31'); await pg.fill('#kh-t-' + nn, '60'); await pg.selectOption('#kh-h-' + nn, 'so'); await pg.fill('#kh-a-' + nn, '900'); await w();
  ok(await pg.locator('[data-testid=kh-ok]').isVisible(), 'khai 3 dải hợp lệ');
  await kb.press('Alt+g'); await w(400); await kb.press('Control+Enter'); await w();
  ok(/Đã áp: 51 loại mới/.test(await toast()), 'áp khung: 51 loại');
  await pg.fill('[data-testid=v-t] tr[data-k="Trơn-A-52"] [data-col=p]', '50000'); await w();
  await pg.fill('[data-testid=v-t] tr[data-k="Trơn-A-25"] [data-col=st]', '3'); await w();
  ok(/một phiếu điều chỉnh.*Tồn khi tạo hàng/.test(await pg.textContent('[data-testid=sb-st]')), 'thanh lưu: một phiếu điều chỉnh, lý do Tồn khi tạo hàng');
  await kb.press('Control+Enter');
  const st = await pg.waitForFunction(() => [...document.querySelectorAll('[role=status], [data-testid=toast-err]')].map((x) => x.textContent).join(' ').match(/Đã thêm.*/)?.[0], null, { timeout: 8000 }).then((h) => h.jsonValue()).catch(() => '');
  ok(/phiếu điều chỉnh \(1 dòng tồn · Tồn khi tạo hàng\)/.test(st), 'lưu hàng mới + phiếu điều chỉnh: ' + String(st).slice(0, 120)); await w(1500);
  const p = (await call('GET', 'catalog')).products.find((x) => x.name === NAME);
  ok(p && Object.keys(p.variants.price).length === 51, 'máy chủ có 51 loại theo khung');
  ok(p && p.variants.price['Trơn-A-53'] === 48000 && p.variants.price['Trơn-B-25'] === 30000, 'giá máy chủ: A53 = 53 × 900 → 48.000 (làm tròn 500) · B25 giá sợi 30.000');
  ok(p && p.variants.price['Trơn-A-52'] === 50000 && p.variants.ov?.['Trơn-A-52']?.po === true, 'giá sửa tay A52 giữ 50.000, đánh dấu riêng');
  ok(p && p.variants.stock['Trơn-A-25'] === 3, 'tồn A25 = 3 vào sổ kho');
  ok(p && p.variants.attrs[2].kh?.rows.length === 3, 'khung lưu ở máy chủ (3 dải)');
  /* máy chủ là nơi tính giá: gửi giá cũ kèm khung mới → máy chủ tính lại */
  ok(p && p.variants.attrs[2].kh.rows.map((r) => r.b + ':' + r.f).join(',') === 'Trơn|A:20,Trơn|A:31,Trơn|B:20', '(KX) máy chủ lưu dải theo nhánh rồi Từ số');
  const kh = structuredClone(p.variants.attrs[2].kh); kh.rows.find((r) => r.how === 'so').amt = 1000; kh.rows.reverse(); /* KX: gửi lộn thứ tự */
  await call('PUT', 'catalog/products/' + p.id, { ...p, variants: { ...p.variants, attrs: p.variants.attrs.map((a, i) => (i === 2 ? { ...a, kh } : a)) } });
  const q = (await call('GET', 'catalog')).products.find((x) => x.id === p.id);
  ok(q.variants.price['Trơn-A-53'] === 53000 && q.variants.price['Trơn-A-52'] === 50000, 'gửi khung mới (1.000/số) kèm giá cũ → máy chủ tính lại A53 = 53.000, giá riêng A52 giữ');
  ok(q.variants.attrs[2].kh.rows.map((r) => r.b + ':' + r.f).join(',') === 'Trơn|A:20,Trơn|A:31,Trơn|B:20', '(KX) API gửi dải lộn thứ tự → máy chủ lưu đã xếp');
  await pg.reload(); await login();
  await pg.fill('#q', NAME); await w(); await pg.press('#q', 'Enter'); await w(1500);
  ok(await pg.locator('[data-testid=kh-row]').count() === 3 && (await pg.inputValue('#kh-a-1')) === '1.000' && (await pg.inputValue('#kh-b-1')) === 'Trơn|A', 'tải lại trang: Khung & giá còn 3 dải đã xếp (dòng 2 = Trơn A 31, đơn giá mới)');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} finally {
  await br.close();
}
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
