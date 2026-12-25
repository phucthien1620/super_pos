/* LV-2 trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME LV-2" bản 3 + "đồng ý" 2026-11-19, wireframes/lv-2.html): hộp Hàng gõ tay theo mẫu chung.
   Chủ: ô thẳng 2 cột · Alt+L Danh sách · + Thêm / trùng không dấu báo "đã có" / Sửa / Xoá + Hoàn tác · chọn → điền tên, giá, ĐV, vốn · chip Tất cả ·
   khách quen: "mua lần trước" · bán xong vốn gõ lưu máy chủ, tên tự vào danh sách. Nhân viên: không vốn, không thêm / sửa / xoá. 1440 / 390 / 320. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
await call('GET', 'catalog'); /* món hệ thống Hàng gõ tay */
const K = await call('POST', 'sales/customers', { name: 'Khách LV2 ' + T, type: 'than', phone: '09' + String(T).padStart(5, '0') + '412', limit: 0 });
const HN = `Kẹp ống LV2 ${T}`;
for (const [i, p] of [[0, 3000], [1, 4000]]) await call('POST', 'sales/invoices', { uid: `lv2-${T}-${i}`, cid: K.id, group: 'Lẻ', lines: [{ pid: 'hang-go', vid: null, unit: 'cái', qty: 2, total: p * 2, note: HN }], need: p * 2, pay: { cash: p * 2 }, discount: { type: 'vnd', val: 0 } });
await call('POST', 'sales/free', { name: `Tụ quạt LV2 ${T}`, unit: 'cái', price: 35000, w: ['lk'] });
const br = await chromium.launch(), errs = [];
const login = async (pg, who) => {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).first().click(); await pg.keyboard.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-pid]'); await pg.waitForTimeout(600);
};
for (const [W, H] of [[1440, 900], [390, 844], [320, 640]]) {
  const NM = `Ống mềm LV2 ${W} ${T}`, ph = W < 800;
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const flat = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const act = () => pg.evaluate(() => document.activeElement?.id);
  const open = async () => { if (ph) { await pg.getByTestId('p-more').click(); await pg.waitForTimeout(200); await pg.getByTestId('p-go').click(); } else { await pg.locator('#q').focus(); await kb.press('Alt+X'); } await pg.waitForSelector('[data-testid=go]'); await w(); };
  const box = (s) => pg.locator(s).boundingBox();
  try {
    await login(pg, 'Chủ'); await esc();
    await open();
    const [a, b, c, d] = [await box('#go-pr'), await box('#go-q'), await box('#go-u'), await box('#go-c')];
    ok(a && b && c && d && Math.abs(a.y - b.y) < 1 && Math.abs(c.y - d.y) < 1 && Math.abs(a.x - c.x) < 1 && Math.abs(b.x - d.x) < 1 && Math.abs(a.width - b.width) < 2 && Math.abs(a.height - d.height) < 1,
      `${W}: ô Giá | SL, ĐV | Vốn thẳng 2 cột, cao bằng nhau`);
    ok(await flat(), `${W}: hộp không tràn ngang`);
    /* Alt+L mở danh sách (điện thoại: nút) */
    if (ph) await pg.click('#go-ls'); else await kb.press('Alt+L');
    await pg.waitForSelector('[data-testid=free]'); await w(400);
    ok(await act() === 'fl-q', `${W}: Danh sách mở, con trỏ ở ô tìm`);
    /* + Thêm */
    await pg.fill('#fl-q', NM); await w(400); await pg.click('#fl-add'); await w(200);
    ok(await pg.locator('#fl-en').inputValue() === NM, `${W}: + Thêm điền sẵn chữ đang tìm`);
    await pg.fill('#fl-eu', 'sợi'); await pg.fill('#fl-ep', '25000'); await pg.fill('#fl-ec', '15000'); await pg.press('#fl-ec', 'Enter'); await w(800);
    await pg.fill('#fl-q', NM); await w(600);
    const row = pg.getByTestId('free-row').filter({ hasText: NM });
    ok(await row.count() === 1 && /25\.000\/sợi/.test(await row.innerText()) && /vốn 15\.000/.test(await row.innerText()), `${W}: thêm xong, dòng có giá / ĐV / vốn`);
    /* trùng không dấu → báo đã có, mở dòng đó để sửa */
    await pg.click('#fl-add'); await w(200);
    await pg.fill('#fl-en', NM.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()); await pg.click('#fl-eok'); await w(1200);
    ok(await pg.locator('#fl-en').inputValue() === NM && await pg.getByTestId('free-dup').isVisible() && !await pg.locator('[role=alert]').filter({ hasText: 'Chưa ghi gì' }).count(), `${W}: trùng tên không dấu → báo ngay trong khung, mở dòng đã có để sửa (không bật khung lỗi)`);
    /* sửa giá */
    await pg.fill('#fl-ep', '26000'); await pg.click('#fl-eok'); await w(800);
    await pg.fill('#fl-q', NM); await w(600);
    ok(/26\.000\/sợi/.test(await row.innerText()), `${W}: Sửa giá → 26.000`);
    /* xoá + hoàn tác */
    await pg.getByRole('button', { name: `Xoá ${NM}` }).click(); await w(300); await pg.getByTestId('sure-y').click(); await w(800);
    await pg.fill('#fl-q', NM + ' '); await w(600);
    ok(await row.count() === 0, `${W}: Xoá → mất khỏi danh sách`);
    await pg.getByRole('button', { name: 'Hoàn tác' }).click(); await w(900);
    await pg.fill('#fl-q', NM); await w(600);
    ok(await row.count() === 1, `${W}: Hoàn tác → dòng trở lại`);
    /* chip: Nơi này không có → Xem trong Tất cả */
    await pg.fill('#fl-q', `Tụ quạt LV2 ${T}`); await w(600);
    ok(await pg.locator('#fl-more').isVisible(), `${W}: tên chỉ dùng ở Linh kiện → nút "Xem trong Tất cả"`);
    await pg.click('#fl-more'); await w(600);
    ok(/Linh kiện/.test(await pg.getByTestId('free-row').first().innerText()) && await pg.getAttribute('#fl-all', 'aria-pressed') === 'true', `${W}: Tất cả hiện dòng có nhãn Linh kiện`);
    ok(await flat(), `${W}: danh sách không tràn ngang`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lv2-${W}-ds.png` }).catch(() => {});
    await pg.click('#fl-here'); await pg.fill('#fl-q', NM); await w(600); await kb.press('Enter'); await w(300);
    ok(await pg.locator('#go-nm').inputValue() === NM && await pg.locator('#go-pr').inputValue() === '26.000' && await pg.locator('#go-u').inputValue() === 'sợi' && await pg.locator('#go-c').inputValue() === '15.000' && await act() === 'go-q',
      `${W}: Enter chọn → điền tên, giá, ĐV, vốn; con trỏ sang Số lượng`);
    ok(!await pg.getByTestId('free').count(), `${W}: chọn xong danh sách đóng`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lv2-${W}-hop.png` }).catch(() => {});
    await pg.fill('#go-c', '16000'); await pg.fill('#go-q', '2'); await pg.press('#go-q', 'Enter'); await w(500);
    ok(!await pg.locator('[data-testid=go]').count(), `${W}: Enter thêm vào giỏ`);
    if (W === 1440) { /* khách quen: lịch sử; bán xong vốn gõ lưu máy chủ */
      await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(K.name); await w(400);
      await pg.locator('[data-testid=cust-list] button', { hasText: K.name }).first().click(); await w(500);
      await open(); await pg.fill('#go-nm', HN.toLowerCase()); await w(1000);
      const h = pg.getByTestId('go-hist');
      ok(await h.isVisible() && /mua lần trước/.test(await h.innerText()) && /2 cái × 4\.000/.test(await h.innerText()) && /2 cái × 3\.000/.test(await h.innerText()), `${W}: khách quen: khung "mua lần trước" 2 lần`);
      await h.getByRole('button').first().click(); await w(200);
      ok(await pg.locator('#go-pr').inputValue() === '4.000' && await act() === 'go-q', `${W}: bấm lần trước → lấy giá 4.000, con trỏ ở Số lượng`);
      await esc();
      const fl = (await call('GET', 'sales/free?q=' + encodeURIComponent(NM))).rows[0];
      ok(fl && fl.cost === 15000 && fl.n === 0, `${W}: danh sách máy chủ: vốn 15.000, chưa bán (chưa thanh toán)`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lv2-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
/* bán qua API với vốn gõ: Chủ lưu, nhân viên bị bỏ qua; tên tự vào danh sách */
{
  const SN = `Bao tay LV2 ${T}`;
  await call('POST', 'sales/invoices', { uid: `lv2-s-${T}`, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'hang-go', vid: null, unit: 'đôi', qty: 1, total: 15000, note: SN, cost: 9000 }], need: 15000, pay: { cash: 15000 }, discount: { type: 'vnd', val: 0 } });
  const fl = (await call('GET', 'sales/free?q=' + encodeURIComponent(SN))).rows[0];
  ok(fl && fl.n === 1 && fl.cost === 9000 && fl.unit === 'đôi', 'bán gõ tay có tên → tự vào danh sách, vốn gõ 9.000');
}
/* nhân viên: xem tên + giá, không vốn / thêm / sửa / xoá */
{
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push('nv: ' + e.message));
  try {
    await login(pg, 'Lan'); while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); }
    await pg.locator('#q').focus(); await pg.keyboard.press('Alt+X'); await pg.waitForSelector('[data-testid=go]');
    ok(!await pg.locator('#go-c').count(), 'nhân viên: không ô Vốn');
    await pg.keyboard.press('Alt+L'); await pg.waitForSelector('[data-testid=free]'); await pg.waitForTimeout(600);
    const t = await pg.getByTestId('free').innerText();
    ok(!await pg.locator('#fl-add').count() && !/Sửa|Xoá/.test(t) && !/vốn/.test(t) && /Bao tay LV2/.test(t), 'nhân viên: thấy tên + giá, không vốn, không Thêm / Sửa / Xoá');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
    ok(await pg.locator('[data-testid=go]').count() === 1 && await pg.evaluate(() => document.activeElement?.id) === 'go-nm', 'Esc đóng danh sách, hộp còn, con trỏ về ô Tên');
  } catch (e) { ok(false, 'nv: lỗi ' + e.message.split('\n')[0]); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
