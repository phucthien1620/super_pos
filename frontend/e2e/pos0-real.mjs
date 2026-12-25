/* POS-0 ("duyệt POS-0, code thẳng" 2026-12-16): đo mốc màn POS trước khi tối ưu — 6 kịch bản chuẩn, mỗi kịch bản đi đường người dùng thật
   (1280: bàn phím trước, chuột khi không có phím; 390: chạm). Đếm: phím lệnh (Enter, F9, Tab…), ký tự gõ, lần bấm / chạm, số hộp mở, thời gian (ms).
   Kết quả in bảng + ghi JSON (POS0_OUT=… nếu có). Không đặt ngưỡng: chỉ FAIL khi kịch bản không chạy tới cuối (máy chủ không có HĐ / phiếu). */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
/* hàng thử riêng (có mã vạch như hàng thật quét) + 1 hàng biến thể 2 thuộc tính */
const base = { alias: '', spec: '', brand: '', floor: 0, warranty: 'Không', cat: 'dn-van', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', gp: {} };
const simple = [0, 1, 2].map((i) => `29${String(T).padStart(6, '0')}${i}0001`);
const nop = `29${String(T).padStart(6, '0')}90001`; /* POS-18 B: hàng chưa có giá lẻ → chặn thanh toán */
await call('POST', 'catalog/products', { ...base, id: `p0n${T}`, code: `P0N${T}`, name: `Hàng P0 chưa giá ${T}`, barcode: nop, base: 0 });
for (const [i, bc] of simple.entries()) await call('POST', 'catalog/products', { ...base, id: `p0${i}${T}`, code: `P0${i}${T}`, name: `Hàng P0 ${i} ${T}`, barcode: bc, base: 20000 + i * 5000 });
const vp = { id: `p0v${T}` }, ks = ['21-1.6', '21-1.8', '27-1.6', '27-1.8'];
await call('POST', 'catalog/products', { ...base, ...vp, code: `P0V${T}`, name: `Ống P0 ${T}`, barcode: '', base: 30000, variants: { attrs: [{ key: 'phi', label: 'Ø', pre: 'Ø', values: ['21', '27'] }, { key: 'day', label: 'Dày', values: ['1.6', '1.8'] }], price: Object.fromEntries(ks.map((k, i) => [k, 30000 + i * 1000])), stock: Object.fromEntries(ks.map((k) => [k, 0])) } });
await call('POST', 'inventory/adjust', { why: 'e2e POS-0', lines: [...[0, 1, 2].map((i) => ({ pid: `p0${i}${T}`, vid: '', v: 200 })), ...ks.map((k) => ({ pid: vp.id, vid: k, v: 50 }))] });
const res = [], errs = [];
const br = await chromium.launch();
for (const [W, H] of [[1280, 860], [390, 844], [320, 640]].filter(([x]) => (process.env.POS0_W ? process.env.POS0_W.split(',').includes(String(x)) : x !== 320))) {
  const ph = W < 500, over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-modal] *')].some((e) => e.offsetWidth && e.getBoundingClientRect().right > innerWidth + 1)), ctx = await br.newContext({ viewport: { width: W, height: H }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  /* bộ đếm: chỉ sự kiện thật (isTrusted) — Playwright gõ / bấm cũng là trusted */
  await ctx.addInitScript(() => {
    const m = (window.__m = { k: 0, ch: 0, c: 0, md: 0 });
    addEventListener('keydown', (e) => { if (!e.isTrusted || /^(Shift|Control|Alt|Meta)$/.test(e.key)) return; if (e.key.length === 1 && !e.ctrlKey && !e.altKey) m.ch++; else m.k++; }, true);
    addEventListener('click', (e) => { if (e.isTrusted) m.c++; }, true);
    new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeType === 1 && (n.matches('[data-modal]') || n.querySelector('[data-modal]'))) m.md++; }).observe(document, { childList: true, subtree: true });
  });
  const K = await call('POST', 'sales/customers', { name: `Khách Nợ P0 ${W} ${T}`, type: 'than', group: 'Lẻ', member: false, phone: '08' + String(T).padStart(5, '0') + String(W).slice(0, 3), limit: 5000000, debt: 0, points: 0, notes: [], billOpts: {} }); /* tạo trước khi đăng nhập: danh sách khách nạp lúc vào */
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.setDefaultTimeout(8000);
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(200); } };
  const tap = (sel) => pg.locator(sel).first().click();
  const shut = async () => { if (ph && await pg.locator('.lg\\:hidden.fixed.inset-0.z-30').count()) { await pg.mouse.click(195, 30); await w(300); } }; /* đóng giỏ (chạm nền mờ) trước khi bắt đầu đếm */
  const scan = async (code) => { await pg.locator('#q').fill(code); await kb.press('Enter'); await w(350); };
  const fill = async (sel, v) => { await pg.locator(sel).click(); await kb.type(v); };
  /* hộp tiền: Thanh toán (#py-ok) hoặc Hoàn khách (bill trả) */
  const pay = async () => { if (ph) await tap('[data-testid=m-pay]'); else { await pg.locator('#q').focus(); await kb.press('F9'); } await pg.waitForSelector('[data-modal]'); await w(300); };
  const done = async () => {
    const py = await pg.locator('#py-ok').count();
    if (ph) await (py ? tap('#py-ok') : pg.locator('[data-modal] button:visible:text-matches("^HOÀN ", "i")').last().click()); else await kb.press('Enter');
    if (py) await pg.waitForSelector('[data-testid=rcp-saved]', { timeout: 15000 }); else await pg.waitForFunction(() => !document.querySelector('[data-modal]'), null, { timeout: 15000 });
  };
  const newBill = async () => { await esc(); for (let i = 0; i < 4 && await pg.locator('[data-testid=line]').count(); i++) { await pg.locator('#q').focus(); await kb.press('Control+b'); await w(400); if (await pg.locator('[data-testid=line]').count()) { await pg.locator('[aria-label^="Xoá bill"]').first().click().catch(() => {}); await w(300); await esc(); } } };
  const run = async (name, fn) => {
    await newBill(); await shut(); await pg.locator('#q').focus();
    await pg.evaluate(() => Object.assign(window.__m, { k: 0, ch: 0, c: 0, md: 0 }));
    const t0 = Date.now();
    try { await fn(); } catch (e) { ok(false, `${W} ${name}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos0-${W}-err${name[0]}.png` }); return; }
    const ms = Date.now() - t0, m = await pg.evaluate(() => ({ ...window.__m }));
    res.push({ W, name, ...m, ms }); ok(true, `${W} ${name}: phím ${m.k} · gõ ${m.ch} · bấm ${m.c} · hộp ${m.md} · ${ms}ms`);
    await w(800); await esc();
  };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-pid]'); await w(1200); await esc();
    const nInv = async () => (await call('GET', 'sales/invoices')).invoices.length;
    let n0 = await nInv(); const nos0 = new Set((await call('GET', 'sales/invoices')).invoices.map((x) => x.no));

    await run('1 bán lẻ tiền mặt 3 món', async () => { for (const c of simple) await scan(c); await pay(); await done(); });
    ok(await nInv() === n0 + 1, `${W}: máy chủ có HĐ bán lẻ`); n0 = await nInv();
    const last = (await call('GET', 'sales/invoices')).invoices.find((x) => !nos0.has(x.no)); /* HĐ vừa bán ở kịch bản 1 của khổ này */

    await run('2 khách quen ghi nợ', async () => {
      if (ph) await tap('[data-testid=m-cust]'); else await kb.press('F4'); /* POS-18: nút Khách ở thanh dưới */
      await pg.waitForSelector('[data-testid=cust-list]'); await kb.type(K.name); await w(400);
      if (ph) await pg.locator('[data-testid=cust-list] button', { hasText: K.name }).first().click(); else await kb.press('Enter'); await w(300); /* hộp khách: ↑↓ Enter */
      await esc(); await pg.locator('#q').focus();
      if (ph) ok((await pg.locator('[data-testid=m-cust]').getAttribute('aria-label')).includes(K.name), `${W} POS-18: nút Khách hiện tên khách đã chọn`);
      for (const c of simple.slice(0, 2)) await scan(c);
      await pay(); if (ph) await tap('[data-pm=debt]'); else await kb.press('Alt+4'); await w(200); await done();
    });
    ok(await nInv() === n0 + 1, `${W}: máy chủ có HĐ ghi nợ`); n0 = await nInv();

    /* POS-1 A: hộp Giao mở → con trỏ ở SĐT; khách mua nhanh COD bật sẵn; Thanh toán COD → con trỏ ở ô trả trước */
    const PHC = '0907' + String(T).padStart(5, '0') + ({ 1280: 1, 390: 2, 320: 3 })[W];
    const ship = async (fillAll) => {
      if (ph) await tap('[data-testid=m-ship]'); else { await pg.locator('#q').focus(); await kb.press('F8'); }
      await pg.waitForSelector('#sh-p'); await w(200);
      ok(await pg.evaluate(() => document.activeElement?.id) === 'sh-p', `${W}: hộp Giao mở → con trỏ ở ô SĐT`);
      await kb.type(PHC);
      if (fillAll) { await fill('#sh-n', 'COD P0 ' + T); await fill('#sh-a', `${T} Lê Lợi`); }
      else { await pg.waitForFunction(() => document.querySelector('#sh-a')?.value, null, { timeout: 5000 }); }
      ok(await pg.getByLabel('Thu hộ khi giao (COD)').isChecked(), `${W}: khách mua nhanh → COD bật sẵn`);
      ok(!(await over()), `${W}: hộp Giao không tràn`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos1-${W}-ship${fillAll ? '' : '-old'}.png` });
      if (ph) await tap('#sh-pay'); else await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300);
      ok(await pg.evaluate(() => document.activeElement?.id) === 'py-cash', `${W}: Thanh toán COD → con trỏ ở ô trả trước`);
      await kb.type('20000'); await done();
    };
    await run('3 giao COD có cọc', async () => { await scan('2*' + simple[0]); await ship(true); });
    ok(await nInv() === n0 + 1, `${W}: máy chủ có HĐ giao COD`); n0 = await nInv();
    await run('3b giao COD khách cũ (SĐT)', async () => { await scan('2*' + simple[0]); await ship(false); });
    ok(await nInv() === n0 + 1, `${W}: máy chủ có HĐ giao COD khách cũ`); n0 = await nInv();
    const sh2 = (await call('GET', 'sales/ships?days=7')).ships.filter((x) => (x.phone ?? '').replace(/\D/g, '') === PHC);
    ok(sh2.length === 2 && sh2.every((x) => x.addr === `${T} Lê Lợi`), `${W}: gõ SĐT đã giao → địa chỉ tự điền đúng (${sh2.length} phiếu)`);

    await run('4 khách lấy sau', async () => {
      await scan(simple[1]);
      if (ph) { await tap('[data-testid=m-more]'); await tap('#b-lay2'); } else { await pg.locator('#q').focus(); await kb.press('Shift+F9'); }
      await pg.waitForSelector('#lt-go');
      await fill('#lt-wnm', 'Anh áo xanh ' + W); await tap('#lt-go'); await pg.waitForSelector('#py-ok'); await w(300); await done();
    });
    ok(await nInv() === n0 + 1, `${W}: máy chủ có HĐ khách lấy sau`); n0 = await nInv();

    /* POS-1 B: quét số HĐ → Shift+Enter (điện thoại: nút Trả hàng) → SL → Ctrl+Enter = CHỈ TRẢ · HOÀN */
    if (last) await run('5 trả hàng HĐ cũ', async () => {
      if (ph) await shut();
      await pg.locator('#q').fill(last.no); await w(600);
      if (ph) await tap('[data-testid=doc-ret]'); else await kb.press('Shift+Enter');
      await pg.waitForSelector('#rq-0'); await w(300);
      await kb.type('1'); await w(200);
      ok(/CHỈ TRẢ · HOÀN [\d.]+đ/.test(await pg.locator('[data-modal] [data-main]').innerText()) && !(await over()), `${W}: hộp trả: nút chính "CHỈ TRẢ · HOÀN …", không tràn`);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos1-${W}-ret.png` });
      if (ph) await tap('[data-modal] [data-main]'); else await kb.press('Control+Enter');
      await pg.waitForFunction(() => !document.querySelector('[data-modal]'), null, { timeout: 15000 });
    });
    else ok(false, `${W}: không có HĐ để trả`);
    ok((await call('GET', 'sales/invoices')).rets.some((x) => x.hd === last?.no), `${W}: máy chủ có phiếu trả HĐ ${last?.no}`);

    await run('6 hàng biến thể 1 loại', async () => {
      await scan(vp.id); await pg.waitForSelector('#v-f');
      await kb.type('2*27 1.8'); await kb.press('Enter'); await w(300); await kb.press('Control+Enter'); await w(400); await esc();
      if (!(await pg.locator('[data-testid=line]').count())) throw new Error('chưa thêm được loại vào giỏ');
      await pay(); await done();
    });
    if (ph) { /* POS-18: thanh dưới Giỏ · Khách · Giao · Thêm · THANH TOÁN (A), chặn → mở giỏ có lý do (B), bàn phím ảo → ẩn (C) */
      await newBill(); await shut(); await scan(simple[0]); await w(300);
      const bar = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=m-bot] button')].map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.testid, Math.round(r.width), Math.round(r.height), Math.round(r.right)]; }));
      ok(bar.length === 5 && bar.every(([, bw, bh, r]) => bw >= 44 && bh >= 44 && r <= W), `${W} POS-18 A: thanh dưới 5 nút ≥ 44px, không tràn ${JSON.stringify(bar)}`);
      ok(!(await over()), `${W} POS-18 A: không tràn ngang`);
      ok(/^Thanh toán [\d.]+đ$/.test(await pg.locator('[data-testid=m-pay]').getAttribute('aria-label')), `${W} POS-18 A: nút thanh toán có tổng tiền`);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos18-${W}.png` });
      await pg.evaluate(() => { Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => innerHeight - 300 }); visualViewport.dispatchEvent(new Event('resize')); }); await w(200);
      ok(!(await pg.locator('[data-testid=m-bot]').isVisible()), `${W} POS-18 C: bàn phím ảo mở → ẩn thanh dưới`);
      await pg.evaluate(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); }); await w(200);
      ok(await pg.locator('[data-testid=m-bot]').isVisible(), `${W} POS-18 C: bàn phím đóng → thanh hiện lại`);
      await scan(nop); await w(400); await esc();
      ok(await pg.locator('[data-testid=m-pay]').isEnabled(), `${W} POS-18 B: bill bị chặn vẫn bấm được nút thanh toán`);
      await tap('[data-testid=m-pay]'); await w(500);
      ok(!(await pg.locator('[data-modal]').count()) && await pg.locator('aside [data-testid=nhac] [data-lv=bad]').first().isVisible(), `${W} POS-18 B: chạm → mở giỏ, dải Nhắc đầu giỏ hiện lý do đỏ (POS-21)`);
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos18-${W}-block.png` });
      await shut();
    }
  } catch (e) { ok(false, `${W}: lỗi ${String(e.message).split('\n')[0]}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs[0] : ''));
console.log('\nPOS-0 MỐC (phím lệnh · ký tự gõ · bấm/chạm · hộp mở · ms)');
for (const r of res) console.log(`${String(r.W).padEnd(5)}${r.name.padEnd(28)}${String(r.k).padStart(4)}${String(r.ch).padStart(5)}${String(r.c).padStart(5)}${String(r.md).padStart(4)}${String(r.ms).padStart(7)}`);
if (process.env.POS0_OUT) writeFileSync(process.env.POS0_OUT, JSON.stringify({ at: new Date().toISOString(), res }, null, 1));
console.log(fail ? `POS0 FAIL ${fail}` : 'POS0 ALL PASS');
process.exit(fail ? 1 : 0);
