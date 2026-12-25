/* DT-1 Đối tác trên MÁY CHỦ THẬT ("đồng ý DT-C1", wireframe doi-tac.html): ☰ › Đối tác · tìm theo số phụ (gõ liền) / tên người giữ số · chip lọc ·
   hồ sơ: vượt hạn mức, thợ ngoài, gợi ý liên kết NCC trùng SĐT → nợ ròng → cấn trừ (≤ khoản nhỏ hơn, biên bản) · SĐT trùng khách khác bị chặn · ghi chú chung ·
   lưu trữ chặn khi còn nợ · tab Công nợ / Hoá đơn / Phiếu khác · tab Xe (thợ "là khách") · tab NCC ("là khách") · Hoá đơn khách lẻ → Tạo hồ sơ từ SĐT ·
   Bán cho khách này · nhân viên: nhóm / hạn mức khoá, không Điều chỉnh / Cấn trừ / doanh số · chống tràn 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, n5 = (k) => String((T * 7 + k * 1013) % 100000).padStart(5, '0'), ph = (k) => `09${k}${n5(k).slice(0, 2)} ${n5(k).slice(2)} 1${k}`;
const cust = async (k, name, extra = {}) => (await call('POST', 'sales/customers', { name, type: 'than', group: 'Lẻ', member: false, limit: 0, notes: [], billOpts: {}, addrs: [], ...extra })).id;
const br = await chromium.launch(), errs = [];
for (const [W, H, k0] of [[1440, 900, 1], [390, 844, 5]]) {
  /* dữ liệu riêng mỗi khổ màn */
  const NA = `Anh Tư Thầu ${T}-${k0}`, PA = ph(k0), PA2 = ph(k0 + 1), PB = ph(k0 + 2), PW = ph(k0 + 3);
  const a = await cust(k0, NA, { limit: 5000000, phones: [{ n: PA, lb: 'Chủ thầu', nm: 'Tư' }, { n: PA2, lb: 'Kế toán', nm: 'Chị Hạnh ' + T }] });
  const b = await cust(k0, `Chị Mai ${T}-${k0}`, { phones: [{ n: PB, lb: 'Chính' }] });
  await call('POST', 'sales/adjs', { cid: a, amt: 6000000, why: 'Nợ đầu kỳ', dau: true });
  const sid = (await call('POST', 'purchase/suppliers', { name: `Kim khí Thành Long ${T}-${k0}`, phone: PA, term: 30 })).id;
  await call('POST', 'purchase/adjs', { sid, amt: 2000000, why: 'Nợ đầu kỳ', dau: true });
  await call('POST', 'sales/partners', { cid: a });
  const need = 24000, hw = (await call('POST', 'sales/invoices', { uid: `dt1-${T}-${k0}`, cid: 'walk', walk: { name: 'Anh Bảy ' + T, phone: PW.replace(/\s/g, '') }, group: 'Lẻ',
    lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: need }], need, pay: { cash: need }, discount: { type: 'vnd', val: 0 } })).no;

  let ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=dt] *,[data-modal] *')].filter((e) => e.offsetParent && getComputedStyle(e).overflowX === 'visible' && e.tagName !== 'INPUT').every((e) => e.scrollWidth <= e.clientWidth + 2 || e.closest('[role=tablist],table,.overflow-x-auto')));
  const oneLine = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=dt] .whitespace-nowrap,[data-testid=dt] .num,[data-testid=dt] .truncate,[data-testid=dt] .tag')].filter((e) => e.offsetParent)
    .every((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1));
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dt1-${W}-${n}.png` }) : null);
  const login = async (who) => {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
  };
  const open = async (cid) => { if (!(await pg.getByTestId('dt-det').isVisible()) || !(await pg.locator(`[data-cid="${cid}"][aria-selected=true]`).count())) { if (W < 1024 && await pg.getByTestId('dt-back').isVisible()) { await pg.getByTestId('dt-back').click(); await w(); } await pg.click(`[data-cid="${cid}"]`); await w(900); } };
  try {
    await login('Chủ');
    /* menu ☰ › Đối tác */
    await pg.getByRole('button', { name: 'Mở menu chức năng' }).first().click(); await w(); await pg.locator('aside[aria-label="Menu chức năng"]').getByRole('button', { name: 'Đối tác', exact: true }).click(); await w(1200);
    ok(await pg.getByTestId('dt-list').isVisible() && await pg.locator('[data-tab=kh][aria-selected=true]').count() === 1, `${W}: ☰ › Đối tác mở tab Khách hàng`);
    await pg.fill('#dt-q', PA2.replace(/\s/g, '')); await w();
    ok(await pg.locator('[data-cid]').count() === 1 && await pg.locator(`[data-cid="${a}"]`).count() === 1, `${W}: tìm số phụ gõ liền → đúng 1 khách`);
    await pg.fill('#dt-q', 'Hạnh ' + T); await w();
    ok(await pg.locator(`[data-cid="${a}"]`).count() === 1, `${W}: tìm theo tên người giữ số`);
    await pg.fill('#dt-q', ''); await pg.click('[data-f=vuot]'); await w();
    ok(await pg.locator(`[data-cid="${a}"]`).count() === 1 && !(await pg.locator(`[data-cid="${b}"]`).count()) && await pg.locator('[data-f=clr]').isVisible(), `${W}: chip Vượt hạn mức + nút Bỏ lọc`);
    await pg.click('[data-f=clr]'); await w();
    ok(await noX() && await oneLine(), `${W}: danh sách không tràn, số / tên không ngắt dòng`);
    await shot('list');
    /* hồ sơ */
    await open(a);
    ok(await pg.getByTestId('dt-over').isVisible() && await pg.getByTestId('dt-tho').isVisible() && await pg.getByTestId('dt-buy').isVisible(), `${W}: hồ sơ: Vượt hạn mức · Cũng là thợ ngoài · mua 12 tháng (Chủ)`);
    ok(W >= 1024 || !(await pg.getByTestId('dt-list').isVisible()), `${W}: điện thoại: hồ sơ toàn màn`);
    ok(await pg.getByTestId('dt-sug').isVisible(), `${W}: SĐT trùng NCC → gợi ý liên kết (chưa tự gắn)`);
    await pg.getByTestId('dt-sug').getByRole('button', { name: 'Liên kết' }).click(); await pg.fill('#dt-memo', 'Lấy hàng sáng sớm ' + T);
    await pg.click('#dt-memo'); await kb.press('Control+Enter'); /* BDH-1 C4: bấm ô Tên = mở hộp Sửa tên */ await w(1500);
    ok(/khách nợ tiệm 4\.000\.000/.test(await pg.getByTestId('dt-net').innerText().catch(() => '')), `${W}: liên kết → nợ ròng "khách nợ tiệm 4.000.000"`);
    ok((await call('GET', 'sales/customers')).find((x) => x.id === a)?.memo === 'Lấy hàng sáng sớm ' + T, `${W}: ghi chú chung lưu máy chủ`);
    ok(await noX() && await oneLine(), `${W}: hồ sơ không tràn`);
    await shot('det');
    /* cấn trừ */
    await pg.getByTestId('dt-ct').click(); await w(600);
    ok((await pg.inputValue('#ct-a')) === '2.000.000', `${W}: cấn trừ mặc định khoản nhỏ hơn 2.000.000`);
    await pg.fill('#ct-a', '3000000'); await kb.press('Control+Enter'); await w(500);
    ok(/Tối đa 2\.000\.000đ/.test(await pg.getByTestId('ct-err').innerText().catch(() => '')), `${W}: vượt khoản nhỏ hơn → chặn`);
    ok(await noX(), `${W}: hộp cấn trừ không tràn`);
    await pg.fill('#ct-a', '500000'); await kb.press('Control+Enter'); await w(1800);
    ok(/BIÊN BẢN CẤN TRỪ/.test(await pg.locator('[data-modal]').last().innerText().catch(() => '')), `${W}: cấn trừ xong → mở in biên bản`);
    await shot('bb'); await esc(); await w(600);
    const sd = (await call('GET', 'purchase')).sup.find((x) => x.id === sid);
    ok((await call('GET', 'sales/customers')).find((x) => x.id === a)?.debt === 5500000 && /4\.000\.000/.test(await pg.getByTestId('dt-net').innerText()) && sd.cid === a, `${W}: máy chủ: nợ khách 5.500.000, ròng giữ 4.000.000, NCC "là khách"`);
    /* SĐT trùng khách khác */
    await pg.fill('#dt-n2', PB); await pg.getByTestId('dt-save').click(); await w(900);
    ok(/đã thuộc khách "Chị Mai/.test(await pg.getByTestId('dt-err').innerText().catch(() => '')), `${W}: SĐT trùng khách khác → chặn, nêu tên`);
    await pg.fill('#dt-n2', '');
    await pg.getByTestId('dt-arch').click(); await w(900);
    ok(/Còn nợ 5\.500\.000đ/.test(await pg.getByTestId('dt-err').innerText().catch(() => '')), `${W}: còn nợ → không lưu trữ`);
    for (const [s, t] of [['no', 'cled'], ['hd', 'dt-hd'], ['pk', 'dt-pk']]) {
      await pg.click(`[data-sub=${s}]`); await w(900);
      ok(await pg.getByTestId(t).isVisible() && await noX(), `${W}: tab con ${s} hiện, không tràn`);
    }
    await pg.click('[data-sub=no]'); await w(900);
    ok(/Cấn trừ với NCC/.test(await pg.getByTestId('cled').innerText()), `${W}: sổ nợ có phiếu cấn trừ`);
    /* tab Xe: thợ ngoài là khách */
    await pg.click('[data-tab=xe]'); await w(1200); await pg.click('[data-xk=th]'); await w();
    const xr = pg.locator('[data-x]', { hasText: NA }).first();
    ok(await xr.isVisible() && /là khách/.test(await xr.innerText()), `${W}: tab Xe · thợ: "là khách"`);
    ok(await noX(), `${W}: tab Xe không tràn`);
    await xr.locator('[data-tho-c]').click(); await w(1200);
    ok(new RegExp(NA).test(await pg.locator('[data-testid=dt-det] h2').innerText().catch(() => '')), `${W}: bấm "là khách" → hồ sơ khách`);
    /* tab NCC: là khách */
    await pg.click('[data-tab=ncc]'); await w(1200);
    if (!(await pg.getByTestId('sup-cust').isVisible().catch(() => false))) { if (W < 1024 && await pg.getByRole('button', { name: 'Danh sách' }).first().isVisible()) { await pg.getByRole('button', { name: 'Danh sách' }).first().click(); await w(); } await pg.click(`[data-sid="${sid}"]`); await w(900); }
    ok(new RegExp('là khách: ' + NA).test(await pg.getByTestId('sup-cust').innerText().catch(() => '')), `${W}: tab NCC (màn Mua hàng) hiện "là khách"`);
    await pg.getByTestId('sup-cust').click(); await w(1200);
    ok(await pg.locator('[data-tab=kh][aria-selected=true]').count() === 1 && new RegExp(NA).test(await pg.locator('[data-testid=dt-det] h2').innerText().catch(() => '')), `${W}: NCC → hồ sơ khách`);
    /* HĐ khách lẻ có SĐT → Tạo hồ sơ */
    await pg.evaluate((no) => { location.hash = '#/?hd=' + no; }, hw); await w(1500);
    if (await pg.locator('[data-testid=h-back]').count() === 0 && !(await pg.locator('[data-testid=h-detail]').isVisible())) await pg.locator('[data-testid=h-list] button').first().click(); await pg.getByTestId('h-more').click(); await w(200); ok(await pg.getByTestId('h-mk').isVisible(), `${W}: Hoá đơn khách lẻ có SĐT → nút Tạo hồ sơ từ SĐT này`);
    await pg.getByTestId('h-mk').click(); await w(1500);
    ok((await pg.inputValue('#nc-n')) === 'Anh Bảy ' + T && (await pg.inputValue('#nc-n0')).replace(/\D/g, '') === PW.replace(/\D/g, ''), `${W}: hộp Khách mới điền sẵn tên + SĐT`);
    await pg.getByTestId('nc-save').click(); await w(1800);
    await pg.click('[data-sub=hd]').catch(() => {}); await w(900);
    ok(new RegExp(hw).test(await pg.getByTestId('dt-walk').innerText().catch(() => '')), `${W}: hồ sơ mới hiện HĐ khách lẻ cùng SĐT (chỉ xem)`);
    /* Bán cho khách này */
    await pg.evaluate((cid) => { location.hash = '#/doi-tac?kh=' + cid; }, a); await w(1500);
    await pg.getByTestId('dt-sell').click(); await w(1200);
    ok((await pg.evaluate(() => location.hash)) === '#/' && new RegExp(NA).test(await pg.locator('body').innerText()), `${W}: Bán cho khách này → POS với khách đã chọn`);
    /* thẻ khách POS → Hồ sơ đầy đủ */
    await kb.press('Shift+F4'); await w(800);
    if (await pg.getByTestId('cc-full').isVisible().catch(() => false)) { await pg.getByTestId('cc-full').click(); await w(1500); }
    ok(new RegExp(NA).test(await pg.locator('[data-testid=dt-det] h2').innerText().catch(() => '')), `${W}: thẻ khách POS → Hồ sơ đầy đủ`);
    /* nhân viên */
    if (W === 1440) {
      await ctx.close(); ctx = await br.newContext({ viewport: { width: W, height: H } }); pg = await ctx.newPage(); kb = pg.keyboard; pg.on('pageerror', (e) => errs.push(e.message)); await login('Lan');
      await pg.evaluate((cid) => { location.hash = '#/doi-tac?kh=' + cid; }, a); await w(1800);
      ok(await pg.locator('#dt-grp').isDisabled() && await pg.locator('#dt-lim').isDisabled() && !(await pg.getByTestId('dt-adj').count()) && !(await pg.getByTestId('dt-ct').count())
        && !(await pg.getByTestId('dt-buy').count()) && !(await pg.getByTestId('dt-sup').count()) && !(await pg.getByTestId('dt-arch').count()), `${W}: nhân viên: nhóm / hạn mức khoá, không điều chỉnh / cấn trừ / doanh số / NCC / lưu trữ`);
      await pg.fill('#dt-memo', 'NV sửa ' + T); await pg.getByTestId('dt-save').click(); await w(1200);
      ok((await call('GET', 'sales/customers')).find((x) => x.id === a)?.memo === 'NV sửa ' + T, `${W}: nhân viên sửa ghi chú được`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message}`); await shot('err'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `dt1-real: ${fail} FAIL` : 'dt1-real: ALL PASS');
process.exit(fail ? 1 : 0);
