/* Chống ghi đè khách ("đồng ý" 2026-12-06) trên MÁY CHỦ THẬT · 1280 / 390 / 320. Tên / số là ví dụ.
   Nhân viên mở POS chọn khách K → "máy khác" (Chủ, lệnh API) thêm ghi chú hàng, đổi hạn mức + nhóm giá → nhân viên bán cho K: không báo "Chưa lưu được khách", POS nhận bản mới.
   Hồ sơ khách mở (bản nháp lúc mở) → máy khác đổi hạn mức / nhóm / ghi chú hàng → máy này chỉ sửa Ghi nhớ rồi Lưu: hạn mức / nhóm / ghi chú máy khác còn (trước: bản nháp đè).
   Trùng ô: cả hai cùng sửa Ghi nhớ → giữ bản máy khác + "Lưu ý: máy khác vừa sửa khách…". Không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, br = await chromium.launch(), errs = [];
const kget = async (id) => (await call('GET', 'sales/customers')).find((c) => c.id === id);
const kput = async (id, x) => { const g = await kget(id); return call('PUT', 'sales/customers/' + id, { ...g, ...x, base0: g }); }; /* máy khác vừa tải bản mới nhất */
const N = { pid: 'keo', level: 'normal', text: 'Lấy lon đỏ CGK', by: 'Chủ' }; /* mức thường: ghi chú cảnh báo buộc thu ngân bấm Đã đọc trước khi thanh toán */
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const K = `gk${W}${T}`, NM = `Khach CGK ${W} ${T}`;
  await call('POST', 'sales/customers', { id: K, name: NM, type: 'than', member: false, group: 'Lẻ', phone: '09' + String(W * 31 + T).padStart(8, '0').slice(-8), limit: 100000 });
  const ph = W < 500, mk = async () => { const c = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(W + ': ' + e.message)); return [c, p]; };
  const [c1, pg] = await mk(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  const login = async (p, who) => { await p.goto(BASE + '#/'); await p.waitForSelector('[data-testid=login] [role=option]'); await p.waitForTimeout(400); await p.locator('[role=option]', { hasText: who }).first().click(); await p.keyboard.type('204816', { delay: 20 }); await p.waitForSelector('[data-testid=login]', { state: 'detached' }); await p.waitForTimeout(1200); for (let i = 0; i < 6 && await p.locator('[data-modal]').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); } };
  let s = '';
  try {
    s = 'bán cho khách';
    await login(pg, 'Lan');
    await kb.press('F4'); await w(); await kb.type(NM); await w(600); await pg.locator('[data-testid=cust-list] button').first().click(); await w();
    await pg.locator('[data-pid=keo]').first().getByText('Keo dán ống').click(); await w(); /* bấm tên (giữa thẻ trên điện thoại là ô đơn vị) */
    await kput(K, { notes: [N], limit: 3000000, group: 'Thợ' }); /* Chủ sửa trên máy khác trong lúc nhân viên đang bán */
    await w(4000);
    if (ph) await pg.getByRole('button', { name: /^Thanh toán/ }).last().click(); else await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(2500);
    const k = await kget(K);
    ok(k.notes?.length === 1 && k.notes[0].text === N.text && k.limit === 3000000 && k.group === 'Thợ' && !!k.lastPay, `${W}: sau khi bán: ghi chú ${k.notes?.length}, hạn mức ${k.limit}, nhóm ${k.group}, cách trả "${k.lastPay ?? ''}"`);
    ok(!(await pg.getByText('Chưa lưu được khách').count()), `${W}: nhân viên không thấy "Chưa lưu được khách"`);
    await c1.close();

    s = 'trùng ô';
    const [c2, p2] = await mk();
    await login(p2, 'Chủ');
    await p2.evaluate((x) => { location.hash = '#/doi-tac?kh=' + x; }, K); await p2.waitForSelector('#dt-memo'); await p2.waitForTimeout(800);
    await kput(K, { notes: [], limit: 5000000, group: 'Đại lý' }); /* máy khác sửa trong lúc hồ sơ đang mở */
    await p2.fill('#dt-memo', 'Ghi nhớ 1'); await p2.getByTestId('dt-save').click(); await p2.waitForTimeout(2000);
    const k1 = await kget(K);
    ok(k1.limit === 5000000 && k1.group === 'Đại lý' && !k1.notes?.length && k1.memo === 'Ghi nhớ 1', `${W}: hồ sơ mở, máy khác đổi hạn mức / nhóm / xoá ghi chú, máy này sửa Ghi nhớ → máy chủ: hạn mức ${k1.limit}, nhóm ${k1.group}, ghi chú ${k1.notes?.length ?? 0}, ghi nhớ "${k1.memo ?? ''}" (trước: bản nháp đè)`);
    await p2.evaluate(() => { location.hash = '#/'; }); await p2.waitForTimeout(600); await p2.evaluate((x) => { location.hash = '#/doi-tac?kh=' + x; }, K); await p2.waitForSelector('#dt-memo'); await p2.waitForTimeout(800);
    await kput(K, { memo: 'Máy khác ghi' });
    await p2.fill('#dt-memo', 'Máy này ghi'); await p2.getByTestId('dt-save').click();
    const tt = await p2.waitForSelector('[data-testid=toast]:has-text("máy khác vừa sửa khách")', { timeout: 8000 }).then((e) => e.innerText()).catch(() => '');
    ok(/Lưu ý: máy khác vừa sửa khách .*Ghi nhớ/.test(tt), `${W}: báo "${tt.replace(/\s+/g, ' ').slice(0, 110)}"`);
    ok(await p2.locator('[data-testid=toast]').getAttribute('data-kind').catch(() => '') === 'warn', `${W}: thông báo dạng cảnh báo`);
    const bb = await p2.locator('[data-testid=toast]').boundingBox().catch(() => null);
    ok(!!bb && bb.x >= 0 && bb.x + bb.width <= W + 1 && !(await p2.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${W}: thông báo không tràn`);
    const k2 = await kget(K);
    ok(k2.memo === 'Máy khác ghi' && k2.limit === 5000000, `${W}: máy chủ giữ Ghi nhớ máy khác, hạn mức còn`);
    await c2.close();
  } catch (e) { if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT }).catch(() => {}); ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); await c1.close().catch(() => {}); }
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'CGK: tất cả đạt');
process.exit(fail ? 1 : 0);
