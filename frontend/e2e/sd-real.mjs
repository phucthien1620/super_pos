/* P20 Soạn đơn với máy chủ THẬT ("đồng ý SD-1…SD-5", 2026-10-25; DUYỆT WIREFRAME soan-don.html). Chạy qua e2e/real.sh.
   Chủ tạo "Tư" chỉ soạn đơn → Tư (điện thoại 390px) đăng nhập vào thẳng màn Soạn đơn, không thấy giá; máy chủ chặn lệnh khác.
   Tư soạn (keo 2 lon + ghi chú, xăng 1 xị) cho khách nhóm Thợ → gửi quầy nào rảnh → Lan (Quầy 1) thấy 📥 Đơn soạn → 🖨 Phiếu soạn → Nhận (giá nhóm Thợ)
   → Tư thấy "Đang tính" → Lan ↩ Trả lại sửa (lời nhắn) → Tư thấy lời nhắn, ✎ sửa, gửi lại → Lan nhận, thu tiền → Tư thấy "Đã thanh toán HĐ …".
   Chủ bật "Được xem giá bán" → Tư thấy giá niêm yết. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const tmp = (await call('POST', 'auth/staff', { name: 'Tư', role: 'nv', soan: true })).pin;
const t0 = await asUser('Tư', tmp);
await t0.call('POST', 'auth/pin/change', { old: tmp, new: '204816' });
const T0 = await asUser('Tư');
await call('POST', 'sales/customers', { id: 'csd', name: 'Anh Sáu SD', type: 'than', member: false, group: 'Thợ', phone: '0907 600 006', limit: 0 });
let blocked = 0;
for (const p of ['catalog', 'sales/customers', 'purchase', 'cash', 'drafts']) await T0.call('GET', p).catch((e) => { if (/→ 403/.test(e.message)) blocked++; });
ok(blocked === 5, 'máy chủ chặn người soạn: danh mục có giá, khách (nợ), mua hàng, sổ quỹ, kho nháp → 403');
const sc = await T0.call('GET', 'sd/cat'), kk = sc.products.find((p) => p.id === 'keo');
ok(kk && kk.base === undefined && kk.costFix === undefined && kk.stock === undefined && kk.st3 === 'con' && !JSON.stringify(sc).includes('17300'), 'sd/cat: không giá, vốn, số tồn; tồn chỉ còn chữ');

const br = await chromium.launch(), errs = [];
const until = async (f, ms = 12000) => { const t = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t > ms) return v; await new Promise((r) => setTimeout(r, 400)); } };
const login = async (name, vp) => {
  const pg = await (await br.newContext({ viewport: vp })).newPage();
  pg.on('pageerror', (e) => errs.push(name + ': ' + e.message));
  const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
  await pg.locator('[role=option]', { hasText: name }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  return { pg, kb, w, toast: async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ') };
};
try {
  const L = await login('Lan', { width: 1440, height: 900 });
  await L.pg.waitForSelector('[data-pid]'); await L.w(500); while (await L.pg.locator('[data-modal]').count()) { await L.kb.press('Escape'); await L.w(); }
  await L.pg.evaluate(() => document.activeElement?.blur()); await L.kb.press('Alt+w'); await L.w(); await L.pg.fill('[data-testid=mm-quay]', 'Quầy 1'); await L.pg.press('[data-testid=mm-quay]', 'Enter'); await L.w(); await L.kb.press('Escape'); await L.w();
  const T = await login('Tư', { width: 390, height: 844 });
  await T.pg.waitForSelector('[data-testid=sd]');
  ok(!(await T.pg.locator('[data-pid] >> text=/\\d\\.\\d{3}đ/').count()) && /chỉ soạn, không thu tiền/.test(await T.pg.getByTestId('sd-who').innerText()), 'Tư đăng nhập: vào thẳng Soạn đơn, không thấy giá');
  await T.pg.fill('[data-testid=sd-may]', 'Điện thoại Tư'); await T.pg.press('[data-testid=sd-may]', 'Tab');
  /* chọn khách */
  await T.kb.press('Alt+k'); await T.w(); await T.pg.fill('[aria-label="Tìm khách theo SĐT hoặc tên"]', '600006'); await T.w(); await T.kb.press('Enter'); await T.w();
  ok(/Anh Sáu SD/.test(await T.pg.getByTestId('sd-cust').innerText()) && !/Thợ|nợ/i.test(await T.pg.getByTestId('sd-cust').innerText()), 'chọn khách theo SĐT (không hiện nhóm giá, nợ)');
  /* keo 2 lon + ghi chú dòng */
  await T.pg.fill('#sd-q', 'keo dan'); await T.w(); await T.kb.press('Enter'); await T.w();
  ok(await T.pg.getByTestId('sd-it').isVisible(), 'gõ tên → Enter mở hộp chọn hàng');
  await T.pg.fill('#it-q', '2'); await T.pg.fill('#it-n', 'lấy lon mới'); await T.kb.press('Enter'); await T.w();
  /* quét mã vạch keo lần nữa: cộng dồn */
  await T.pg.fill('#sd-q', '0893100000001'); await T.w(); await T.kb.press('Enter'); await T.w(); await T.pg.fill('#it-q', '1'); await T.kb.press('Enter'); await T.w();
  /* xăng: lượng nhỏ 1 xị */
  await T.pg.fill('#sd-q', 'xang thom'); await T.w(); await T.kb.press('Enter'); await T.w(); await T.pg.fill('#it-q', '1 xị'); await T.kb.press('Enter'); await T.w();
  const ls = await T.pg.getByTestId('sd-lines').innerText();
  ok(/Keo dán ống/.test(ls) && /lấy lon mới/.test(ls) && /lượng nhỏ 1 xị/.test(ls) && (await T.pg.getByTestId('sd-line').count()) === 3 && !/\d\.\d{3}đ/.test(ls), 'đã soạn: keo 2 (ghi chú) + keo 1 (quét mã) + xăng 1 xị; không giá');
  ok(await T.pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '390px: không tràn ngang');
  /* nháp lưu máy chủ: tải lại vẫn còn */
  await T.w(900); await T.pg.reload(); await T.pg.waitForSelector('[data-testid=sd-line]');
  ok((await T.pg.getByTestId('sd-line').count()) === 3, 'tải lại trang: đơn đang soạn còn nguyên (lưu máy chủ)');
  await T.kb.press('Alt+g'); await T.w();
  await T.pg.fill('#sd-msg', 'khách chờ xe tải'); await T.pg.getByTestId('sd-go').click(); await T.w(800);
  ok(/Chờ tính tiền · quầy nào rảnh/.test(await T.pg.getByTestId('sd-sent').innerText()), 'gửi quầy nào rảnh → tab Đơn đã gửi: ⏳ Chờ tính tiền');
  /* quầy */
  const seen = await until(async () => /Đơn soạn mới từ Tư/.test(await L.toast()));
  ok(seen, 'Quầy 1: báo 🔔 Đơn soạn mới từ Tư');
  await L.pg.click('[data-testid=b-mm]'); await L.w();
  const row = L.pg.locator('[data-testid=mm-list] [data-oid]', { hasText: 'Anh Sáu SD' });
  ok(/Đơn soạn/.test(await row.innerText()) && /khách chờ xe tải/.test(await row.innerText()) && /quầy nào rảnh/.test(await row.innerText()), 'Các quầy › Đơn chờ: 📥 Đơn soạn · khách · lời nhắn');
  await row.getByTestId('mm-pick').click();
  ok(await until(async () => /Đã gửi in phiếu soạn hàng \(không giá\): 3 dòng · Anh Sáu SD/.test(await L.toast())), '🖨 Phiếu soạn trước khi nhận: gửi lệnh in (không giá)');
  await row.getByTestId('mm-take').click(); await L.w(800);
  const cart = await L.pg.locator('[data-testid=line]').allInnerTexts();
  ok(cart.length === 3 && /Đơn soạn của Tư · Điện thoại Tư/.test(await L.pg.getByTestId('c-sd').innerText()), 'Nhận: bill mới 3 dòng, chip "📥 Đơn soạn của Tư"');
  ok(await L.pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first().inputValue() === '22.800', 'giá tự tính theo nhóm giá Thợ của khách (22.800)');
  ok(await until(async () => /Đang tính \(Lan · Quầy 1\)/.test(await T.pg.getByTestId('sd-sent').innerText())), 'Tư thấy: 🧾 Đang tính (Lan · Quầy 1)');
  /* trả lại sửa */
  await L.pg.getByTestId('c-sd-back').click(); await L.w(); await L.pg.getByTestId('back-ok').click(); await L.w();
  ok(/Cần lời nhắn/.test(await L.pg.locator('[data-modal]').last().innerText()), 'Trả lại sửa: bắt buộc lời nhắn');
  await L.pg.fill('#back-msg', 'Keo hết lon nhỏ, lấy 1 lon thôi'); await L.kb.press('Enter'); await L.w(800);
  ok(!(await L.pg.getByTestId('c-sd').count()), 'trả lại: bill rời giỏ Lan');
  ok(await until(async () => /Trả lại sửa · Lan: “Keo hết lon nhỏ, lấy 1 lon thôi”/.test(await T.pg.getByTestId('sd-sent').innerText())), 'Tư thấy: ↩ Trả lại sửa + lời nhắn');
  await T.pg.getByTestId('sd-fix').first().click(); await T.w();
  ok(await T.pg.getByTestId('sd-editing').isVisible(), '✎ Sửa lại: nạp lại đơn, báo đang sửa đơn bị trả lại');
  await T.pg.locator('[data-testid=sd-line]').nth(1).getByRole('button', { name: '✕ Bỏ' }).click(); await T.w();
  await T.pg.locator('[data-testid=sd-line]').first().getByRole('button', { name: 'Giảm' }).click(); await T.w();
  await T.pg.getByTestId('sd-send').click(); await T.w(); await T.pg.getByTestId('sd-go').click(); await T.w(800);
  ok(/Chờ tính tiền/.test(await T.pg.getByTestId('sd-sent').innerText()) && (await T.pg.locator('[data-testid=sd-sent] [data-oid]').count()) === 1, 'gửi lại: cùng đơn về Chờ tính tiền');
  /* nhận lần hai, thu tiền */
  while (await L.pg.locator('[data-modal]').count()) { await L.kb.press('Escape'); await L.w(); }
  await until(async () => /1/.test(await L.pg.getByTestId('b-mm').innerText()));
  await L.pg.click('[data-testid=b-mm]'); await L.w(); await L.pg.getByTestId('mm-list').focus(); await L.kb.press('Enter'); await L.w(800);
  ok((await L.pg.locator('[data-testid=line]').count()) === 2, 'Enter: nhận đơn đã sửa (keo 1 + xăng 1 xị)');
  await L.pg.locator('#q').focus(); await L.kb.press('F9'); await L.pg.waitForSelector('#py-ok'); await L.pg.click('#py-ok'); await L.w(2000);
  ok(!(await L.pg.getByTestId('pay-err').count()), 'thanh toán không lỗi');
  const hd = await until(async () => /Đã thanh toán HĐ (HD\d+)/.exec(await T.pg.getByTestId('sd-sent').innerText())?.[1]);
  ok(!!hd, 'Tư thấy: ✔ Đã thanh toán HĐ ' + hd);
  const inv = ((await call('GET', 'sales/invoices?days=1')).invoices ?? []).find((x) => x.no === hd);
  ok(inv && inv.lines.length === 2 && inv.lines.some((l) => l.pid === 'keo' && l.qty === 1 && l.total === 22800), 'máy chủ: HĐ đúng đơn đã sửa, giá nhóm Thợ');
  /* quầy xoá bill đơn soạn (không thu, không trả lại) → đơn tự trả về người soạn, không kẹt "Đang tính" */
  while (await L.pg.locator('[data-modal]').count()) { await L.kb.press('Escape'); await L.w(); }
  await T.pg.getByRole('button', { name: 'SOẠN ĐƠN MỚI' }).click(); await T.w();
  await T.pg.fill('#sd-q', 'keo dan'); await T.w(); await T.kb.press('Enter'); await T.w(); await T.kb.press('Enter'); await T.w();
  await T.kb.press('Alt+g'); await T.w(); await T.pg.getByTestId('sd-go').click(); await T.w(800);
  await until(async () => /1/.test(await L.pg.getByTestId('b-mm').innerText()));
  await L.pg.click('[data-testid=b-mm]'); await L.w(); await L.pg.getByTestId('mm-list').focus(); await L.kb.press('Enter'); await L.w(800);
  await L.pg.locator('button[aria-label^="Xoá bill"]').last().click(); await L.w();
  ok(await L.pg.getByTestId('del-sd').isVisible(), 'xoá bill đơn soạn: hộp xác nhận báo đơn sẽ trả về người soạn');
  await L.pg.getByRole('button', { name: 'XOÁ BILL', exact: true }).click(); await L.w(600);
  ok(await until(async () => /Trả lại sửa · Lan: “Quầy 1 đã xoá bill/.test(await T.pg.getByTestId('sd-sent').innerText())), 'Tư thấy: ↩ Trả lại sửa · "Quầy 1 đã xoá bill…" (không kẹt Đang tính)');
  /* Chủ bật "Được xem giá bán" */
  const tu = (await call('GET', 'auth/staff')).find((u) => u.name === 'Tư');
  await call('PATCH', 'auth/staff/' + tu.id, { pv: true });
  await T.pg.reload(); await T.pg.waitForSelector('[data-testid=sd]'); await T.pg.fill('#sd-q', 'keo dan'); await T.w();
  const lp = (await T0.call('GET', 'sd/cat')).products.find((p) => p.id === 'keo').base, lpt = lp.toLocaleString('vi-VN') + 'đ/lon'; /* bộ khác có thể đã đổi giá keo */
  ok(lp > 0 && (await T.pg.getByTestId('sd-res').innerText()).includes(lpt), 'Được xem giá bán: thấy giá niêm yết ' + lpt);
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} catch (e) { ok(false, 'lỗi: ' + e.message); }
await call('PATCH', 'auth/staff/' + (await call('GET', 'auth/staff')).find((u) => u.name === 'Tư').id, { active: false }); /* các bộ sau không thấy thêm người */
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
