/* RLN-1 C1 · C2 trên MÁY CHỦ THẬT (2026-12-23, "đồng ý theo đề xuất"): Lịch sử HĐ hiện chữ lượng như quầy gõ (1 xị) sau khi tải lại ·
   kiểm kho hàng sơn đong lẻ có ô "Lon khui còn … lít", màn duyệt hiện máy → đếm. Hàng / giá là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, me = (await call('GET', 'auth/me').catch(() => null))?.id;
const WS = process.env.WS ? [+process.env.WS] : [1280, 390, 320];
const br = await chromium.launch(), errs = [];
for (const W of WS) {
  const A = `rl${W}${T}`, NA = `Sơn RLN ${W} ${T}`, V = 'Trắng-5L', K = `${A}|${V}`;
  await call('POST', 'catalog/products', { id: A, code: 'RLN' + W + T, name: NA, alias: '', spec: '', brand: '', cat: 'son', floor: 0, gp: {}, warranty: 'Không', base: 0,
    units: [{ n: 'lon', f: 1 }], saleUnit: 'lon', buyUnit: 'lon',
    variants: { attrs: [{ key: 'mau', label: 'Màu', values: ['Trắng'] }, { key: 'co', label: 'Cỡ', values: ['5L'] }], price: { [V]: 500000 }, cost: { [V]: 400000 } },
    pour: { key: 'co', size: { '5L': 5 }, on: ['5L'] } });
  await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: A, vid: V, v: 3 }] });
  const sell = (q, t, as) => call('POST', 'sales/invoices', { uid: `rln-${W}-${T}-${q}`, cid: 'walk', group: 'Lẻ', lines: [{ pid: A, vid: V, unit: 'lít', qty: q, total: t, pour: { size: 5 }, ...(as ? { as } : {}) }],
    need: t, pay: { cash: t }, discount: { type: 'vnd', val: 0 } });
  await sell(3, 330000);
  const NO = (await sell(0.25, 30000, '1 xị')).no;
  const KK = (await call('POST', 'stock/audits', { sc: { picks: [[A, V]] }, who: [me] })).no;
  const B = `rb${W}${T}`, NB = `Phân RLN ${W} ${T}`;
  await call('POST', 'catalog/products', { id: B, code: 'RLB' + W + T, name: NB, alias: '', spec: '', brand: '', cat: 'son', floor: 0, gp: {}, warranty: 'Không', base: 20000,
    units: [{ n: 'kg', f: 1 }, { n: 'bao', f: 25, p: 480000 }], saleUnit: 'kg', buyUnit: 'bao', small: [{ at: 0.5, pct: 20 }] });
  const C = B + 'c', NC = 'Chai thử RLN ' + W + ' ' + T; /* cỡ ra lẻ của B: chỉ bán nguyên */
  await call('POST', 'catalog/products', { id: C, code: 'RLC' + W + T, name: NC, alias: '', spec: '', brand: '', cat: 'son', floor: 0, gp: {}, warranty: 'Không', base: 18000,
    units: [{ n: 'chai', f: 1 }], saleUnit: 'chai', buyUnit: 'chai', cb: { pack: true, rl: 0, rln: 'chai 1kg', items: [{ pid: B, vid: '', unit: 'kg', q: 1 }] } });
  await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: B, v: 55 }, { pid: C, v: 5 }] });
  const ctx = await br.newContext({ viewport: { width: W, height: 844 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-modal] *, main *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }));
  let st = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); }
    st = 'khung chọn lượng';
    await pg.fill('#q', NB); await w(800);
    if (W < 800 && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); }
    await pg.locator(`[data-pid="${B}"]`).first().click({ position: { x: 20, y: 20 } }); await pg.waitForSelector('[data-testid=amt-pop]'); await w(400);
    const pt = (await pg.getByTestId('amt-pop').innerText()).replace(/\s+/g, ' ');
    ok(/Còn 2 bao · 5 kg lẻ/.test(pt) && /ĐONG · CÂN TẠI CHỖ/.test(pt) && /NGUYÊN/.test(pt) && /Nguyên bao 25 kg/.test(pt), `${W}: hàng chỉ có lượng nhỏ, bấm ô → khung Chọn lượng có dòng tồn + Nguyên bao: ${pt.slice(0, 120)}`);
    ok(await pg.evaluate(() => document.activeElement?.hasAttribute('data-one')) && !(await over()), `${W}: con trỏ đứng ở "1 kg", khung không tràn`);
    ok((await pg.getByTestId('amt-pop').getAttribute('aria-label')) === 'Chọn lượng ' + NB, `${W}: tên khung "Chọn lượng …"`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/rln-pop-${W}.png` });
    await kb.press('Enter'); await w(600);
    if (W < 800 && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); }
    ok(await pg.locator('[data-testid=line]').filter({ hasText: NB }).count() === 1 && !(await pg.locator('[data-testid=amt-pop]').count()), `${W}: Enter → 1 dòng ${NB}, khung đóng`);
    if (W < 800 && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); }
    await pg.fill('#q', NB); await w(800); await kb.press('Enter'); await w(600);
    ok(await pg.locator('[data-testid=amt-pop]').count() === 1, `${W}: gõ tên + Enter ở ô tìm → mở khung (không thêm thẳng)`);
    await kb.press('Escape'); await w(300);
    st = 'cỡ ra lẻ bán nguyên';
    await pg.fill('#q', 'RLC' + W + T); await w(800); await kb.press('Enter'); await w(600); /* RLN-3 A: gõ đúng mã cỡ → thêm thẳng */
    if (W < 800 && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); }
    const cq = pg.locator('[data-testid=line]').filter({ hasText: NC }).getByLabel('Số lượng');
    await cq.fill('0,5'); await kb.press('Enter'); await w(600);
    const toastT = await pg.locator('body').innerText();
    ok(await cq.inputValue() === '1' && /bán nguyên chai: đã làm tròn 1 · muốn lượng lẻ thì chọn/.test(toastT), `${W}: cỡ ra lẻ gõ 0,5 → làm tròn 1 chai + nhắc chọn hàng nguồn`);
    if (W < 800 && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); }
    st = 'RLN-2 dải giá trên ô';
    await pg.fill('#q', NB); await w(900);
    const sp = pg.locator(`[data-pid="${B}"] [data-testid=rl-strip]`);
    const stx = (await sp.innerText()).replace(/\s+/g, ' ');
    ok(/chai 1kg 18\.000/.test(stx) && /500 g 12\.000/.test(stx) && !/bao/.test(stx) && /Khác…/.test(stx)
      && (await sp.locator('[data-rk]').evaluateAll((es) => es.map((e) => e.dataset.rk).join())) === 'sz,q', `${W}: Tự động + đang tìm → dải giá: cỡ có sẵn → lượng nhanh → Khác… (bao chưa có giá thì không có nút): ${stx}`);
    ok(await sp.getByTestId('rl-warn').count() === 1 && !(await over()), `${W}: chấm "chai rẻ hơn cân" (Chủ) · không tràn`);
    if (W < 800) ok(await sp.locator('button').evaluateAll((es) => es.every((e) => e.getBoundingClientRect().height >= 43.5)), `${W}: nút dải giá cao ≥ 44px`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/rln2-${W}.png` });
    ok(await sp.getByTestId('rl-c-sz').count() === 1 && await sp.getByTestId('rl-c-q').count() === 1, `${W}: RLN-3 dải 2 cột Đong sẵn / Lượng nhỏ`);
    await sp.locator('[data-rk=q]').click(); await w(400); await sp.locator('[data-rk=q]').click(); await w(400); await sp.locator('[data-rk=sz]').click(); await w(600);
    ok((await sp.locator('[data-rk=q] [data-testid=rl-n]').innerText()) === '×2', `${W}: RLN-3 số trong giỏ ×2 trên nút lượng nhỏ`);
    if (W < 800 && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); }
    const tot = async (n) => pg.locator('[data-testid=line]').filter({ hasText: n }).last().getByTestId('ln-tot').inputValue();
    const nbl = pg.locator('[data-testid=line]').filter({ hasText: NB }).filter({ hasText: '500 g' });
    ok(await nbl.count() === 1 && await tot(NB) === '24.000' && await tot(NC) === '36.000', `${W}: bấm "500 g" 2 lần → 1 dòng × 2 phần 24.000 (RLN-3 D) · bấm "chai 1kg" → +1 chai (2 × 18.000) đúng giá trên nút`);
    if (W < 800 && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); }
    await sp.getByTestId('rl-oth').click(); await w(500);
    ok(await pg.getByTestId('amt-pop').count() === 1 && await pg.evaluate(() => document.activeElement?.id === 'amt-in'), `${W}: Khác… → khung Chọn lượng, con trỏ ở ô gõ lượng`);
    await kb.press('Escape'); await w(300);
    await pg.getByTestId('dsp').click(); await w(300); await pg.locator('[data-testid=dsp-rl] [data-v=off]').click(); await w(500);
    const offN = await pg.locator('[data-testid=rl-strip]').count();
    if (!(await pg.locator('[data-testid=dsp-rl]').isVisible())) { await pg.getByTestId('dsp').click(); await w(300); }
    await pg.locator('[data-testid=dsp-rl] [data-v=auto]').click(); await w(400); await kb.press('Escape'); await w(300);
    ok(offN === 0 && await pg.locator('[data-testid=rl-strip]').count() > 0, `${W}: công tắc Tắt → không dải · Tự động → hiện lại`);
    st = 'RLN-3 một hàng một ô';
    await pg.fill('#q', NC); await w(900);
    ok(await pg.locator(`[data-pid="${C}"]`).count() === 0 && await pg.locator(`[data-pid="${B}"] [data-testid=rl-strip]`).count() === 1, `${W}: gõ tên cỡ ra lẻ → chỉ ô hàng nguồn (có dải), không ô riêng`);
    await pg.fill('#q', 'RLC' + W + T); await w(900);
    ok(await pg.locator(`[data-pid="${C}"]`).count() === 1, `${W}: gõ đúng mã cỡ → ô cỡ hiện (Enter thêm thẳng)`);
    await pg.fill('#q', ''); await w(300);
    st = 'hồ sơ Bán lẻ';
    await pg.evaluate((id) => { location.hash = '#/hang-hoa?ed=' + id; }, B); await w(2000);
    await kb.press('Alt+6'); await w(600); /* hồ sơ thẻ gập: khung 6 Bán lẻ · đi kèm */
    const eb = pg.getByTestId('e-banle');
    if (await eb.count()) {
      await eb.scrollIntoViewIfNeeded(); const bt = (await eb.innerText()).replace(/\s+/g, ' ');
      ok(/Đang dùng: Lượng nhỏ/.test(bt) && /Riêng: 1 lượng nhanh/.test(bt) && /Ra lẻ/.test(bt) && /Chỉ hàng sơn có cỡ lon/.test(bt) && /Cắt lẻ/.test(bt), `${W}: khối Bán lẻ: ${bt.slice(0, 140)}`);
      ok(await pg.getByTestId('e-ban-rlb').count() === 1 && !(await pg.locator('button[data-testid=e-rl]').filter({ visible: true }).count()), `${W}: Ra lẻ có nút ở khối Bán lẻ, không còn nút ở đầu hồ sơ`);
      ok(!(await over()), `${W}: hồ sơ không tràn`);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/rln-ban-${W}.png` });
    } else ok(false, `${W}: không mở được hồ sơ ${B} (#/hang-hoa?ed=)`);
    st = 'lịch sử';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-pid]'); await w(800);
    for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); }
    await pg.evaluate((no) => { location.hash = '#/?hd=' + no; }, NO); await w(1500);
    if (W < 800 && !(await pg.getByTestId('h-detail').count())) { await pg.locator('[data-testid=h-list] button', { hasText: NO }).first().click(); await w(500); }
    const hl = (await pg.getByTestId('h-lines').innerText()).replace(/\s+/g, ' ');
    ok(/1 xị/.test(hl) && !/0[.,]25/.test(hl), `${W}: Lịch sử ${NO} hiện "1 xị", không "0.25 lít": ${hl.slice(0, 90)}`);
    ok(!(await over()), `${W}: Lịch sử không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/rln-h-${W}.png` });
    st = 'đếm';
    for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); }
    await pg.evaluate((kk) => { location.hash = '#/kho?kk=' + kk; }, KK); await w(1800);
    const ci = pg.locator(`[id="c-${K}"]`), oi = pg.locator(`[id="o-${K}"]`);
    ok(await oi.count() === 1 && /đếm lon nguyên trước/.test(await pg.getByTestId('kk-ol').innerText()), `${W}: có ô "Lon khui còn … lít", nhắc đếm lon nguyên trước`);
    await ci.fill('2'); await kb.press('Enter'); await w(900);
    ok(await oi.evaluate((e) => e === document.activeElement), `${W}: Enter ở ô lon → sang ô lít lon khui`);
    await oi.fill('1,5'); await kb.press('Enter'); await w(900);
    const d = await call('GET', 'stock/audits/' + KK), x = d.lines.find((l) => l.pid === A);
    ok(x.ol === 1.5 && x.olSys === 1.75 && x.cnt === 2, `${W}: máy chủ ghi lượt đếm 2 lon + 1,5 lít (máy đang 1,75 lít sau bán 3 lít + 1 xị)`);
    ok(!/máy/.test(await pg.getByTestId("kk-ol").innerText()) && !(await over()), `${W}: đếm mù không lộ lít máy, màn đếm không tràn`);
    const bb = await oi.boundingBox(); ok(bb && bb.height >= 36, `${W}: ô lít cao ${bb && Math.round(bb.height)}px`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/rln-c-${W}.png` });
    st = 'duyệt';
    await pg.locator('#kk-done').click(); await w(1200);
    const dl = await pg.getByTestId('kk-dol').innerText();
    ok(/máy 1,75 → đếm 1,5 lít/.test(dl) && !(await over()), `${W}: màn duyệt "${dl}", không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/rln-d-${W}.png` });
    await call('POST', `stock/audits/${KK}/act`, { a: 'huy' });
  } catch (e) { ok(false, `${W}: lỗi ở ${st}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/rln-err-${W}.png` }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
