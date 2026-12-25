/* Hồ sơ hàng v4 · đợt 1 trên máy chủ thật ("đồng ý T-1…T-8", 2026-10-24). Chạy qua e2e/real.sh.
   T-1: Chủ gõ hậu tố / tên gọi khác ở tab Thuộc tính → máy chủ lưu; tải lại trang vẫn còn; hồ sơ hiện "Ø21/1.6mm", tìm "phi 21" lọc đúng;
        đổi kiểu Số khi đang dùng → máy chủ chặn. T-2: khai thêm loại theo nhánh rồi lưu → máy chủ có loại mới; hàng 4 thuộc tính mới → máy chủ chặn. */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const defs0 = (await call('GET', 'catalog')).attrDefs;
const D = JSON.parse(JSON.stringify(defs0));
if (!D.some((a) => a.key === 'day')) D.push({ key: 'day', label: 'Độ dày (mm)', values: ['1.6', '1.8', '2.0'] });
await call('PUT', 'catalog/settings/attrDefs', D);
const PID = 'v4ong' + (Date.now() % 100000);
await call('POST', 'catalog/products', { id: PID, code: 'V4-' + (Date.now() % 100000), name: 'Ống thử v4 ' + PID.slice(5), cat: 'dn-ong', base: 0, units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây',
  variants: { attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: ['21', '27'] }, { key: 'day', label: 'Độ dày (mm)', values: ['1.6', '1.8'] }], price: { '21-1.6': 38000, '27-1.8': 52000 }, stock: { '21-1.6': 0, '27-1.8': 0 } } });
const br = await chromium.launch(), pg = await edPg(br, { viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
const login = async () => {
  await pg.goto(BASE + '#/hang-hoa'); await w(2000); /* lần 2 (tải lại): phiên còn thì không hiện màn đăng nhập */
  if (await pg.locator('[data-testid=login]').count()) {
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
  }
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(800);
};
const def = async (k) => (await call('GET', 'catalog')).attrDefs.find((a) => a.key === k);
try {
  await login();
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+2'); await w(500);
  await pg.click('[data-testid=tt-t] tr[data-tt="day"] td:nth-child(2)'); await w();
  await pg.fill('#a-suf', 'mm'); await pg.locator('#a-suf').press('Tab'); await w(2500);
  ok((await def('day')).suf === 'mm', 'gõ hậu tố "mm" ở tab Thuộc tính → máy chủ lưu');
  await pg.click('[data-testid=tt-t] tr[data-tt="phi"] td:nth-child(2)'); await w();
  await pg.fill('#a-syn', 'phi, D'); await pg.locator('#a-syn').press('Tab'); await w(2500);
  ok(JSON.stringify((await def('phi')).syn) === '["phi","D"]', 'tên gọi khác của ký hiệu Ø (phi, D) → máy chủ lưu');
  await pg.click('#a-kind-so'); await w(600);
  ok(/không đổi kiểu/.test(await toast()) && !(await def('phi')).kind, 'Ø đang dùng: không đổi sang kiểu Số');
  let blocked = ''; try { await call('PUT', 'catalog/settings/attrDefs', (await call('GET', 'catalog')).attrDefs.map((a) => (a.key === 'phi' ? { ...a, kind: 'so' } : a))); } catch (e) { blocked = String(e); }
  ok(/400/.test(blocked) && /không đổi kiểu/.test(blocked), 'máy chủ cũng chặn đổi kiểu khi đang dùng (gọi thẳng API)');
  /* tải lại: vẫn còn */
  await pg.reload(); await login();
  await pg.fill('#q', PID.replace('v4ong', 'Ống thử v4 ')); await w(); await pg.press('#q', 'Enter'); await w(1200);
  ok(/Ø21\/1\.6mm/.test(await txt('[data-testid=v-t]')), 'tải lại trang: hồ sơ hiện "Ø21/1.6mm" (hậu tố từ máy chủ)');
  await pg.fill('#v-q', 'phi 21'); await w();
  ok(/^1\/2 loại/.test(await txt('[data-testid=v-n]')), 'tìm "phi 21" ở bảng loại → 1 loại');
  await pg.click('#v-clr'); await w();
  /* khai theo nhánh: Ø27 thêm 2.0 rồi lưu */
  const i27 = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=br-row]')].findIndex((r) => r.textContent.startsWith('Ø27')));
  await pg.fill('#v2-add-' + i27, '2.0'); await pg.press('#v2-add-' + i27, 'Enter'); await w();
  ok(/Có 3 loại/.test(await txt('[data-testid=br-n]')), 'nhánh Ø27 gõ "2.0" → có 3 loại');
  await pg.fill('[data-testid=v-t] tr[data-k="27-2"] [data-col=p]', '61000'); await w();
  await kb.press('Control+Enter'); await w(3000);
  const p = (await call('GET', 'catalog')).products.find((x) => x.id === PID);
  ok(p && p.variants.price['27-2'] === 61000 && p.variants.stock['27-2'] !== undefined && p.variants.stock['21-2'] === undefined, 'lưu → máy chủ có đúng loại Ø27/2 (không sinh Ø21/2)');
  /* tối đa 3 thuộc tính */
  let lim = ''; try {
    await call('POST', 'catalog/products', { id: PID + 'x', code: 'V4X-' + (Date.now() % 100000), name: 'Ống 4 thuộc tính', cat: 'dn-ong', base: 0, units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây',
      variants: { attrs: [{ key: 'phi', label: 'Ø', values: ['21'] }, { key: 'day', label: 'D', values: ['1.6'] }, { key: 'cl', label: 'C', values: ['Inox'] }, { key: 'mau', label: 'M', values: ['Đỏ'] }], price: { '21-1.6-Inox-Đỏ': 1000 }, stock: {} } });
  } catch (e) { lim = String(e); }
  ok(/400/.test(lim) && /Tối đa 3 thuộc tính/.test(lim), 'hàng mới 4 thuộc tính → máy chủ chặn "Tối đa 3 thuộc tính"');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} finally {
  await call('PUT', 'catalog/settings/attrDefs', (await call('GET', 'catalog')).attrDefs.map((a) => { const b = { ...a }; if (a.key === 'day') delete b.suf; if (a.key === 'phi') delete b.syn; return b; }));
  await br.close();
}
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
