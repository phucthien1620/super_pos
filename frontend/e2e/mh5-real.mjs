/* MH-5 chiết khấu NCC theo kỳ trên MÁY CHỦ THẬT ("đồng ý MH-C5"): khai chương trình mốc tổng tiền (giao diện) + mốc số lượng (API),
   tiến độ ở NCC › Chiết khấu kỳ và hộp Nhập hàng ("sau phiếu này"), chốt kỳ trước → phiếu điều chỉnh giảm nợ, lịch sử;
   Việc cần làm "CK NCC" mở đúng NCC; chống tràn / cụm số không ngắt dòng ở 1440 + 390. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, now = new Date(), q0 = Math.floor(now.getMonth() / 3) * 3; /* giờ máy chạy bài = giờ máy chủ */
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const prevQ = iso(new Date(now.getFullYear(), q0 - 3, 5));
const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC CK MH5 ' + T, phone: '0271' + String(T).padStart(6, '0'), term: 30 })).id;
const pn = (uid, qty, invD) => call('POST', 'purchase/receipts', { uid: uid + T, sid, invD, lines: [{ pid: 'bang', vid: null, unit: 'cuộn', qty, price: 10000, dT: '%', dV: 0 }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
await pn('mh5a', 100, prevQ); /* quý trước 1.000.000 */
await pn('mh5b', 20, iso(now)); /* quý này 200.000 */
await call('POST', 'purchase/cks', { sid, name: 'Băng keo theo cuộn', per: 'q', kind: 'sl', items: [{ pid: 'bang', unit: 'cuộn', tiers: [{ at: 50, v: 1, u: '%' }, { at: 150, v: 250000, u: 'đ' }] }] });
const slp = (await call('GET', 'purchase')).ck.find((x) => x.sid === sid); /* quý trước 100 cuộn ≥ 50 → 1% × 1.000.000 = 10.000: chờ chốt */
const br = await chromium.launch(), errs = [];
pg0: for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=ck-prog], [data-testid=pn-ck], [data-modal] [data-testid=ce], [data-modal] [data-testid=cc]')].every((e) => e.scrollWidth <= e.clientWidth + 1));
  const oneLine = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=ck-prog] .whitespace-nowrap, [data-testid=pn-ck] .whitespace-nowrap')].every((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1));
  try {
    await pg.goto(BASE + '#/mua-hang?ck=' + sid); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    if (!(await pg.getByTestId('ck-new').count())) { await pg.goto(BASE + '#/mua-hang?ck=' + sid); await pg.reload(); await w(1500); await esc(); }
    ok(await pg.getByTestId('ck-new').count() === 1 && /NCC CK MH5/.test(await pg.getByTestId('sup-sum').innerText()), `${W}: #/mua-hang?ck= mở đúng NCC › Chiết khấu kỳ`);
    if (W === 1440) {
      await pg.getByTestId('ck-new').click(); await w(300);
      await pg.getByTestId('ce-ok').click(); await w(300);
      ok(/tên chương trình/.test(await pg.getByTestId('ce-err').innerText()), 'chương trình không tên → chặn');
      await pg.fill('#ce-name', 'Thưởng doanh số quý'); await pg.click('#ce-kind-tien'); await w(200);
      await pg.fill('#ce-a-t0', '500000'); await pg.fill('#ce-v-t0', '2'); await pg.press('#ce-v-t0', 'Tab');
      await pg.keyboard.press('Control+Enter'); await w(1500);
      ok(!(await pg.locator('[data-modal]').count()), 'Ctrl+Enter lưu chương trình mốc tổng tiền');
    }
    const box = pg.locator('[data-testid=ck-prog]', { hasText: 'Thưởng doanh số quý' });
    const bt = await box.innerText();
    ok(/đã nhập 200\.000/.test(bt) && /mốc kế 500\.000 → 2%/.test(bt) && /còn 300\.000/.test(bt), `${W}: mốc tiền: đã nhập 200.000 · mốc kế · còn 300.000`);
    const st = await pg.locator('[data-testid=ck-prog]', { hasText: 'Băng keo theo cuộn' }).innerText();
    ok(/20 cuộn/.test(st) && /mốc 50 cuộn → 1%/.test(st) && /còn 30 cuộn/.test(st), `${W}: mốc số lượng: 20 cuộn · mốc 50 · còn 30`);
    ok(await noX() && await oneLine(), `${W}: tab Chiết khấu kỳ không tràn, cụm số không ngắt dòng`);
    if (W === 1440) {
      const due = box.getByTestId('ck-due');
      ok(/tính được 20\.000đ/.test(await due.innerText()), 'quý trước 1.000.000 đạt 2% → tính được 20.000đ, nút Chốt kỳ');
      const d0 = (await call('GET', 'purchase')).rc.filter((r) => r.sid === sid).reduce((a, r) => a + r.payable - r.paid, 0);
      await due.getByTestId('ck-chot').click(); await w(300);
      await pg.fill('#cc-amt', '18000'); await pg.getByTestId('cc-ok').click(); await w(300);
      ok(/ghi lý do/.test(await pg.getByTestId('cc-err').innerText()), 'chốt: số khác máy tính mà chưa ghi lý do → chặn');
      ok(await noX(), 'hộp Chốt kỳ không tràn');
      await pg.fill('#cc-why', 'NCC trừ hàng lỗi'); await pg.getByTestId('cc-ok').click(); await w(1500);
      const S = await call('GET', 'purchase'), d1 = S.rc.filter((r) => r.sid === sid).reduce((a, r) => a + r.payable - r.paid, 0), adj = S.adj.find((a) => a.sid === sid);
      ok(adj && adj.amt === -18000 && /Chiết khấu NCC/.test(adj.why) && d1 === d0 - 18000, `chốt trừ nợ → ${adj?.no} giảm 18.000, nợ ${d0} → ${d1}`);
      ok(!(await box.getByTestId('ck-due').count()) && /18\.000đ/.test(await box.getByTestId('ck-hist').innerText()) && /NCC trừ hàng lỗi/.test(await box.getByTestId('ck-hist').innerText()), 'kỳ đã chốt: hết nút Chốt, lịch sử có số + lý do');
    }
    /* hộp Nhập hàng: "sau phiếu này" */
    await pg.getByTestId('sup-sum').locator('button', { hasText: 'Nhập hàng' }).click(); await w(800);
    if (!(await pg.locator('#pn-f').count())) { await kb.press('Escape'); await w(500); } /* có nháp (dùng chung máy chủ) → Esc = lập mới */
    await pg.fill('#pn-f', 'BKN-10'); await kb.press('Enter'); await w(400);
    await pg.locator('[id^=pn-q-]').first().fill('40'); await kb.press('Enter'); await w(300);
    await pg.locator('[id^=pn-p-]').first().fill('10000'); await kb.press('Tab'); await w(500);
    const ck = await pg.getByTestId('pn-ck').innerText({ timeout: 5000 }).catch(async () => 'KHÔNG CÓ pn-ck · ' + (await pg.locator('[data-modal]').last().innerText()).slice(0, 300));
    ok(/sau phiếu này 600\.000/.test(ck) && /đạt 500\.000 → 2%/.test(ck) && /60 cuộn/.test(ck), `${W}: hộp Nhập hàng: 200.000 → sau phiếu này 600.000 · đạt 2% · băng keo 60 cuộn${/sau phiếu này 600\.000/.test(ck) ? "" : " · " + ck.replace(/\s+/g, " ").slice(0, 400)}`);
    ok(await noX() && await oneLine(), `${W}: khối Chiết khấu kỳ trong hộp Nhập hàng không tràn, không ngắt dòng`);
    await esc();
    if (await pg.locator('[data-modal]').count()) await esc();
    /* Việc cần làm (POS) */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(800); await esc();
    await kb.press('Alt+j'); await w(800);
    const r = pg.locator(`[data-rid="ck-chot-${slp.id}"]`);
    ok(await r.count() === 1 && /CK NCC/.test(await r.innerText()) && /chưa chốt · tính được 10\.000đ/.test(await r.innerText()), `${W}: Việc cần làm có "CK NCC · kỳ đã hết, chưa chốt · 10.000đ"`);
    await r.getByTestId('rem-go').click(); await w(1200);
    ok(await pg.getByTestId('ck-new').count() === 1, `${W}: nút Mở → Mua hàng › NCC › Chiết khấu kỳ`);
  } catch (e) { ok(false, W + ' lỗi: ' + e.message); await ctx.close(); continue pg0; }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
