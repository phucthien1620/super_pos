/* KM-1 đợt 1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-30, wireframe km-1.html W2 / W3 / W4 / W7), nhân viên Lan chưa có quyền KM · 1280 / 390 / 320. Hàng, số là ví dụ.
   KM tay trên dòng (máy tính: phím K · điện thoại: menu ⋯ → KM / tặng) → tặng 1 cái, lý do → PIN Chủ → dòng con KM, tổng "KM / tặng", không hỏi giá sàn
   · Giảm giá bill vượt bớt lẻ → hỏi PIN · thu tiền: máy chủ nhận tiền sau KM + KM riêng · bill in có dòng KM + câu quà tặng · ô hàng "Vừa bán" giữ giá bán · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const lan = (await call('GET', 'auth/staff')).find((u) => u.name === 'Lan');
await call('PATCH', 'auth/staff/' + lan.id, { perms: [] });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const A = `km${W}${T}`, NA = `Keo KM ${W} ${T}`;
  await call('POST', 'catalog/products', { id: A, code: A.toUpperCase(), name: NA, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 24000, floor: 22000,
    units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
  await call('POST', 'inventory/adjust', { why: 'e2e KM-1', lines: [{ pid: A, v: 50 }] });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 450) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const L = () => pg.locator('[data-testid=line]').filter({ hasText: NA });
  const cartOpen = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  const pin = async () => { await pg.waitForSelector('#pin-in'); await pg.getByRole('radio', { name: 'Chủ' }).click().catch(() => {}); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(800); };
  let s = '';
  try {
    s = 'đăng nhập Lan';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(700); await esc();
    s = 'thêm hàng';
    await pg.fill('#q', NA); await w(700); await pg.locator(`[data-pid="${A}"]`).first().click({ position: { x: 20, y: 20 } }); await w();
    await cartOpen(); const q = L().getByLabel('Số lượng'); await q.fill('2'); await q.press('Enter'); await w();
    s = 'mở hộp KM';
    if (!ph) { await L().getByTestId('ln-name').click(); await pg.locator('#cart-lines').focus(); await kb.press('k'); }
    else { await L().getByTestId('ln-name').click(); await w(300); await L().getByRole('button', { name: /Thao tác dòng/ }).click(); await w(300); await pg.getByRole('menuitem', { name: /KM \/ tặng/ }).click(); }
    await pg.waitForSelector('[data-testid=km-box]'); await w(300);
    ok(/Duyệt PIN & áp/.test(await pg.getByTestId('km-ok').innerText()), `${W}: nhân viên chưa có quyền KM → nút "Duyệt PIN & áp"`);
    await pg.locator('[data-kmk=n]').click(); await w(200);
    await pg.getByTestId('km-ok').click(); await w(300);
    ok(/Chọn lý do/.test(await pg.getByTestId('km-err').innerText().catch(() => '')), `${W}: thiếu lý do → báo "Chọn lý do KM"`);
    await pg.locator('[data-kmw="Khách quen"]').click(); await w(200);
    ok(/KM −24\.000 · dòng còn 24\.000/.test(await pg.getByTestId('km-v').innerText()), `${W}: xem trước "KM −24.000 · dòng còn 24.000"`);
    ok(!(await lay()), `${W}: hộp KM không tràn`);
    await pg.getByTestId('km-ok').click(); await pin();
    s = 'dòng con KM';
    const km = await L().getByTestId('ln-km').innerText().catch(() => '');
    ok(/KM tay/.test(km) && /Tặng 1 cái · Khách quen: −24\.000/.test(km), `${W}: dòng con "Tặng 1 cái · Khách quen: −24.000" (${km.replace(/\s+/g, ' ')})`);
    ok(await L().getByTestId('ln-tot').inputValue() === '48.000' && /−24\.000/.test(await pg.getByTestId('c-km').innerText()), `${W}: dòng giữ giá bán 48.000, tổng có "KM / tặng −24.000"`);
    ok(!/Dưới giá sàn/.test(await L().innerText()), `${W}: KM không hỏi giá sàn`);
    ok(!(await lay()) && await L().evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${W}: dòng giỏ có KM không tràn`);
    s = 'giảm giá bill';
    await pg.getByTestId('c-disc').click(); await w(300); /* GIO-1: ô Giảm giá trong chip */
    const d = pg.getByLabel('Giảm giá', { exact: true }); await d.fill('5000'); await d.press('Enter'); await w(500);
    ok(await pg.locator('#pin-in').count() === 1, `${W}: Giảm giá bill 5.000 (vượt bớt lẻ) → hỏi PIN`);
    await kb.press('Escape'); await w(400); await esc();
    s = 'thu tiền';
    await cartClose(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    ok(/KM \/ tặng −24\.000/.test(await pg.locator('[data-modal]').innerText()), `${W}: hộp thu tiền ghi "KM / tặng −24.000"`);
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(700);
    const inv = (await call('GET', 'sales/invoices')).invoices.filter((x) => x.lines.some((l) => l.pid === A)).pop(), la = inv?.lines.find((l) => l.pid === A);
    ok(la && +la.total === 24000 && la.km?.v === 24000 && la.km?.w === 'Khách quen' && inv.t?.km === 24000 && +inv.t.total === 24000, `${W}: máy chủ nhận ${inv?.no}: tiền dòng 24.000 (sau KM), KM 24.000, không giảm bill`);
    const pv = await pg.locator('body').innerText();
    ok(/\* KM Tặng 1 cái: −24\.000/.test(pv) && !/\* KM[^\n]*Khách quen/.test(pv) && /được tặng quà trị giá 24\.000đ/.test(pv), `${W}: bill in "* KM Tặng 1 cái: −24.000" (không in lý do) + câu quà tặng`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w(); await esc();
    s = 'vừa bán';
    await pg.fill('#q', NA); await w(800);
    const vb = await pg.locator(`[data-pid="${A}"]`).first().getByTestId('t-vb').innerText().catch(() => '');
    ok(/^Vừa bán 2 cái · \d\d:\d\d$/.test(vb), `${W}: ô hàng "${vb}" — giá bán, không phải giá sau KM`);
    await pg.fill('#q', '');
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/km1-${W}.png`, fullPage: true }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
