/* CL-4 trên MÁY CHỦ THẬT ("đồng ý CL-4C1…C6", wireframe cat-le-3.html · t126): khung cắt chọn đơn vị (m · kg · cuộn, Alt+U) · bảng giá gọn ·
   đơn vị cân (kg) theo POS-5b: nhân viên chưa quyền → PIN, cắt ước = kg × hệ số, giỏ nhắc cân · chip "Nguyên cuộn" (khui không cắt; hết cuộn → mờ) ·
   dòng giỏ giữ đơn vị khách mua, chip cắt ghi số mét · ô hàng lưới thêm giá đơn vị lớn một dòng. Hàng / giá là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (x) => ({ alias: '', spec: '', brand: '', cat: 'dn-ong', floor: 0, costFix: 5000, gp: {}, warranty: 'Không', saleUnit: 'm', buyUnit: 'm', ...x });
const lan = (await call('GET', 'auth/staff')).find((u) => u.name === 'Lan');
await call('PATCH', 'auth/staff/' + lan.id, { perms: [] });
const cutOf = async (pid) => (await call('GET', 'catalog')).products.find((p) => p.id === pid).cut;

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const A = `c4a${W}${T}`, Z = `c4z${W}${T}`, NA = `Dây cắt CL4 ${W} ${T}`, NZ = `Dây hết cuộn CL4 ${W} ${T}`;
  const units = [{ n: 'm', f: 1 }, { n: 'kg', f: 12, fixed: 130000, w: true }, { n: 'cuộn', f: 50, fixed: 520000 }];
  await call('POST', 'catalog/products', P({ id: A, code: 'C4A' + W + T, name: NA, base: 12000, units, cut: { roll: 50, keep: 1 } }));
  await call('POST', 'catalog/products', P({ id: Z, code: 'C4Z' + W + T, name: NZ, base: 12000, units, cut: { roll: 50, keep: 1 } }));
  await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: A, v: 120 }, { pid: Z, v: 20 }] });
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const M = () => pg.locator('[data-modal]').last(), L = (nm) => pg.locator('[data-testid=line]').filter({ hasText: nm });
  const cartOpen = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  const tile = async (pid, nm) => { await cartClose(); await pg.fill('#q', nm); await w(700); return pg.locator(`[data-pid="${pid}"]`).first(); };
  const pin = async () => { await pg.waitForSelector('#pin-in'); await pg.getByRole('radio', { name: 'Chủ' }).click().catch(() => {}); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(800); };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.scrollWidth <= m.clientWidth + 1));
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    let t = await tile(A, NA);
    const pw = t.getByTestId('t-pw'), one = () => pw.evaluate((e) => { /* không tràn ô, cụm giá + đơn vị một dòng, quy đổi (nếu xuống dòng) không đè */
      const g = e.firstElementChild.getBoundingClientRect(), c = e.querySelector('[data-testid=t-cv]')?.getBoundingClientRect();
      return e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= e.closest('[data-pid]').getBoundingClientRect().right && g.height < 22 && (!c || (c.height < 20 && (c.left >= g.right - 0.5 || c.top >= g.bottom - 1)));
    });
    /* POS-8 ("đồng ý POS-8C1"): bỏ giá cuộn phía sau · đơn vị chính không thêm · đơn vị khác "(n m)", cân "≈" · danh sách ghi quy đổi · ô đóng chỉ tên đơn vị */
    ok(!(await t.getByTestId('t-big').count()) && !(await t.getByTestId('t-cv').count()) && !/520\.000/.test(await pw.innerText().then((x) => x.split('\n')[0])) && await one(), `${W}: POS-8: ô hàng m: không còn "· 520.000đ/cuộn", không thêm quy đổi, giá một dòng`);
    ok((await t.getByTestId('t-unit').locator('option').allInnerTexts()).join('|') === 'm|kg · ≈ 12 m|cuộn · 50 m', `${W}: POS-8: danh sách đơn vị "m | kg · ≈ 12 m | cuộn · 50 m"`);
    await t.getByTestId('t-unit').selectOption('cuộn'); await w();
    ok(await t.getByTestId('t-uname').innerText() === 'cuộn' && await t.getByTestId('t-cv').innerText() === '(50 m)' && /^520\.000đ/.test(await pw.innerText()) && await one(), `${W}: POS-8: chọn cuộn → "520.000đ /cuộn ▾ (50 m)", ô đóng chỉ tên đơn vị, một dòng`);
    await t.getByTestId('t-unit').selectOption('kg'); await w();
    ok(await t.getByTestId('t-cv').innerText() === '(≈ 12 m)' && await one() && await t.getByTestId('t-uname').evaluate((e) => e.scrollWidth <= e.clientWidth && e.clientWidth > 8), `${W}: POS-8: kg → "/kg ▾ (≈ 12 m)", tên đơn vị ngắn không bị co`);
    if (process.env.SHOT) await t.screenshot({ path: `${process.env.SHOT}/pos8-${W}.png` });
    await t.getByTestId('t-unit').selectOption('m'); await w();
    ok(!(await t.getByTestId('t-cv').count()), `${W}: POS-8: về m → hết quy đổi`);
    await t.click({ position: { x: 20, y: 20 } }); await pg.waitForSelector('[data-cu]'); await w();
    ok((await M().locator('[data-cu]').allInnerTexts()).join(' ') === 'm kg cuộn' && await M().locator('[data-cu="m"]').getAttribute('aria-checked') === 'true', `${W}: khung cắt: đơn vị m · kg · cuộn, mặc định m`);
    ok(/12\.000đ\/m[\s\S]*130\.000đ\/kg \(12 m\)[\s\S]*520\.000đ\/cuộn \(50 m\)/.test(await M().getByTestId('cut-pl').innerText()), `${W}: bảng giá gọn`);
    await M().getByLabel('Số mét khách cần').focus(); await kb.press('Alt+u'); await w();
    ok(await pg.locator('#pin-in').count() > 0, `${W}: Alt+U sang kg (đơn vị cân): nhân viên chưa quyền → hỏi PIN`);
    await pin();
    ok(await M().locator('[data-cu="kg"]').getAttribute('aria-checked') === 'true', `${W}: PIN Chủ → đơn vị kg`);
    await M().getByLabel('Số kg khách cần').fill('1,5'); await M().getByLabel('Số kg khách cần').press('Enter'); await w();
    const cv = await M().getByTestId('cut-cv').innerText();
    ok(/1,5 kg = ≈ 18 m · kg × 130\.000đ = 195\.000đ/.test(cv), `${W}: 1,5 kg ≈ 18 m · 195.000đ · ${cv}`);
    ok(/Cắt 18 m/.test(await M().getByTestId('cut-plan').innerText()) && await fit(), `${W}: kế hoạch cắt theo mét (18 m), khung không tràn`);
    await M().getByRole('button', { name: /THÊM VÀO GIỎ · 1,5 kg/ }).click(); await w(); await cartOpen();
    const lk = L(NA).first();
    ok(/^18 m · /.test(await lk.locator('button.tag').filter({ hasText: ' m' }).first().innerText()) && /cân rồi gõ số kg/.test(await lk.innerText()), `${W}: dòng giỏ giữ kg, chip cắt ghi 18 m, nhắc cân`);
    await lk.getByLabel('Số kg cân thật').fill('1,6'); await lk.getByLabel('Số kg cân thật').press('Enter'); await w();
    ok(await lk.getByTestId('ln-tot').inputValue() === '208.000', `${W}: gõ 1,6 kg cân thật → 208.000`);
    /* chip Nguyên cuộn */
    t = await tile(A, NA); await t.click({ position: { x: 20, y: 20 } }); await pg.waitForSelector('[data-cu]'); await w();
    await M().locator('[data-c=roll]').click(); await w();
    ok(await M().locator('[data-cu="cuộn"]').getAttribute('aria-checked') === 'true' && /khui cuộn nguyên, không cắt/.test(await M().getByTestId('cut-cv').innerText()) && /520\.000đ/.test(await M().getByTestId('cut-cv').innerText()), `${W}: chip "Nguyên cuộn 50 m" → 1 cuộn 520.000, khui không cắt`);
    await M().getByRole('button', { name: /THÊM VÀO GIỎ · 1 cuộn/ }).click(); await w(); await cartOpen();
    const lr = L(NA).filter({ hasText: 'không cắt' });
    ok(await lr.count() === 1 && await lr.getByTestId('ln-tot').inputValue() === '520.000' && /50 m · Khui 1 cuộn nguyên \(50 m\) · không cắt/.test(await lr.innerText()), `${W}: dòng cuộn 520.000 · "50 m · Khui 1 cuộn nguyên (50 m) · không cắt"`);
    ok(await pg.evaluate(() => [...document.querySelectorAll('[data-testid=line]')].every((l) => l.scrollWidth <= l.clientWidth + 1)), `${W}: dòng giỏ không tràn`);
    /* hết cuộn nguyên → chip mờ */
    t = await tile(Z, NZ); await t.click({ position: { x: 20, y: 20 } }); await pg.waitForSelector('[data-cu]'); await w();
    ok(await M().locator('[data-c=roll]').isDisabled() && /Hết cuộn nguyên/.test(await M().locator('[data-c=roll]').innerText()), `${W}: hết cuộn nguyên → chip mờ`);
    await kb.press('Escape'); await w();
    /* thu tiền: máy chủ nhận đơn vị khách mua, kho trừ theo mét */
    await cartClose(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(600);
    const inv = (await call('GET', 'sales/invoices')).invoices.find((x) => x.lines.some((l) => l.pid === A));
    const lkg = inv?.lines.find((l) => l.unit === 'kg'), lcu = inv?.lines.find((l) => l.unit === 'cuộn'), c = await cutOf(A);
    ok(lkg && +lkg.qty === 1.6 && +lkg.total === 208000 && lcu && +lcu.qty === 1 && +lcu.total === 520000, `${W}: máy chủ nhận HĐ ${inv?.no}: 1,6 kg 208.000 · 1 cuộn 520.000`);
    ok(c.rolls === 1 && c.rem.some((r) => +r.len === 2), `${W}: kho theo mét: còn 1 cuộn nguyên + đoạn dư 2 m · ${JSON.stringify(c)}`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w();
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/cl4-' + W + '.png' }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
