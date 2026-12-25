/* Người dùng 2026-11-20 trên MÁY CHỦ THẬT: hàng gõ tay có tên gõ trong giỏ → Lưu báo giá / đơn đặt mất tên (hiện "Hàng gõ tay"; nạp lại giỏ cũng "Hàng gõ tay").
   Giỏ (gõ tay "tên" × 2 cuộn) → hộp lập báo giá có tên → máy chủ lưu tên (note) → Sửa trong giỏ: dòng còn tên → báo giá → đơn đặt → Giao hàng lập bill → HĐ giữ tên.
   Hàng / khách là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), T = Date.now() % 100000, NM = `Băng keo điện Nano ${T}`, KH = `Anh Gõ ${T}`;
await call('POST', 'sales/customers', { name: KH, phone: '0912' + String(T).padStart(6, '0') });
const docs = async () => (await call('GET', 'docs')).filter((d) => d.lines.some((l) => l.note === NM));
const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t), errs = [];
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
const line = () => pg.locator('[data-testid=line]').filter({ hasText: NM });
try {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
  await pg.locator('#q').focus(); await kb.press('F4'); await w(); await pg.getByLabel('Tìm khách').fill(KH); await w(700); await pg.click(`text=${KH}`); await w(500); await esc();
  await pg.locator('#q').focus(); await kb.press('Alt+X'); await pg.waitForSelector('[data-testid=go]'); await w();
  await pg.fill('#go-nm', NM); await pg.fill('#go-u', 'cuộn'); await pg.fill('#go-pr', '35000'); await pg.fill('#go-q', '2'); await pg.press('#go-q', 'Enter'); await w(600); await esc();
  ok(await line().count() === 1, 'giỏ: dòng gõ tay mang tên gõ');
  /* 1 · Lưu báo giá từ giỏ */
  await (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(); await w(600);
  await pg.getByTestId('qe-lines').locator('summary').click(); await w(300); /* "Xem n dòng" */
  ok((await pg.getByTestId('qe-lines').innerText()).includes(NM), 'hộp lập báo giá: dòng hiện tên gõ (không phải "Hàng gõ tay")');
  await pg.click('#qe-s-none'); await pg.click('#qe-save'); await w(1200);
  const q = (await docs()).find((d) => d.kind === 'quote');
  ok(q && q.lines[0].note === NM && q.lines[0].unit === 'cuộn' && q.lines[0].qty === 2 && q.lines[0].price === 35000, `máy chủ: báo giá ${q?.no} lưu tên gõ, 2 cuộn × 35.000`);
  await esc();
  /* 2 · Sửa trong giỏ: nạp lại giỏ còn tên */
  await pg.evaluate((no) => { location.hash = '#/?edit=' + no; }, q.no); await w(1500); await esc();
  ok(await line().count() === 1, `${q.no} → Sửa trong giỏ: dòng còn tên gõ`);
  /* 3 · báo giá → đơn đặt → Giao hàng lập bill ngay → HĐ */
  await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[aria-label="Danh sách phiếu"]'); await w(800);
  await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: q.no }).click(); await w(500);
  ok((await pg.getByTestId('detail').innerText()).includes(NM), 'trang Báo giá: chi tiết phiếu có tên gõ');
  await pg.click('#q-order'); await w(600); await pg.click('#qe-s-none'); await pg.click('#qe-save'); await w(1500);
  const o = (await docs()).find((d) => d.kind === 'order');
  ok(o && o.lines[0].note === NM, `máy chủ: đơn đặt ${o?.no} giữ tên gõ`);
  await esc();
  await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: o.no }).click().catch(() => {}); await w(500);
  await pg.click('#o-ship'); await w(); await pg.click('#b-now'); await w(1200);
  ok(await line().count() === 1, `${o.no} Giao hàng → bill: dòng có tên gõ`);
  await pg.waitForFunction(() => !document.querySelector('[data-modal]'), null, { timeout: 5000 }).catch(() => {});
  await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]', { timeout: 15000 }); await w(800);
  const inv = (await call('GET', 'sales/invoices')).invoices.find((x) => x.lines.some((l) => l.note === NM));
  ok(!!inv, `HĐ ${inv?.no}: dòng gõ tay giữ tên gõ`);
} catch (e) { ok(false, 'lỗi ' + e.message.split('\n')[0]); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/goq-err.png' }).catch(() => {}); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
