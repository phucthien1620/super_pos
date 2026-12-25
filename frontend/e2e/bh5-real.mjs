/* BH-5 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-29, wireframe bh-5.html), 1280 / 390 / 320. Hàng, số là ví dụ.
   W1 hồ sơ hàng: phí xe gửi NCC riêng (đổi / sửa) lưu máy chủ · W3 POS: "＋ serial" → model / serial → thanh toán → dòng HĐ có model, serial, phí chốt
   · W5 Hoá đơn: Ghi serial sau bán (nhật ký) · W6 tiếp nhận: tra theo serial, hiện phí xe theo HĐ · W7 NCC trả về "Hãng đổi mới" → phí khách trả = phí đổi,
   tiền thu khi trả có phí · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: '12 tháng', warrantyOwn: true, gp: {}, base: 1850000, ser: true, ...o });
const one = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = `bh5${W}${T}`, N = `Máy bơm BH năm ${W} ${T}`, SN = `SN${W}${T}A`, SN2 = `SN${W}${T}B`;
  await call('POST', 'catalog/products', P({ id, code: id.toUpperCase(), name: N }));
  await call('POST', 'inventory/adjust', { why: 'e2e BH-5', lines: [{ pid: id, v: 10 }] });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    s = 'W1 hồ sơ hàng';
    await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, id); await pg.waitForSelector('#e-save', { timeout: 30000 }); await w(800);
    if (await pg.locator('[data-card="5"] h3 button').getAttribute('aria-expanded') !== 'true') { await pg.locator('[data-card="5"] h3 button').click(); await w(400); }
    await pg.locator('[data-xe="1"]').click(); await w(200);
    await pg.fill('#e-xe-d', '30000'); await kb.press('Tab'); await pg.fill('#e-xe-s', '50000'); await kb.press('Tab'); await w(300);
    ok(/phí xe NCC đổi 30\.000 \/ NCC sửa 50\.000/.test(await pg.getByTestId('e-wpv').innerText()), `${W}: xem trước dòng in phiếu BH có phí xe`);
    ok(!(await lay()), `${W}: thẻ Bảo hành không tràn`);
    await pg.click('#e-save'); await w(1800);
    const p1 = await one(id);
    ok(p1.xe?.d === 30000 && p1.xe?.s === 50000 && p1.ser, `${W}: máy chủ lưu phí xe ${JSON.stringify(p1.xe)}`);
    await esc();
    s = 'W3 POS serial';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(900); await esc();
    await pg.fill('#q', N); await w(700); await kb.press('Enter'); await w(700);
    if (ph && !(await pg.getByTestId('ln-sn-add').first().isVisible().catch(() => false))) { await pg.getByLabel('Xem giỏ').click().catch(() => {}); await w(500); }
    await pg.getByTestId('ln-sn-add').first().click(); await w(400);
    await pg.fill('#sn-m', 'PX-750'); await kb.press('Enter'); await pg.fill('#sn-0', SN); await kb.press('Enter'); await w(800);
    ok(!(await lay()), `${W}: hộp model / serial không tràn`);
    if (await pg.getByTestId('sn-box').count()) await pg.getByTestId('sn-ok').click();
    await w(400);
    ok(new RegExp(`Model PX-750 · SN ${SN}`).test(await pg.getByTestId('ln-sn').first().innerText()), `${W}: dòng giỏ hiện model / serial`);
    await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(500); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(900);
    const inv = (await call('GET', 'sales/invoices?days=1')).invoices.find((h) => h.lines.some((l) => l.pid === id));
    const b = inv?.lines[0].bh ?? {};
    ok(b.m === 'PX-750' && b.sn?.[0] === SN && b.xd === 30000 && b.xs === 50000, `${W}: ${inv?.no} dòng HĐ: ${JSON.stringify(b)}`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w(400); await esc();
    s = 'W5 ghi serial sau bán';
    await pg.evaluate((n) => { location.hash = '#/?hd=' + n; }, inv.no); await w(1500);
    if (!(await pg.getByTestId('h-sn-ed').first().isVisible().catch(() => false))) { await pg.locator('[data-modal]').last().getByText('HĐ ' + inv.no, { exact: true }).click(); await w(700); }
    await pg.getByTestId('h-sn-ed').first().click(); await w(400);
    await pg.fill('#sn-0', SN2); await pg.getByTestId('sn-ok').click(); await w(1200);
    ok(/bởi/.test(await pg.getByTestId('h-sn-log').first().innerText().catch(() => '')), `${W}: chi tiết HĐ ghi "Sửa … bởi …"`);
    const inv2 = (await call('GET', 'sales/invoices?no=' + inv.no)).invoices[0];
    ok(inv2.lines[0].bh.sn[0] === SN2 && inv2.lines[0].bh.xd === 30000 && inv2.lines[0].total === inv.lines[0].total, `${W}: máy chủ đổi serial, giữ phí + tiền`);
    ok(!(await lay()), `${W}: hoá đơn không tràn`);
    await esc();
    s = 'W6 tiếp nhận';
    await pg.evaluate(() => { location.hash = '#/?sc=new'; }); await w(900);
    await pg.fill('#sn-q', SN2.toLowerCase()); await w(1500);
    const r0 = pg.locator(`[data-res="${inv.no}-0"]`);
    ok(/khớp/.test(await r0.innerText().catch(() => '')), `${W}: tra theo serial ra ${inv.no}`);
    await r0.getByRole('button', { name: 'Thêm' }).click(); await w(500);
    ok(/NCC đổi 30\.000 · NCC sửa 50\.000/.test(await pg.getByTestId('sn-xp-0').innerText().catch(() => '')), `${W}: món BH hiện phí xe theo HĐ`);
    if (!(await pg.inputValue('#sn-name').catch(() => ''))) await pg.fill('#sn-name', 'Khách BH ' + W);
    if (!(await pg.inputValue('#sn-ph').catch(() => ''))) await pg.fill('#sn-ph', '0905' + String(T + W).padStart(6, '0'));
    await pg.fill('#sn-t-0', 'Kêu to');
    ok(!(await lay()), `${W}: tiếp nhận không tràn`);
    await kb.press('Control+Enter'); await w(2000);
    const sc = (await call('GET', 'svc/sc?q=' + inv.no)).find((x) => x.items.some((y) => y.hd === inv.no));
    ok(sc?.items[0].xp?.d === 30000, `${W}: món lưu phí xe lúc nhận ${JSON.stringify(sc?.items[0].xp)}`);
    await esc();
    s = 'W7 NCC trả về';
    await call('POST', `svc/sc/${sc.no}/step`, { i: 0, a: 'kiem' });
    await call('POST', `svc/sc/${sc.no}/step`, { i: 0, a: 'gui', to: 'Hãng ' + W, how: 'tay' });
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, sc.no); await w(1500);
    if (!(await pg.getByTestId('sc-det').isVisible().catch(() => false))) { await pg.click(`[data-sc="${sc.no}"]`); await w(600); }
    await pg.locator('[data-go=ve]').first().click(); await w(500);
    await pg.locator('[data-kq=doi]').click(); await w(300);
    ok((await pg.inputValue('#v-xk')).replace(/\D/g, '') === '30000', `${W}: Hãng đổi mới → phí xe khách trả 30.000`);
    await pg.locator('[data-kq=sua]').click(); await w(300);
    ok((await pg.inputValue('#v-xk')).replace(/\D/g, '') === '50000', `${W}: Đã sửa → 50.000`);
    await pg.locator('[data-kq=doi]').click(); await w(300);
    ok(!(await lay()), `${W}: hộp nhận về không tràn`);
    await pg.fill('#v-why', 'tem rách'); await pg.click('#v-ok'); await w(1500);
    const it = (await call('GET', 'svc/sc?q=' + sc.no))[0].items[0];
    ok((it.ext?.fx ?? it.ext?.xk) === 30000 && /tiền xe 30\.000/.test(await pg.getByTestId('it-xe').first().innerText().catch(() => '')), `${W}: máy chủ ghi phí 30.000, phải thu khi trả`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
