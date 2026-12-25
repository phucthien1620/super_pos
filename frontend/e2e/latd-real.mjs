/* Lát D với máy chủ THẬT (DUYỆT WIREFRAME Đối tác · SĐT & điều chỉnh nợ · Lát D; "đồng ý T-1…T-8"): 3 SĐT NCC / khách lưu máy chủ, tìm theo tên người,
   phiếu điều chỉnh nợ NCC + khách (Chủ ghi ngay; Người nhà cần PIN Chủ, máy chủ kiểm; nhân viên bị chặn), sổ nợ + Sổ chứng từ có phiếu DC,
   NCC mới ngay trong phiếu nhập kèm nợ đầu kỳ. NCC, khách là ví dụ. Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const { call } = await asUser('Chủ');
const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC Lát D thử', phone: '0280000777', term: 30 })).id;
const L = { pid: 'keo', vid: null, unit: 'thùng', qty: 1, price: 480000, dT: '%', dV: 0, upd: false };
await call('POST', 'purchase/receipts', { uid: 'ld1' + Date.now(), sid, lines: [L], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt', invD: iso(-5) });

const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t), modal = () => pg.locator('[data-modal]').last();
const txt = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
let first = true;
const login = async (n) => {
  if (first) { first = false; await pg.goto(BASE + '#/'); } else { await pg.evaluate(() => { location.hash = '#/'; }); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } await pg.locator('body').click({ position: { x: 2, y: 890 } }); await kb.press('Alt+u'); await w(600); }
  await pg.waitForSelector('[data-testid=login]');
  await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
};
const ncc = async () => { await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(600); await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w(); await pg.fill('#sup-q', 'lat d thu'); await w(); await pg.click(`[data-sid="${sid}"]`); await w(); };
await login('Chủ');
await ncc();
/* D-1 · T-8 */
await pg.click('[data-nt=hs]'); await w(); if (await pg.getByTestId('sup-ed').count()) { await pg.getByTestId('sup-ed').click(); await w(300); } /* hồ sơ chỉ xem · bấm Sửa */
await pg.fill('#nf-lb1', 'Kế toán'); await pg.fill('#nf-nm1', 'Chị Mai'); await pg.fill('#nf-n1', '0909 777 001'); await kb.press('Enter'); await w(600);
const s1 = (await call('GET', 'purchase')).sup.find((x) => x.id === sid);
ok(s1.phones.length === 2 && s1.phones[1].nm === 'Chị Mai' && s1.phone === '0280000777', 'Hồ sơ NCC: số 2 + tên người lưu máy chủ, số chính giữ nguyên');
await pg.fill('#sup-q', 'chi mai'); await w();
ok(/khớp: Kế toán · Chị Mai/.test(await txt(`[data-sid="${sid}"]`)), 'tìm NCC theo tên người giữ số (dữ liệu máy chủ)');
await pg.fill('#sup-q', 'lat d thu'); await w(); await pg.click(`[data-sid="${sid}"]`); await w();
/* D-2 Chủ */
await pg.click('[data-nt=no]'); await w();
await pg.getByTestId('sup-more').click(); await w(200); await pg.getByTestId('sup-adj').click(); await w();
await pg.fill('#adj-v', '400000'); await pg.fill('#adj-d', iso(-20)); await w();
await pg.getByTestId('adj-ok').click(); await w(800); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/latd-adj.png' });
const l1 = await call('GET', `purchase/suppliers/${sid}/ledger`);
ok(l1.end === 400000 && l1.rows.some((x) => x.k === 'dc' && x.d === iso(-20) && x.dec === 80000), `Chủ: Đặt nợ thành 400.000, lùi 20 ngày không hỏi PIN → máy chủ ghi phiếu DC giảm 80.000 đúng ngày (nợ ${l1.end}, ${JSON.stringify(l1.rows.filter((x) => x.k === 'dc'))})`);
ok(/Điều chỉnh nợ/.test(await txt('[data-testid=sup-adjs]')) || (await pg.getByTestId('sup-adjs').count()) === 1, 'Công nợ: mục Điều chỉnh nợ');
/* Người nhà */
await login('Cô Hoa');
await ncc(); await pg.click('[data-nt=no]'); await w();
await pg.getByTestId('sup-more').click(); await w(200); await pg.getByTestId('sup-adj').click(); await w();
await modal().locator('[data-am=delta]').click(); await modal().locator('[data-am="1"]').click(); await pg.fill('#adj-v', '50000'); await w();
await pg.getByTestId('adj-ok').click(); await w(500);
if (await modal().getByRole('radio', { name: 'Chủ' }).count()) await modal().getByRole('radio', { name: 'Chủ' }).click();
await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(600);
ok(/đã duyệt/.test(await txt('[data-testid=adj-pin]')), 'Người nhà: nhập PIN Chủ → đã duyệt');
await pg.getByTestId('adj-ok').click(); await w(800);
ok((await call('GET', `purchase/suppliers/${sid}/ledger`)).end === 450000, 'máy chủ nhận phiếu DC của Người nhà có mã duyệt Chủ');
const { call: hoa } = await asUser('Cô Hoa');
ok(await hoa('POST', 'purchase/adjs', { sid, amt: -1000, why: 'x' }).then(() => false, (e) => /403/.test(String(e))), 'máy chủ chặn Người nhà điều chỉnh không có mã Chủ');
const { call: lan } = await asUser('Lan');
ok(await lan('POST', 'purchase/adjs', { sid, amt: -1000, why: 'x', d: iso(0) }).then(() => false, (e) => /403/.test(String(e))), 'máy chủ chặn nhân viên ngoài');
/* T-7 NCC mới trong phiếu nhập */
await login('Chủ');
await ncc();
await pg.click('[data-testid=sup-sum] button:has-text("Nhập hàng")'); await w(600);
if (await pg.getByRole('button', { name: 'LẬP MỚI' }).count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(500); }
if (await pg.getByTestId('pn-sup-on').count()) { await pg.getByTestId('pn-sup-on').getByRole('button', { name: 'Đổi' }).click(); await w(); }
await pg.fill('#pn-sup', 'NCC Lát D mới'); await w(); await kb.press('Alt+n'); await w(400);
await pg.fill('#ns-nm0', 'Anh Hai'); await pg.fill('#ns-n0', '0911 777 333'); await pg.fill('#ns-d0', '700000'); await pg.locator('#ns-n0').focus(); await kb.press('Enter'); await w(900);
const nw = (await call('GET', 'purchase')).sup.find((x) => x.name === 'NCC Lát D mới');
ok(!!nw && nw.phones[0].nm === 'Anh Hai' && /NCC Lát D mới/.test(await txt('[data-testid=pn-sup-on]')), 'NCC mới ngay trong phiếu nhập: lưu máy chủ, chọn luôn cho phiếu');
ok(!!nw && (await call('GET', `purchase/suppliers/${nw.id}/ledger`)).end === 700000, 'nợ đầu kỳ 700.000 = phiếu điều chỉnh không ngày');
await kb.press('Escape'); await w(); if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
for (const d of await call('GET', 'drafts')) await call('DELETE', 'drafts/' + d.id); /* dọn phiếu nhập nháp: bộ chạy sau không gặp hộp chọn nháp */
/* Khách */
const c = await call('POST', 'sales/customers', { name: 'Khách Lát D thử', type: 'than', phone: '0903000999', limit: 1000000 });
await call('PUT', 'sales/customers/' + c.id, { ...c, phones: [{ n: c.phone || '0903000999', lb: 'Chính' }, { n: '0912 777 588', lb: 'Kế toán', nm: 'Cô Út' }] });
await pg.evaluate(() => { location.hash = '#/'; }); await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(600);
await pg.locator('#c-name').click(); await w();
await pg.getByLabel('Tìm khách').fill('co ut'); await w(400);
ok(/khớp: Kế toán · Cô Út/.test(await modal().textContent()), 'POS: tìm khách theo tên người giữ số (máy chủ)');
await modal().getByRole('button', { name: new RegExp(c.name) }).first().click(); await w();
if (await pg.locator('[data-modal]').count()) { await modal().getByRole('button', { name: 'XÁC NHẬN' }).click(); await w(); }
await pg.locator('#c-name').click(); await w();
const before = (await call('GET', 'sales/customers')).find((x) => x.id === c.id).debt;
await kb.press('Alt+e'); await w();
await modal().locator('[data-am=delta]').click(); await modal().locator('[data-am="1"]').click(); await pg.fill('#adj-v', '120000'); await pg.selectOption('#adj-w', 'Nợ đầu kỳ'); await w();
await pg.getByTestId('adj-ok').click(); await w(800);
const after = (await call('GET', 'sales/customers')).find((x) => x.id === c.id);
ok(after.debt === before + 120000 && after.adjs[0].why === 'Nợ đầu kỳ' && /DCK/.test(await txt('[data-testid=cc-adjs]')), 'khách: phiếu DCK tăng nợ 120.000 (nợ đầu kỳ) lưu máy chủ, thẻ khách hiện phiếu');
await kb.press('Escape'); await w();
/* Sổ chứng từ */
const b = await call('GET', 'books?types=dc');
ok(b.rows.length >= 4 && b.rows.some((x) => /DCK/.test(x.no)) && b.rows.some((x) => x.no.startsWith('DC0')), 'Sổ chứng từ (máy chủ): loại Điều chỉnh nợ có phiếu NCC + khách');
ok((await lan('GET', 'books?types=dc')).rows.length === 0, 'nhân viên ngoài không nhận phiếu điều chỉnh');
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
