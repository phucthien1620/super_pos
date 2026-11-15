/* NL-1C1…C3 trên MÁY CHỦ THẬT ("đồng ý NL-1C1…C3"), 1440 / 390 / 320: Chủ ở hồ sơ khách (tab Người lấy hàng) thêm người (Enter, thiếu tên báo lỗi, trùng SĐT chặn), Ngưng;
   Lan ở POS: ô "Người lấy" (3 số cuối SĐT, ↑ ↓ Enter), ghi nợ khi chưa chọn → báo; người chỉ lấy hàng đã trả → cần PIN; người được ghi nợ → lưu, HĐ ghi người lấy;
   hồ sơ tab Hoá đơn lọc theo người lấy. Tên / số là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844], [320, 700]]) {
  const C = await call('POST', 'sales/customers', { name: `Cty Xây dựng Hoà Bình NL1 ${W} ${T}`, type: 'than', phone: '028' + String(W).padStart(4, '0') + String(T).padStart(5, '0').slice(-4), limit: 20000000 });
  const P1 = '0912' + String(T).slice(-3) + String(W).padStart(4, '0').slice(-3), P2 = '0987' + String(T).slice(-3) + String(W + 1).padStart(4, '0').slice(-3);
  let ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.scrollWidth <= m.clientWidth + 1));
  const login = async (who) => { pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc(); };
  try {
    await login('Chủ');
    await pg.evaluate((id) => { location.hash = '#/doi-tac?kh=' + encodeURIComponent(id); }, C.id); await w(1500);
    await pg.click('[data-sub=nl]'); await w(400);
    ok(await pg.isChecked('#nl-only') && /Chưa có người/.test(await pg.getByTestId('dt-nl').innerText()), `${W}: C1 tab Người lấy hàng: trống, "chỉ người trong danh sách được ghi nợ" bật sẵn (khách có hạn mức)`);
    await pg.focus('#nl-fn'); await kb.press('Enter'); await w(200);
    ok(/Gõ tên/.test(await pg.getByTestId('dt-nl').innerText()) && await pg.evaluate(() => document.activeElement?.id === 'nl-fn'), `${W}: C1 thiếu tên → báo lỗi, focus ô tên`);
    await kb.type('Anh Toàn'); await pg.fill('#nl-fp', P1); await pg.fill('#nl-fg', 'Tài xế'); await pg.check('input[name=nl-q] >> nth=1'); await pg.focus('#nl-fp'); await kb.press('Enter'); await w(1000);
    await pg.fill('#nl-fn', 'Em Phúc'); await pg.fill('#nl-fp', P2); await pg.focus('#nl-fp'); await kb.press('Enter'); await w(1000);
    ok(await pg.locator('[data-testid=nl-list] [data-p]').count() === 2 && /được ghi nợ/.test(await pg.locator('[data-p=p1]').innerText()) && /chỉ lấy hàng đã trả/.test(await pg.locator('[data-p=p2]').innerText()), `${W}: C1 thêm 2 người, quyền đúng`);
    await pg.fill('#nl-fn', 'Trùng'); await pg.fill('#nl-fp', P1); await pg.click('#nl-add'); await w(800);
    ok(/đã có trong danh sách/.test(await pg.getByTestId('dt-nl').innerText()), `${W}: C1 trùng SĐT → máy chủ chặn`);
    ok(await fit(), `${W}: tab Người lấy hàng không tràn`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/nl1-${W}-tab.png` }).catch(() => {});
    /* C2 POS: nhân viên Lan */
    await ctx.close(); ctx = await br.newContext({ viewport: { width: W, height: H } }); pg = await ctx.newPage(); kb = pg.keyboard;
    await login('Lan');
    await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(C.name); await w(300); await pg.locator('[data-testid=cust-list] button', { hasText: C.name }).click(); await w(400);
    await pg.fill('#q', 'keo'); await w(500); await kb.press('Enter'); await w(600); await esc();
    if (W < 1024 && !(await pg.locator('#nl-q').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); }
    ok(await pg.getByTestId('nl-box').isVisible() && /Chưa chọn người lấy/.test(await pg.getByTestId('nl-who').innerText()), `${W}: C2 khách có danh sách → giỏ có ô "Người lấy"`);
    await pg.focus('#nl-q'); await kb.type(P2.slice(-3), { delay: 80 }); await w(300);
    ok(await pg.locator('#nl-ops [role=option]').count() === 2 && /Em Phúc/.test(await pg.locator('#nl-ops [role=option]').first().innerText()), `${W}: C2 gõ 3 số cuối SĐT → lọc ra Em Phúc (+ Người khác…)`);
    await kb.press('ArrowDown'); await kb.press('ArrowUp'); await kb.press('Enter'); await w(300);
    ok(/Người lấy: Em Phúc · 0987 \*\*\* \d{3} · chỉ lấy hàng đã trả/.test(await pg.getByTestId('nl-who').innerText()), `${W}: C2 ↑ ↓ Enter chọn, SĐT che giữa`);
    ok(await fit(), `${W}: giỏ có ô Người lấy không tràn`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/nl1-${W}-pos.png` }).catch(() => {});
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300);
    await pg.click('[data-pm=debt]'); await w(300);
    ok(/chỉ lấy hàng đã trả/.test(await pg.getByTestId('pay-why').innerText()) && await pg.getByTestId('nl-pin').isVisible(), `${W}: C2 ghi nợ cho người chỉ lấy hàng đã trả → chặn, nút PIN`);
    await kb.press('Escape'); await w(300); await esc();
    if (W < 1024 && !(await pg.locator('#nl-q').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); }
    await pg.focus('#nl-q'); await kb.type('Toàn', { delay: 80 }); await w(300); await kb.press('Enter'); await w(300);
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300); await pg.click('[data-pm=debt]'); await w(300);
    await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-go]', { timeout: 8000 }); await pg.getByTestId('rcp-go').click(); await w(1500); await esc();
    const inv = (await call('GET', 'sales/invoices')).invoices.filter((x) => x.cid === C.id).pop();
    ok(inv && inv.pick?.n === 'Anh Toàn', `${W}: C2 người được ghi nợ → lưu HĐ ${inv?.no}, ghi người lấy Anh Toàn`);
    /* C4 Số đơn khách: Chủ bật bắt buộc → POS thiếu số đơn chặn thanh toán; gõ số đơn → HĐ ghi số đơn */
    await call('POST', `sales/customers/${C.id}/pick`, { op: 'po', v: true }); await pg.reload(); await w(2000); await esc();
    await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(C.name); await w(300); await pg.locator('[data-testid=cust-list] button', { hasText: C.name }).click(); await w(400);
    await pg.fill('#q', 'keo'); await w(500); await kb.press('Enter'); await w(600); await esc();
    if (W < 1024 && !(await pg.locator('#po-in').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); }
    ok(await pg.getByTestId('po-box').isVisible() && /bắt buộc/.test(await pg.getByTestId('po-box').innerText()), `${W}: C4 khách bắt buộc → giỏ có ô "Số đơn khách"`);
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300);
    ok(await pg.getByTestId('po-need').isVisible() && await pg.isDisabled('#py-ok'), `${W}: C4 thiếu số đơn → chặn thanh toán`);
    await kb.press('Escape'); await w(300); await esc();
    if (W < 1024 && !(await pg.locator('#po-in').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); }
    await pg.fill('#po-in', 'PO-' + T); await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300); await kb.press('Alt+1'); await w(300);
    await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-go]', { timeout: 8000 }); await pg.getByTestId('rcp-go').click(); await w(1500); await esc();
    ok((await call('GET', 'sales/invoices')).invoices.filter((x) => x.cid === C.id).pop()?.po === 'PO-' + T, `${W}: C4 HĐ ghi Số đơn khách PO-${T}`);
    /* C3 hồ sơ tab Hoá đơn */
    await pg.evaluate((id) => { location.hash = '#/doi-tac?kh=' + encodeURIComponent(id); }, C.id); await w(1500);
    await pg.click('[data-sub=hd]'); await w(500);
    ok(/người lấy: Anh Toàn/.test(await pg.getByTestId('dt-hd').innerText()) && await pg.locator('#hd-who').count() === 1, `${W}: C3 tab Hoá đơn có "người lấy", lọc theo người`);
    ok(await fit(), `${W}: không tràn ngang`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/nl1-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
