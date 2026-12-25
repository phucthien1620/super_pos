/* O-1…O-5 với máy chủ THẬT ("đồng ý O-1…O-6", 2026-10-26). Chạy qua e2e/real.sh.
   Hàng có Khung & giá (tạo qua API): Tìm loại "a 2" khớp đầu số → sửa giá + vốn dải → LƯU chọn "chỉ lưu khung" (máy chủ giữ giá, khung "chưa áp")
   → mở lại thấy thanh nhắc → áp + LƯU: máy chủ đổi giá, điền vốn loại chưa có vốn; nhân viên ngoài không nhận vốn khung; bộ so giá trùng tập dòng bị máy chủ chặn. */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const chu = await asUser('Chủ'), { call } = chu, lan = await asUser('Lan');
const D = (await call('GET', 'catalog')).attrDefs;
for (const a of [{ key: 'loai', label: 'Loại', values: ['Trơn', 'Răng'] }, { key: 'ban', label: 'Bản', values: ['A', 'B'] }, { key: 'soin', label: 'Số (inch)', kind: 'so', unit: 'inch', step: 1, values: [] }])
  if (!D.some((x) => x.key === a.key)) D.push(a);
await call('PUT', 'catalog/settings/attrDefs', D);
const ID = 'o15cr', NAME = 'Dây cuaro O15';
const KH = { rnd: 1000, rows: [{ b: 'Trơn|A', f: 20, t: 30, how: 'soi', amt: 25000 }, { b: 'Trơn|A', f: 31, t: 40, how: 'so', amt: 900 }] };
await call('POST', 'catalog/products', { id: ID, code: 'O15-CR', name: NAME, cat: 'dn-van', units: [{ n: 'sợi', f: 1 }], saleUnit: 'sợi', buyUnit: 'sợi',
  variants: { attrs: [{ key: 'loai', label: 'Loại', values: ['Trơn'] }, { key: 'ban', label: 'Bản', values: ['A'] }, { key: 'soin', label: 'Số (inch)', kind: 'so', values: [], kh: KH }], price: {} } });
const prod = async (c = call) => (await c('GET', 'catalog')).products.find((p) => p.id === ID);
ok(Object.keys((await prod()).variants.price).length === 21, 'tạo hàng qua API: máy chủ sinh 21 loại theo khung');

const br = await chromium.launch(), pg = await edPg(br, { viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
let dlgOk = false; pg.on('dialog', (d) => (dlgOk ? d.accept() : d.dismiss()));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
const open = async () => { await pg.evaluate(() => { location.hash = '#/'; }); await w(); await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(800); await pg.fill('#q', NAME); await w(); await pg.press('#q', 'Enter'); await w(800); };
try {
  await pg.goto(BASE + '#/hang-hoa'); await w(2000);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  await open();
  /* O-1 */
  await pg.fill('#v-q', 'a 2'); await w(300);
  ok((await pg.getByTestId('v-pre').count()) === 1, 'O-1 Tìm loại "a 2": loại số bắt đầu bằng 2 (khớp đầu số, mờ)');
  await pg.fill('#v-q', ''); await w();
  /* O-2: sửa giá + vốn dải, LƯU chọn "chỉ lưu khung" */
  ok(!(await pg.getByTestId('kh-off').count()), 'O-2 mở hồ sơ: khung khớp, không thanh nhắc');
  await pg.fill('#kh-a-0', '27.000'); await pg.fill('#kh-c-0', '15.000'); await w(300);
  ok((await pg.getByTestId('kh-off').count()) === 1, 'O-2 sửa giá / vốn dải: thanh "● … chưa áp"');
  await pg.click('#e-save'); await pg.getByTestId('sure-n').click(); /* HHO-2 B: Chỉ lưu khung */ await w(2500);
  let p = await prod();
  const kh = p.variants.attrs[2].kh;
  ok(kh.pend === true && kh.rows[0].amt === 27000 && kh.rows[0].cv === 15000 && p.variants.price['Trơn-A-25'] === 25000, 'O-2 "chỉ lưu khung": máy chủ lưu khung (giá 27.000, vốn 15.000, chưa áp), giá loại giữ 25.000');
  const kl = (await prod(lan.call)).variants.attrs[2].kh;
  ok(kl.rows[0].amt === 27000 && !('cv' in kl.rows[0]), 'O-2 nhân viên ngoài: thấy khung nhưng không có vốn theo dải');
  await pg.reload(); await w(2500); await open();
  ok(/chưa áp/.test(await pg.getByTestId('kh-off').innerText().catch(() => '')), 'O-2 tải lại: thanh nhắc "đã lưu khung, chưa áp" còn đó');
  await pg.click('#kh-pv'); await w(); await pg.click('#ap-ok'); await w(300);
  dlgOk = true; await pg.click('#e-save'); await w(2500);
  p = await prod();
  ok(!p.variants.attrs[2].kh.pend && p.variants.price['Trơn-A-25'] === 27000 && p.variants.cost?.['Trơn-A-25'] === 15000, 'O-2 áp + LƯU: máy chủ đổi giá 27.000, điền vốn 15.000 (vốn bình quân: loại chưa có vốn)');
  /* O-5: máy chủ chặn trùng tập dòng */
  let msg = '';
  try { await call('PUT', 'catalog/settings/cmpSets', [{ n: 'Bộ O15 A', lines: ['Ống nước PVC', 'Dòng O15'] }, { n: 'Bộ O15 B', lines: ['Dòng O15', 'Ống nước PVC'] }]); } catch (e) { msg = e.message; }
  ok(/→ 400/.test(msg) && /trùng các dòng hàng với bộ Bộ O15 A/.test(msg), 'O-5 máy chủ: hai bộ cùng tập dòng (khác thứ tự) bị chặn');
  /* KV: xuất Danh mục (trang Khung & giá có cột Vốn) → nhập lại nguyên file → vốn dải còn */
  const H = { Authorization: 'Bearer ' + chu.tok }, cv0 = (await prod()).variants.attrs[2].kh.rows.map((r) => r.cv ?? null);
  const xf = await (await chu.rq.post('api/v1/imports/export/dm', { data: { sc: 'sel', ids: [ID] }, headers: H })).body();
  const im = await (await chu.rq.post('api/v1/imports', { multipart: { file: { name: 'dm.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: xf }, kind: 'dm', mode: 'upsert' }, headers: H })).json();
  const cm = im.counts?.upd ? await chu.rq.post(`api/v1/imports/${im.id}/commit`, { data: { all: true }, headers: H }) : null; /* nguyên file: mọi dòng "giữ nguyên" → không có gì để ghi */
  ok(im.counts?.err === 0 && (!cm || cm.ok()) && JSON.stringify((await prod()).variants.attrs[2].kh.rows.map((r) => r.cv ?? null)) === JSON.stringify(cv0) && cv0[0] === 15000,
    'KV xuất Excel → nhập lại: vốn theo dải còn nguyên ' + JSON.stringify([cv0, im.counts]));
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} catch (e) { ok(false, 'lỗi: ' + e.message); }
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
