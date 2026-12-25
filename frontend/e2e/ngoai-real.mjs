/* Lỗi người dùng báo 2026-12-07 "phiếu nhận BH / sửa chữa gửi NCC không có nhắc việc, dễ quên" trên MÁY CHỦ THẬT: món vừa gửi NCC / hãng (chưa tới ngày Hỏi hãng)
   → Việc cần làm có "Đang ở ngoài" (nơi gửi, từ ngày) · Enter mở đúng phiếu · nhân viên cũng thấy (không lộ tên NCC) · 1280 + 390. Tên là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), { call: lan } = await asUser('Lan');
const T = Date.now() % 100000, hen = new Date(Date.now() + 10 * 864e5).toLocaleDateString('sv');
const s = await lan('POST', 'svc/sc', { name: `Khách gửi ngoài ${T}`, phone: '0917 ' + String(T).padStart(6, '0').slice(0, 3) + ' ' + String(T).slice(-3), hen, items: [{ name: 'Máy khoan NG ' + T, kind: 'sc', tt: 'Cũ', loi: 'không chạy' }] });
await lan('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'kiem' });
await call('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'ngoai', to: 'Hãng NG ' + T, how: 'tay', xeAmt: 0, xeBy: 'ch', bao: 'Gọi điện' } /* sửa chữa: khách đồng ý gửi ngoài */);
const C = s.no + '-1';
const br = await chromium.launch(), errs = [];
for (const [W, who] of [[1280, 'Chủ'], [390, 'Lan']]) {
  const ctx = await br.newContext({ viewport: { width: W, height: 860 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+j'); await pg.waitForSelector('[data-testid=rem-list]'); await w(800);
    const row = pg.locator(`[data-rid="ng${C}"]`), t = await row.innerText().catch(() => '');
    ok(await row.count() === 1 && /Đang ở ngoài/.test(t) && /từ \d\d\/\d\d/.test(t), `${W} ${who}: Việc cần làm có "Đang ở ngoài" ${C} · ${t.replace(/\s+/g, ' ').slice(0, 120)}`);
    ok(who === 'Chủ' ? /Hãng NG/.test(t) : !/Hãng NG/.test(t), `${W} ${who}: ${who === 'Chủ' ? 'thấy nơi gửi' : 'không thấy tên nơi gửi'}`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    await row.getByRole('button', { name: 'Mở phiếu' }).first().click(); await w(1500);
    ok(/#\/dich-vu/.test(pg.url()) && /Máy khoan NG/.test(await pg.locator('body').innerText()), `${W}: Mở phiếu → đúng phiếu ${s.no}`);
    const stp = (await pg.locator(`[data-it="${C}"] ol[aria-label="Các bước"]`).innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(/Ở ngoài · kiểm & báo giá · Ở NCC · chờ kiểm & báo giá/.test(stp) && !/✓ Báo giá sửa/.test(stp) && /✓ Kiểm tra/.test(stp), `${W}: các bước đúng thứ tự, chưa báo giá không đánh ✓, ghi đang ở NCC: ${stp}`);
  } catch (e) { ok(false, `${W} lỗi ${String(e.message).split('\n')[0]}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS'); process.exit(fail ? 1 : 0);
