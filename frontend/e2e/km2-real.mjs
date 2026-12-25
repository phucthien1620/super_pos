/* KM-1 đợt 2 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-30, wireframe km-1.html W1 / W2 / W5 / W7 / W8) · 1280 / 390 / 320. Hàng, số là ví dụ.
   Nhân viên Lan (chưa có quyền KM): ô hàng nhãn "KM" + tab "Có KM" · bỏ hàng vào giỏ → dòng quà tự thêm ngay dưới · SL quà theo SL hàng · Đổi quà (chọn 1 trong)
   · thu tiền không hỏi PIN (đúng bộ) → máy chủ ghi bộ KM · có ô "Phiếu quà tặng" · Bỏ quà → không tự thêm lại.
   Chủ (1280): Hàng hoá › Bộ KM… tạo bộ giảm % → danh sách có bộ mới · Báo cáo: bảng "Hiệu quả bộ KM". Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, D = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const lan = (await call('GET', 'auth/staff')).find((u) => u.name === 'Lan');
await call('PATCH', 'auth/staff/' + lan.id, { perms: [] });
const P = (id, name, base) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const br = await chromium.launch(), errs = [];
let S1280 = null;
for (const W of [1280, 390, 320]) {
  const A = `qa${W}${T}`, G1 = `g1${W}${T}`, G2 = `g2${W}${T}`, NA = `Quạt KM2 ${W} ${T}`, N1 = `Ổ cắm KM2 ${W} ${T}`, N2 = `Đèn pin KM2 ${W} ${T}`, SID = `s${W}${T}`, SN = `Mua quạt tặng quà ${W}`;
  await P(A, NA, 450000); await P(G1, N1, 120000); await P(G2, N2, 100000);
  await call('POST', 'inventory/adjust', { why: 'e2e KM-2', lines: [{ pid: A, v: 20 }, { pid: G1, v: 20 }, { pid: G2, v: 20 }] });
  const old = (await call('GET', 'catalog')).kmSets ?? [];
  await call('PUT', 'catalog/settings/kmSets', [...old, { id: SID, n: SN, on: true, auto: true, from: D, to: '', min: 1, per: 'moi', giam: null, pids: [A],
    gifts: [{ opts: [{ pid: G1, vid: null, unit: 'cái', q: 1 }, { pid: G2, vid: null, unit: 'cái', q: 1 }] }] }]);
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 450) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const L = (n) => pg.locator('[data-testid=line]').filter({ hasText: n }), kid = () => pg.locator('[data-testid=line][data-kmc]');
  const cartOpen = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  const add = async () => { await cartClose(); await pg.fill('#q', NA); await w(700); await pg.locator(`[data-pid="${A}"]`).first().click({ position: { x: 20, y: 20 } }); await w(); await cartOpen(); };
  const login = async (n) => { await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400); await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(700); await esc(); };
  let s = '';
  try {
    s = 'đăng nhập Lan'; await login('Lan');
    s = 'W1 ô hàng';
    await pg.fill('#q', NA); await w(800);
    ok(/^KM$/.test((await pg.locator(`[data-pid="${A}"]`).first().getByTestId('t-km').innerText()).trim()), `${W}: ô hàng có nhãn "KM"`);
    ok(/Có KM \(\d+\)/.test(await pg.locator('[data-tab=km]').innerText().catch(() => '')), `${W}: tab "Có KM (n)"`);
    const tip = await pg.locator(`[data-pid="${A}"]`).first().getByTestId('t-km').getAttribute('title');
    ok(tip.split('\n')[0] === SN && /\n• Mỗi 1 cái: tặng 1 trong\n   – Ổ cắm KM2 .+ ×1\n   – Đèn pin KM2 .+ ×1$/.test(tip), `${W}: nhãn KM: tóm tắt mỗi ưu đãi / lựa chọn một dòng`);
    ok(!(await lay()), `${W}: lưới không tràn`);
    s = 'W2 quà tự thêm';
    await pg.fill('#q', ''); await add();
    ok(await kid().count() === 1 && (await kid().innerText()).includes(N1) && /Tặng · Mua quạt tặng quà/.test(await kid().getByTestId('ln-km').innerText()), `${W}: bỏ quạt vào giỏ → dòng quà "${N1}" tự thêm ngay dưới`);
    const q = L(NA).first().getByLabel('Số lượng'); await q.fill('3'); await q.press('Enter'); await w();
    ok(await kid().getByLabel('Số lượng').inputValue() === '3', `${W}: quạt 3 cái → quà 3 cái (mỗi 1 tặng 1)`);
    await kid().getByTestId('km-swap').click(); await w();
    ok((await kid().innerText()).includes(N2) && await kid().getByLabel('Số lượng').inputValue() === '3', `${W}: Đổi quà → "${N2}" ×3`);
    ok(!(await lay()) && await kid().evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${W}: dòng quà không tràn`);
    s = 'in tạm xem trước';
    await pg.evaluate(() => { const k = 'spos.prt.v1', c = JSON.parse(localStorage.getItem(k) || '{}'); c['Bill tạm'] = { ...(c['Bill tạm'] || {}), show: { ...(c['Bill tạm']?.show || {}), kmg: false } }; localStorage.setItem(k, JSON.stringify(c)); });
    await cartClose(); await kb.press('Alt+p'); await pg.waitForSelector('[data-testid=tmp-slip]'); await w(400);
    const tp = await pg.getByTestId('tmp-slip').innerText();
    ok(/· Quà tặng/.test(tp) && !/\* KM Tặng/.test(tp) && !/được tặng quà/.test(tp), `${W}: In tạm: Mẫu phiếu Bill tạm tắt giá trị quà → bản xem trước cũng ghi "Quà tặng", không tiền quà, không câu quà tặng`);
    await kb.press('Escape'); await w(300); await cartOpen();
    s = 'thu tiền';
    await cartClose(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.getByTestId('pay-print').click(); await w(300);
    ok(/Phiếu quà tặng/.test(await pg.getByTestId('pay-prt').innerText()), `${W}: hộp thu tiền, tab In bill có ô "Phiếu quà tặng"`);
    ok(await pg.locator('#op-kmg').isChecked(), `${W}: tab In bill có ô "In giá trị quà tặng 0đ" (mặc định bật)`);
    await pg.locator('#op-kmg').uncheck(); await w(200);
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]', { timeout: 15000 }); await w(700);
    ok(!(await pg.locator('#pin-in').count()), `${W}: đúng bộ KM → không hỏi PIN`);
    ok(/· Quà tặng/.test(await pg.locator('body').innerText()) && !/\* KM Tặng · Mua quạt|\* KM Tặng: −300\.000/.test(await pg.locator('body').innerText()), `${W}: bỏ tick → bill in dòng quà "… · Quà tặng", không in tiền quà`);
    const inv = (await call('GET', 'sales/invoices')).invoices.filter((x) => x.lines.some((l) => l.pid === A)).pop(), g = inv?.lines.find((l) => l.pid === G2);
    ok(g && +g.total === 0 && g.km?.set === SID && g.km?.par === 0 && +g.qty === 3 && +inv.lines[0].total === 1350000, `${W}: máy chủ ghi ${inv?.no}: quạt 1.350.000, quà ${N2} ×3 0đ theo bộ`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w(); await esc();
    s = 'Bỏ quà';
    await add();
    await kid().getByTestId('km-x').click(); await w();
    const q2 = L(NA).first().getByLabel('Số lượng'); await q2.fill('2'); await q2.press('Enter'); await w();
    ok(!(await kid().count()), `${W}: Bỏ quà → đổi SL quạt không tự thêm lại`);
    await L(NA).first().locator(`[data-kmadd="${SID}"]`).click(); await w();
    ok(await kid().count() === 1 && await kid().getByLabel('Số lượng').inputValue() === '2', `${W}: nút "+ KM: ${SN}" → thêm lại quà ×2`);
    await L(NA).first().getByTestId('ln-name').click(); await w(200); await pg.locator('#cart-lines').focus(); await kb.press('Delete'); await w(); await cartClose();
    if (!ph) S1280 = { SID, SN };
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/km2-${W}.png`, fullPage: true }); }
  await ctx.close();
}

/* Chủ (1280): Hàng hoá › Bộ KM… tạo bộ · Báo cáo hiệu quả bộ KM */
if (S1280) {
  const W = 1280, { SID, SN } = S1280, ctx = await br.newContext({ viewport: { width: W, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 450) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push('chu: ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập Chủ';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400); await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(700); await esc();
    s = 'W5 Chủ tạo bộ';
      await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1500);
      await pg.click('#b-more'); await w(300); await pg.click('#b-kms'); await pg.waitForSelector('[data-testid=kms]'); await w(300);
      ok(await pg.locator(`[data-kms="${SID}"]`).count() === 1, `${W}: Bộ KM: danh sách Đang chạy có "${SN}"`);
      await pg.getByTestId('kms-new').click(); await w(300);
      await pg.fill('#kms-n', 'Giảm 5% e2e ' + T); await pg.getByTestId('kms-giam').click(); await pg.getByLabel('Mức giảm').fill('5');
      await pg.fill('#kms-p', 'keo'); await w(400); await kb.press('Enter'); await w(300); /* người dùng 2026-12-01: gợi ý báo hàng đã gắn */
      await pg.fill('#kms-p', 'keo'); await w(400);
      ok(await pg.locator('[role=listbox][aria-label="Thêm hàng"] [role=option]', { hasText: 'đã có trong DS' }).count() === 1, `${W}: Thêm hàng: gợi ý ghi "đã có trong DS" cho hàng vừa gắn`);
      await kb.press('Escape'); await w(200);
      await pg.getByTestId('kms-save').click(); await w(1200);
      const ks = (await call('GET', 'catalog')).kmSets.find((x) => x.n === 'Giảm 5% e2e ' + T);
      ok(ks?.giam?.k === 'pct' && ks.giam.x === 5 && await pg.locator(`[data-kms="${ks?.id}"]`).count() === 1, `${W}: tạo bộ "Giảm 5%" → máy chủ lưu, danh sách có bộ mới`);
      ok(!(await lay()), `${W}: hộp Bộ KM không tràn`);
      await esc();
      s = 'W8 báo cáo';
      await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(2000);
      const kt = pg.getByTestId('rp-kmt'); await kt.locator('summary').click(); await w(300);
      ok(/Mua quạt tặng quà/.test(await kt.innerText()), `${W}: Báo cáo có bảng "Hiệu quả bộ KM"`);
    
  } catch (e) { ok(false, `chủ: lỗi ở ${s}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/km2-chu.png`, fullPage: true }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
