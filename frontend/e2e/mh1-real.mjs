/* MH-1 danh sách dài 5 dòng + Xem thêm · KK-1 món ở đợt kiểm khác (nhãn gọn) trên MÁY CHỦ THẬT ("đồng ý MH-C1, KK-C1"). Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, NAME = 'NCC dài ' + T;
const sid = (await call('POST', 'purchase/suppliers', { name: NAME, term: 30 })).id;
const L = { pid: 'keo', vid: null, unit: 'lon', qty: 1, price: 10000, dT: '%', dV: 0, upd: false };
const nos = [];
for (let i = 0; i < 7; i++) nos.push((await call('POST', 'purchase/receipts', { uid: `mh1-${T}-${i}`, sid, lines: [{ ...L, qty: i + 1 }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' })).no);
for (let i = 0; i < 6; i++) await call('POST', 'purchase/adjs', { sid, amt: 1000 * (i + 1), d: new Date().toLocaleDateString('sv'), why: 'Điều chỉnh ' + i });
const debt = (await call('GET', 'purchase')).sup.find((x) => x.id === sid);
/* khách 7 hoá đơn */
const cu = await call('POST', 'sales/customers', { name: 'Khách dài ' + T, type: 'than', phone: '0907' + String(T).padStart(6, '0'), limit: 1000000 });
for (let i = 0; i < 7; i++) await call('POST', 'sales/invoices', { uid: `mh1c-${T}-${i}`, cid: cu.id, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { cash: 24000 }, discount: { type: 'vnd', val: 0 } });
/* 2 đợt kiểm trùng keo */
const st = await call('GET', 'auth/staff'), lan = st.find((u) => u.name === 'Lan').id, chu = st.find((u) => u.name === 'Chủ').id;
const A = (await call('POST', 'stock/audits', { sc: { picks: [['keo', ''], ['ong', '']] }, who: [lan] })).no, B = (await call('POST', 'stock/audits', { sc: { picks: [['keo', '']] }, who: [chu] })).no;

const br = await chromium.launch(), errs = [];
const mk = async (W, H) => { const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(); pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept()); return pg; };
const login = async (pg, who, hash) => {
  await pg.goto(BASE + hash); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await pg.keyboard.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); }
};
const pg = await mk(1440, 900), w = (t = 500) => pg.waitForTimeout(t), kb = pg.keyboard, modal = () => pg.locator('[data-modal]').last();
try {
  /* MH-1 NCC */
  await login(pg, 'Chủ', '#/mua-hang');
  await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(800);
  await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w();
  await pg.fill('#sup-q', NAME); await w(); await pg.click(`[data-sid="${sid}"]`); await w(600);
  const rows = () => pg.locator('[data-testid=sup-owe] tbody tr').count();
  ok(await rows() === 5 && /▾ Xem thêm 2 dòng/.test(await pg.locator('[data-more=owe]').innerText()) && /Phiếu còn nợ · 7/.test(await pg.locator('main').innerText()), 'MH-1 NCC: Phiếu còn nợ · 7, hiện 5 dòng + "Xem thêm 2 dòng"');
  ok(new RegExp(nos[0]).test(await pg.locator('[data-testid=sup-owe] tbody tr').first().innerText()), `MH-1: phiếu cũ nhất (${nos[0]}) lên trước`);
  await pg.locator('[data-testid=owe-ck]').first().check(); await w(200);
  await pg.click('[data-more=owe]'); await w(300);
  ok(await rows() === 7 && /▴ Thu gọn/.test(await pg.locator('[data-more=owe]').innerText()) && await pg.locator('[data-testid=owe-ck]').first().isChecked(), 'MH-1: Xem thêm mở đủ 7 dòng tại chỗ, ô đã tick vẫn giữ');
  await pg.locator('[data-testid=owe-ck]').last().check(); await pg.click('[data-more=owe]'); await w(300);
  ok(await rows() === 5 && /Trả 2 phiếu đã chọn/.test(await pg.getByTestId('owe-pay').innerText()), 'MH-1: Thu gọn → 5 dòng, phiếu tick ở dòng ẩn vẫn tính ("Trả 2 phiếu đã chọn")');
  ok((await pg.locator('[data-testid=sup-adjs] > div').count()) === 5 && /Xem thêm 1 dòng/.test(await pg.locator('[data-more=adj]').innerText()), 'MH-1: Điều chỉnh nợ · 6 → 5 dòng + Xem thêm 1');
  ok(!!debt, 'máy chủ có NCC');
  /* MH-1 thẻ khách */
  await pg.evaluate(() => { location.hash = '#/'; }); await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(600);
  await pg.locator('#c-name').click(); await w(); await pg.getByLabel('Tìm khách').fill('Khách dài ' + T); await w(500);
  await modal().getByRole('button', { name: new RegExp('Khách dài ' + T) }).first().click(); await w();
  if (await pg.locator('[data-modal]').count()) { const x = modal().getByRole('button', { name: 'XÁC NHẬN' }); if (await x.count()) { await x.click(); await w(); } }
  await pg.locator('#c-name').click(); await w(600);
  ok((await pg.locator('[data-testid=cc-bills] > button:not([data-more])').count()) === 5 && /HOÁ ĐƠN GẦN NHẤT · 7/.test(await modal().innerText()), 'MH-1 thẻ khách: "Hoá đơn gần nhất · 7", hiện 5');
  await pg.click('[data-more=ccb]'); await w(300);
  ok((await pg.locator('[data-testid=cc-bills] > button:not([data-more])').count()) === 7, 'MH-1 thẻ khách: Xem thêm → 7 hoá đơn');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
} catch (e) { ok(false, 'MH-1 lỗi: ' + e.message); }
/* KK-1 */
const ph = await mk(390, 844);
try {
  await login(ph, 'Lan', '#/kho');
  await ph.locator(`[data-testid=kk-my] [data-no="${A}"] button`).first().click(); await ph.waitForTimeout(800);
  const t = await ph.evaluate(() => [...document.querySelectorAll('[data-testid=kk-oth]')].map((x) => ({ t: x.textContent, ti: x.title, row: x.closest('[data-id]')?.dataset.id })));
  ok(t.length === 1 && t[0].t.startsWith('↔ ') && t[0].t.includes(B) && /keo/.test(t[0].row ?? '') && t[0].ti.includes(`Đang ở đợt ${B} (đang đếm) · người đếm: Chủ`), /* chạy chung: bộ khác có thể để lại đợt trùng keo */ `KK-1 (Lan, màn đếm 390): nhãn gọn trên dòng Keo · ${t[0]?.ti}`);
  await ph.locator('[data-testid=kk-oth]').first().click(); await ph.waitForTimeout(300);
  ok(/người đếm: Chủ/.test((await ph.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ')), 'KK-1: chạm nhãn → báo đợt nào, ai đếm');
  await call('POST', `stock/audits/${A}/count`, { pid: 'keo', q: 5 }); await call('POST', `stock/audits/${A}/done`); /* đếm 1 món + Xong đếm (giao diện đã kiểm ở kho-real) */
  /* Chủ duyệt */
  await pg.evaluate(() => { location.hash = '#/kho'; }); await w(1200);
  await pg.click('[data-tab=kk]'); await w(600); /* KHO-2 (12-02): Kho mở mặc định Tổng quan */
  await pg.locator(`[data-testid=kk-list] [data-no="${A}"] button`, { hasText: 'Mở' }).click(); await w(1200);
  const s = await pg.getByTestId('kk-other').innerText();
  ok(/^↔ 1 món đang ở đợt khác chưa duyệt \(.*\) · vẫn duyệt được\.$/.test(s) && s.includes(B) && (await pg.locator('[data-testid=kk-diff] [data-testid=kk-oth], table [data-testid=kk-oth]').count()) === 1, 'KK-1 (Chủ, màn duyệt): một câu tóm tắt + nhãn trên dòng · ' + s);
} catch (e) { ok(false, 'KK-1 lỗi: ' + e.message); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
for (const n of [A, B]) { try { await call('POST', `stock/audits/${n}/act`, { a: 'huy' }); } catch { /* bỏ qua */ } }
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
