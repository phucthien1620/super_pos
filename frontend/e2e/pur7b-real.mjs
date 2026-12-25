/* Bước 7b · mua hàng lưu MÁY CHỦ THẬT (người dùng "đồng ý M1–M6", 2026-10-12): NCC mới gõ ở hộp Nhập hàng; phiếu nhập cộng tồn + vốn do máy chủ tính (khớp số hộp hiện);
   còn sau tải lại trang; trả nợ NCC; trả hàng NCC trừ nợ + trừ kho; nhân viên gửi SL → Chủ nhập giá; nhân viên không nhận giá nhập / tài khoản NCC; giá nhập gần nhất ở Hàng hoá. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const pg = await edPg(br, { viewport: { width: 1440, height: 900 } });
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t);
const login = async (n) => { await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(500); };
const reload = async () => { await pg.reload(); await w(1500); if (await pg.locator('[data-testid=login]').count()) await login('Chủ'); await w(500); };
const num = (t) => +t.replace(/\D/g, '');
const { call } = await asUser('Chủ'), lan = (await asUser('Lan')).call;
const keo = async () => (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
const pur = () => call('GET', 'purchase');
const debt = async (sid) => { const s = await pur(); return (s.open[sid] ?? 0) - (s.credit[sid] ?? 0) + s.rc.filter((r) => r.sid === sid && r.st === 'Đã nhập').reduce((a, r) => a + r.payable - r.paid, 0); };
const done = async () => { const later = pg.getByRole('button', { name: 'Đóng (để sau)' }); await (await later.count() ? later : pg.getByRole('button', { name: 'XONG' })).click(); await w(); };

const k0 = await keo();
await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await login('Chủ');
await pg.waitForSelector('[role=tab]');

/* 1 · hộp Nhập hàng (phím N): NCC mới gõ tên, 2 thùng keo × 480.000, trả ngay 100.000 */
await kb.press('n'); await pg.waitForSelector('#pn-sup');
await kb.type('NCC Bảy B'); await kb.press('Enter'); await pg.waitForSelector('#ns-name'); await w(); await kb.press('Enter'); /* Lát D · T-7: popup NCC mới, Enter lưu */ await pg.waitForSelector('[data-testid=pn-sup-on]');
await kb.type('2*KEO-100'); await w(); await kb.press('Enter'); await w();
await pg.fill('#pn-p-0', '480000'); await kb.press('Tab'); await w();
await pg.fill('#pn-pay', '100000'); await kb.press('Tab'); await w();
const shown = (await pg.getByTestId('pn-cost-eq-0').innerText()).match(/[\d.,]+/)[0].replace(/\./g, '').replace(',', '.'), /* vốn hiện theo thùng (đơn vị nhập), dòng = …/lon so với máy chủ */ payable = num(await pg.getByTestId('pn-payable').innerText());
ok(/→ \d[\d.]*\/thùng/.test(await pg.getByTestId('pn-cost-0').innerText()), 'vốn cũ → mới hiện theo thùng (đơn vị nhập đang chọn), dòng dưới quy ra lon');
await pg.getByTestId('pn-ok').click(); await pg.waitForSelector('[data-testid=pn-done], [data-testid=pn-err]');
if (await pg.getByTestId('pn-err').count()) console.log('pn-err', await pg.getByTestId('pn-err').innerText());
const s1 = await pur(), sup = s1.sup.find((x) => x.name === 'NCC Bảy B'), pn = s1.rc[0], k1 = await keo();
ok(!!sup && pn.sid === sup.id && /^PN\d{6}$/.test(pn.no), `máy chủ: NCC mới ${sup?.id}, phiếu ${pn.no}`);
ok(payable === 960000 && pn.payable === 960000 && pn.paid === 100000, `phải trả 960.000, đã trả 100.000 (hộp hiện ${payable})`);
ok(k1.stock === k0.stock + 48, `tồn keo ${k0.stock} → ${k1.stock} (+2 thùng × 24)`);
ok(Math.abs(k1.costFix - +shown) < 0.01, `vốn máy chủ tính (BQ) ${k1.costFix} = số hộp hiện ${shown}/lon`);
await done();

/* 2 · tải lại trang: phiếu nhập + công nợ NCC đọc từ máy chủ */
await reload();
ok((await pg.getByTestId('pur-detail').innerText()).includes(pn.no), 'tải lại trang: tab Phiếu nhập còn ' + pn.no);
await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w(); /* Lát C: Công nợ NCC → Nhà cung cấp */
await pg.getByRole('button', { name: /NCC Bảy B/ }).first().click(); await w();
ok(num(await pg.getByTestId('sup-debt').innerText()) === 860000, 'Công nợ NCC Bảy B: 860.000');

/* 3 · trả nợ NCC 100.000 */
await pg.click('[data-testid=sup-sum] button:has-text("Trả nợ")'); await pg.waitForSelector('#pay-a'); /* Lát C: nút Trả nợ ở thẻ NCC */
await pg.fill('#pay-a', '100000'); await kb.press('Tab'); await w();
await pg.getByTestId('pay-ok').click(); await w(800);
while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
ok(await debt(sup.id) === 760000 && (await pur()).pc.some((v) => v.sid === sup.id && v.amt === 100000 && v.why === 'Trả nợ NCC'), 'trả nợ 100.000: phiếu chi, nợ còn 760.000');

/* 4 · trả hàng NCC 1 thùng (giá nhập thực) trừ nợ + trừ kho */
await pg.getByRole('tab', { name: /Phiếu nhập/ }).first().click(); await w();
await pg.getByRole('button', { name: new RegExp(pn.no) }).first().click(); await w();
await pg.getByTestId('pn-more').click(); await pg.waitForTimeout(250); await pg.getByTestId('pn-ret').click(); await w();
await pg.fill('#rf-n-0', '1'); await kb.press('Tab'); await w(); /* MH-15: menu phiếu nhập mở hộp Trả NCC chung (điền sẵn món, SL 0) → Trả ngay, trừ nợ */
await pg.click('#rf-now'); await w(1200);
const s4 = await pur();
ok(s4.tn[0]?.val === 480000 && await debt(sup.id) === 280000 && (await keo()).stock === k1.stock - 24, `phiếu trả ${s4.tn[0]?.no}: 480.000 trừ nợ (còn 280.000), tồn −24`);

/* 5 · nhân viên ngoài gửi SL (Chờ nhập giá, chưa cộng kho), không nhận giá nhập / tài khoản NCC */
const sub = await lan('POST', 'purchase/receipts', { uid: 'e2e-lan-1', sid: sup.id, lines: [{ pid: 'keo', vid: null, unit: 'thùng', qty: 1, price: 999 }] });
const sl = await lan('GET', 'purchase');
ok(sub.pur.rc[0].st === 'Chờ nhập giá' && (await keo()).stock === k1.stock - 24, 'nhân viên gửi ' + sub.no + ': chờ nhập giá, kho chưa cộng');
ok(sl.sup.every((x) => !x.bank) && !Object.keys(sl.lastBuy).length && !sl.pc.length && sl.rc.every((r) => r.st === 'Chờ nhập giá'), 'nhân viên: không tài khoản NCC, giá nhập, phiếu chi');

/* 6 · Chủ nhập giá + xác nhận phiếu chờ */
await reload();
await pg.getByRole('radio', { name: 'Chờ nhập giá' }).click(); await w();
await pg.getByRole('button', { name: new RegExp(sub.no) }).first().click(); await w();
await pg.getByRole('button', { name: /NHẬP GIÁ & XÁC NHẬN/ }).click(); await pg.waitForSelector('[data-testid=pn-ok]');
ok(await pg.locator('#pn-p-0').inputValue() !== '0', 'giá điền sẵn theo lần nhập trước của NCC: ' + await pg.locator('#pn-p-0').inputValue());
await pg.getByTestId('pn-ok').click(); await pg.waitForSelector('[data-testid=pn-done]');
const r6 = (await pur()).rc.find((r) => r.no === sub.no);
ok(r6.st === 'Đã nhập' && (await keo()).stock === k1.stock, `${sub.no} đã nhập kho, tồn +24`);
await done();

/* 7 · M6: Hàng hoá hiện lần nhập gần nhất từ phiếu nhập thật */
await pg.goto(BASE + '#/hang-hoa'); await w(800);
await pg.locator('#sp-t tr[data-id="keo"]').hover(); await pg.click('[aria-label="Mở hồ sơ Keo dán ống"]'); await pg.waitForSelector('[data-testid=ed]'); await w(300);
ok(/Lần nhập gần nhất: \d\d\/\d\d · NCC Bảy B · /.test(await pg.getByTestId('ed').innerText()), 'Hàng hoá: lần nhập gần nhất · NCC Bảy B · giá');

ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
