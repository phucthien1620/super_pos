/* Kho K1 với MÁY CHỦ THẬT ("đồng ý K1-1…K1-4"). Chạy qua e2e/real.sh. Chủ 1440 · nhân viên (Lan) 390.
   + Đợt kiểm bằng ô phạm vi (NCC theo phiếu nhập + Tìm theo Hàng, giao Lan) · Lan: chỉ việc của mình, không thấy NCC / ghi chú / tồn máy, quét mã +1, gõ số, Xong đếm
   · POS bán trong lúc đếm → tồn sau duyệt = đếm + biến động · lệch lớn chỉ Chủ, PIN → phiếu ĐC · Xuất huỷ + huỷ phiếu (PIN Chủ) · Thẻ kho cân, mở từ hồ sơ hàng · Báo kho có Việc kiểm kho. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, NCC = 'NCC Kho ' + T;
const sp = await call('POST', 'purchase/suppliers', { name: NCC });
await call('POST', 'purchase/receipts', { uid: 'kho-pn-' + T, sid: sp.id, lines: [{ pid: 'ong', vid: '21', unit: 'cây', qty: 1, price: 26000, dT: '%', dV: 0, upd: false }],
  dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
const stockOf = async (pid, vid = '') => (await call('GET', `stock/card?pid=${pid}&vid=${vid}&from=2000-01-01`)).close;
const num = (s) => +String(s).replace(/−/g, '-').replace(/[^\d,-]/g, '').replace(',', '.');
const br = bang(await chromium.launch());
const login = async (pg, who, hash) => {
  const kb = pg.keyboard;
  await pg.goto(BASE + hash); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
  await pg.evaluate((h) => { location.hash = '#/'; setTimeout(() => { location.hash = h; }, 200); }, hash); await pg.waitForTimeout(900);
};
const cx1 = await br.newContext({ viewport: { width: 1440, height: 900 } }), A = await edPg(cx1), errs = [];
A.on('pageerror', (e) => errs.push('Chủ: ' + e.message)); A.on('dialog', (d) => d.accept());
const kb = A.keyboard, w = (t = 400, p = A) => p.waitForTimeout(t), toast = async (p = A) => (await p.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
let NO = '';
try {
  await login(A, 'Chủ', '#/kho');
  ok((await A.locator('[data-testid=kho-tabs] [role=tab]').count()) === 4 && (await A.locator('[data-testid=kho-tabs] [aria-selected=true]').innerText()).includes('Tổng quan'), '1440 Chủ: #/kho có 4 tab, mở Tổng quan (KHO-2)');
  await A.click('[data-tab=kk]'); await A.waitForTimeout(400); /* KHO-2: sang Kiểm kho */
  /* tạo đợt */
  await kb.press('Alt+n'); await w(800);
  ok((await A.evaluate(() => document.activeElement?.id)) === 'sc-q' && /Chưa chọn phạm vi/.test(await A.getByTestId('sum-sc').innerText()), '1440 Alt+N: con trỏ ở ô Phạm vi, "Chưa chọn phạm vi"');
  await A.fill('#sc-q', 'kho ' + T); await w();
  ok(/^☐ /.test(await A.locator('#sc-dd [role=option]').first().innerText()) && (await A.locator('#sc-dd').isVisible()), '1440 gõ tên NCC: danh sách xổ có ☐ ' + NCC);
  await kb.press('Enter'); await w(600);
  ok(new RegExp('NCC: ' + NCC).test(await A.getByTestId('sum-sc').innerText()) && (await A.locator('[data-testid=nw-pv] input[data-id="ong|21"]').count()) === 1, '1440 Enter: "Đã chọn: NCC: …", danh sách có Ống Ø21 (nhập từ NCC)');
  await kb.press('Alt+5'); await w(); await A.fill('#sc-q', 'keo dan'); await w();
  ok(!(await A.locator('#sc-dd [role=option][data-all]').evaluateAll((e) => e.some((x) => x.className.includes('bg-fg')))), '1440 gõ trong Tìm theo Hàng: con trỏ không đứng ở dòng "Chọn tất cả" (Enter = món khớp đầu)');
  await A.locator('#sc-dd [role=option][data-v="keo"]').dispatchEvent('mousedown'); await w(500);
  ok(/Hàng: Keo dán ống/.test(await A.getByTestId('sum-sc').innerText()) && (await A.locator('[data-testid=nw-pv] input[data-id="keo|"]').count()) === 1, '1440 Alt+5 Tìm theo Hàng: thêm Keo dán ống');
  await A.fill('#sc-q', ''); await w();
  ok(/^☑ Keo dán ống/.test(await A.locator('#sc-dd [role=option]').nth(1).innerText()) && /Chọn tất cả/.test(await A.locator('#sc-dd [role=option]').first().innerText()), '1440 Tìm theo Hàng, ô trống: dòng "Chọn tất cả" + ☑ Keo lên đầu');
  await kb.press('Escape'); await w();
  ok((await A.locator('[data-modal]').count()) === 1 && !(await A.locator('#sc-dd').isVisible()), '1440 Esc ở ô trống: đóng danh sách xổ, hộp vẫn mở');
  const n0 = +(await A.getByTestId('nw-n').innerText());
  await A.click('#who-q'); await A.fill('#who-q', 'lan'); await w(); await kb.press('Enter'); await w();
  ok(/Người đếm:\s*Chủ, Lan/.test(await A.getByTestId('sum-who').innerText()), '1440 Người đếm: gõ "lan" Enter → "Chủ, Lan ▾"');
  await A.fill('#nw-note', 'nghi giao thiếu ' + T); await kb.press('Control+Enter'); await w(1200);
  NO = (/Đã tạo (KK\d{6})/.exec(await toast()) ?? [])[1] ?? '';
  ok(!!NO && (await A.locator(`[data-testid=kk-list] tr[data-no=${NO}][data-st=dem]`).count()) === 1, `1440 Ctrl+Enter tạo ${NO} (${n0} món, Đang đếm)`);
} catch (e) { ok(false, '1440 Chủ tạo đợt lỗi: ' + e.message); }
/* nhân viên Lan đếm trên điện thoại */
const cx2 = await br.newContext({ viewport: { width: 390, height: 844 } }), B = await edPg(cx2);
B.on('pageerror', (e) => errs.push('Lan: ' + e.message)); B.on('dialog', (d) => d.accept());
const keo0 = await stockOf('keo');
try {
  await login(B, 'Lan', '#/kho');
  ok((await B.getByTestId('kho-nv').count()) === 1 && !(await B.getByTestId('kho-tabs').count()) && (await B.locator(`[data-testid=kk-my] [data-no=${NO}]`).count()) === 1, '390 Lan: không có tab, "Việc kiểm kho của tôi" có ' + NO);
  await B.locator(`[data-testid=kk-my] [data-no=${NO}] button`).click(); await w(1200, B);
  const body = await B.locator('main').innerText();
  ok(!body.includes(NCC) && !body.includes('nghi giao thiếu') && !/máy:/.test(body) && !(await B.getByTestId('kk-scope').count()), '390 Lan: màn đếm không có NCC / ghi chú riêng / tồn máy (đếm mù)');
  for (let i = 0; i < 2; i++) { await B.fill('#kk-scan', '0893100000001'); await B.keyboard.press('Enter'); await w(900, B); }
  ok((await B.inputValue('#c-keo\\|')) === '2', '390 quét mã keo 2 lần: 2');
  await B.fill('#c-ong\\|21', '7'); await B.keyboard.press('Enter'); await w(900, B);
  ok((await B.inputValue('#c-ong\\|21')) === '7' && (await B.getByTestId('kk-n').innerText()) === '2', '390 gõ 7 ở Ống Ø21, Enter: đã đếm 2 món');
  ok(await B.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '390 không tràn ngang');
  await B.evaluate(() => { location.hash = '#/mua-hang'; }); await w(1500, B);
  await B.locator('button, [role=tab]', { hasText: 'Cần mua' }).first().click(); await w(800, B);
  await B.locator('button', { hasText: 'Báo kho' }).first().click(); await w(1200, B);
  ok(new RegExp(NO).test(await B.getByTestId('bk-kk').innerText()), '390 ⚠ Báo kho: mục "Việc kiểm kho của tôi" có ' + NO);
  await B.getByTestId('bk-kk').locator('a').first().click(); await w(1500, B);
  ok(/#\/kho\?kk=/.test(B.url()) && (await B.locator('#kk-scan').count()) === 1, '390 bấm việc kiểm kho trong Báo kho: mở màn đếm');
  /* POS bán 1 keo trong lúc đếm */
  await call('POST', 'sales/invoices', { uid: 'kho-ban-' + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { cash: 24000 }, discount: { type: 'vnd', val: 0 } });
  await B.keyboard.press('Alt+d'); await w(1200, B);
  ok(new RegExp(`Đã gửi ${NO} cho Chủ duyệt`).test(await toast(B)) && !(await B.locator(`[data-testid=kk-my] [data-no=${NO}]`).count()), '390 Alt+D: gửi Chủ duyệt, hết khỏi việc của tôi');
  /* Báo kho có mục Việc kiểm kho (đợt khác vẫn đang đếm thì hiện; đợt vừa gửi thì không) */
} catch (e) { ok(false, '390 Lan đếm lỗi: ' + e.message); }
/* Chủ duyệt */
try {
  await A.locator(`[data-testid=kk-list] tr[data-no=${NO}] button`).click(); await w(1500);
  const cell = async (k, c) => A.locator(`[data-testid=kk-diff] tr[data-id="${k}"] [data-c=${c}]`).innerText();
  const sys = num(await cell('keo|', 'sys')), d = num(await cell('keo|', 'd')), mv = num(await cell('keo|', 'mv')), neu = num(await cell('keo|', 'neu'));
  ok(sys === keo0 && d === 2 - keo0 && mv === -1 && neu === 1, `1440 chênh lệch keo: máy lúc đếm ${sys}, lệch ${d}, biến động sau ${mv} (bán 1), tồn sau duyệt ${neu}`);
  ok((await A.getByTestId('kk-big').count()) === 1, '1440 lệch lớn: chỉ Chủ duyệt');
  await A.click('#kk-ok'); await w(800);
  ok(!(await A.locator('[data-modal] [role=radio]', { hasText: 'Cô Hoa' }).count()), '1440 hộp PIN: không có Người nhà');
  await A.fill('#pin-in', '204816'); await kb.press('Enter'); await w(1500);
  ok(/Đã duyệt .* ĐC-\d{4}/.test(await toast()) && (await stockOf('keo')) === 1, '1440 duyệt PIN Chủ: phiếu ĐC, tồn keo = 1');
} catch (e) { ok(false, '1440 Chủ duyệt lỗi: ' + e.message); }
/* xuất huỷ + huỷ phiếu */
try {
  await kb.press('Alt+h'); await w(800); await kb.press('Alt+x'); await w(800);
  await A.fill('#xh-q', 'keo dan'); await w(400); await kb.press('Enter'); await w(500);
  await A.locator('[data-testid=xh-lines] tr[data-id="keo|"] select').selectOption('thùng'); await w(300);
  await A.selectOption('#xh-why', 'Khác…'); await kb.press('Control+Enter'); await w(600);
  ok(/Ghi lý do/.test(await A.locator('[data-modal]').last().innerText()), '1440 lý do "Khác…" để trống: chặn');
  await A.fill('#xh-why2', 'Vỡ e2e'); await kb.press('Control+Enter'); await w(1200);
  const xno = (/Đã lưu (XH\d{6})/.exec(await toast()) ?? [])[1];
  ok(!!xno && (await stockOf('keo')) === 1 - 24, `1440 phiếu xuất 1 thùng = 24 lon (${xno}): tồn keo −24 (vượt tồn vẫn lưu)`);
  await A.locator(`[data-testid=xh-list] tr[data-no=${xno}] button`, { hasText: 'Huỷ phiếu' }).click(); await w(700);
  await A.fill('#pin-in', '204816'); await kb.press('Enter'); await w(1500);
  ok(/phiếu ngược XH\d{6}/.test(await toast()) && (await stockOf('keo')) === 1 && /đã huỷ bằng/.test(await A.locator(`tr[data-no=${xno}]`).innerText()), '1440 huỷ phiếu (PIN Chủ): phiếu ngược, tồn keo lại 1');
} catch (e) { ok(false, '1440 xuất huỷ lỗi: ' + e.message); }
/* thẻ kho: mở từ hồ sơ hàng */
try {
  await A.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1500);
  await A.locator('#sp-t tr[data-id="keo"]').hover(); await A.click('[aria-label="Mở hồ sơ Keo dán ống"]'); await A.waitForSelector('[data-testid=ed]'); await w(500);
  const [tab] = await Promise.all([A.context().waitForEvent('page'), A.getByTestId('e-tk').first().click()]); await tab.waitForLoadState(); await w(1500);
  ok(/#\/kho\?tk=keo/.test(tab.url()) && await A.getByTestId('ed').isVisible(), '1440 hồ sơ hàng › "Thẻ kho ›": mở tab mới #/kho thẻ kho của Keo, hộp sửa hàng vẫn giữ nguyên (không mất chữ đang gõ)');
  await tab.close(); await A.goto(A.url().replace(/#.*/, '') + '#/kho?tk=keo'); await w(2000);
  ok((await A.inputValue('#tk-item')) !== '', '1440 #/kho?tk=keo: thẻ kho của Keo');
  /* lỗi người dùng báo 2026-10-28: dòng phụ kết quả tìm in mọi mã vạch của cả hàng (mã nội bộ 828… rất dài) */
  await A.fill('#tk-item', 'ong'); await w(600);
  const opts = await A.locator('[role=listbox][aria-label="Hàng / loại"] [role=option]').allInnerTexts();
  ok(opts.length > 0 && opts.every((t) => t.length < 90 && !/(828|20)\d{9}/.test(t)) && opts.some((t) => /tồn/.test(t)), '1440 Thẻ kho › tìm "ong": dòng phụ gọn (mã SP loại · tồn), không in chuỗi mã vạch · ' + opts[0]?.replace(/\s+/g, ' '));
  await A.fill('#tk-item', '0893100000001'); await w(600);
  ok(/Keo dán ống/.test((await A.locator('[role=listbox][aria-label="Hàng / loại"] [role=option]').allInnerTexts()).join(' ')), '1440 quét mã vạch Keo vẫn tìm ra (mã vạch chỉ để tìm, không hiện)');
  await A.keyboard.press('Escape'); await w(300);
  await A.locator('[data-testid=tk-r] [data-r=all]').click(); await w(1200);
  const o = num(await A.locator('[data-testid=tk-open] [data-c=b]').innerText()), cl = A.locator('[data-testid=tk-close]');
  const ti = num(await cl.locator('[data-c=i]').innerText()), to = num(await cl.locator('[data-c=o]').innerText()), c = num(await cl.locator('[data-c=b]').innerText());
  ok(Math.abs(o + ti - to - c) < 1e-9 && c === 1 && (await A.locator('[data-testid=tk] tr', { hasText: 'Kiểm kho' }).count()) >= 1 && (await A.locator('[data-testid=tk] tr', { hasText: 'Huỷ phiếu xuất' }).count()) >= 1,
    `1440 Thẻ kho keo (Tất cả): đầu ${o} + nhập ${ti} − xuất ${to} = cuối ${c}; có dòng Kiểm kho, Huỷ phiếu xuất`);
} catch (e) { ok(false, '1440 thẻ kho lỗi: ' + e.message); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
