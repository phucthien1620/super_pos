/* Giao nhận v2 trên MÁY CHỦ THẬT ("đồng ý GN-C1…C6", wireframe đã duyệt 2026-10-31). Chạy qua e2e/real.sh.
   Chủ (1440, ở tiệm) + Lan (390, điện thoại người giao):
   GN2-3 SĐT Lan (☰ Người dùng) hiện trên thẻ · GN2-4 Sửa đơn (Chờ giao): bớt 1 lon → Trừ COD; thêm 1 lon → COD cộng, cùng phiếu · GN2-5 Xem HĐ (Alt+H)
   · GN2-1 Lan bấm Khách chuyển khoản → POS Chủ báo + Việc cần làm "CK giao hàng" → Enter Đã nhận tiền → điện thoại Lan tự cập nhật
   · GN2-4 khách trả lại 1 món + GN2-2 thu thiếu → Khách nợ · Nộp tiền: chỉ tiền mặt, phiếu trả hàng · GN2-6 Thanh toán LƯU · không in (Ctrl+Enter). */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PH = '0908' + String(T).padStart(6, '0');
const cu = await call('POST', 'sales/customers', { name: 'Khách GN2 ' + T, type: 'than', phone: PH, limit: 5000000 });
const ship = async (no) => (await call('GET', 'sales/ships?days=7')).ships.find((x) => x.no === no);
const users = await call('GET', 'auth/staff'), lan = users.find((u) => u.name === 'Lan');
const DL = { on: true, name: 'Khách GN2 ' + T, phone: PH, addr: `${T} Lê Lợi`, note: '', fee: 0, feeBy: 'Khách', cod: true };
const b0 = await call('POST', 'sales/invoices', { uid: 'gn2a' + T, cid: cu.id, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 3, total: 72000 }], need: 72000, pay: { cod: 72000 },
  discount: { type: 'vnd', val: 0 }, delivery: DL });
const br = await chromium.launch(), errs = [];
const mk = async (W, H) => { const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(); pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept()); return pg; };
const login = async (pg, who, hash) => {
  const kb = pg.keyboard;
  await pg.goto(BASE + hash); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
};
const toast = async (pg) => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
const chu = await mk(1440, 900), kc = chu.keyboard, w = (t = 500) => chu.waitForTimeout(t);
try {
  /* GN2-3 */
  await login(chu, 'Chủ', '#/giao-nhan');
  await chu.click('button[aria-label="Mở menu chức năng"]'); await w(300); await chu.getByRole('button', { name: /Người dùng/ }).click(); await w(500);
  await chu.fill(`[data-ph="${lan.id}"]`, '0907 555 102'); await chu.locator(`[data-ph="${lan.id}"]`).press('Enter'); await w(800);
  ok((await call('GET', 'auth/staff')).find((u) => u.id === lan.id).phone === '0907 555 102', 'GN2-3: ☰ Người dùng sửa SĐT Lan tại chỗ, máy chủ lưu');
  while (await chu.locator('[data-modal]').count()) { await kc.press('Escape'); await w(200); }
  /* GN2-4 Sửa đơn: bớt 1 lon (Trừ COD) */
  await chu.reload(); await w(1500);
  await chu.click(`[data-pg="${b0.ship}"]`); await w(500);
  await kc.press('Alt+h'); await w(500);
  ok(new RegExp(`HĐ ${b0.no}`).test(await chu.locator('[data-modal]').last().innerText()) && (await chu.locator('[data-modal]').count()) === 2, 'GN2-5: Alt+H Xem HĐ đè lên phiếu, đúng HĐ');
  await kc.press('Escape'); await w(300);
  ok((await chu.locator('[data-modal]').count()) === 1, 'Esc đóng HĐ, phiếu vẫn mở');
  await chu.getByTestId('pg-more').click(); await w(200); await chu.click('#pg-edit'); await w(1500);
  ok(/Sửa đơn PG/.test(await chu.locator('[data-modal]').last().innerText()), 'Sửa đơn → POS mở hộp sửa đơn của HĐ');
  await chu.fill('#rq-0', '1'); await w(200); await chu.click('#rt-sua'); await w(600);
  await kc.press('F9'); await w(800);
  ok(/Trừ COD/.test(await chu.locator('[data-modal]').last().innerText()) && await chu.getByTestId('rf-cod').isVisible(), 'bớt hàng chưa giao: hoàn = Trừ COD (không hoàn tiền mặt)');
  await chu.getByTestId('rf-ok').click(); await w(1500);
  let s = await ship(b0.ship);
  ok(s.cod === 48000 && s.lines.reduce((a, l) => a + l.qty, 0) === 2 && s.st === 'cho', `máy chủ: ${b0.ship} còn 2 lon, cần thu 48.000 (${s.cod})`);
  /* thêm 1 lon: COD cộng, cùng phiếu */
  await chu.evaluate((x) => { location.hash = '#/?sua=' + x.hd + '&pg=' + x.pg; }, { hd: b0.no, pg: b0.ship }); await w(1200);
  await chu.click('#rt-sua'); await w(600);
  await chu.fill('#q', 'keo'); await w(400); await kc.press('Enter'); await w(400);
  await kc.press('F9'); await w(800);
  ok(/Thu khi giao \(COD\)/.test(await chu.locator('[data-modal]').last().innerText()), 'thêm hàng: Thanh toán mở sẵn Thu khi giao (COD)');
  ok(!await chu.locator('#py-save').count(), 'Thanh toán: bỏ nút LƯU · không in (2026-11-20), Ctrl+Enter vẫn lưu không in');
  const add = +(await chu.getByTestId('pay-need').innerText()).replace(/\D/g, ''); /* giá keo hiện tại (bộ khác có thể đã đổi giá) */
  await kc.press('Control+Enter'); await w(1500);
  ok(/Đã cập nhật phiếu giao/.test(await toast(chu)), 'Ctrl+Enter lưu không in · thông báo "Đã cập nhật phiếu giao"');
  s = await ship(b0.ship);
  const C = 48000 + add, fm = (n) => n.toLocaleString('vi-VN');
  ok(s.cod === C && s.more.length === 2 && s.lines.reduce((a, l) => a + l.qty, 0) === 3, `cùng phiếu ${b0.ship}: 3 lon, cần thu ${fm(C)} (${s.cod}), 2 HĐ sửa`);
  /* PG-S1 (hen-pg.html W3): phiếu đã sửa đơn → Xem HĐ = "Đơn PG… sau sửa" (dòng ghi HĐ nguồn, còn thu = COD, nút từng HĐ) · 390 / 320 không tràn */
  while (await chu.locator('[data-modal]').count()) { await kc.press('Escape'); await w(200); }
  await chu.evaluate(() => { location.hash = '#/giao-nhan'; }); await chu.reload(); await w(1500);
  await chu.click(`[data-pg="${b0.ship}"]`); await w(500); await kc.press('Alt+h'); await w(700);
  const sm = await chu.getByTestId('pg-sum').innerText().catch(() => '');
  ok(new RegExp(`Đơn ${b0.ship} sau sửa`).test(await chu.locator('[data-modal]').last().innerText()) && /bớt 1/.test(sm) && /thêm · /.test(sm) && sm.includes('CÒN THU KHI GIAO') && sm.includes(fm(C)),
    `PG-S1: Alt+H mở "Đơn ${b0.ship} sau sửa": dòng gốc bớt 1, dòng thêm, còn thu ${fm(C)}`);
  const vp = chu.viewportSize();
  for (const vw of [390, 320]) {
    await chu.setViewportSize({ width: vw, height: 760 }); await w(400);
    ok(await chu.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=pg-sum] *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1)), `PG-S1 ${vw}: hộp không tràn ngang`);
  }
  await chu.setViewportSize(vp); await w(300);
  await chu.locator(`[data-testid=pg-sum] [data-hd="${b0.no}"]`).click(); await w(700);
  ok((await chu.locator('[data-modal]').count()) === 3 && new RegExp(`HĐ ${b0.no}`).test(await chu.locator('[data-modal]').last().innerText()), `PG-S1: bấm "${b0.no} · gốc" mở HĐ gốc đè lên`);
  while (await chu.locator('[data-modal]').count()) { await kc.press('Escape'); await w(200); }
  if (await chu.getByRole('button', { name: /BILL MỚI/ }).count()) await chu.getByRole('button', { name: /BILL MỚI/ }).click();
  await call('POST', 'sales/ships', { no: b0.ship, do: 'start', drv: 'u:' + lan.id });
  /* GN2-1 Lan đi giao, khách CK 30.000 */
  const ph = await mk(390, 844), kp = ph.keyboard, wp = (t = 500) => ph.waitForTimeout(t);
  await login(ph, 'Lan', '#/giao-nhan'); await wp(800);
  await ph.click('[data-tab=dang]'); await wp(300);
  ok(/Lan · 0907 555 102/.test(await ph.locator(`[data-pg="${b0.ship}"] [data-testid=c-drv]`).innerText()), 'GN2-3: thẻ phiếu "Người giao: Lan · 0907 555 102"');
  await ph.click(`[data-pg="${b0.ship}"]`); await wp(500);
  if (!(await ph.locator('#pg-ckb').isVisible())) { await ph.locator('[data-testid=pg-khac] > summary').click(); await wp(200); } /* GN-10 C2 */
  await ph.click('#pg-ckb'); await wp(300); await ph.fill('#pg-cka', '30.000'); await ph.locator('#pg-cka').press('Tab'); await ph.click('#pg-cksend'); await wp(1200);
  ok(await ph.getByTestId('ck-wait').isVisible() && await ph.getByTestId('ck-poll').isVisible() && !(await ph.locator('#pg-ckok').count()), 'GN2-1: Lan thấy QR + "đang chờ cửa hàng xác nhận", không có nút Đã nhận tiền');
  await ph.click('#pg-ok'); await wp(500);
  ok(/Đang chờ xác nhận CK/.test(await ph.getByTestId('pg-err').innerText()), 'đang chờ CK → chưa cho Đã giao');
  await chu.goto(BASE + '#/'); await w(800);
  const seen = []; for (let i = 0; i < 50 && !seen.some((t) => /chuyển 30\.000đ · chờ xác nhận/.test(t)); i++) { seen.push(await toast(chu)); await w(500); }
  ok(seen.some((t) => new RegExp(`${b0.ship} · Khách GN2 ${T} chuyển 30\\.000đ · chờ xác nhận`).test(t)), 'POS Chủ: trong ~20 giây có thông báo "… chuyển 30.000đ · chờ xác nhận" · thấy: ' + [...new Set(seen)].join(' | '));
  await kc.press('Alt+j'); await w(600);
  const r0 = chu.locator('[data-rid]').first();
  ok(/CK giao hàng/.test(await r0.innerText()) && /Đã nhận tiền/.test(await r0.locator('[data-testid=rem-go]').innerText()) && await r0.locator('[data-testid=rem-hd]').isVisible(), 'Việc cần làm: dòng đầu "CK giao hàng", nút Đã nhận tiền + Xem HĐ');
  await chu.getByTestId('rem-list').focus(); await kc.press('Enter'); await w(1500);
  s = await ship(b0.ship);
  ok(s.ck === 30000 && !s.ckw, 'Enter = Đã nhận tiền → máy chủ ghi CK 30.000');
  await wp(16000);
  ok(await ph.getByTestId('ck-ok').isVisible() && (await ph.inputValue('#pg-got')) === fm(C - 30000), `điện thoại Lan tự cập nhật: "Cửa hàng đã nhận 30.000đ", tiền mặt còn ${fm(C - 30000)}`);
  /* GN2-4 khách trả lại 1 lon + GN2-2 khách nợ phần thiếu */
  await ph.locator('[data-testid=pg-ret] summary').click(); await wp(200);
  const ri = ph.locator('[data-testid=pg-ret] input').first(); await ri.fill('1'); await ri.press('Tab'); await wp(300);
  const N = C - 24000; /* trả lại 1 lon của HĐ gốc (24.000) */
  ok((await ph.getByTestId('pg-need').innerText()) === fm(N) + 'đ' && (await ph.inputValue('#pg-got')) === fm(N - 30000), `trả lại 1 lon: cần thu ${fm(N)}, tiền mặt còn ${fm(N - 30000)}`);
  await ph.fill('#pg-got', fm(N - 38000)); await ph.locator('#pg-got').press('Tab'); await wp(200);
  ok(/Thu thiếu 8\.000đ/.test(await ph.getByTestId('pg-sh').innerText()), 'GN2-2: thu thiếu 8.000 → chọn Khách nợ / Lý do khác');
  await ph.check('input[name=sh][value=no]'); await ph.click('#pg-ok'); await wp(1500);
  s = await ship(b0.ship);
  ok(s.st === 'nop' && s.debt === 8000 && s.got === N - 38000 && Object.values(s.ret).reduce((a, b) => a + b, 0) === 1, 'máy chủ: chờ nộp, tiền mặt đúng số gõ, khách nợ 8.000, trả lại 1 lon');
  /* Nộp tiền */
  await chu.goto(BASE + '#/giao-nhan'); await w(1500);
  const row = chu.locator(`[data-testid=gn-owe] [data-drv="u:${lan.id}"]`);
  ok((await row.innerText()).includes(fm(N - 38000) + 'đ') && /1 món/.test(await row.innerText()), `Tiền đang ở người giao: tiền mặt ${fm(N - 38000)} (không gồm CK), hàng mang về 1 món`);
  await row.locator('[data-nop]').click(); await w(500);
  ok(/không nộp/.test(await chu.locator('[data-modal]').last().innerText()) && await chu.getByTestId('nop-ret').isVisible(), 'Nộp tiền: CK đã nhận không nộp · hàng mang về → phiếu trả hàng');
  await chu.click('#nop-ok'); await w(1500);
  ok(/phiếu trả hàng TH/.test(await toast(chu)) && (await ship(b0.ship)).st === 'xong', 'xác nhận → Sổ quỹ + phiếu trả hàng, phiếu Xong');
  await ph.close();
} catch (e) { ok(false, 'lỗi: ' + (e.message || e)); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
