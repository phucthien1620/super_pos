/* LT-1 trên MÁY CHỦ THẬT ("đồng ý LT-1"), Chủ · 1440 / 390:
   C3 POS "Công ngoài danh mục" (thiếu tên → báo lỗi tại ô · để trống vốn → dòng "ngoài danh mục · vốn: bổ sung sau" → HĐ vào hộp Bổ sung vốn) ·
   Hàng hoá › Dịch vụ mới bắt buộc Vốn công · C4 Nhận về từ NCC: Ghi nợ NCC (mặc định) / Đã trả, ← → đổi, tiền hãng vào công nợ NCC. Tên / số tiền là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const sup = await call('POST', 'purchase/suppliers', { name: 'Hãng LT1 ' + T });
const debt = async () => (await call('GET', `purchase/suppliers/${sup.id}/ledger`)).end;
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.scrollWidth <= m.clientWidth + 1));
  const NM = `Đục tường LT1 ${W} ${T}`;
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    /* C3 Công ngoài danh mục */
    /* DV-12C3: nút "Thêm công" (F10) → hộp gom; "Công ngoài danh mục…" cuối danh sách (gõ tên không khớp dịch vụ nào → chỉ còn mục này) */
    await pg.getByTestId('p-more').click(); await pg.waitForTimeout(200); await pg.getByTestId('p-adhoc').click(); await w(300); /* PSX-1: Thêm công trong Thêm ▾ */
    ok(await pg.getByTestId('tc').isVisible() && await pg.evaluate(() => document.activeElement?.id === 'tc-q'), `${W}: C3 nút "Thêm công" mở hộp, focus ô Tìm công`);
    await kb.type(NM); await w(150); await kb.press('Enter'); await w(250);
    ok(await pg.inputValue('#tc-ad') === NM, `${W}: Enter chọn "Công ngoài danh mục", tên điền sẵn chữ vừa gõ`);
    await pg.fill('#tc-ad', ''); await pg.focus('#tc-ad'); await kb.press('Enter'); await w(200);
    ok(/Gõ tên công/.test(await pg.getByTestId('tc-f').innerText()) && await pg.evaluate(() => document.activeElement?.id === 'tc-ad'), `${W}: thiếu tên → báo lỗi dưới ô, focus về ô`);
    await kb.type(NM); await pg.fill('#tc-pr', '150000'); await pg.fill('#tc-v', ''); await w(100);
    ok(await fit(), `${W}: hộp Thêm công không tràn`);
    await pg.focus('#tc-pr'); await kb.press('Enter'); await w(500);
    if (W < 1024 && !(await pg.locator('#cart-lines').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); }
    ok(/ngoài danh mục · vốn: bổ sung sau/.test(await pg.getByTestId('ln-ad').first().innerText()), `${W}: dòng giỏ "ngoài danh mục · vốn: bổ sung sau"`);
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-go]'); await pg.getByTestId('rcp-go').click(); await w(1800); await esc();
    const sp = (await call('GET', 'reports/sup')).rows.find((r) => r.name === 'Công ngoài DM: ' + NM);
    ok(sp && sp.n === 1 && sp.rev === 150000, `${W}: HĐ có công ngoài danh mục chưa có vốn → hộp Bổ sung vốn, mỗi lần một dòng`);
    /* Dịch vụ mới bắt buộc vốn công */
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1500); await esc();
    if (W > 1000) { /* điện thoại: Hàng hoá dùng thanh công cụ gọn (SpPhoneBar) → chỉ kiểm hộp Dịch vụ mới ở 1440 */
      await pg.getByTestId('b-new-more').click(); await pg.getByTestId('b-svc').click(); await w(300); await pg.fill('#sv-n', 'Công thử LT1 ' + W + T); await pg.fill('#sv-p', '70000'); await pg.click('[data-vm=cd]'); await pg.getByTestId('sv-save').click(); await w(300);
      ok(/gõ vốn mỗi lần/.test(await pg.getByTestId('sv-ed').innerText()) && await pg.evaluate(() => document.activeElement?.id === 'sv-c'), `${W}: DV-12 Dịch vụ mới "Vốn cố định" thiếu vốn → không lưu, focus ô Vốn`);
      await esc();
    }
    /* C4 Nhận về từ NCC */
    const s = await call('POST', 'svc/sc', { name: 'Khách LT1 ' + T, phone: '0909' + String(T).padStart(6, '0'), hen: '2099-01-01', items: [{ name: 'Máy khoan LT1', kind: 'sc', tt: 'Cũ' }] });
    const st = (a, b = {}) => call('POST', `svc/sc/${s.no}/step`, { i: 0, a, ...b });
    await st('kiem'); await st('bg', { cong: 100000, lk: [] }); await st('dong', { who: '' }); await st('gui', { ref: 's:' + sup.id });
    const d0 = await debt();
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, s.no); await w(400); await pg.reload(); await w(1800); await esc();
    await pg.locator('[data-go=ve]').click(); await w(400);
    await pg.click('[data-ck=co]'); await w(150); /* SN-1: chọn Có tính tiền */
    ok(await pg.getAttribute('[data-hp=no]', 'aria-checked') === 'true', `${W}: C4 Nhận về từ NCC: mặc định "Ghi nợ NCC"`);
    await pg.focus('[data-hp=no]'); await kb.press('ArrowRight'); await w(150);
    ok(await pg.getAttribute('[data-hp=tm]', 'aria-checked') === 'true' && await pg.evaluate(() => document.activeElement?.dataset.hp === 'tm'), `${W}: → đổi sang "Đã trả tiền mặt", focus theo`);
    await kb.press('ArrowLeft'); await w(150);
    await pg.fill('#v-q', `${s.no}-1`); await pg.press('#v-q', 'Enter'); await w(200); await pg.fill('#v-cost', '120000'); await w(100);
    ok(await fit(), `${W}: hộp Nhận về không tràn`);
    await pg.click('#v-ok'); await w(1200);
    ok(await debt() - d0 === 120000, `${W}: tiền hãng 120.000 vào công nợ NCC`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lt1-${W}.png` }).catch(() => {});
    ok(await fit(), `${W}: không tràn ngang`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/lt1-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
