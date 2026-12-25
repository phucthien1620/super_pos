/* Lỗi người dùng 2026-11-24: Nhập hàng từ phiếu LƯU TẠM (nháp) → nhập kho xong mà nháp vẫn còn (danh sách Nháp + máy chủ). 1440. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), T = Date.now() % 100000;
const drafts = async () => (await call('GET', 'drafts')).filter((d) => d.kind === 'pn');
const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t), errs = [];
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => { console.log('dialog: ' + d.message()); d.accept(); });
const login = async () => { await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(800); };
try {
  const n0 = (await drafts()).length;
  await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await login(); await pg.waitForSelector('[role=tab]');
  await kb.press('n'); await pg.waitForSelector('#pn-sup');
  await kb.type('NCC Nháp ' + T); await kb.press('Enter'); await pg.waitForSelector('#ns-name'); await w(); await kb.press('Enter'); await pg.waitForSelector('[data-testid=pn-sup-on]');
  await kb.type('2*KEO-100'); await w(); await kb.press('Enter'); await w();
  await pg.fill('#pn-p-0', '480000'); await kb.press('Tab'); await w();
  await kb.press('Control+s'); await w(2500);
  ok((await drafts()).length === n0 + 1, 'Lưu tạm (Ctrl+S) → máy chủ có thêm 1 nháp');
  await pg.reload(); await w(1500); if (await pg.locator('[data-testid=login]').count()) await login();
  await pg.getByRole('radio', { name: /^Nháp/ }).click(); await w(500);
  await pg.getByRole('button', { name: 'TIẾP TỤC NHÁP' }).click(); await pg.waitForSelector('[data-testid=pn-ok]'); await w(800);
  await pg.getByTestId('pn-ok').click(); await w(2500); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/pndr-ok.png' }); console.log('toast: ' + (await pg.locator('[role=status]').allInnerTexts()).join(' / ')); await pg.waitForSelector('[data-testid=pn-done], [data-testid=pn-err]'); await w(500);
  const later = pg.getByRole('button', { name: 'Đóng (để sau)' }); await (await later.count() ? later : pg.getByRole('button', { name: 'XONG' })).click(); await w(500);
  const nN = async () => +((await pg.getByRole('radio', { name: /^Nháp/ }).innerText()).match(/\d+/)?.[0] ?? 0); /* MH-13: nút lọc chỉ ghi số khi > 0 */
  ok(await nN() === n0, `nhập xong → danh sách Nháp không còn phiếu vừa nhập (${await pg.getByRole('radio', { name: /^Nháp/ }).innerText()})`);
  await pg.reload(); await w(2500); if (await pg.locator('[data-testid=login]').count()) await login();
  ok((await drafts()).length === n0, `máy chủ: nháp đã xoá (${(await drafts()).length} / ${n0})`);
  ok(await nN() === n0, 'tải lại trang: vẫn không còn nháp');
  /* hai máy: máy A lưu tạm, máy B mở Nhập hàng trên POS → chọn nháp → nhập kho; máy A (không tải lại) mở Nhập hàng → không còn hỏi nháp */
  await kb.press('n'); await pg.waitForSelector('#pn-sup');
  await kb.type('NCC Hai máy ' + T); await kb.press('Enter'); await pg.waitForSelector('#ns-name'); await w(); await kb.press('Enter'); await pg.waitForSelector('[data-testid=pn-sup-on]');
  await kb.type('1*KEO-100'); await w(); await kb.press('Enter'); await w(); await pg.fill('#pn-p-0', '470000'); await kb.press('Tab'); await w(1800);
  await pg.getByRole('button', { name: 'Lưu tạm' }).click(); await w(1500);
  ok((await drafts()).length === n0 + 1, 'máy A: lưu tạm → máy chủ có nháp');
  const c2 = await br.newContext({ viewport: { width: 1440, height: 900 } }), p2 = await c2.newPage();
  await p2.goto(BASE + '#/'); await p2.waitForSelector('[data-testid=login]'); await p2.locator('[role=option]', { hasText: 'Chủ' }).click(); await p2.keyboard.type('204816', { delay: 20 }); await p2.waitForSelector('[data-pid]'); await p2.waitForTimeout(1000);
  for (let i = 0; i < 4 && await p2.locator('[data-modal]').count(); i++) { await p2.keyboard.press('Escape'); await p2.waitForTimeout(250); }
  await p2.evaluate(() => document.activeElement?.blur()); await p2.keyboard.press('Alt+n'); await p2.waitForSelector('[data-testid=pn-pick]'); await p2.locator('#pn-cont').click(); await p2.waitForSelector('[data-testid=pn-ok]'); await p2.waitForTimeout(600);
  await p2.getByTestId('pn-ok').click(); await p2.waitForSelector('[data-testid=pn-done], [data-testid=pn-err]'); await p2.waitForTimeout(600);
  ok((await drafts()).length === n0, 'máy B nhập kho từ nháp → máy chủ xoá nháp ngay');
  await c2.close();
  await kb.press('n'); await w(1500); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/pndr-a.png' });
  const mt = await pg.locator('[data-modal]').first().innerText().catch(() => '');
  ok(!/phiếu nháp/.test(mt) && /phiếu mới/.test(mt), 'máy A (không tải lại) mở Nhập hàng → không còn hỏi nháp đã nhập, mở phiếu mới');
  await kb.press('Escape'); await w(300);
} catch (e) { ok(false, 'lỗi ' + e.message.split('\n')[0]); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/pndr-err.png' }).catch(() => {}); }
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `pndr-real: ${fail} FAIL` : 'pndr-real: ALL PASS'); process.exit(fail ? 1 : 0);
