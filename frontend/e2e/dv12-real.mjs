/* DV-11 · DV-12 trên MÁY CHỦ THẬT ("đồng ý DV-11, DV-12"), 1440 / 390 / 320. Tên dịch vụ, người, lương / giờ, số tiền là ví dụ.
   DV-12C1 Hàng hoá › tab Dịch vụ (Alt+6): tạo dịch vụ định giá sẵn + thời gian chuẩn + vốn theo thời gian (Ctrl+Enter) ·
   C2 Người dùng: lương / giờ (Chủ) · C3/C4 POS Thêm công (F10): ↑ ↓ Enter, thời gian chuẩn điền sẵn, vốn gợi ý = phút × lương / giờ người làm (Chủ thấy cách tính),
   đổi người → gợi ý theo người mới; HĐ chốt vốn · nhân viên: không thấy vốn, công gõ giá → Bổ sung vốn (kèm thời gian) ·
   Người nhà: chốt dòng công ở Bổ sung vốn · DV-11 Báo cáo › Dịch vụ: thẻ, bảng → thẻ ở điện thoại, không tràn, Enter mở phiếu. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const lan = (await call('GET', 'auth/staff')).find((u) => u.name === 'Lan');
const w0 = (await call('GET', 'auth/wage')).all, lw0 = lan.wage ?? null;
await call('PATCH', 'auth/staff/' + lan.id, { wage: 40000 });
const GO = 'p' + T + 'go';
await call('POST', 'catalog/products', { id: GO, code: 'DV-GO' + T, name: `Cắt ống theo yêu cầu DV12 ${T}`, cat: 'khac', base: 20000, floor: 10000, units: [{ n: 'lần', f: 1 }], saleUnit: 'lần', buyUnit: 'lần', svc: true, sv: { pm: 'go', t: 10, vm: 'tg' } }).catch(() => {});
const sc = await call('POST', 'svc/sc', { name: 'Khách DV12 ' + T, phone: '0909' + String(T).padStart(6, '0'), hen: '', items: [{ name: 'Máy khoan DV12', kind: 'sc', tt: 'Cũ' }] }).catch(() => null);
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844], [320, 700]]) {
  const NM = `Lắp bồn nước DV12 ${W} ${T}`;
  let ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.scrollWidth <= m.clientWidth + 1));
  const login = async (who) => { pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc(); };
  const as = async (who) => { await ctx.close(); ctx = await br.newContext({ viewport: { width: W, height: H } }); pg = await ctx.newPage(); kb = pg.keyboard; await login(who); };
  const shot = (n) => pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv12-${W}-${n}.png` }).catch(() => {});
  const pay = async () => { await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-go]'); await pg.getByTestId('rcp-go').click(); await w(1800); await esc(); };
  const last = async (id) => (await call('GET', 'sales/invoices?days=1')).invoices.filter((x) => x.lines.some((l) => l.pid === id)).pop();
  let pid = '';
  try {
    await login('Chủ');
    /* C1 tab Dịch vụ */
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1500); await esc();
    await kb.press('Alt+6'); await w(400);
    ok(await pg.getByTestId('dv-tab').isVisible(), `${W}: C1 Alt+6 mở tab Dịch vụ`);
    await pg.locator('[data-k=a]').first().click(); await w(300);
    await pg.fill('#sv-n', NM); await pg.fill('#sv-p', '350000'); await pg.fill('#sv-t', '90'); await w(100);
    ok(await pg.isChecked('[data-vm=tg]') && !(await pg.locator('#sv-c').count()), `${W}: C1 cách tính vốn mặc định "Theo thời gian" (không cần ô vốn)`);
    ok(await fit(), `${W}: hộp Dịch vụ mới không tràn`);
    await pg.focus('#sv-t'); await kb.press('Control+Enter'); await w(1500);
    const p = (await call('GET', 'catalog')).products.find((x) => x.name === NM); pid = p?.id ?? '';
    ok(p?.svc && p.sv?.pm === 'fix' && p.sv.t === 90 && p.sv.vm === 'tg', `${W}: C1 lưu: định giá sẵn, chuẩn 90 phút, vốn theo thời gian`);
    await pg.fill('#dv-q', NM); await w(300);
    ok(/chuẩn 90 phút · vốn theo thời gian/.test(await pg.locator(`[data-dv="${pid}"]`).innerText()) && await fit(), `${W}: C1 dòng tab Dịch vụ ghi cách giá / thời gian / cách tính vốn, không tràn`);
    await shot('tab');
    /* C2 Người dùng (1440: bảng đủ cột) */
    if (W === 1440) {
      await pg.evaluate(() => { location.hash = '#/'; }); await w(1000); await esc();
      await pg.getByLabel('Mở menu chức năng').first().click(); await w(300); await pg.click('#d-users'); await w(800);
      ok(await pg.inputValue(`[data-wg="${lan.id}"]`) === '40.000' && await pg.locator('#w-all').isVisible(), `${W}: C2 Người dùng có cột Lương / giờ + mức chung (Chủ)`);
      await esc();
    }
    /* C3 POS Thêm công (Chủ): F10, chọn, thời gian chuẩn, gợi ý vốn theo người làm */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1000); await esc();
    await pg.locator('#q').focus(); await kb.press('F10'); await w(300);
    ok(await pg.evaluate(() => document.activeElement?.id === 'tc-q'), `${W}: C3 F10 mở hộp Thêm công, focus ô tìm`);
    await kb.type(NM); await w(200);
    ok(/Công ngoài danh mục/.test(await pg.locator('#tc-ops').innerText()) && await pg.getAttribute('#tco0', 'aria-selected') === 'true', `${W}: C3 danh sách: dịch vụ khớp + "Công ngoài danh mục" cuối, mục đầu đang chọn`);
    await kb.press('Enter'); await w(300);
    ok(await pg.inputValue('#tc-tm') === '90' && await pg.inputValue('#tc-pr') === '350.000', `${W}: C3 thời gian chuẩn 90 phút điền sẵn, giá định sẵn`);
    await pg.selectOption('#tc-who', 'u:' + lan.id); await w(200);
    ok(await pg.inputValue('#tc-v') === '60.000' && /90 phút × 40.000\/giờ/.test(await pg.locator('#tc-vh').innerText()), `${W}: C4 vốn gợi ý = 90 phút × 40.000/giờ = 60.000 (Chủ thấy cách tính)`);
    ok(await fit(), `${W}: hộp Thêm công không tràn`);
    await shot('them-cong');
    await pg.focus('#tc-tm'); await kb.press('Enter'); await w(500);
    if (W < 1024 && !(await pg.locator('#cart-lines').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); }
    await pay();
    const inv = await last(pid);
    ok(inv?.lines.find((l) => l.pid === pid)?.c === 60000, `${W}: C4 HĐ chốt vốn công 60.000`);
    /* Nhân viên: không thấy vốn; công gõ giá → Bổ sung vốn kèm thời gian */
    await as('Lan');
    await pg.locator('#q').focus(); await kb.press('F10'); await w(300); await kb.type('Cắt ống theo yêu cầu DV12 ' + T); await w(200); await kb.press('Enter'); await w(300);
    ok(!(await pg.locator('#tc-v').count()) && /Chủ \/ Người nhà chốt sau/.test(await pg.getByTestId('tc-nv').innerText()), `${W}: C3 nhân viên không thấy ô vốn; công gõ giá → "chốt sau"`);
    await pg.fill('#tc-pr', '30000'); await pg.fill('#tc-tm', '15'); await pg.focus('#tc-tm'); await kb.press('Enter'); await w(500);
    if (W < 1024 && !(await pg.locator('#cart-lines').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); }
    await pay();
    const sr = (await call('GET', 'reports/sup')).rows.find((r) => r.pid === GO && r.tm === 15);
    ok(sr && sr.whoName === 'Lan' && sr.cur === 10000, `${W}: C4 dòng công vào Bổ sung vốn: Lan · 15 phút · gợi ý 10.000`);
    /* Người nhà: Báo cáo › Dịch vụ + chốt dòng công */
    await as('Cô Hoa');
    await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(1500);
    await pg.click('[data-tab=dv]'); await w(1500);
    ok(await pg.getByTestId('dv-c1').isVisible() && /≈/.test(await pg.locator('[data-card=lai]').innerText()), `${W}: DV-11 tab Dịch vụ: tổng quan, lãi "≈" khi còn dòng chưa có vốn`);
    ok(await fit(), `${W}: DV-11 báo cáo không tràn ngang`);
    await shot('bao-cao');
    await pg.getByTestId('dv-sup').click(); await w(800);
    ok(await pg.locator(`[data-sup="${sr?.k}"] [data-testid=sup-tm]`).count() === 1 && /Lan · 15 phút/.test(await pg.locator(`[data-sup="${sr?.k}"]`).innerText()), `${W}: Bổ sung vốn: dòng công ghi người làm + thời gian`);
    ok(await fit(), `${W}: hộp Bổ sung vốn không tràn`);
    await pg.locator(`[data-sup="${sr?.k}"] input`).focus(); await kb.press('Enter'); await w(1200);
    ok(!(await call('GET', 'reports/sup')).rows.some((r) => r.k === sr?.k), `${W}: C4 Người nhà chốt vốn dòng công (Enter)`);
    await esc();
    if (sc) {
      const c5 = pg.locator(`[data-c5="${sc.no}-1"]`);
      if (await c5.count()) { await c5.focus(); await kb.press('Enter'); await w(800); ok(new RegExp('dich-vu\\?sc=' + sc.no).test(await pg.evaluate(() => location.hash)), `${W}: C5 tồn đọng: Enter mở phiếu`); }
      else ok(false, `${W}: C5 có món đang giữ ${sc.no}-1`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv12-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
await call('PATCH', 'auth/staff/' + lan.id, { wage: lw0 }); await call('PUT', 'auth/wage', { all: w0 });
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
process.exit(fail ? 1 : 0);
