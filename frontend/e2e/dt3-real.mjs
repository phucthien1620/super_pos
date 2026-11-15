/* DT-3 Đối tác trên MÁY CHỦ THẬT ("đồng ý DT-3C1…C5", wireframe dt-3.html): hồ sơ khách › Hoá đơn nhãn nguồn + chip Còn nợ / Có trả hàng,
   popup HĐ tại chỗ (↑↓ Enter, Esc về dòng, Đổi / Trả ở POS) · Phiếu khác chip loại + trạng thái, dễ quên tô đậm, popup xem nhanh + Mở ở … ·
   NCC › tab Phiếu nhập lọc ngày (nhớ trên máy) + trạng thái + tổng, popup · Xe / nhà xe / thợ: + Thêm, gợi ý liên kết khách trùng SĐT, báo trùng,
   xoá khi chưa có việc · đầu hồ sơ "Cũng là nhà xe" · nhân viên: + Thêm có, Sửa / Xoá không, Phiếu nhập không tiền · chống tràn 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, n5 = (k) => String((T * 7 + k * 1013) % 100000).padStart(5, '0'), ph = (k) => `08${k}${n5(k).slice(0, 2)} ${n5(k).slice(2)} 3${k}`;
const iso = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
const br = await chromium.launch(), errs = [];
for (const [W, H, k0] of [[1440, 900, 1], [390, 844, 5]]) {
  const NA = `Cô Ba Thầu ${T}-${k0}`, PA = ph(k0), PX = ph(k0 + 2);
  const a = (await call('POST', 'sales/customers', { name: NA, type: 'than', group: 'Lẻ', member: false, limit: 0, notes: [], billOpts: {}, addrs: [], phones: [{ n: PA, lb: 'Chính' }] })).id;
  const sell = async (u, pay) => (await call('POST', 'sales/invoices', { uid: `dt3-${T}-${k0}-${u}`, cid: a, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 2, total: 48000 }], need: 48000, pay,
    discount: { type: 'vnd', val: 0 } })).no;
  const h1 = await sell(1, { cash: 48000 }), h2 = await sell(2, { cash: 8000, debt: 40000 });
  await call('POST', 'sales/returns', { hd: h1, rows: [{ i: 0, qty: 1, refund: 24000 }], how: 'Tiền mặt', back: 'kho', reason: 'Dư' });
  const dh = (await call('POST', 'docs', { kind: 'order', cid: a, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, price: 24000 }], dep: 15000 })).doc.no;
  const sid = (await call('POST', 'purchase/suppliers', { name: `Điện Quang ${T}-${k0}`, phone: ph(k0 + 3), term: 30 })).id;
  const L = { pid: 'keo', vid: null, unit: 'lon', qty: 3, price: 17000, dT: '%', dV: 0 };
  for (const [u, pay] of [['a', 0], ['b', 51000]]) await call('POST', 'purchase/receipts', { uid: `dt3${u}${T}${k0}`, sid, lines: [L], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay, payM: 'Tiền mặt', invD: iso(0) });

  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=dt] *,[data-modal] *')]
    .filter((e) => e.offsetParent && getComputedStyle(e).overflowX === 'visible' && !['INPUT', 'TD', 'TH', 'TR', 'TBODY', 'THEAD', 'TABLE'].includes(e.tagName) && !e.closest('.overflow-x-auto,.overflow-auto')).every((e) => e.scrollWidth <= e.clientWidth + 1));
  const oneLine = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=dt] .tag,[data-testid=dt] .btn,[data-modal] .btn')].filter((e) => e.offsetParent)
    .every((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1));
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dt3-${W}-${n}.png` }) : null);
  const login = async (n) => {
    await pg.goto(BASE + '#/'); await w(1200);
    if (!(await pg.locator('[data-testid=login]').count())) { await esc(); await pg.locator('body').click({ position: { x: 2, y: H - 10 } }); await kb.press('Alt+u'); await w(600); }
    await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
    await pg.waitForSelector('[data-pid]'); await w(500); await esc();
  };
  const go = async (h) => { await pg.evaluate((x) => { location.hash = x; }, h); await w(1500); };
  const act = () => pg.evaluate(() => document.activeElement?.dataset.hd || '');
  try {
    await login('Chủ');
    /* C1 · Hoá đơn */
    await go('#/doi-tac?kh=' + a); await pg.click('[data-sub=hd]'); await w(900);
    const src = await pg.locator('[data-testid=dt-hd] [data-src]').allInnerTexts();
    ok(src.length === 2 && src.every((x) => x === 'Bán tại quầy'), `${W}: HĐ có nhãn nguồn "Bán tại quầy"`);
    ok(/có trả hàng/.test(await pg.locator(`[data-testid=dt-hd] [data-hd="${h1}"]`).innerText()) && /còn nợ 40\.000/.test(await pg.locator(`[data-testid=dt-hd] [data-hd="${h2}"]`).innerText()), `${W}: nhãn có trả hàng · còn nợ`);
    await pg.click('[data-hf=no]'); await w();
    ok(await pg.locator('[data-testid=dt-hd] > div [data-hd]').count() === 1 && /1 HĐ · 48\.000đ/.test(await pg.getByTestId('hd-sum').innerText()), `${W}: chip Còn nợ: 1 HĐ + tổng`);
    await pg.click('[data-hf=ret]'); await w();
    ok((await pg.locator('[data-testid=dt-hd] > div [data-hd]').first().getAttribute('data-hd')) === h1, `${W}: chip Có trả hàng`);
    await pg.click('[data-hf=all]'); await w();
    ok(await noX() && await oneLine(), `${W}: tab Hoá đơn không tràn, nhãn không ngắt dòng`);
    await shot('hd');
    await pg.locator(`[data-testid=dt-hd] [data-hd="${h2}"]`).first().focus(); await kb.press('ArrowDown'); await w(200);
    ok(await act() === h1, `${W}: ↓ chuyển dòng`);
    await kb.press('Enter'); await w(1200);
    ok(await pg.getByTestId('h-detail').isVisible() && new RegExp('HĐ ' + h1).test(await pg.getByTestId('h-detail').innerText()) && /doi-tac/.test(pg.url()), `${W}: Enter mở popup chi tiết HĐ tại chỗ (không đổi trang)`);
    ok(await noX(), `${W}: popup HĐ không tràn`);
    await kb.press('Escape'); await w(500);
    ok(await act() === h1, `${W}: Esc đóng, con trỏ về đúng dòng`);
    await kb.press('Enter'); await w(1000); await pg.getByTestId('hd-tra').click(); await w(1800);
    ok(new RegExp('Trả hàng · HĐ ' + h1).test(await pg.locator('[data-modal]').last().innerText().catch(() => '')), `${W}: Đổi / Trả ở POS → hộp Trả hàng đúng HĐ`);
    await esc();
    /* C2 · Phiếu khác */
    await go('#/doi-tac?kh=' + a); await pg.click('[data-sub=pk]'); await w(900);
    ok(/Đơn đặt 1/.test(await pg.getByTestId('dt-pk').innerText()), `${W}: chip loại có số phiếu`);
    await pg.click('[data-pt="Đơn đặt"]'); await w();
    ok(await pg.getByTestId('pk-s').isVisible() && await pg.locator('[data-testid=pk-s] [data-ps]').count() >= 1, `${W}: tổng trạng thái theo loại`);
    const row = pg.locator(`[data-pk="${dh}"]`);
    ok(/còn cọc 15\.000/.test(await row.innerText()) && await row.locator('[data-hot]').count() === 1, `${W}: đơn đặt còn cọc: tô đậm + tóm tắt`);
    await pg.locator('[data-testid=pk-s] [data-ps]').first().click(); await w();
    ok(await pg.locator(`[data-pk="${dh}"]`).count() === 1 && /pri/.test(await pg.locator('[data-testid=pk-s] [data-ps]').first().getAttribute('class')), `${W}: bấm trạng thái → lọc tiếp`);
    await row.click(); await w(600);
    ok(await pg.getByTestId('pk-view').isVisible() && /bao-gia\?sel=/.test(await pg.getByTestId('pk-go').getAttribute('href')) && /Mở ở Báo giá/.test(await pg.getByTestId('pk-go').innerText()), `${W}: popup xem nhanh + Mở ở Báo giá`);
    ok(await noX() && await oneLine(), `${W}: Phiếu khác + popup không tràn`);
    await esc();
    /* C4 · đầu hồ sơ + Xe: thêm nhà xe, gợi ý liên kết khách trùng SĐT */
    await pg.click('[data-tab=xe]'); await w(1200);
    await pg.getByTestId('xe-add').click(); await w(500);
    ok(await pg.evaluate(() => document.activeElement?.id) === 'xe-name' && await pg.locator('#xe-plate').count() === 1, `${W}: + Thêm: con trỏ vào Tên · Xe ngoài có Biển số`);
    await pg.click('[data-xkind=nx]'); await w(200);
    ok(await pg.locator('#xe-ben').count() === 1 && await pg.locator('#xe-plate').count() === 0, `${W}: chọn Nhà xe: Bến + Tuyến`);
    const NX = `Nhà xe Hùng Phát ${T}-${k0}`;
    await pg.fill('#xe-name', NX); await pg.fill('#xe-ben', 'Miền Tây'); await pg.fill('#xe-phone', PA); await pg.fill('#xe-note', 'gửi trước 15h'); await w(300);
    ok(new RegExp('trùng khách "' + NA).test(await pg.getByTestId('xe-sug').innerText().catch(() => '')), `${W}: SĐT trùng khách → gợi ý Liên kết (chưa gắn)`);
    await pg.getByTestId('xe-lk').click(); await w(300);
    ok(new RegExp(NA).test(await pg.getByTestId('xe-cur').innerText()) && await pg.evaluate(() => document.activeElement?.id) === 'xe-unl', `${W}: Liên kết → khách đã gắn, con trỏ vào Bỏ liên kết`);
    ok(await noX() && await oneLine(), `${W}: hộp Thêm không tràn`);
    await kb.press('Control+Enter'); await w(1500);
    const xr = pg.locator('[data-x]', { hasText: NX }).first();
    ok(await xr.isVisible() && new RegExp('là khách: ' + NA).test(await xr.innerText()) && /chưa có việc/.test(await xr.innerText()), `${W}: dòng mới: là khách + chưa có việc`);
    await pg.getByTestId('xe-add').click(); await w(400);
    await pg.click('[data-xkind=nx]'); await pg.fill('#xe-name', 'Trùng ' + T); await pg.fill('#xe-phone', PA); await w(300);
    ok(new RegExp('trùng nhà xe "' + NX).test(await pg.getByTestId('xe-dup').innerText().catch(() => '')), `${W}: SĐT trùng nhà xe → báo trùng`);
    await kb.press('Control+Enter'); await w(600);
    ok(await pg.locator('[data-modal]').count() === 1 && /mở dòng đó/.test(await pg.getByTestId('xe-err').innerText()), `${W}: trùng SĐT: chặn lưu`);
    await esc();
    await xr.locator('[data-tho-c]').click(); await w(1500);
    ok(new RegExp('Cũng là nhà xe.*' + NX).test(await pg.getByTestId('dt-tho').innerText().catch(() => '')), `${W}: đầu hồ sơ khách: "Cũng là nhà xe"`);
    await pg.click('[data-tab=xe]'); await w(1200);
    const xid = await pg.locator('[data-x]', { hasText: NX }).first().getAttribute('data-x');
    await pg.click(`[data-del="${xid}"]`); await w(400); await pg.getByTestId('xd-ok').click(); await w(1500);
    ok(await pg.locator(`[data-x="${xid}"]`).count() === 0, `${W}: chưa có việc → Xoá hẳn`);
    const busy = (await call('GET', 'sales/drivers')).find((d) => d.viec > 0 && !d.arch);
    if (busy) {
      await pg.click(`[data-del="${busy.id}"]`, { force: true }); await w(400);
      ok(await pg.locator('[data-modal]').count() === 0 && (await pg.locator(`[data-x="${busy.id}"]`).count()) === 1, `${W}: đã có việc → Xoá khoá, không xoá`);
    }
    ok(await noX(), `${W}: tab Xe không tràn`);
    /* C3 · NCC › Phiếu nhập */
    await go('#/doi-tac?ncc=' + sid); await w(500);
    if (W < 1024 && !(await pg.locator('[data-nt=pn]').isVisible())) await pg.locator('[data-sid]', { hasText: `Điện Quang ${T}-${k0}` }).first().click().catch(() => {});
    await pg.click('[data-nt=pn]'); await w(600);
    ok(/^2 phiếu · nhập 102\.000 · còn nợ 51\.000/.test(await pg.getByTestId('pn-sum').innerText()), `${W}: Phiếu nhập Tháng này: 2 phiếu + tổng`);
    await pg.click('[data-ps=no]'); await w();
    ok(await pg.locator('[data-testid=pn-ls] tbody [data-pn]').count() === 1, `${W}: chip Còn nợ`);
    await pg.click('[data-ps=all]'); await pg.click('[data-pd="7"]'); await w();
    await pg.reload(); await w(2500); await esc();
    await go('#/doi-tac?ncc=' + sid);
    if (W < 1024 && !(await pg.locator('[data-nt=pn]').isVisible())) await pg.locator('[data-sid]', { hasText: `Điện Quang ${T}-${k0}` }).first().click().catch(() => {});
    if (!(await pg.getByTestId('sup-pn').isVisible())) await pg.click('[data-nt=pn]');
    await w(600);
    ok((await pg.locator('[data-pd="7"]').getAttribute('aria-pressed')) === 'true', `${W}: lọc ngày nhớ trên máy`);
    await pg.click('[data-pd=c]'); await w();
    ok(await pg.locator('#pn-fr').isVisible() && await pg.locator('#pn-to').isVisible(), `${W}: Tuỳ chọn hiện ô Từ – đến`);
    await pg.click('[data-pd=m]'); await w();
    await pg.locator('[data-testid=pn-ls] tbody [data-row]').first().click(); await w(600);
    ok(await pg.getByTestId('pn-lines').isVisible() && /Mở ở Mua hàng/.test(await pg.getByTestId('pn-go').innerText()), `${W}: popup chi tiết phiếu nhập + Mở ở Mua hàng`);
    ok(await noX(), `${W}: Phiếu nhập + popup không tràn`);
    await pg.getByTestId('pn-go').click(); await w(1800);
    ok(/mua-hang/.test(pg.url()), `${W}: Mở ở Mua hàng → trang Mua hàng`);
    /* nhân viên */
    if (W === 1440) {
      await login('Lan');
      await go('#/doi-tac?xe'); await w(500);
      ok(await pg.getByTestId('xe-add').isVisible() && await pg.locator('[data-ed]').count() === 0 && await pg.locator('[data-del]').count() === 0, `${W}: nhân viên: có + Thêm, không Sửa / Xoá`);
      await go('#/doi-tac?ncc=' + sid); await pg.click('[data-nt=pn]').catch(() => {}); await w(600);
      ok(await pg.locator('[data-testid=sup-pn] [data-m]').count() === 0 && !/nhập|nợ/.test(await pg.getByTestId('pn-sum').innerText().catch(() => '')), `${W}: nhân viên: Phiếu nhập không cột tiền, không tổng tiền`);
      await go('#/doi-tac?kh=' + a); await pg.click('[data-sub=hd]'); await w(900);
      await pg.locator(`[data-testid=dt-hd] [data-hd="${h2}"]`).first().click(); await w(1200);
      ok(await pg.getByTestId('h-detail').isVisible() && await pg.locator('[data-testid=h-lines] [data-c]').count() === 0, `${W}: nhân viên: popup HĐ không vốn`);
      await esc();
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message}`); await shot('err'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `dt3-real: ${fail} FAIL` : 'dt3-real: ALL PASS');
process.exit(fail ? 1 : 0);
