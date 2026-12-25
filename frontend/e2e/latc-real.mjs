/* Lát C với máy chủ THẬT (DUYỆT WIREFRAME Mua hàng · Sổ chứng từ · Lát C): nợ NCC theo ngày HĐ (sổ máy chủ), C-2 Người nhà lùi ngày cần PIN Chủ (máy chủ kiểm),
   hồ sơ NCC lưu máy chủ, Sổ chứng từ (máy chủ gộp / lọc / quyền) + Xuất Excel. NCC, hàng là ví dụ. Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dmS = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
const { call } = await asUser('Chủ');
const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC Lát C thử', phone: '0280000999', term: 30 })).id;
const L = { pid: 'keo', vid: null, unit: 'thùng', qty: 1, price: 480000, dT: '%', dV: 0, upd: false };
const D = (uid, o) => ({ uid, sid, lines: [L], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt', ...o });
const p1 = (await call('POST', 'purchase/receipts', D('lc1', { invD: iso(-20), inv: 'HD-A1' }))).no;
const p2 = (await call('POST', 'purchase/receipts', D('lc2', { invD: iso(-5), inv: 'HD-A2' }))).no;
const led = await call('GET', `purchase/suppliers/${sid}/ledger`);
ok(led.rows.map((x) => x.ref).join() === `${p1},${p2}` && led.end === 960000, 'máy chủ: sổ xếp theo ngày HĐ, cuối sổ 960.000');

const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t), modal = () => pg.locator('[data-modal]').last();
const txt = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
let first = true;
const login = async (n) => {
  if (first) { first = false; await pg.goto(BASE + '#/'); } else { await pg.evaluate(() => { location.hash = '#/'; }); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } await pg.locator('body').click({ position: { x: 2, y: 890 } }); await kb.press('Alt+u'); await w(600); } /* Alt+U đổi người dùng */
  await pg.waitForSelector('[data-testid=login]');
  await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
};
const ncc = async () => { await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(600); await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w(); await pg.fill('#sup-q', 'lat c'); await w(); await pg.click(`[data-sid="${sid}"]`); await w(); };
await login('Chủ');
await ncc();
await pg.click('[data-nt=so]'); await w(600);
ok((await pg.locator('[data-testid=led] tbody tr[data-ref]').evaluateAll((r) => r.map((x) => x.dataset.ref).join())) === `${p1},${p2}` && /960\.000/.test(await txt('[data-testid=led-end]')), 'Sổ nợ (máy chủ): theo ngày HĐ, Nợ cuối kỳ');
await pg.click('[data-lk=c]'); await w(); await pg.fill('#lk-f', iso(-10)); await w(600);
ok(/480\.000/.test(await txt('[data-testid=led-head]')) && (await pg.locator('[data-testid=led] tbody tr[data-ref]').count()) === 1, 'kỳ từ (lịch), đến trống = hôm nay: nợ đầu kỳ 480.000, 1 phiếu trong kỳ');
await pg.click('[data-nt=hs]'); await w();
if (await pg.getByTestId('sup-ed').count()) { await pg.getByTestId('sup-ed').click(); await w(); } /* hồ sơ chỉ xem · bấm Sửa */
await pg.fill('#nf-mst', '0309999999'); await kb.press('Enter'); await w(600);
ok((await call('GET', 'purchase')).sup.find((x) => x.id === sid).mst === '0309999999', 'hồ sơ NCC sửa tại ô → lưu máy chủ');
/* phiếu nhập: Nợ cũ theo sổ máy chủ */
await pg.click('[data-testid=sup-sum] button:has-text("Nhập hàng")'); await w(600);
if (await pg.getByRole('button', { name: 'LẬP MỚI' }).count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(500); } /* còn nháp phiếu nhập của bộ trước */
if (await pg.locator('#pn-sup').count()) { await pg.fill('#pn-sup', 'lat c thu'); await w(); await kb.press('Enter'); await w(); }
await pg.fill('#pn-invd', iso(-10)); await w(800);
ok((await txt('[data-testid=pn-old]')) === '480.000' && (await pg.getByTestId('pn-late').count()) === 1, 'Nợ cũ = nợ trước ngày HĐ (sổ máy chủ), báo có chứng từ sau ngày HĐ');
await kb.press('Escape'); await w(); if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }

/* Người nhà: trả nợ lùi 9 ngày → cần PIN Chủ (máy chủ chỉ nhận mã do Chủ ký) */
await login('Cô Hoa');
await ncc();
await pg.click('[data-testid=sup-sum] button:has-text("Trả nợ")'); await w(400);
await pg.fill('#pay-d', iso(-9)); await w();
ok((await pg.getByTestId('pay-dpin').count()) === 1, 'Người nhà lùi ngày phiếu 9 ngày → cần PIN Chủ');
await pg.locator('#pay-a').fill('100.000'); await w();
await pg.click('[data-testid=pay-dpin] button'); await w(400);
if (await modal().getByRole('radio', { name: 'Chủ' }).count()) await modal().getByRole('radio', { name: 'Chủ' }).click();
await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(600);
ok(/đã duyệt/.test(await txt('[data-testid=pay-dpin]')), 'nhập PIN Chủ → đã duyệt');
await pg.click('[data-testid=pay-ok]'); await w(800);
if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
const l2 = await call('GET', `purchase/suppliers/${sid}/ledger`);
ok(l2.rows.some((x) => x.k === 'tt' && x.d === iso(-9) && x.dec === 100000) && l2.end === 860000, 'máy chủ ghi phiếu chi đúng ngày trên phiếu (lùi 9 ngày, có mã duyệt Chủ)');
const { call: hoa } = await asUser('Cô Hoa');
ok(await hoa('POST', 'purchase/pays', { sid, amt: 1000, m: 'Tiền mặt', d: iso(-9) }).then(() => false, (e) => /403/.test(String(e))), 'máy chủ chặn Người nhà lùi > 7 ngày khi không có mã duyệt');

/* B8 Sổ chứng từ (máy chủ) */
await pg.evaluate(() => { location.hash = '#/so-chung-tu'; }); await w(800);
await pg.fill('#sc-q', 'ncc lat c thu'); await w(800);
ok((await pg.locator('[data-testid=sc-table] tbody tr[data-ty=pn]').count()) === 2 && (await pg.locator('[data-testid=sc-table] tbody tr[data-ty=tc]').count()) >= 1, 'Sổ chứng từ (máy chủ): tìm không dấu → 2 phiếu nhập + phiếu chi của NCC');
ok(new RegExp(dmS(-20)).test(await txt(`[data-testid=sc-table] tbody tr[data-no="${p1}"]`)), 'phiếu nhập ghi ngày HĐ NCC trong ghi chú');
const dl = pg.waitForEvent('download', { timeout: 10000 }).catch(() => null);
await pg.click('#sc-xls'); const f = await dl;
ok(!!f && /so-chung-tu\.xlsx/.test(f.suggestedFilename()), 'Xuất Excel theo bộ lọc (máy chủ tạo file)');
await pg.locator(`[data-testid=sc-table] tbody tr[data-no="${p2}"]`).click(); await w(400);
await kb.press('Alt+p'); await w(800);
ok(/PHIẾU NHẬP/.test(await modal().textContent()) && /NỢ SAU HĐ/.test(await modal().textContent()), 'In lại phiếu nhập: có khối Nợ cũ · Nợ sau HĐ');
await kb.press('Escape'); await w(); await kb.press('Escape'); await w();
await login('Lan');
await pg.evaluate(() => { location.hash = '#/so-chung-tu'; }); await w(800);
ok(!(await pg.locator('[data-testid=sc-table] tbody tr[data-ty=pn], [data-testid=sc-table] tbody tr[data-ty=tc]').count()) && await pg.locator('[data-testid=sc-types] [data-ty=pn]').isDisabled(), 'Nhân viên ngoài: máy chủ không trả phiếu nhập / thu-chi, chip mờ');
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
