/* RS-3 trên MÁY CHỦ THẬT ("đồng ý theo khuyến nghị" 2026-11-15), 1440 / 390 / 320:
   Cô Hoa (Người nhà) ghi nợ cho người chỉ lấy hàng đã trả → dòng nhắc + nút Duyệt (không PIN), HOÀN TẤT khoá tới khi bấm → lưu HĐ;
   Chủ hạ giá dưới sàn → hộp "Anh/chị đang duyệt" (không ô PIN): Esc huỷ, Enter duyệt → nhãn duyệt; sửa lên vẫn dưới mức đã duyệt không hỏi lại;
   Lan (nhân viên) hạ dưới sàn → vẫn hỏi PIN. Tên / số là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844], [320, 700]]) {
  const C = await call('POST', 'sales/customers', { name: `Cty RS3 ${W} ${T}`, type: 'than', phone: '029' + String(W).padStart(4, '0') + String(T).padStart(5, '0').slice(-4), limit: 20000000 });
  const P = '0913' + String(T).slice(-3) + String(W).padStart(4, '0').slice(-3);
  await call('POST', `sales/customers/${C.id}/pick`, { op: 'add', n: 'Chị Mai', p: P, q: 'tra' });
  let ctx, pg, kb;
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.scrollWidth <= m.clientWidth + 1));
  const login = async (who) => {
    ctx = await br.newContext({ viewport: { width: W, height: H } }); pg = await ctx.newPage(); kb = pg.keyboard;
    pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
  };
  const cart = async (sel) => { if (W < 1024 && !(await pg.locator(sel).isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); } };
  try {
    /* 1 · Người nhà: người chỉ lấy hàng đã trả → Duyệt (không PIN) */
    await login('Cô Hoa');
    await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(C.name); await w(300); await pg.locator('[data-testid=cust-list] button', { hasText: C.name }).click(); await w(400);
    await pg.fill('#q', 'keo'); await w(500); await kb.press('Enter'); await w(600); await esc();
    await cart('#nl-q'); await pg.focus('#nl-q'); await kb.type(P.slice(-3), { delay: 80 }); await w(300); await kb.press('Enter'); await w(300);
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300); await pg.click('[data-pm=debt]'); await w(300);
    const why = await pg.getByTestId('pay-why').innerText();
    ok(/Chị Mai chỉ lấy hàng đã trả: ghi nợ · nợ [\d.]+đ/.test(why) && !/PIN/.test(why) && await pg.getByTestId('nl-ok').isVisible() && await pg.isDisabled('#py-ok'),
      `${W}: Người nhà ghi nợ cho người chỉ lấy hàng đã trả → dòng nhắc + nút Duyệt, không PIN, HOÀN TẤT khoá — ${why.replace(/\s+/g, ' ').slice(0, 90)}`);
    ok(await fit(), `${W}: hộp thanh toán có dòng nhắc không tràn`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/rs3-${W}-pay.png` }).catch(() => {});
    await pg.getByTestId('nl-ok').focus(); await kb.press('Enter'); await w(300);
    ok(!(await pg.getByTestId('nl-ok').count()) && !(await pg.isDisabled('#py-ok')), `${W}: bấm Duyệt (bàn phím) → mở HOÀN TẤT`);
    await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-go]', { timeout: 8000 }); await pg.getByTestId('rcp-go').click(); await w(1500); await esc();
    const inv = (await call('GET', 'sales/invoices')).invoices.filter((x) => x.cid === C.id).pop();
    ok(inv && inv.pick?.n === 'Chị Mai', `${W}: máy chủ lưu HĐ ${inv?.no}, người lấy Chị Mai`);
    await ctx.close();

    /* 2 · Chủ: giá dưới sàn → hộp Duyệt */
    await login('Chủ');
    await pg.locator('#q').click(); await pg.fill('#q', '1*keo'); await w(); await kb.press('Enter'); await w(); await esc();
    await cart('[data-testid=line]');
    const p = pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first();
    const set = async (v) => { await p.fill(v); await p.press('Enter'); await w(); };
    const tag = async () => ((await pg.getByTestId('ln-apv').count()) ? await pg.getByTestId('ln-apv').innerText() : '');
    await set('20.000');
    const m = (await pg.getByTestId('self-msg').count()) ? await pg.getByTestId('self-msg').innerText() : '';
    ok(/thấp hơn giá sàn/.test(m) && !/PIN/.test(m) && !(await pg.locator('#pin-in').count()) && await pg.evaluate(() => document.activeElement?.dataset.testid === 'self-ok'),
      `${W}: Chủ hạ dưới sàn → hộp "Anh/chị đang duyệt", không ô PIN, focus DUYỆT — ${m}`);
    ok(await fit(), `${W}: hộp Duyệt không tràn`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/rs3-${W}-self.png` }).catch(() => {});
    await kb.press('Escape'); await w();
    ok(!(await pg.getByTestId('self-ok').count()) && !(await tag()), `${W}: Esc → huỷ, dòng không có nhãn duyệt`);
    await set('20.000'); await kb.press('Enter'); await w(600);
    ok(/Duyệt từ 20\.000 · Chủ/.test(await tag()), `${W}: Enter duyệt → nhãn "${await tag()}"`);
    await set('21.000');
    ok(!(await pg.getByTestId('self-ok').count()) && /Duyệt từ 20\.000/.test(await tag()), `${W}: sửa lên 21.000 (≥ mức đã duyệt) → không hỏi lại`);
    await ctx.close();

    /* 3 · Nhân viên: vẫn PIN */
    if (W === 1440) {
      await login('Lan');
      await pg.locator('#q').click(); await pg.fill('#q', '1*keo'); await w(); await kb.press('Enter'); await w(); await esc();
      const q = pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first(); await q.fill('20.000'); await q.press('Enter'); await w();
      ok((await pg.locator('#pin-in').count()) === 1 && !(await pg.getByTestId('self-ok').count()), `${W}: nhân viên hạ dưới sàn → vẫn hỏi PIN`);
      await ctx.close();
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/rs3-${W}-err.png`, fullPage: true }).catch(() => {}); await ctx.close().catch(() => {}); }
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
