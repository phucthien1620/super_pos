/* CB-2 Công thức ("đồng ý" 2026-12-09, wireframe cb-2.html) trên MÁY CHỦ THẬT · 1280 / 390 / 320.
   W0 tên mới (Làm khi bán / Làm sẵn · Khách thấy / Chỉ nhân viên thấy / Bí mật) · W1 "So với mua lẻ" không đỏ, nhãn "chưa có vốn: <thành phần>" bấm mở ·
   W2 1 bộ = … lít → Đóng sẵn chai / can: thêm cỡ có "thêm khi bán" → tạo chai (sẵn, không POS) + hàng bán (Bí mật) ·
   W4 POS hết chai → tự "làm tại chỗ N" (không hỏi) · không tràn, focus thấy, chạm ≥ 44px. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const T = Date.now() % 100000, { call } = await asUser('Chủ');
const L = [{ n: 'lít', f: 1 }], U = { alias: '', spec: '', brand: '', floor: 0, gp: {}, warranty: 'Không', cat: 'son' };
const mk = (id, name, x) => call('POST', 'catalog/products', { ...U, id, code: id.toUpperCase(), name, units: L, saleUnit: 'lít', buyUnit: 'lít', base: 50000, ...x });
await mk('bo' + T, 'Bóng CB ' + T, { costFix: 120000, costMode: 'cd' });
await mk('cu' + T, 'Cứng CB ' + T, { costFix: 90000, costMode: 'cd' });
await mk('xa' + T, 'Xăng CB ' + T, {});  // chưa có vốn
await mk('vo' + T, 'Vỏ chai CB ' + T, { units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', nopos: true, costFix: 3000, costMode: 'cd', base: 0 });
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: ['bo', 'cu', 'xa', 'vo'].map((x) => ({ pid: x + T, v: 50 })) });
const PU = 'pu' + T, NM = 'PU CB ' + T;
await call('POST', 'catalog/products', { ...U, id: PU, code: 'PU' + T, name: NM, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ', buyUnit: 'bộ', base: 110000,
  cb: { pack: false, show: 'an', items: [{ pid: 'xa' + T, vid: '', unit: 'lít', q: 0.5 }, { pid: 'bo' + T, vid: '', unit: 'lít', q: 0.5 }] } });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 640, ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let st = '';
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('#q'); await w(900);
    st = 'W1 hồ sơ';
    await pg.fill('#q', NM); await w(700);
    if (ph) await pg.locator(`[data-id=${PU}]`).first().click(); else await pg.getByLabel('Mở hồ sơ ' + NM).click();
    await pg.waitForSelector('[data-testid=cb-ed]'); await w(500);
    if (ph) ok(await pg.getByTestId('cb-ed').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight - 100 && r.bottom > 0; }), `${W}: C6 điện thoại mở thẳng khung Công thức`);
    const ed = await pg.getByTestId('cb-ed').innerText();
    ok(/Làm khi bán/.test(ed) && /Làm sẵn/.test(ed) && /Khách thấy/.test(ed) && /Chỉ nhân viên thấy/.test(ed) && /Bí mật · chỉ Chủ/.test(ed) && !/Bán kèm|Chỉ nội bộ/.test(ed), `${W}: W0 tên mới trong khung Công thức`);
    const vs = pg.getByTestId('cb-vs');
    ok(/^\+/.test(await vs.innerText()) && !(await vs.evaluate((e) => e.className.includes('danger'))) && !(await pg.getByTestId('cb-low').count()), `${W}: W1 "So với mua lẻ" ${await vs.innerText()} (không đỏ, không ⚠)`);
    const nck = pg.getByTestId('e-nck').first();
    ok(/chưa có vốn: Xăng CB/.test(await nck.innerText()), `${W}: C4 nhãn ghi thành phần chưa có vốn`);
    if (ph) ok((await nck.boundingBox()).height >= 44, `${W}: nhãn chưa có vốn chạm ≥ 44px`);
    st = 'W2 1 bộ = lít';
    await pg.locator('#cb-lit').fill('1'); await w(200);
    if (process.env.SHOT) { await pg.locator('#cb-lit').scrollIntoViewIfNeeded(); await pg.screenshot({ path: `${process.env.SHOT}/cb2-ed-${W}.png` }); }
    await kb.press('Control+Enter'); await w(1500);
    ok(!(await over()), `${W}: hồ sơ công thức không tràn`);
    if (W === 1280) {
      st = 'W2 thêm cỡ';
      if (!(await pg.getByTestId('e-rl').count())) { await pg.fill('#q', NM); await w(600); await pg.getByLabel('Mở hồ sơ ' + NM).click(); await pg.waitForSelector('[data-testid=cb-ed]'); await w(400); }
      await pg.getByTestId('e-rl').click(); await pg.waitForSelector('[data-testid=rl-box]');
      await pg.getByTestId('rl-new').click(); await w(200);
      await pg.fill('#rl-dm', '1 lít'); await pg.fill('#rl-u', 'chai'); await pg.fill('#rl-n', 'chai 1 lít');
      await pg.selectOption('#rl-vo', { label: 'Vỏ chai CB ' + T });
      await pg.selectOption('#rl-ad', { label: 'Cứng CB ' + T }); await w(150);
      await pg.fill('#rl-aq', '0,5 lít'); await pg.locator('#rl-p').fill('165000'); await kb.press('Tab'); await w(200);
      await pg.click('#rl-ok'); await w(2500);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/cb2-rlok-${W}.png` });
      ok(!(await pg.getByTestId('rl-err').count()), `${W}: tạo cỡ không lỗi ${await pg.getByTestId('rl-err').innerText().catch(() => '')}`);
      const ps = (await call('GET', 'catalog')).products, ch = ps.find((p) => p.cb?.rls === PU), sale = ps.find((p) => p.cb && !p.cb.pack && p.cb.items.some((k) => k.pid === ch?.id));
      ok(ch && ch.nopos && ch.cb.items[0].q === 1 && /\(sẵn\)$/.test(ch.name), `${W}: W2 chai sẵn: có tồn, không bán POS, định mức 1 bộ (${ch?.name})`);
      ok(sale && sale.cb.show === 'an' && sale.base === 165000 && sale.cb.items.some((k) => k.pid === 'cu' + T && k.q === 0.5), `${W}: W2 hàng bán = chai + cứng 0,5 lít, Bí mật, 165.000 (${sale?.name})`);
      ok(/Bí mật/.test(await pg.getByTestId('rl-sale').first().innerText()), `${W}: bảng cỡ ghi hàng bán + Bí mật`);
      globalThis.SALE = sale;
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/cb2-rl-${W}.png` });
      await kb.press('Escape'); await w(300);
    }
    st = 'W4 POS';
    const S = globalThis.SALE;
    if (S) {
      await pg.goto(BASE + '#/'); await pg.waitForSelector('#q'); await w(900);
      await pg.locator('#q').click(); await pg.fill('#q', S.name); await w(800); await kb.press('Enter'); await w(1200);
      ok(!(await pg.locator('[data-modal]').count()), `${W}: hết chai sẵn → không hỏi`);
      ok(/làm tại chỗ 1 chai/.test(await pg.getByTestId('ln-mkk').first().innerText().catch(() => '')), `${W}: W4 dòng giỏ ghi "làm tại chỗ 1 chai"`);
      ok(!(await over()), `${W}: POS không tràn`);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/cb2-pos-${W}.png` });
      await pg.getByRole('button', { name: /BILL MỚI|Xoá bill|Huỷ bill/ }).first().click().catch(() => {});
    }
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `CB2: ${fail} FAIL` : 'CB2: tất cả PASS');
process.exit(fail ? 1 : 0);
