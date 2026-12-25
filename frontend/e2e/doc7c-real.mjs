/* Bước 7c · báo giá · đơn đặt lưu MÁY CHỦ THẬT (người dùng "đồng ý V1–V7", 2026-10-12): nhân viên lập báo giá từ giỏ (dòng dưới sàn đã duyệt PIN ở giỏ:
   không hỏi lại) → tải lại trang còn phiếu → Chép Zalo = Đã gửi → tạo đơn có cọc từ báo giá → Giao hàng lập bill ngay → HĐ trừ cọc, phiếu cập nhật
   cùng lần lưu → đơn thứ hai huỷ còn cọc: nhân viên cần PIN, cọc thành tiền trả trước; bảng phí khu vực chỉ Chủ sửa. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t);
const login = async (n) => { await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(500); };
const reload = async () => { await pg.reload(); await w(1500); if (await pg.locator('[data-testid=login]').count()) await login('Lan'); await w(400); };
const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } };
const pin = async () => { await pg.waitForSelector('#pin-in'); await pg.getByRole('radio', { name: 'Chủ' }).click().catch(() => {}); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(600); };
const { call } = await asUser('Chủ'), lan = (await asUser('Lan')).call;
const docs = () => call('GET', 'docs'), doc = async (no) => (await docs()).find((d) => d.no === no);
const keo = async () => (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').stock;

await call('POST', 'sales/customers', { id: 'c7c', name: 'Chị Mai 7c', type: 'than', member: false, group: 'Lẻ', phone: '0903 777 703', limit: 0 });
await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await login('Lan');
await pg.waitForSelector('[data-pid]'); await esc();

/* 1 · nhân viên: giỏ có dòng dưới sàn (duyệt PIN ở giỏ) → "Lưu báo giá" → máy chủ nhận đúng mã duyệt của dòng, không hỏi lại */
await kb.press('F4'); await w(); await kb.type('mai 7c'); await w(); await pg.locator('[data-testid=cust-list] button').first().click(); await w();
await pg.locator('[data-pid=keo]').click(); await w();
await pg.locator('[aria-label="Đơn giá"]').first().fill('20000'); await kb.press('Enter'); await w();
await pin();
await pg.locator('[aria-label="Số lượng"]').first().fill('3'); await kb.press('Enter'); await w();
await (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(); await w(300);
await pg.click('#qe-s-none'); await pg.click('#qe-save'); await w(1000);
ok(!(await pg.locator('#pin-in').count()), 'lưu báo giá: dòng đã duyệt ở giỏ không hỏi PIN lần hai');
const q = await doc('BG000001');
ok(q?.status === 'Chưa gửi' && q.lines[0].price === 20000 && q.lines[0].ok && q.staff === 'Lan', 'máy chủ: BG000001 Chưa gửi, dòng 20.000 đã duyệt, người lập Lan');

/* 2 · tải lại trang: phiếu đọc từ máy chủ; Chép Zalo = Đã gửi + hẹn gọi lại */
await reload();
await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[aria-label="Danh sách phiếu"]');
await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: 'BG000001' }).click(); await w();
ok((await pg.getByTestId('detail').innerText()).includes('Chị Mai 7c'), 'tải lại trang: trang Báo giá còn BG000001');
/* TOIUU-1: từ phiếu sang hồ sơ khách rồi về đúng phiếu */
await pg.getByTestId('detail').getByTestId('go-cust').click(); await pg.getByTestId('go-back').waitFor();
ok(/doi-tac/.test(pg.url()) && (await pg.locator('body').innerText()).includes('Chị Mai 7c'), 'bấm tên khách → hồ sơ khách, có nút về phiếu');
await pg.getByTestId('go-back').click(); await pg.locator('#q-zalo').waitFor();
ok((await pg.getByTestId('detail').innerText()).includes('BG000001'), 'nút về mở lại đúng BG000001');
await pg.click('#q-zalo'); await w(); await pg.click('#zl-copy'); await w(800);
const q2 = await doc('BG000001');
ok(q2.status === 'Đã gửi' && q2.callOff === 2 && q2.follow.some((f) => /Chép Zalo/.test(f.t)), 'máy chủ: Đã gửi khách, hẹn gọi lại sau 2 ngày');

/* 3 · tạo đơn đặt từ báo giá, cọc 20.000 → báo giá tự chốt */
await pg.click('#q-order'); await w(300);
await pg.locator('#e-dep').fill('20.000'); await kb.press('Tab'); await pg.click('#qe-s-none'); await pg.click('#qe-save'); await w(1000);
const o = await doc('DH000001'), q3 = await doc('BG000001');
ok(o?.dep === 20000 && o.from === 'BG000001' && q3.status === 'Chốt toàn phần' && q3.toOrder === 'DH000001', 'máy chủ: DH000001 cọc 20.000 từ BG000001; báo giá tự ghi chốt');

/* 4 · Giao hàng → lập bill ngay → HĐ trừ cọc; máy chủ cập nhật phiếu cùng lần lưu HĐ (đúng giá đã duyệt: không hỏi PIN) */
const s0 = await keo();
await pg.click('#o-ship'); await w(); await pg.click('#b-now'); await w(800);
ok((await pg.getByTestId('bill-src').innerText()).includes('DH000001'), 'lập bill ngay: bill ghi nguồn DH000001');
/* chập chờn 2026-10-28: F9 bấm khi hộp phiếu còn đang đóng → chờ hết hộp rồi mới F9 */
await pg.waitForFunction(() => !document.querySelector('[data-modal]'), null, { timeout: 5000 }).catch(() => {});
await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
const need = +(await pg.getByTestId('pay-need').innerText()).replace(/\D/g, '');
await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(500);
const o2 = await doc('DH000001');
ok(need === 40000 && o2.status === 'Hoàn tất' && o2.depUsed === 20000 && o2.batches[0].st === 'Đã giao' && (await keo()) === s0 - 3, `HĐ ${need}đ (60.000 − cọc 20.000): đơn Hoàn tất, cọc đã trừ, tồn −3`);
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();

/* 5 · đơn thứ hai còn cọc: nhân viên huỷ cần PIN; cọc thành tiền trả trước của khách (V3) */
const d2 = (await lan('POST', 'docs', { kind: 'order', cid: 'c7c', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, price: 24000 }], dep: 15000 })).doc;
await reload();
await pg.evaluate((n) => { location.hash = '#/bao-gia?sel=' + n; }, d2.no); await pg.waitForSelector('[data-testid=detail]'); await w(400);
await pg.getByRole('tab', { name: /Đơn đặt/ }).click(); await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: d2.no }).click(); await w();
await pg.click('#o-more'); await pg.getByRole('menuitem', { name: /Huỷ đơn/ }).click(); await w();
await pg.locator('#cc-w').fill('Khách đổi ý'); await pg.click('#cl-tt'); await w();
ok(await pg.locator('#pin-in').count() === 1, 'nhân viên huỷ đơn còn cọc: hỏi PIN Người nhà / Chủ');
await pin(); await w(500);
const c = (await call('GET', 'sales/customers')).find((x) => x.id === 'c7c');
ok((await doc(d2.no)).status === 'Đã huỷ' && c.debt === -15000, `${d2.no} đã huỷ, cọc 15.000 thành tiền trả trước (nợ khách −15.000)`);

/* 5b · đơn thứ ba: khách mất cọc (người dùng giữ lựa chọn này, 2026-10-12) → tiệm giữ cọc, nợ khách không đổi */
const d3 = (await lan('POST', 'docs', { kind: 'order', cid: 'c7c', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, price: 24000 }], dep: 10000 })).doc;
await reload();
await pg.evaluate((n) => { location.hash = '#/bao-gia?sel=' + n; }, d3.no); await pg.waitForSelector('[data-testid=detail]'); await w(400);
await pg.getByRole('tab', { name: /Đơn đặt/ }).click(); await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: d3.no }).click(); await w();
await pg.click('#o-more'); await pg.getByRole('menuitem', { name: /Huỷ đơn/ }).click(); await w();
await pg.locator('#cc-w').fill('Khách bỏ cọc'); await pg.click('#cl-mat'); await pin(); await w(500);
const x3 = await doc(d3.no), c3 = (await call('GET', 'sales/customers')).find((x) => x.id === 'c7c');
ok(x3.status === 'Đã huỷ' && x3.depUsed === 10000 && /khách mất cọc/.test(x3.why) && c3.debt === -15000, `${d3.no} huỷ · khách mất cọc 10.000: tiệm giữ, nợ khách vẫn −15.000`);

/* 6 · V6 bảng phí khu vực ở máy chủ: nhân viên không sửa được */
const z = (await call('GET', 'catalog')).zones;
let blocked = false;
try { await lan('PUT', 'catalog/settings/zones', [{ n: 'Nội ô', fee: 1 }]); } catch { blocked = true; }
ok(z?.length === 3 && blocked, 'bảng phí khu vực lưu máy chủ (3 khu), nhân viên ngoài không sửa được');

ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
