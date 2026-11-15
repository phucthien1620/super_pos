/* QNV trên MÁY CHỦ THẬT ("đồng ý QNV-C1…C5", wireframe quyen-nv.html · t131): Chủ › Người dùng › Quyền… (mẫu Tin cậy, Space tick, Ctrl+Enter lưu,
   Esc huỷ, khoá cứng không tick được) → máy chủ lưu + nhân viên có quyền Báo giá sửa chữa báo giá thẳng (không PIN, thấy tiền công) → bỏ quyền là về
   Đề nghị linh kiện. 1440 + 390 */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), { call: lan } = await asUser('Lan');
const us = async () => call('GET', 'auth/users'), id = async (n) => (await us()).find((u) => u.name === n).id;
const LAN = await id('Lan'), HUNG = await id('Hùng');
const T = Date.now() % 100000, hen = new Date(Date.now() + 3 * 864e5).toLocaleDateString('sv');
const mk = async (W) => { const s = await lan('POST', 'svc/sc', { name: `QNV ${W} ${T}`, phone: '0916 ' + String(T).slice(-3) + ' ' + String(W).slice(-3), hen, items: [{ name: 'Máy bơm QNV ' + T, kind: 'sc', tt: 'Cũ', loi: 'rỉ' }] });
  await lan('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'kiem' }); return s.no; };
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  for (const u of [LAN, HUNG]) await call('PATCH', 'auth/staff/' + u, { perms: [] });
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const login = async (who) => {
    await ctx.clearCookies(); await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  };
  const card = (no) => pg.locator(`[data-it="${no}-1"]`);
  const open = async (no) => {
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, no); await w(400); await pg.reload(); await w(1800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${no}"]`); await w(); }
  };
  try {
    const A = await mk(W), B = await mk(W + 1);
    await login('Chủ');
    await pg.click('[aria-label="Mở menu chức năng"]'); await w(250); await pg.click('#d-users'); await w(700);
    ok(/chỉ quyền nhân viên/.test(await pg.locator(`[data-sum="${LAN}"]`).innerText()), `${W}: bảng Người dùng: nút Quyền… + tóm tắt`);
    await pg.click(`[data-q="${LAN}"]`); await w(500);
    ok(await pg.evaluate(() => document.activeElement?.dataset.p === 'gia_san') && /Quyền của Lan/.test(await pg.locator('[data-modal]').last().innerText()), `${W}: mở hộp, con trỏ ở ô đầu`);
    ok(await pg.locator('[data-testid=locked] input:not([disabled])').count() === 0 && /vốn, giá nhập/.test(await pg.getByTestId('locked').innerText()), `${W}: khoá cứng không tick được`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/qnv-dlg-${W}.png` });
    await pg.click('[data-tpl=tin]'); await w(200);
    ok(/\+ Báo giá sửa chữa/.test(await pg.getByTestId('q-diff').innerText()) && await pg.getAttribute('[data-tpl=tin]', 'aria-checked') === 'true', `${W}: mẫu Tin cậy → dòng Sẽ đổi`);
    await pg.focus('input[data-p=no_vuot]'); await kb.press('ArrowDown'); await kb.press('ArrowDown'); await kb.press('ArrowDown'); await kb.press('Space'); await w(200);
    ok(await pg.isChecked('input[data-p=chi]') && await pg.getAttribute('[data-tpl=tuy]', 'aria-checked') === 'true', `${W}: ↓ Space tick Lập phiếu chi → Tuỳ chỉnh`);
    ok(await pg.locator('[data-modal]').last().evaluate((m) => m.scrollWidth <= m.clientWidth + 1) && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: hộp không tràn`);
    await kb.press('Control+Enter'); await w(1000);
    const lp = (await us()).find((u) => u.id === LAN).perms;
    ok(lp.includes('bg_sc') && lp.includes('chi') && lp.length === 11 && /Đã lưu quyền Lan/.test(await pg.getByTestId('u-msg').innerText()) && /^11 quyền/.test(await pg.locator(`[data-sum="${LAN}"]`).innerText()),
      `${W}: Ctrl+Enter lưu máy chủ (${lp.length} quyền), bảng cập nhật`);
    await pg.click(`[data-q="${HUNG}"]`); await w(400); await kb.press('Space'); await kb.press('Escape'); await w(400);
    ok(!(await us()).find((u) => u.id === HUNG).perms.length && await pg.locator('[data-modal]').count() === 1, `${W}: Esc huỷ, không lưu, về bảng Người dùng`);
    /* nhân viên có quyền: báo giá thẳng */
    await login('Lan'); await open(A);
    ok(await card(A).locator('[data-go=bg]').count() === 1 && !(await card(A).locator('[data-go=de]').count()), `${W}: Lan có quyền: nút BÁO GIÁ SỬA thay cho Đề nghị`);
    await card(A).locator('[data-go=bg]').click(); await w(400);
    await pg.fill('#bg-kt', 'kẹt trục'); await pg.fill('#bg-c', '130000'); await pg.click('#bg-ok'); await w(1200);
    ok(/Chờ khách duyệt/.test(await card(A).getByTestId('it-st').innerText()) && !(await pg.locator('[data-modal] #pin, [data-testid=pin]').count()) && /công/.test(await card(A).getByTestId('it-bg').innerText()),
      `${W}: Lan lưu báo giá không hỏi PIN, thấy tiền công`);
    /* bỏ quyền → lại Đề nghị linh kiện, máy chủ chặn */
    await call('PATCH', 'auth/staff/' + LAN, { perms: [] });
    await open(B);
    ok(await card(B).locator('[data-go=de]').count() === 1 && !(await card(B).locator('[data-go=bg]').count()), `${W}: bỏ quyền → về ĐỀ NGHỊ LINH KIỆN`);
    ok(await lan('POST', `svc/sc/${B}/step`, { i: 0, a: 'bg', cong: 1, lk: [] }).then(() => false, (e) => /403|báo giá/.test(String(e))), `${W}: máy chủ chặn lại ngay`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/qnv-${W}.png`, fullPage: true }); }
  await ctx.close();
}
for (const u of [LAN, HUNG]) await call('PATCH', 'auth/staff/' + u, { perms: [] });
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
