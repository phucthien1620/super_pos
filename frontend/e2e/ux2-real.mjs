/* UX-2 trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME UX-2" + "đồng ý" 2026-11-19, wireframes/ux-2.html), 1440 / 390 / 320:
   tối đa 2 lớp hộp (PIN / duyệt không tính) · lớp 3+ thành bước trong hộp phụ: ‹ Quay lại + dòng đang ở đâu · Esc lùi 1 bước, con trỏ về nút vừa bấm
   · Điều chỉnh nợ nhớ chữ đang gõ · bước gõ dở: Esc hỏi "Bỏ thay đổi?" · ✕ đóng cả hộp phụ · điện thoại: hộp phụ chừa mép hộp chính
   Chuỗi: Thẻ khách › Sổ nợ › Đối chiếu › Điều chỉnh · Báo giá · Đơn đặt › Giao đợt mới › Bảng phí khu vực. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const T = Date.now() % 100000, { call } = await asUser('Chủ');
const cid = 'cux2' + T, cname = 'Anh Tâm ux2 ' + T;
await call('POST', 'sales/customers', { id: cid, name: cname, type: 'than', member: false, group: 'Lẻ', phone: '0903 222 ' + String(T).slice(-3).padStart(3, '0'), limit: 0 });
await call('POST', 'sales/adjs', { cid, amt: 2450000, why: 'Nợ đầu kỳ', dau: true });
const dh = (await call('POST', 'docs', { uid: 'ux2' + T, kind: 'order', cid, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 2, price: 24000 }], dep: 0 })).doc.no;

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 350) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const lay = () => pg.locator('[data-modal]:not([data-ovl]):not([data-step])').count();
  let maxL = 0; const tick = async () => { maxL = Math.max(maxL, await lay()); };
  const top = () => pg.locator('[data-modal]').last();
  const title = async () => ((await top().locator('b').first().textContent()) ?? '').trim();
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    /* chuỗi 1 · Thẻ khách › Sổ nợ › Đối chiếu › Điều chỉnh */
    await kb.press('F4'); await w(); await kb.type('ux2 ' + T); await w(600); await pg.locator('[data-testid=cust-list] button').first().click(); await w();
    if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
    await kb.press('Shift+F4'); await pg.waitForSelector('[data-testid=cc-led]'); await w();
    await pg.click('[data-testid=cc-led]'); await pg.waitForSelector('[data-testid=cled]'); await w(); await tick();
    if (W < 640) {
      const t2 = await top().evaluate((el) => el.getBoundingClientRect().top);
      ok(t2 >= 40, `${W}: điện thoại: hộp phụ (Sổ nợ) trượt từ dưới, chừa mép hộp chính (top ${Math.round(t2)}px)`);
    }
    const r2 = await top().evaluate((el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); });
    await pg.click('[data-testid=cl-rcn]'); await pg.waitForSelector('[data-testid=rcn]'); await w(); await tick();
    const s3 = await top().getAttribute('data-step'), cr3 = await pg.locator('[data-testid=m-crumb]').last().textContent();
    const r3 = await top().evaluate((el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); });
    ok(s3 === '3' && /^Sổ nợ › Đối chiếu & chốt công nợ$/.test(cr3.trim()) && r3 === r2, `${W}: Đối chiếu là bước 3 trong hộp phụ, đúng khung Sổ nợ, dòng đang ở đâu "${cr3.trim()}"`);
    const end = +(await pg.getByTestId('rcn-end').innerText()).replace(/\D/g, ''), want = new Intl.NumberFormat('vi-VN').format(end - 50000);
    await pg.fill('#rcn-amt', want); await pg.fill('#rcn-who', 'Anh Tâm'); await w();
    await pg.click('[data-testid=rcn-adj]'); await pg.waitForSelector('[data-testid=adj]'); await w(); await tick();
    ok(await top().getAttribute('data-step') === '4' && /Đối chiếu & chốt công nợ › ± Điều chỉnh nợ/.test(await pg.locator('[data-testid=m-crumb]').last().textContent()), `${W}: Điều chỉnh là bước 4, vẫn trong hộp phụ`);
    await pg.fill('#adj-wx', 'ghi chú ux2'); await w(200);
    await kb.press('Escape'); await w();
    ok(/Đối chiếu/.test(await title()) && await pg.evaluate(() => document.activeElement?.dataset.testid) === 'rcn-adj', `${W}: Esc lùi 1 bước về Đối chiếu, con trỏ về nút vừa bấm`);
    ok(await pg.inputValue('#rcn-amt') === want, `${W}: Đối chiếu còn số đã gõ`);
    await kb.press('Enter'); await pg.waitForSelector('[data-testid=adj]'); await w();
    ok(await pg.inputValue('#adj-wx') === 'ghi chú ux2', `${W}: vào lại Điều chỉnh: ghi chú đã gõ còn`);
    await top().getByTestId('m-back').click(); await w();
    await kb.press('Escape'); await w();
    ok(await pg.locator('[data-ask]').count() === 1 && /Đối chiếu/.test(await title()), `${W}: Esc ở bước Đối chiếu đã gõ dở → hỏi "Bỏ thay đổi?"`);
    ok(await pg.evaluate(() => document.activeElement?.dataset.testid) === 'ask-no', `${W}: con trỏ ở nút Gõ tiếp`);
    await kb.press('Escape'); await w();
    ok(!(await pg.locator('[data-ask]').count()) && /Đối chiếu/.test(await title()), `${W}: Esc lần nữa = Gõ tiếp, vẫn ở Đối chiếu`);
    await pg.click('[data-testid=rcn-adj]'); await pg.waitForSelector('[data-testid=adj]'); await w();
    await pg.click('[data-testid=adj-ok]'); await w(1200);
    ok(/Đối chiếu/.test(await title()) && !(await pg.locator('[data-testid=rcn-lech]').count()), `${W}: ghi điều chỉnh → về Đối chiếu, hết lệch`);
    ok(await noH(), `${W}: không tràn ngang`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/ux2-${W}.png` }).catch(() => {});
    await top().getByTestId('m-closeall').click(); await w();
    if (await pg.locator('[data-ask]').count()) { await pg.click('[data-testid=ask-yes]'); await w(); }
    ok(await pg.locator('[data-modal]').count() === 1 && await pg.getByTestId('cc-body').count() === 1, `${W}: ✕ ở bước đóng cả hộp phụ, còn thẻ khách`);
    await kb.press('Escape'); await w();
    /* chuỗi 2 · Báo giá · Đơn đặt › Giao đợt mới › Bảng phí */
    await kb.press('Alt+q'); await pg.waitForSelector('#dq2'); await top().getByRole('tab', { name: /Đơn đặt/ }).click(); await w(); await pg.fill('#dq2', dh); await w(500);
    await top().locator('button', { hasText: dh }).first().click(); await w();
    await pg.click('#dd-ship'); await pg.waitForSelector('#b-later'); await w(); await tick();
    await top().getByRole('radio', { name: 'Giao tận nơi' }).click(); await w();
    await pg.fill('#rv-addr', '12 Lê Lợi ux2'); await pg.click('#zn-edit'); await pg.waitForSelector('[data-testid=zones-ed]'); await w(); await tick();
    ok(await top().getAttribute('data-step') === '3' && /(Giao hàng|Giao \/ lấy lần này) › Bảng phí giao theo khu vực/.test(await pg.locator('[data-testid=m-crumb]').last().textContent()), `${W}: Bảng phí là bước trong hộp Giao hàng`);
    await top().locator('input').first().fill('Nội thành ux2'); await w(200);
    await kb.press('Escape'); await w();
    ok(await pg.locator('[data-ask]').count() === 1, `${W}: Bảng phí gõ dở, Esc → hỏi "Bỏ thay đổi?"`);
    await pg.click('[data-testid=ask-yes]'); await w();
    ok(/Giao hàng|Giao \/ lấy lần này/.test(await title()) && await pg.inputValue('#rv-addr') === '12 Lê Lợi ux2', `${W}: Bỏ → về Giao hàng, địa chỉ đã gõ còn`);
    await pg.click('#zn-edit'); await pg.waitForSelector('[data-testid=zones-ed]'); await w(); await pg.click('#zn-save'); await w();
    ok(/Giao hàng|Giao \/ lấy lần này/.test(await title()) && await pg.inputValue('#rv-addr') === '12 Lê Lợi ux2', `${W}: Lưu bảng phí → về Giao hàng, địa chỉ còn`);
    if (W === 1440) { /* Tab không lọt ra ngoài bước, viền focus thấy */
      await pg.click('#zn-edit'); await pg.waitForSelector('[data-testid=zones-ed]'); await w();
      let out = false, ring = true;
      for (let i = 0; i < 12; i++) {
        await kb.press('Tab');
        const r = await pg.evaluate(() => { const a = document.activeElement, b = [...document.querySelectorAll('[data-modal]')].pop(), s = getComputedStyle(a); return [b.contains(a), a.matches(':focus-visible') && (s.outlineStyle !== 'none' || s.boxShadow !== 'none')]; });
        out ||= !r[0]; ring &&= r[1];
      }
      ok(!out && ring, '1440: Tab chỉ chạy trong bước trên cùng, luôn thấy viền focus');
      await kb.press('Escape'); await w();
    }
    ok(maxL <= 2, `${W}: lúc nào cũng tối đa 2 lớp hộp (đo được ${maxL})`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/ux2-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
